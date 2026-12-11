<?php

namespace daacreators\CreatorsAudioRooms\Contracts;

use daacreators\CreatorsAudioRooms\Models\Room;

/**
 * Optional, on the same class as your Authorizer: a time limit per room instead of one for all
 * (lifecycle.max_room_minutes), e.g. shorter rooms for some hosts. Asked once, when the room starts.
 */
interface LimitsRoomTime
{
    /**
     * Minutes the room may run before it ends by itself; 0 means no limit.
     *
     * $default is lifecycle.max_room_minutes (0 when there is none).
     */
    public function timeLimitMinutes(Room $room, int $default): int;
}
