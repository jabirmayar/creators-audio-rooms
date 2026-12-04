<?php

namespace daacreators\CreatorsAudioRooms\Signaling;

use daacreators\CreatorsAudioRooms\Exceptions\SfuSessionGone;
use daacreators\CreatorsAudioRooms\Exceptions\SfuUnavailable;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

/** Server-side client for Cloudflare Realtime SFU. The App Secret never leaves Laravel. */
class CloudflareSfu
{
    public static function configured(): bool
    {
        $config = (array) config('creators-audio-rooms.sfu.cloudflare', []);

        return filled($config['app_id'] ?? null) && filled($config['app_secret'] ?? null);
    }

    /** @return array<string, mixed> */
    public function createSession(): array
    {
        return $this->request('post', '/sessions/new');
    }

    /**
     * @param  array{type: string, sdp: string}  $sessionDescription
     * @return array<string, mixed>
     */
    public function publish(string $sessionId, array $sessionDescription, string $mid, string $trackName = 'audio'): array
    {
        return $this->request('post', '/sessions/'.rawurlencode($sessionId).'/tracks/new', [
            'sessionDescription' => $sessionDescription,
            'tracks' => [['location' => 'local', 'mid' => $mid, 'trackName' => $trackName]],
        ]);
    }

    /** @param list<array{sessionId: string, trackName: string}> $publications
     * @return array<string, mixed>
     */
    public function subscribe(string $sessionId, array $publications): array
    {
        return $this->request('post', '/sessions/'.rawurlencode($sessionId).'/tracks/new', [
            'tracks' => array_map(static fn (array $publication) => [
                'location' => 'remote',
                'sessionId' => $publication['sessionId'],
                'trackName' => $publication['trackName'],
            ], $publications),
        ]);
    }

    /**
     * @param  array{type: string, sdp: string}  $sessionDescription
     * @return array<string, mixed>
     */
    public function renegotiate(string $sessionId, array $sessionDescription): array
    {
        return $this->request('put', '/sessions/'.rawurlencode($sessionId).'/renegotiate', [
            'sessionDescription' => $sessionDescription,
        ]);
    }

    /**
     * Force-close a track when its browser leaves or loses its connection.
     *
     * @return array<string, mixed>
     */
    public function closeTrack(string $sessionId, string $mid): array
    {
        return $this->request('put', '/sessions/'.rawurlencode($sessionId).'/tracks/close', [
            'tracks' => [['mid' => $mid]],
            'force' => true,
        ]);
    }

    /**
     * @param  array<string, mixed>|null  $body
     * @return array<string, mixed>
     */
    private function request(string $method, string $path, ?array $body = null): array
    {
        if (! self::configured()) {
            throw new RuntimeException('Cloudflare Realtime SFU is not configured. Add the SFU App ID and App Secret in Audio Rooms settings.');
        }

        $config = (array) config('creators-audio-rooms.sfu.cloudflare', []);
        $base = rtrim((string) ($config['api_url'] ?? 'https://rtc.live.cloudflare.com/v1'), '/');
        $url = $base.'/apps/'.rawurlencode((string) $config['app_id']).$path;

        try {
            $request = Http::timeout(max(3, (int) ($config['timeout_seconds'] ?? 10)))
                ->withToken((string) $config['app_secret'])
                ->acceptJson();
            // Laravel's post($url) supplies an empty array by default, which is sent as `[]`.
            // Cloudflare's /sessions/new endpoint requires an actually empty request body.
            $response = $body === null
                ? $request->send(strtoupper($method), $url)
                : $request->{$method}($url, $body);
        } catch (Throwable $e) {
            Log::warning('creators-audio-rooms: Cloudflare SFU request unavailable', [
                'operation' => strtoupper($method).' '.$path,
                'error' => $e->getMessage(),
            ]);
            throw new SfuUnavailable($e);
        }

        $data = (array) $response->json();
        if (! $response->successful() || isset($data['errorCode'])) {
            $code = (string) ($data['errorCode'] ?? 'http_'.$response->status());
            $context = [
                'operation' => strtoupper($method).' '.$path,
                'code' => $code,
                'status' => $response->status(),
            ];
            if (is_string($data['errorDescription'] ?? null)) {
                $context['description'] = substr(trim(preg_replace('/[\x00-\x1F\x7F]/u', ' ', $data['errorDescription']) ?? ''), 0, 400);
            }
            if ($response->header('cf-ray')) {
                $context['cf_ray'] = $response->header('cf-ray');
            }
            if ($response->status() === 410 || ($response->status() === 404 && $code === 'session_error')) {
                // The browser's link behind this session closed or dropped, or the session expired; the
                // browser starts a new session.
                Log::info('creators-audio-rooms: Cloudflare SFU session is gone', $context);
                throw new SfuSessionGone;
            }
            Log::warning('creators-audio-rooms: Cloudflare SFU request failed', $context);
            // 425: the session's link is still connecting. Like a busy moment, the browser asks again.
            if ($response->serverError() || $response->status() === 425) {
                throw new SfuUnavailable;
            }
            // Participants see this, so it does not name the vendor.
            throw new RuntimeException('The audio connection could not be completed ('.$code.').');
        }

        return $data;
    }
}
