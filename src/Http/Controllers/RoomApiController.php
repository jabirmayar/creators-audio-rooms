<?php

namespace daacreators\CreatorsAudioRooms\Http\Controllers;

use daacreators\CreatorsAudioRooms\Exceptions\RoomActionDenied;
use daacreators\CreatorsAudioRooms\Exceptions\SfuUnavailable;
use daacreators\CreatorsAudioRooms\Http\Middleware\ResolveParticipant;
use daacreators\CreatorsAudioRooms\Models\Member;
use daacreators\CreatorsAudioRooms\Models\Room;
use daacreators\CreatorsAudioRooms\Services\RoomAccess;
use daacreators\CreatorsAudioRooms\Services\RoomManager;
use daacreators\CreatorsAudioRooms\Services\RoomStatePresenter;
use daacreators\CreatorsAudioRooms\Signaling\CloudflareSfu;
use daacreators\CreatorsAudioRooms\Signaling\IceServers;
use daacreators\CreatorsAudioRooms\Signaling\SessionToken;
use daacreators\CreatorsAudioRooms\Signaling\SignalRelay;
use daacreators\CreatorsAudioRooms\Signaling\SignalStore;
use daacreators\CreatorsAudioRooms\Support\ParticipantIdentity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * JSON endpoints used by the browser bundle. Every endpoint re-resolves the
 * participant and re-checks permissions; the UI hiding a button is never
 * relied on.
 */
class RoomApiController extends Controller
{
    public const TOKEN_HEADER = 'X-Audio-Room-Session';

    /** Cloudflare track errors for a speaker still connecting or one that just dropped: retried, not alarming. */
    private const ROUTINE_SFU_TRACK_ERRORS = ['not_found_track_error', 'empty_track_error'];

    public function __construct(
        private readonly RoomManager $rooms,
        private readonly RoomAccess $access,
        private readonly RoomStatePresenter $presenter,
        private readonly SignalStore $signals,
        private readonly SignalRelay $relay,
        private readonly IceServers $iceServers,
        private readonly CloudflareSfu $sfu,
    ) {}

    /** Rooms the participant can see (the room list page refreshes from this). */
    public function index(Request $request): JsonResponse
    {
        $who = $this->who($request);
        $page = config('creators-audio-rooms.routes.name').'show';
        $hasPages = app('router')->has($page);

        return response()->json([
            'rooms' => array_map(fn (array $room) => $room + [
                'url' => $hasPages ? route($page, $room['id']) : null,
            ], $this->presenter->directory($who)),
        ]);
    }

    /** What the signed-in host may start a room for (drives the "Who can join" picker). */
    public function audiences(Request $request): JsonResponse
    {
        $who = $this->who($request);
        $query = trim((string) $request->query('q', ''));
        if ($query !== '') {
            return response()->json(['options' => $this->presenter->searchAudiences($who, $query)]);
        }

        return response()->json($this->presenter->audienceChoices($who));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'description' => ['nullable', 'string', 'max:2000'],
            // Go live right away instead of creating a not-started room.
            'start' => ['sometimes', 'boolean'],
            // "type:ref" keys from GET /api/audiences; empty means everyone (when allowed).
            'audiences' => ['sometimes', 'array', 'max:50'],
            'audiences.*' => ['string', 'max:260'],
        ]);

        $who = $this->who($request);
        $room = $this->rooms->create($who, $data);
        if ($request->boolean('start')) {
            $room = $this->rooms->start($who, $room);
        }
        $page = config('creators-audio-rooms.routes.name').'show';

        return response()->json([
            // The creator always sees who their room is for.
            'room' => $this->presenter->summary($room, true),
            // Null when the ready-made pages are turned off and the host embeds rooms itself.
            'url' => app('router')->has($page) ? route($page, $room) : null,
        ], 201);
    }

    public function show(Request $request, string $room): JsonResponse
    {
        $who = $this->who($request);
        $room = $this->viewable($who, $room);

        return response()->json($this->presenter->forViewer($room, $who));
    }

    public function start(Request $request, string $room): JsonResponse
    {
        $who = $this->who($request);
        $room = $this->rooms->start($who, $this->viewable($who, $room));

        return response()->json($this->presenter->forViewer($room, $who));
    }

    public function end(Request $request, string $room): JsonResponse
    {
        $who = $this->who($request);
        $room = $this->rooms->end($who, $this->viewable($who, $room));

        return response()->json($this->presenter->forViewer($room, $who));
    }

    /** Add the time limit once more (hosts and co-hosts; see lifecycle.allow_extension). */
    public function extend(Request $request, string $room): JsonResponse
    {
        $who = $this->who($request);
        $room = $this->rooms->extend($who, $this->viewable($who, $room));

        return response()->json($this->presenter->forViewer($room, $who));
    }

    public function join(Request $request, string $room): JsonResponse
    {
        $data = $request->validate([
            'as' => ['nullable', 'in:monitor'],
            // What brought the page in (click, start, reload, continue, take_back, timeout, expired) and whether
            // it was in the background: for the host app's logs only.
            'reason' => ['nullable', 'string', 'max:20'],
            'hidden' => ['nullable', 'boolean'],
        ]);
        $who = $this->who($request);
        $room = $this->viewable($who, $room);
        // A page rejoining after its room session lapsed, or after a slow spell made the server treat it as
        // gone, still sends its old token. Signed for this person and room, it lets them keep their connection
        // id, so nobody else's audio link to them is rebuilt.
        $previous = SessionToken::decode($request->header(self::TOKEN_HEADER), allowExpired: true);
        $resume = $previous && $previous->roomId === $room->id && $previous->participantKey === $who->key ? $previous->connectionId : null;
        $transportMode = config('creators-audio-rooms.transport_mode', 'webrtc');
        if ($transportMode === 'sfu' && ! CloudflareSfu::configured()) {
            return response()->json([
                'error' => 'sfu_not_configured',
                'message' => 'Cloudflare Realtime SFU is selected but not configured. An admin must add the SFU App ID and App Secret in Audio Rooms settings.',
            ], 503);
        }
        $joined = $this->rooms->join($who, $room, ($data['as'] ?? null) === 'monitor', $resume);
        if ($resume === null || $resume !== $joined['member']->connection_id) {
            $old = $joined['member'];
            if ($old->sfu_publisher_session_id && $old->sfu_publisher_mid) {
                try {
                    $this->sfu->closeTrack($old->sfu_publisher_session_id, $old->sfu_publisher_mid);
                } catch (\Throwable $e) {
                    report($e);
                }
            }
            $old->forceFill(['sfu_publisher_session_id' => null, 'sfu_publisher_mid' => null, 'sfu_publisher_ready' => false, 'sfu_receiver_session_id' => null])->save();
        }
        $iceServers = $this->iceServers->forParticipant($who);
        // Relay-only needs a relay: if none came back (e.g. Cloudflare unreachable), connect directly instead of not at all.
        $hasRelay = false;
        foreach ($iceServers as $server) {
            foreach ($server['urls'] ?? [] as $url) {
                if (preg_match('/^turns?:/i', $url) === 1) {
                    $hasRelay = true;
                    break 2;
                }
            }
        }

        return response()->json([
            'session' => $joined['token']->encode(),
            'session_expires_at' => $joined['token']->expiresAt,
            'connection' => $joined['member']->connection_id,
            // Start reading signals from now on; anything older belongs to a previous connection.
            'cursor' => $this->signals->cursor($room->id, $who->key),
            'rejoined' => $joined['rejoined'],
            'ice_servers' => $iceServers,
            'transport_mode' => in_array($transportMode, ['webrtc', 'turn', 'sfu'], true) ? $transportMode : 'webrtc',
            'ice_transport_policy' => $hasRelay && ($transportMode === 'turn' || config('creators-audio-rooms.ice_transport_policy', 'all') === 'relay') ? 'relay' : 'all',
            'audio' => ['max_bitrate' => (int) config('creators-audio-rooms.audio.max_bitrate', 32000)],
            'intervals' => [
                'active' => (int) config('creators-audio-rooms.signaling.sync_interval_ms'),
                'idle' => (int) config('creators-audio-rooms.signaling.sync_interval_idle_ms'),
                'hidden' => (int) config('creators-audio-rooms.signaling.sync_interval_hidden_ms'),
                'linking' => (int) config('creators-audio-rooms.signaling.sync_interval_linking_ms', 300),
                'sfu' => (int) config('creators-audio-rooms.signaling.sync_interval_sfu_ms', 2500),
            ],
            'state' => $this->presenter->forViewer($room->fresh(), $who),
        ]);
    }

    /** Publish this participant's microphone to Cloudflare Realtime SFU. */
    public function sfuPublish(Request $request, string $room): JsonResponse
    {
        abort_unless(config('creators-audio-rooms.transport_mode') === 'sfu', 404);
        $data = $request->validate([
            'session_description' => ['required', 'array'],
            'session_description.type' => ['required', 'in:offer'],
            'session_description.sdp' => ['required', 'string', 'max:200000'],
            'mid' => ['required', 'string', 'max:16'],
        ]);
        $who = $this->who($request);
        $roomModel = $this->viewable($who, $room);
        [$member] = $this->rooms->memberForToken($who, $roomModel, $request->header(self::TOKEN_HEADER));
        if (! $member->role->canSpeak() || $member->moderator_muted) {
            throw RoomActionDenied::because('not_allowed');
        }

        $created = $this->sfu->createSession();
        $sessionId = (string) ($created['sessionId'] ?? '');
        if ($sessionId === '') {
            throw new \RuntimeException('The audio connection could not start the microphone.');
        }
        $published = $this->sfu->publish($sessionId, $data['session_description'], $data['mid']);
        $track = null;
        foreach ($published['tracks'] ?? [] as $candidate) {
            if (is_array($candidate) && empty($candidate['errorCode'])) {
                $track = $candidate;
                break;
            }
        }
        if (! is_array($track) || empty($published['sessionDescription']['sdp'])) {
            throw new \RuntimeException('The audio connection could not start the microphone.');
        }

        $member->forceFill([
            'sfu_publisher_session_id' => $sessionId,
            'sfu_publisher_mid' => $data['mid'],
            'sfu_publisher_ready' => false,
        ])->save();

        return response()->json([
            'session_id' => $sessionId,
            'session_description' => $published['sessionDescription'],
        ]);
    }

    /** Make a publication discoverable only after its WebRTC connection is live. */
    public function sfuPublisherReady(Request $request, string $room): JsonResponse
    {
        abort_unless(config('creators-audio-rooms.transport_mode') === 'sfu', 404);
        $data = $request->validate(['session_id' => ['required', 'string', 'max:128']]);
        $who = $this->who($request);
        $roomModel = $this->viewable($who, $room);
        [$member] = $this->rooms->memberForToken($who, $roomModel, $request->header(self::TOKEN_HEADER));
        if (! $member->role->canSpeak() || $member->moderator_muted
            || ! hash_equals((string) $member->sfu_publisher_session_id, $data['session_id'])) {
            throw RoomActionDenied::because('not_allowed');
        }
        if (! $member->sfu_publisher_ready) {
            $member->forceFill(['sfu_publisher_ready' => true])->save();
            $roomModel->increment('version');
        }

        return response()->json(['ok' => true]);
    }

    /** Subscribe to the room's current, authorized speakers in one SFU receive session. */
    public function sfuSubscribe(Request $request, string $room): JsonResponse
    {
        abort_unless(config('creators-audio-rooms.transport_mode') === 'sfu', 404);
        $data = $request->validate([
            'publishers' => ['required', 'array', 'min:1', 'max:32'],
            'publishers.*' => ['required', 'string', 'max:191'],
            'session_id' => ['nullable', 'string', 'max:128'],
            // The session_id is an empty one kept from an earlier attempt that reached no speaker.
            'spare' => ['sometimes', 'boolean'],
        ]);
        $who = $this->who($request);
        $roomModel = $this->viewable($who, $room);
        // Monitors receive too: they hear the room without speaking, as in the peer-to-peer modes.
        [$member] = $this->rooms->memberForToken($who, $roomModel, $request->header(self::TOKEN_HEADER));

        $publishers = $roomModel->members()
            ->whereIn('participant_key', array_values(array_unique($data['publishers'])))
            ->where('state', 'joined')
            ->whereIn('role', ['host', 'co_host', 'speaker'])
            ->whereNotNull('sfu_publisher_session_id')
            ->where('sfu_publisher_ready', true)
            ->get();
        $publishers = $publishers->reject(fn ($publisher) => $publisher->participant_key === $member->participant_key)->values();
        $sessionId = (string) ($data['session_id'] ?? '');
        $spare = $request->boolean('spare');
        if ($sessionId !== '' && ! hash_equals((string) $member->sfu_receiver_session_id, $sessionId)) {
            if (! $spare) {
                throw RoomActionDenied::because('not_allowed');
            }
            // A spare from before a rejoin: start a fresh session instead.
            [$sessionId, $spare] = ['', false];
        }
        if ($publishers->isEmpty()) {
            return response()->json(['session_id' => $sessionId !== '' ? $sessionId : null, 'subscriptions' => [], 'session_description' => null]);
        }
        $publications = $publishers->map(fn ($publisher) => [
            'sessionId' => $publisher->sfu_publisher_session_id,
            'trackName' => 'audio',
        ])->all();
        $live = $sessionId !== '' && ! $spare;
        try {
            if ($sessionId === '') {
                $sessionId = $this->newSfuReceiverSession();
            }
            try {
                $response = $this->sfu->subscribe($sessionId, $publications);
            } catch (\RuntimeException $e) {
                if (! $spare || $e instanceof SfuUnavailable) {
                    throw $e;
                }
                // A spare that sat unused may have expired on Cloudflare's side.
                $sessionId = $this->newSfuReceiverSession();
                $response = $this->sfu->subscribe($sessionId, $publications);
            }
        } catch (SfuUnavailable) {
            // Cloudflare timed out or failed for a moment: no speaker was handed over, so the browser asks
            // again on a later check-in. A new or spare session may have half-taken the request and is not
            // offered for reuse; a live one keeps the speakers it already has.
            return response()->json([
                'session_id' => $live ? $sessionId : null,
                'subscriptions' => [],
                'session_description' => null,
                'unavailable' => $publishers->pluck('participant_key')->all(),
            ]);
        }
        $subscriptions = [];
        $trackFailures = [];
        foreach ((array) ($response['tracks'] ?? []) as $index => $track) {
            if (! is_array($track)) {
                $trackFailures[] = ['index' => $index, 'code' => 'invalid_track_response'];

                continue;
            }
            if (! empty($track['errorCode']) || ! isset($publishers[$index], $track['mid'])) {
                $failure = ['index' => $index];
                if (isset($track['errorCode'])) {
                    $failure['code'] = substr((string) $track['errorCode'], 0, 100);
                }
                if (is_string($track['errorDescription'] ?? null)) {
                    $failure['description'] = substr(trim(preg_replace('/[\x00-\x1F\x7F]/u', ' ', $track['errorDescription']) ?? ''), 0, 240);
                }
                if (! isset($track['errorCode']) && ! isset($track['mid'])) {
                    $failure['code'] = 'missing_mid';
                }
                $trackFailures[] = $failure;
                if (($failure['code'] ?? null) === 'not_found_track_error' && isset($publishers[$index])) {
                    $this->reportMissingSfuPublisher($roomModel, $publishers[$index]);
                }

                continue;
            }
            $subscriptions[] = ['mid' => (string) $track['mid'], 'key' => $publishers[$index]->participant_key];
        }
        $hasSessionDescription = is_string($response['sessionDescription']['sdp'] ?? null)
            && $response['sessionDescription']['sdp'] !== '';
        if ($trackFailures !== [] || $subscriptions === [] || ! $hasSessionDescription) {
            // A speaker still connecting or one that just dropped is routine and retried; anything else is worth a look.
            $routine = $trackFailures !== [] && ($hasSessionDescription || $subscriptions === []);
            foreach ($trackFailures as $failure) {
                $routine = $routine && in_array($failure['code'] ?? null, self::ROUTINE_SFU_TRACK_ERRORS, true);
            }
            $level = $routine ? 'info' : 'warning';
            if (! $routine) {
                // Every listener retries about once a second while a fault lasts, so one fault would fill the
                // log. The first report in a minute for a room and its error codes warns; the rest are debug.
                $codes = array_values(array_unique(array_map(fn ($failure) => (string) ($failure['code'] ?? ''), $trackFailures)));
                sort($codes);
                $seen = 'creators-audio-rooms:sfu-incomplete:'.$roomModel->getKey().':'.hash('xxh128', implode(',', $codes).'|'.(int) $hasSessionDescription);
                if (! Cache::store(config('creators-audio-rooms.signaling.cache_store') ?: null)->add($seen, 1, 60)) {
                    $level = 'debug';
                }
            }
            Log::log($level, 'creators-audio-rooms: Cloudflare SFU subscription returned incomplete tracks', [
                'room_id' => $roomModel->getKey(),
                'track_count' => count($publications),
                'subscribed_count' => count($subscriptions),
                'has_session_description' => $hasSessionDescription,
                'track_failures' => array_slice($trackFailures, 0, 32),
            ]);
        }
        // Speakers whose track Cloudflare could not hand over yet (still connecting, or dropped and about
        // to republish). The client asks for them again on a later check-in.
        $subscribedKeys = array_column($subscriptions, 'key');
        $unavailable = $publishers->pluck('participant_key')
            ->reject(fn ($key) => in_array($key, $subscribedKeys, true))
            ->values()
            ->all();
        if ($subscriptions === []) {
            // Nothing was added to the session, so the client keeps it for its next attempt instead of
            // having a new one created each time.
            $member->forceFill(['sfu_receiver_session_id' => $sessionId])->save();

            return response()->json([
                'session_id' => $sessionId,
                'subscriptions' => [],
                'session_description' => null,
                'unavailable' => $unavailable,
            ]);
        }
        if (! $hasSessionDescription) {
            return response()->json([
                'session_id' => null,
                'subscriptions' => [],
                'session_description' => null,
                'unavailable' => $publishers->pluck('participant_key')->all(),
            ]);
        }

        $member->forceFill(['sfu_receiver_session_id' => $sessionId])->save();

        return response()->json([
            'session_id' => $sessionId,
            'subscriptions' => $subscriptions,
            'session_description' => $response['sessionDescription'],
            'unavailable' => $unavailable,
        ]);
    }

    private function newSfuReceiverSession(): string
    {
        $sessionId = (string) ($this->sfu->createSession()['sessionId'] ?? '');
        if ($sessionId === '') {
            throw new \RuntimeException('The audio connection could not start listening.');
        }

        return $sessionId;
    }

    /**
     * Cloudflare no longer has this speaker's track: their browser dropped without leaving. Two reports
     * within a minute stop advertising it, so listeners stop asking; if that browser is still there it
     * notices and publishes again.
     */
    private function reportMissingSfuPublisher(Room $room, Member $publisher): void
    {
        $sessionId = (string) $publisher->sfu_publisher_session_id;
        $cache = Cache::store(config('creators-audio-rooms.signaling.cache_store') ?: null);
        $key = 'creators-audio-rooms:sfu-missing:'.$publisher->getKey().':'.hash('xxh128', $sessionId);
        $cache->add($key, 0, 60);
        if ((int) $cache->increment($key) < 2) {
            return;
        }
        $cache->forget($key);
        $cleared = $room->members()
            ->whereKey($publisher->getKey())
            ->where('sfu_publisher_session_id', $sessionId)
            ->update(['sfu_publisher_session_id' => null, 'sfu_publisher_mid' => null, 'sfu_publisher_ready' => false]);
        if ($cleared > 0) {
            $room->increment('version');
        }
    }

    /** Complete the SFU offer/answer exchange for this participant's receiving session. */
    public function sfuRenegotiate(Request $request, string $room): JsonResponse
    {
        abort_unless(config('creators-audio-rooms.transport_mode') === 'sfu', 404);
        $data = $request->validate([
            'session_id' => ['required', 'string', 'max:128'],
            'session_description' => ['required', 'array'],
            'session_description.type' => ['required', 'in:answer'],
            'session_description.sdp' => ['required', 'string', 'max:200000'],
        ]);
        $who = $this->who($request);
        $roomModel = $this->viewable($who, $room);
        [$member] = $this->rooms->memberForToken($who, $roomModel, $request->header(self::TOKEN_HEADER));
        abort_unless(hash_equals((string) $member->sfu_receiver_session_id, $data['session_id']), 403);

        return response()->json($this->sfu->renegotiate($data['session_id'], $data['session_description']));
    }

    /** Stop exposing a publisher when its speaker leaves or is demoted. */
    public function sfuUnpublish(Request $request, string $room): JsonResponse
    {
        abort_unless(config('creators-audio-rooms.transport_mode') === 'sfu', 404);
        $who = $this->who($request);
        $roomModel = $this->viewable($who, $room);
        [$member] = $this->rooms->memberForToken($who, $roomModel, $request->header(self::TOKEN_HEADER));
        if ($member->sfu_publisher_session_id && $member->sfu_publisher_mid) {
            try {
                $this->sfu->closeTrack($member->sfu_publisher_session_id, $member->sfu_publisher_mid);
            } catch (\Throwable $e) {
                report($e);
            }
            $member->forceFill(['sfu_publisher_session_id' => null, 'sfu_publisher_mid' => null, 'sfu_publisher_ready' => false])->save();
            $roomModel->increment('version');
        }

        return response()->json(['ok' => true]);
    }

    public function leave(Request $request, string $room): JsonResponse
    {
        $who = $this->who($request);
        $room = $this->viewable($who, $room);
        if (config('creators-audio-rooms.transport_mode') === 'sfu') {
            $this->sfuUnpublish($request, $room->id);
            [$member] = $this->rooms->memberForToken($who, $room, $request->header(self::TOKEN_HEADER));
            $member->forceFill(['sfu_receiver_session_id' => null])->save();
        }
        $this->rooms->leave($who, $room);

        return response()->json(['ok' => true]);
    }

    /**
     * The heartbeat: keeps presence alive, returns new signaling messages and,
     * when the room changed since `v`, the new room state.
     */
    public function sync(Request $request, string $room): JsonResponse
    {
        $who = $this->who($request);
        $room = $this->viewable($who, $room);

        // A removed or ended viewer still gets a final state so the UI can explain why.
        try {
            [$member, $token] = $this->rooms->memberForToken($who, $room, $request->header(self::TOKEN_HEADER));
        } catch (RoomActionDenied $e) {
            if (in_array($e->reason, ['removed', 'room_ended', 'not_a_member'], true)) {
                return response()->json([
                    'error' => $e->reason,
                    'message' => $e->getMessage(),
                    'state' => $this->presenter->forViewer($room->fresh(), $who),
                ], $e->status);
            }
            throw $e;
        }

        $this->rooms->heartbeat($room, $member, $request->boolean('hidden'));
        $room->refresh();

        $pulled = $this->signals->pull($room->id, $who->key, max(0, (int) $request->query('since', 0)));
        $clientVersion = (int) $request->query('v', -1);

        $response = [
            'cursor' => $pulled['cursor'],
            'messages' => $pulled['messages'],
            'version' => $room->version,
        ];
        if ($clientVersion !== $room->version) {
            $response['state'] = $this->presenter->forViewer($room, $who);
        }
        if ($token->expiresWithin(120)) {
            // Renewal goes through GET /session, which also confirms the person is still signed in.
            $response['renew_session'] = true;
        }

        return response()->json($response);
    }

    /** A fresh room session token for the current connection; requires the app sign-in. */
    public function renewSession(Request $request, string $room): JsonResponse
    {
        $who = $this->who($request);
        $room = $this->viewable($who, $room);
        [$member] = $this->rooms->memberForToken($who, $room, $request->header(self::TOKEN_HEADER));

        $fresh = SessionToken::issue($room->id, $who->key, (string) $member->connection_id);

        return response()->json([
            'session' => $fresh->encode(),
            'session_expires_at' => $fresh->expiresAt,
        ]);
    }

    public function signal(Request $request, string $room): JsonResponse
    {
        $data = $request->validate([
            'to' => ['required', 'string', 'max:191'],
            'type' => ['required', 'string', 'in:'.implode(',', SignalRelay::TYPES)],
            // JSON-encoded by the browser and relayed untouched.
            'payload' => ['nullable', 'string'],
            // The sender's cursor: the reply then carries the messages waiting for them (one check-in saved).
            'since' => ['nullable', 'integer', 'min:0'],
        ]);

        $who = $this->who($request);
        $room = $this->viewable($who, $room);
        [$member] = $this->rooms->memberForToken($who, $room, $request->header(self::TOKEN_HEADER));

        $this->relay->relay($room, $member, $data['to'], $data['type'], $data['payload'] ?? null);

        $response = ['ok' => true];
        if (isset($data['since'])) {
            $response += $this->signals->pull($room->id, $who->key, (int) $data['since']);
        }

        return response()->json($response);
    }

    public function hand(Request $request, string $room): JsonResponse
    {
        $data = $request->validate(['raised' => ['required', 'boolean']]);
        $who = $this->who($request);
        $room = $this->viewable($who, $room);
        $this->rooms->raiseHand($who, $room, (bool) $data['raised']);

        return response()->json($this->presenter->forViewer($room->fresh(), $who));
    }

    public function mute(Request $request, string $room): JsonResponse
    {
        $data = $request->validate(['muted' => ['required', 'boolean']]);
        $who = $this->who($request);
        $room = $this->viewable($who, $room);
        $this->rooms->setSelfMuted($who, $room, (bool) $data['muted']);

        return response()->json($this->presenter->forViewer($room->fresh(), $who));
    }

    /** Accept or decline an invitation to speak. */
    public function invitation(Request $request, string $room): JsonResponse
    {
        $data = $request->validate(['accept' => ['required', 'boolean']]);
        $who = $this->who($request);
        $room = $this->viewable($who, $room);
        $this->rooms->respondToInvitation($who, $room, (bool) $data['accept']);

        return response()->json($this->presenter->forViewer($room->fresh(), $who));
    }

    public function moderate(Request $request, string $room): JsonResponse
    {
        $data = $request->validate([
            'action' => ['required', 'string', 'in:'.implode(',', RoomManager::MODERATION_ACTIONS)],
            'target' => ['required', 'string', 'max:191'],
        ]);

        $who = $this->who($request);
        $room = $this->viewable($who, $room);
        $this->rooms->moderate($who, $room, $data['action'], $data['target']);

        return response()->json($this->presenter->forViewer($room->fresh(), $who));
    }

    private function who(Request $request): ParticipantIdentity
    {
        return $request->attributes->get(ResolveParticipant::ATTRIBUTE);
    }

    private function viewable(ParticipantIdentity $who, string $roomId): Room
    {
        $room = Room::query()->find($roomId);
        if (! $room) {
            throw RoomActionDenied::because('room_not_found', 404);
        }
        $this->access->ensureCanView($who, $room);

        return $room;
    }
}
