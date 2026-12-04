<?php

namespace daacreators\CreatorsAudioRooms\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * Cloudflare Realtime no longer has this session: the browser's link behind it closed or dropped
 * (HTTP 410). Routine, so the browser starts a new session; the SFU client has already noted it.
 */
class SfuSessionGone extends RuntimeException
{
    public function __construct()
    {
        parent::__construct(__('creators-audio-rooms::messages.errors.sfu_session_gone'));
    }

    /** Expected when a link drops: keep it out of the app's error log. */
    public function report(): bool
    {
        return true;
    }

    public function render(): JsonResponse
    {
        return response()->json([
            'error' => 'sfu_session_gone',
            'message' => $this->getMessage(),
        ], 409);
    }
}
