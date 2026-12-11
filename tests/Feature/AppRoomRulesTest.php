<?php

namespace daacreators\CreatorsAudioRooms\Tests\Feature;

use daacreators\CreatorsAudioRooms\Contracts\LimitsRoomTime;
use daacreators\CreatorsAudioRooms\Enums\RoomAction;
use daacreators\CreatorsAudioRooms\Integration\DefaultAuthorizer;
use daacreators\CreatorsAudioRooms\Models\Room;
use daacreators\CreatorsAudioRooms\Support\ParticipantIdentity;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Gate;

/** Rules the host app sets per room: extending, the time limit, and whether monitors are shown. */
class AppRoomRulesTest extends ApiTestCase
{
    public function test_the_app_can_refuse_extending_a_room(): void
    {
        config(['creators-audio-rooms.lifecycle.max_room_minutes' => 30]);
        Gate::define('audio-rooms.extend', fn ($user, ParticipantIdentity $participant) => false);
        $host = $this->staff();
        $roomId = $this->createLiveRoom($host);

        $this->sync($host, $roomId)->assertJsonPath('state.can.extend', false);
        $this->api($host, 'POST', "/rooms/{$roomId}/extend")->assertStatus(409)->assertJson(['error' => 'cannot_extend']);
    }

    public function test_the_app_can_set_each_rooms_time_limit(): void
    {
        config([
            'creators-audio-rooms.lifecycle.max_room_minutes' => 120,
            'creators-audio-rooms.integration.authorizer' => ShortRoomsAuthorizer::class,
        ]);
        Carbon::setTestNow('2026-12-11 10:00:00');
        $roomId = $this->createLiveRoom($this->staff());

        $room = Room::find($roomId);
        $this->assertSame(45, (int) $room->time_limit_minutes);
        $this->assertSame('2026-12-11 10:45:00', $room->ends_at->format('Y-m-d H:i:s'));

        Carbon::setTestNow();
    }

    public function test_monitors_can_be_hidden_from_the_room_with_the_sfu_transport(): void
    {
        config([
            'creators-audio-rooms.transport_mode' => 'sfu',
            'creators-audio-rooms.sfu.cloudflare.app_id' => 'app',
            'creators-audio-rooms.sfu.cloudflare.app_secret' => 'secret',
            'creators-audio-rooms.monitoring.visible' => false,
        ]);
        Gate::define('audio-rooms.monitor', fn ($user, ParticipantIdentity $participant) => $participant->displayName === 'Staff admin@org-a.test');
        $host = $this->staff();
        $roomId = $this->createLiveRoom($host);
        $listener = $this->member();
        $this->join($listener, $roomId);
        $admin = $this->staff('admin@org-a.test');
        $this->joinMonitor($admin, $roomId);

        foreach ([$host, $listener] as $who) {
            $this->sync($who, $roomId)
                ->assertJsonPath('state.monitors', [])
                ->assertJsonPath('state.counts.monitors', 0)
                ->assertJsonPath('state.counts.people', 2);
        }
        $this->sync($admin, $roomId)
            ->assertJsonPath('state.me.role', 'monitor')
            ->assertJsonPath('state.counts.monitors', 1);
    }

    public function test_monitors_stay_shown_in_peer_to_peer_rooms(): void
    {
        config([
            'creators-audio-rooms.transport_mode' => 'webrtc',
            'creators-audio-rooms.monitoring.visible' => false,
        ]);
        Gate::define('audio-rooms.monitor', fn ($user, ParticipantIdentity $participant) => $participant->type === 'staff');
        $roomId = $this->createLiveRoom($this->staff());
        $listener = $this->member();
        $this->join($listener, $roomId);
        $this->joinMonitor($this->staff('admin@org-a.test'), $roomId);

        $this->sync($listener, $roomId)->assertJsonPath('state.counts.monitors', 1);
    }

    private function joinMonitor($who, string $roomId): void
    {
        $response = $this->api($who, 'POST', "/rooms/{$roomId}/join", ['as' => 'monitor'])->assertOk();
        $this->sessions[$this->keyOf($who)] = $response->json('session');
    }
}

class ShortRoomsAuthorizer extends DefaultAuthorizer implements LimitsRoomTime
{
    public function timeLimitMinutes(Room $room, int $default): int
    {
        return min($default, 45);
    }
}
