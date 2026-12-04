/*!
 * creators-audio-rooms · MIT
 * Live audio rooms: peer-to-peer WebRTC audio, signaling over plain HTTP to the host app.
 * No dependencies and no build step. Mounts on every [data-audio-room] and [data-audio-rooms-create].
 */
(function () {
    'use strict';

    // ─── Small helpers ──────────────────────────────────────────────────────

    const svg = (body, fill) => '<svg viewBox="0 0 24 24" fill="' + (fill || 'none') + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
    const ICONS = {
        pip: svg('<rect x="2.5" y="4.5" width="19" height="15" rx="2"/><rect x="12" y="11.5" width="7" height="5.5" rx="1"/>'),
        mic: svg('<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>'),
        micOff: svg('<path d="M3 3l18 18"/><path d="M9 9v2a3 3 0 0 0 5.1 2.1M15 10.5V5.5a3 3 0 0 0-5.7-1.3"/><path d="M5.5 11a6.5 6.5 0 0 0 10.4 5.2M18.5 11c0 .8-.1 1.5-.4 2.2M12 17.5V21M8.5 21h7"/>'),
        hand: svg('<path d="M8 12.5V6a1.5 1.5 0 0 1 3 0v5.5"/><path d="M11 11V4.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 11.5V6a1.5 1.5 0 0 1 3 0v6"/><path d="M17 12V9.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-1.2a6 6 0 0 1-4.5-2l-3.6-4a1.6 1.6 0 0 1 2.4-2.1L8 15.6V12.5"/>'),
        headphones: svg('<path d="M3.5 15.5V12a8.5 8.5 0 0 1 17 0v3.5"/><rect x="2.5" y="14" width="5" height="7" rx="2"/><rect x="16.5" y="14" width="5" height="7" rx="2"/>'),
        crown: svg('<path d="M3 8l4.5 4.5L12 5l4.5 7.5L21 8l-1.8 10.5H4.8z"/><path d="M5 21.5h14"/>'),
        star: svg('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>'),
        users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20.5a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.6a6.5 6.5 0 0 1 3.5 5.9"/>'),
        clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>'),
        // A microphone broadcasting: "you are invited to the mic".
        invite: svg('<rect x="10" y="3.5" width="4" height="9" rx="2"/><path d="M8.5 10.5a3.5 3.5 0 0 0 7 0M12 14v4.5M9.8 18.5h4.4"/><path class="car-wave car-wave--1" d="M6.6 7a6.5 6.5 0 0 0 0 7.5M17.4 7a6.5 6.5 0 0 1 0 7.5"/><path class="car-wave car-wave--2" d="M3.9 4.5a10.5 10.5 0 0 0 0 12.5M20.1 4.5a10.5 10.5 0 0 1 0 12.5"/>'),
        lock: svg('<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
        sparkle: svg('<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>'),
        check: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>'),
        info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>'),
        alert: svg('<path d="M10.3 4.1L2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 4.1a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4M12 17h.01"/>'),
        end: svg('<rect x="4.5" y="4.5" width="15" height="15" rx="3"/>'),
        leave: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
        play: svg('<path d="M8 5v14l11-7z"/>', 'currentColor'),
        eye: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    };
    /** Animated "talking" bars shown on someone's face while they speak. */
    const SPEAKING_BARS = '<span class="car-icon-badge car-icon-badge--speaking" aria-hidden="true"><i></i><i></i><i></i></span>';

    const ROLE_SPEAKS = { host: true, co_host: true, speaker: true, listener: false, monitor: false };

    function esc(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    /** Only http(s) and same-site links are rendered; anything else (javascript:, data:) is dropped. */
    function safeUrl(url) {
        const value = String(url || '').trim();
        return /^(https?:\/\/|\/(?!\/))/i.test(value) ? value : null;
    }

    function cssEsc(value) {
        return window.CSS && CSS.escape ? CSS.escape(value) : String(value).replace(/["\\]/g, '\\$&');
    }

    let instances = 0;
    /** A reload within this time goes back into the room the tab was in. */
    const RESUME_WINDOW_MS = 10 * 60 * 1000;
    /** SFU links: how long a "disconnected" link may stay so before it is rebuilt (network switches recover within this). */
    const SFU_DISCONNECT_GRACE_MS = 3000;
    /** SFU links: pause before each rebuild, doubling while links keep dropping, up to the cap. */
    const SFU_REBUILD_BASE_MS = 250;
    const SFU_REBUILD_MAX_MS = 8000;
    // How long before a room's time limit its hosts are warned and shown the Extend button.
    const DEADLINE_WARNING_MS = 5 * 60000;
    // Why a page rejoins by itself, by the answer that set it off (sent with the join; see joinBody).
    const REJOIN_REASONS = { not_a_member: 'timeout', session_expired: 'expired' };
    // A receiving connection keeps a line for every speaker it ever carried; past this many ended ones it starts clean.
    const SFU_RECEIVER_MAX_RETIRED = 16;
    // …and after this many check-ins in a row that could not add a speaker to such a connection, it starts clean as well.
    const SFU_ADD_MISSES_BEFORE_REBUILD = 3;
    // Candidates go to Cloudflare inside the description: the longest wait for them, and the pause for stragglers
    // once the kind that takes longest has arrived.
    const ICE_GATHERING_MAX_MS = 4000;
    const ICE_SETTLE_MS = 250;

    /** Stable soft colour for people without a photo (six hues). */
    function hue(key) {
        let n = 0;
        const text = String(key || '');
        for (let i = 0; i < text.length; i++) n += text.charCodeAt(i);
        return n % 6;
    }

    function avatarHtml(person, size, inner) {
        const img = safeUrl(person.avatar_url);
        return '<span class="car-avatar car-hue-' + hue(person.key || person.name) + (size ? ' car-avatar--' + size : '') + '">' +
            (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : esc(initials(person.name))) + (inner || '') + '</span>';
    }

    function fill(text, replace) {
        let out = String(text || '');
        Object.keys(replace || {}).forEach((k) => { out = out.split(':' + k).join(replace[k]); });
        return out;
    }

    /** "Live for 12 min" / "Live for 1 h 5 min" / "Started just now". */
    function liveFor(startedAt, t) {
        const started = Date.parse(startedAt || '');
        if (!started) return '';
        const minutes = Math.max(0, Math.floor((Date.now() - started) / 60000));
        if (minutes < 1) return t.started_just_now || '';
        const duration = minutes < 60
            ? fill(t.duration_minutes, { count: minutes })
            : fill(t.duration_hours, { hours: Math.floor(minutes / 60), minutes: minutes % 60 });
        return fill(t.live_for, { duration });
    }

    /** "Ends in 12 min" from the room's deadline. */
    function endsIn(endsAt, t) {
        const ends = Date.parse(endsAt || '');
        if (!ends) return '';
        const left = ends - Date.now();
        if (left <= 0) return t.ends_soon || '';
        let time;
        if (left >= 3600000) time = Math.floor(left / 3600000) + 'h ' + Math.floor((left % 3600000) / 60000) + 'm';
        else if (left >= 60000) time = Math.ceil(left / 60000) + ' min';
        else time = Math.ceil(left / 1000) + 's';
        return fill(t.ends_in || 'Ends in :time', { time });
    }

    function initials(name) {
        const parts = String(name || '?').trim().split(/\s+/).slice(0, 2);
        return parts.map((p) => p.charAt(0).toUpperCase()).join('') || '?';
    }

    /** connectionState, falling back to iceConnectionState for browsers without it. */
    function linkState(pc) {
        if (pc.connectionState) return pc.connectionState;
        const ice = pc.iceConnectionState;
        return ice === 'completed' ? 'connected' : ice === 'checking' ? 'connecting' : ice;
    }

    /** host / srflx / relay / prflx, from the candidate object or its SDP line. */
    function candidateType(candidate) {
        if (candidate.type) return candidate.type;
        const m = String(candidate.candidate || '').match(/ typ (\w+)/);
        return m ? m[1] : '?';
    }

    function kb(bytes) {
        return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.round(bytes / 1024) + ' KB';
    }

    function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    class ApiError extends Error {
        constructor(status, body) {
            super((body && body.message) || 'Request failed');
            this.status = status;
            this.code = (body && body.error) || 'error';
            this.body = body || {};
        }
    }

    // ─── API client ─────────────────────────────────────────────────────────

    class Api {
        constructor(base, csrf) {
            this.base = base.replace(/\/$/, '');
            this.csrf = csrf;
            this.session = null;
        }

        async request(method, path, body, options) {
            const headers = { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
            if (this.csrf) headers['X-CSRF-TOKEN'] = this.csrf;
            if (this.session) headers['X-Audio-Room-Session'] = this.session;
            if (body !== undefined) headers['Content-Type'] = 'application/json';

            const send = async () => {
                const response = await fetch(this.base + path, {
                    method,
                    headers,
                    body: body === undefined ? undefined : JSON.stringify(body),
                    credentials: 'same-origin',
                    keepalive: Boolean(options && options.keepalive),
                    signal: options && options.signal,
                });
                let data = null;
                try { data = await response.json(); } catch (e) { data = null; }
                if (!response.ok) throw new ApiError(response.status, data);
                return data;
            };

            try {
                return await send();
            } catch (e) {
                // A server that is briefly busy (5xx) or a dropped request gets one quiet retry, but only for
                // requests that are safe to repeat; check-ins have their own rhythm and offers must not double.
                const transient = !(e instanceof ApiError) ? e && e.name !== 'AbortError' : e.status >= 500;
                if (!transient || options?.retry === false || !Api.repeatable(method, path)) throw e;
                await new Promise((resolve) => setTimeout(resolve, 1200));
                return send();
            }
        }

        static repeatable(method, path) {
            const clean = path.split('?')[0];
            if (clean === '/sync' || clean === '/signal' || clean === '/leave') return false;
            return method === 'GET' || ['/join', '/start', '/end', '/extend', '/hand', '/mute', '/invitation', '/moderate', '/session'].includes(clean);
        }
    }

    // ─── One room ───────────────────────────────────────────────────────────

    class AudioRoom {
        constructor(el, config) {
            this.el = el;
            this.config = config;
            this.t = config.labels || {};
            this.api = new Api(config.api, config.csrf);

            this.state = null;        // last room state from the server
            this.pendingMute = null;  // mute choice on its way to the server (shown and applied already)
            this.joined = false;
            this.status = 'idle';     // idle | joining | connected | reconnecting | offline | replaced | removed | ended
            this.notice = null;       // { kind, text, action, sticky }
            this.noticeTimer = null;  // hides passing messages after a few seconds
            this.cursor = 0;
            this.version = -1;
            this.iceServers = [];
            this.intervals = { active: 1200, idle: 2500, hidden: 5000, linking: 300, sfu: 2500 };
            this.lastActivity = 0;
            this.syncTimer = null;
            this.syncing = false;
            this.failures = 0;

            this.peers = new Map();   // key -> { pc, signature, audio, stream, analyser, pending: [], failed, polite }
            this.sfuAudios = new Map();
            this.sfuPublisher = null;
            this.sfuPublisherStarting = null;
            this.sfuPublisherRetryAt = 0;
            this.sfuPublisherRetryDelay = 1500;
            this.sfuReceiver = null;
            this.sfuReceiverSignature = '';
            this.sfuReceiverStarting = null;
            this.sfuSpareSession = null; // an empty receiving session the server kept after reaching no speaker
            this.stateRequestedAt = 0;   // when the request that returned the current state was sent
            this.transportMode = 'webrtc';
            this.outbox = new Map();  // key -> last signal sent to that person (keeps them in order)
            this.localStream = null;
            this.micStarting = false;
            this.audioContext = null;
            this.speaking = new Set();
            this.levelTimer = null;
            this.openMenu = null;
            this.menuJustOpened = false;
            this.audioBlocked = false;
            this.dialog = null;       // { title, confirm, danger, resolve }
            this.pendingFocus = null; // selector to focus after the next render
            this.knownRequests = null;
            this.requestAlertAt = 0;
            this.maxBitrate = 0;
            this.earlyCandidates = new Map(); // key -> { conn, list } received before the offer
            this.uid = 'car' + (++instances);
            this.iceTransportPolicy = 'all';
            this.linkAttempts = new Map();  // key -> fresh connections tried since the last success
            this.unreachable = new Set();   // keys given up on until Retry
            this.syncCount = 0;
            this.connection = null;    // this page's connection id, from its last join
            this.lastSyncMs = 0;       // how long the last check-in took
            this.rejoins = [];         // { code, at } of each quiet rejoin, for the diagnostics panel
            // Diagnostics are hidden by default; ?debug=1 enables them for this room.
            this.debugRequested = /[?&]debug=1(&|$)/.test(window.location.search);
            this.diagnostics = config.diagnostics !== false || this.debugRequested;
            this.showDiag = this.diagnostics && this.debugRequested;
            this.diagTimer = null;

            this.el.classList.add('car-root');
            this.applyBranding();
            this.el.addEventListener('click', (e) => this.onClick(e));
            this.el.addEventListener('keydown', (e) => this.onKeydown(e));
            document.addEventListener('click', (e) => {
                // Ignore clicks on elements a re-render just replaced (e.g. the menu button itself).
                if (!e.target.isConnected) return;
                if (this.openMenu && !this.el.contains(e.target)) { this.openMenu = null; this.render(); }
            });

            this.bindLifecycle();
            this.pip = null;
            // While in the room, links to the site's other pages open in a new tab, so the room keeps playing.
            if (this.config.links_in_new_tab !== false) document.addEventListener('click', (e) => this.keepRoomOnLinkClick(e));
            this.channel = 'BroadcastChannel' in window ? new BroadcastChannel('creators-audio-rooms') : null;
            if (this.channel) {
                this.channel.onmessage = (e) => this.onChannelMessage(e.data);
                setInterval(() => this.announcePresence(), 3000);
                window.addEventListener('pagehide', () => { if (this.presenceRoom) this.channel.postMessage({ type: 'left', room: this.presenceRoom, reason: 'closed' }); });
            }
            this.clock = setInterval(() => {
                this.el.querySelectorAll('[data-live-for]').forEach((node) => { node.textContent = liveFor(node.getAttribute('data-live-for'), this.t); });
            }, 30000);
            this.deadlineClock = setInterval(() => this.tickDeadline(), 1000);
            this.load();
        }

        // ─── Text ──────────────────────────────────────────────────────────

        tr(key, replace) {
            let text = this.t[key] || key;
            Object.keys(replace || {}).forEach((k) => { text = text.split(':' + k).join(replace[k]); });
            return text;
        }

        /**
         * What a failed action says. Server faults and dropped requests get one calm line; the
         * server's own wording ("Server Error", stack hints) never reaches the participant.
         */
        errorText(e) {
            if (!(e instanceof ApiError) || e.status >= 500 || !e.body || !e.body.error) return this.tr('error_server');
            return e.message || this.tr('error_generic');
        }

        /** Time left before the room's limit, refreshed every second; also raises the two warnings. */
        tickDeadline() {
            const room = this.state && this.state.room;
            if (!room || room.status !== 'live' || !room.ends_at) return;
            this.el.querySelectorAll('[data-ends-at]').forEach((node) => { node.textContent = endsIn(node.getAttribute('data-ends-at'), this.t); });
            if (!this.joined) return;
            if (this.deadlineWarnedFor !== room.ends_at) {
                this.deadlineWarnedFor = room.ends_at;
                this.deadlineWarned = {};
            }
            const left = Date.parse(room.ends_at) - Date.now();
            const can = this.state.can || {};
            // For the last minutes the Extend button also sits beside the time left (see closingSoon), where no
            // later message can cover it.
            const closing = this.closingSoon();
            if (closing !== this.deadlineClosing) {
                this.deadlineClosing = closing;
                this.render();
            }
            if (can.moderate && left <= DEADLINE_WARNING_MS && left > 60000 && !this.deadlineWarned.host) {
                this.deadlineWarned.host = true;
                this.notice = { kind: 'warn', text: this.tr(can.extend ? 'time_limit_soon_host' : 'time_limit_soon_host_final', { minutes: Math.max(1, Math.ceil(left / 60000)) }), action: can.extend ? 'extend' : null, sticky: true };
                this.render();
            }
            if (left <= 60000 && left > 0 && !this.deadlineWarned.minute) {
                this.deadlineWarned.minute = true;
                this.notice = { kind: 'warn', text: this.tr('time_limit_soon'), action: can.extend ? 'extend' : null, sticky: true };
                this.render();
            }
        }

        /** The room is in its last minutes before the time limit. */
        closingSoon() {
            const room = this.state && this.state.room;
            if (!room || room.status !== 'live' || !room.ends_at) return false;
            const left = Date.parse(room.ends_at) - Date.now();
            return left > 0 && left <= DEADLINE_WARNING_MS;
        }

        applyBranding() {
            const b = this.config.branding || {};
            if (b.accent) this.el.style.setProperty('--car-accent', b.accent);
            if (b.accent_contrast) this.el.style.setProperty('--car-accent-contrast', b.accent_contrast);
            if (b.radius) this.el.style.setProperty('--car-radius', b.radius);
            if (b.theme && !this.el.hasAttribute('data-theme')) this.el.setAttribute('data-theme', b.theme);
            // Set through the CSSOM rather than a style attribute, so strict Content-Security-Policies allow it.
            if (this.el.getAttribute('data-height')) this.el.style.minHeight = this.el.getAttribute('data-height');
        }

        // ─── Loading & joining ─────────────────────────────────────────────

        async load() {
            if (!window.RTCPeerConnection) {
                this.notice = { kind: 'error', text: this.tr('webrtc_missing') };
            }
            try {
                this.setState(await this.api.request('GET', ''));
            } catch (e) {
                if (e instanceof ApiError && (e.status === 401 || e.status === 419)) { this.handleError(e); return; }
                this.notice = { kind: 'error', text: this.errorText(e) };
            }
            this.render();
            if (this.takeEnterFlag()) return;
            if (await this.takeContinueFlag()) return;
            if (this.resumeAfterReload()) return;
            // Rooms that have not started yet are re-checked so listeners can join once live.
            this.scheduleLobbyRefresh();
        }

        // ─── Staying in the room across a reload ──────────────────────────
        //
        // Closing or reloading the page leaves the room (pagehide), so the server
        // never keeps a ghost listener. This tab remembers it was inside, and a
        // reload of the same tab goes straight back in the same way (listener or
        // monitor; always muted, as every re-join is). Only this tab: a new tab or
        // window still asks. Forgotten when the person really leaves: the Leave
        // button, removed, banned, the room ending, another tab taking over, or
        // signing out.

        presenceKey() {
            return 'car:in-room:' + this.config.room;
        }

        rememberInRoom() {
            try { window.sessionStorage.setItem(this.presenceKey(), JSON.stringify({ monitor: Boolean(this.asMonitor), at: Date.now() })); } catch (e) { /* storage off */ }
        }

        forgetInRoom() {
            try { window.sessionStorage.removeItem(this.presenceKey()); } catch (e) { /* storage off */ }
        }

        resumeAfterReload() {
            let saved = null;
            try { saved = JSON.parse(window.sessionStorage.getItem(this.presenceKey()) || 'null'); } catch (e) { saved = null; }
            if (!saved) return false;
            // A tab restored much later (browser reopened) starts fresh.
            if (!saved.at || Date.now() - saved.at > RESUME_WINDOW_MS) { this.forgetInRoom(); return false; }

            const room = this.state && this.state.room;
            const me = this.state && this.state.me;
            if (!room || room.status === 'ended' || !window.RTCPeerConnection) { this.forgetInRoom(); return false; }
            if (me && me.state === 'removed') { this.forgetInRoom(); return false; }
            // Listeners wait for the room to be live again; hosts may go in before.
            const host = me && ['host', 'co_host'].includes(me.role);
            if (room.status !== 'live' && !host) return false;

            this.join(Boolean(saved.monitor), 'reload');
            return true;
        }

        /**
         * "Back to room" from the bar on another page opens the room with ?continue=…: carry on here, the way
         * the other tab was in (it is replaced, as when any newer tab takes over). Only when a tab of this
         * browser confirms it is in this room right now, so a shared link cannot put anyone in a room.
         */
        async takeContinueFlag() {
            let params;
            try { params = new URLSearchParams(window.location.search); } catch (e) { return false; }
            const flag = params.get('continue');
            if (!flag) return false;
            params.delete('continue');
            const query = params.toString();
            try { window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : '') + window.location.hash); } catch (e) { /* keep the URL */ }
            const room = this.state && this.state.room;
            if (!this.channel || !room || room.status === 'ended' || !window.RTCPeerConnection) return false;
            const confirmed = await new Promise((resolve) => {
                const listen = new BroadcastChannel('creators-audio-rooms');
                const done = (value) => { clearTimeout(timer); listen.close(); resolve(value); };
                const timer = setTimeout(() => done(null), 1500);
                listen.onmessage = (e) => { if (e.data && e.data.type === 'room' && e.data.room === room.id) done(e.data); };
                listen.postMessage({ type: 'ping' });
            });
            if (!confirmed) return false;
            this.join(Boolean(confirmed.monitor), 'continue');
            return true;
        }

        /** The host just started this room: go straight in instead of showing "Enter as host". */
        takeEnterFlag() {
            let params;
            try { params = new URLSearchParams(window.location.search); } catch (e) { return false; }
            if (params.get('enter') !== '1') return false;
            params.delete('enter');
            const query = params.toString();
            try { window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : '') + window.location.hash); } catch (e) { /* keep the URL */ }
            const me = this.state && this.state.me;
            if (!me || !['host', 'co_host'].includes(me.role) || this.state.room.status === 'ended' || !window.RTCPeerConnection) return false;
            this.join(false, 'start');
            return true;
        }

        scheduleLobbyRefresh() {
            clearTimeout(this.lobbyTimer);
            if (this.joined || !this.state || this.state.room.status === 'ended') return;
            this.lobbyTimer = setTimeout(async () => {
                if (this.joined) return;
                try { this.setState(await this.api.request('GET', '')); this.render(); } catch (e) { /* keep showing the previous state */ }
                this.scheduleLobbyRefresh();
            }, document.hidden ? 15000 : 6000);
        }

        /** reason: what brought this page in (see joinBody). */
        async join(asMonitor, reason) {
            if (this.status === 'joining') return;
            this.status = 'joining';
            this.notice = null;
            this.render();
            this.unlockAudio();

            try {
                this.asMonitor = Boolean(asMonitor);
                const data = await this.api.request('POST', '/join', this.joinBody(reason || 'click'));
                this.onJoined(data);
            } catch (e) {
                this.status = 'idle';
                this.handleError(e);
            }
        }

        /**
         * Re-joins (after a lapsed session) use the same way the person first joined. Every join also says what
         * brought the page in, so the host app's logs can tell a first join from a reload or a page the server
         * had given up on: click, start (the host just started the room), reload, continue (carried over from
         * another tab), take_back (the tab that replaced this one closed), timeout (the server no longer counted
         * this page as present) or expired (the room session lapsed). hidden: the page was in the background.
         */
        joinBody(reason) {
            const body = this.asMonitor ? { as: 'monitor' } : {};
            body.reason = reason || 'click';
            body.hidden = Boolean(document.hidden);
            return body;
        }

        onJoined(data) {
            // Another tab of this browser in the same room steps aside now (the server would tell it on its next check).
            if (this.channel) this.channel.postMessage({ type: 'taken-over', room: this.config.room });
            // A rejoin that kept this connection (the server reuses it for a page that sends its old token) keeps
            // its audio links and its place in the message stream; only a new connection starts over.
            const resumed = this.joined && Boolean(this.connection) && data.connection === this.connection;
            this.connection = data.connection || null;
            this.api.session = data.session;
            if (!resumed) this.cursor = data.cursor || 0;
            this.iceServers = data.ice_servers || [];
            this.transportMode = ['webrtc', 'turn', 'sfu'].includes(data.transport_mode) ? data.transport_mode : 'webrtc';
            this.pendingMute = null;
            this.muteRetries = 0;
            this.maxBitrate = (data.audio && data.audio.max_bitrate) || 0;
            this.iceTransportPolicy = data.ice_transport_policy === 'relay' ? 'relay' : 'all';
            this.linkAttempts.clear();
            this.unreachable.clear();
            this.intervals = Object.assign(this.intervals, data.intervals || {});
            this.joined = true;
            this.status = 'connected';
            this.failures = 0;
            this.rememberInRoom();
            if (!resumed) this.closeAllPeers();
            this.setState(data.state);
            this.touchActivity();
            this.render();
            this.reconcilePeers();
            this.startLevelMeter();
            this.setMediaSession();
            this.scheduleSync(0);
            this.announce(this.tr('state_connected'));
            this.keepAwake();
            this.prepareMic();
        }

        /**
         * Keep the screen on while in the room: a phone that goes to sleep stops checking in and is dropped.
         * The browser lets go of it whenever the page is hidden, so it is asked for again on coming back.
         */
        async keepAwake() {
            if (this.config.keep_screen_awake === false || !this.joined || document.hidden || this.wakeLock || this.wakeLockAsking) return;
            if (!navigator.wakeLock || !navigator.wakeLock.request) return;
            this.wakeLockAsking = true;
            try {
                const lock = await navigator.wakeLock.request('screen');
                if (!this.joined) { lock.release().catch(() => {}); return; }
                this.wakeLock = lock;
                lock.addEventListener('release', () => { if (this.wakeLock === lock) this.wakeLock = null; });
            } catch (e) {
                // Battery saver or a browser rule: the room works the same, the screen just follows the device's setting.
            } finally {
                this.wakeLockAsking = false;
            }
        }

        letSleep() {
            const lock = this.wakeLock;
            this.wakeLock = null;
            if (lock) lock.release().catch(() => {});
        }

        async leave(silent) {
            const wasJoined = this.joined;
            this.forgetInRoom();
            this.stopSync();
            this.letSleep();
            this.joined = false;
            this.status = 'idle';
            this.closeAllPeers();
            this.stopMic();
            this.speaking.clear();
            if (wasJoined) {
                try { await this.api.request('POST', '/leave', {}, { keepalive: true }); } catch (e) { /* leaving anyway */ }
            }
            this.api.session = null;
            if (!silent) {
                try { this.setState(await this.api.request('GET', '')); } catch (e) { /* ignore */ }
                this.render();
                this.scheduleLobbyRefresh();
            }
        }

        // ─── Sync loop (heartbeat + signaling + state) ─────────────────────

        scheduleSync(delay) {
            clearTimeout(this.syncTimer);
            if (!this.joined) return;
            this.syncTimer = setTimeout(() => this.sync(), delay == null ? this.nextInterval() : delay);
        }

        stopSync() {
            clearTimeout(this.syncTimer);
            this.syncTimer = null;
        }

        nextInterval() {
            // A hidden tab checks in slowly, unless the mini player or a bar on another tab is showing the room
            // (so they see changes, and the room ending, within a couple of seconds).
            if (document.hidden && !this.pip && !this.watchedRecently()) return this.intervals.hidden;
            // Shown only in a bar on another tab: the relaxed pace is enough (the room ending shows within seconds).
            if (document.hidden && !this.pip) return this.intervals.idle;
            // Through the SFU no offers or candidates travel over check-ins (publishing and subscribing talk to
            // Cloudflare directly), so there is nothing to hurry for: one flat pace keeps the room state fresh
            // without the quick peer-to-peer rhythm, which would cost every listener a request every few
            // hundred milliseconds for nothing.
            if (this.transportMode === 'sfu') return this.intervals.sfu || this.intervals.idle;
            const recent = Date.now() - this.lastActivity < 10000;
            const peers = Array.from(this.peers.values());
            // Setting up a link exchanges several messages through the server. Check in quickly while a link is
            // coming up, and while someone is expected to offer one (a new listener waits for each speaker's
            // offer), so each message waits a fraction of a second instead of a full interval.
            const linking = peers.some((p) => !p.failed && linkState(p.pc) !== 'connected' && Date.now() - p.createdAt < 20000);
            const awaiting = recent && Array.from(this.wantedLinks().entries()).some(([key, want]) => !want.iStart && !this.peers.has(key) && !this.unreachable.has(key));
            // Only while the server answers promptly: against a slow or failing one the quick pace would pile up
            // requests and make it slower still.
            const prompt = this.failures === 0 && this.lastSyncMs < 1000;
            if ((linking || awaiting) && prompt && !document.hidden) return this.intervals.linking;
            const negotiating = peers.some((p) => linkState(p.pc) !== 'connected');
            // Speakers keep the active pace: they are the ones who offer links to people who join.
            const iSpeak = Boolean(this.state && this.state.me && ROLE_SPEAKS[this.state.me.role]);
            return recent || negotiating || iSpeak ? this.intervals.active : this.intervals.idle;
        }

        touchActivity() {
            this.lastActivity = Date.now();
        }

        async sync() {
            if (!this.joined || this.syncing) return;
            if (!navigator.onLine) {
                this.setStatus('offline');
                this.scheduleSync(3000);
                return;
            }
            this.syncing = true;
            // A check-in that hangs must not hold up the next ones: it is given up after a while and counted as a
            // failure, so even a struggling server hears from this page every few seconds (presence depends on it).
            const abort = new AbortController();
            const guard = setTimeout(() => abort.abort(), 15000);
            const started = Date.now();
            try {
                const data = await this.api.request('GET', '/sync?since=' + this.cursor + '&v=' + this.version + (document.hidden ? '&hidden=1' : ''), undefined, { signal: abort.signal });
                this.lastSyncMs = Date.now() - started;
                this.lastSyncOkAt = Date.now();
                this.failures = 0;
                if (this.status !== 'connected') this.setStatus('connected');
                if (data.renew_session) this.renewSession();
                if (data.state) {
                    this.touchActivity();
                    this.setState(data.state, started);
                    this.render();
                    this.reconcilePeers();
                }
                await this.consume(data);
                // Links closed by the other side (or lost offers) are rebuilt here.
                if (++this.syncCount % 5 === 0) this.reconcilePeers();
            } catch (e) {
                await this.onSyncError(e);
            } finally {
                clearTimeout(guard);
                this.syncing = false;
                this.scheduleSync();
            }
        }

        /**
         * Messages from a check-in or from a signal reply. Each is handled once: the cursor moves before any
         * message is handled, so a reply and a check-in arriving together cannot repeat an offer.
         */
        async consume(data) {
            if (!data || typeof data.cursor !== 'number') return;
            const fresh = (data.messages || []).filter((m) => !(m.seq > 0) || m.seq > this.cursor);
            this.cursor = Math.max(this.cursor, data.cursor);
            for (const message of fresh) {
                this.touchActivity();
                await this.onSignal(message);
            }
        }

        /** Renew the room session token; this request also confirms the person is still signed in. */
        async renewSession() {
            if (this.renewing) return;
            this.renewing = true;
            try {
                const data = await this.api.request('GET', '/session');
                if (data && data.session) this.api.session = data.session;
            } catch (e) {
                if (e instanceof ApiError) this.handleError(e);
            } finally {
                this.renewing = false;
            }
        }

        async onSyncError(e) {
            // A server that is briefly busy or restarting (5xx) is treated like a network blip.
            if (!(e instanceof ApiError) || e.status >= 500) {
                // Network failure: keep the audio running and retry with backoff. The audio itself is not
                // interrupted by one missed check-in, so the "reconnecting" banner waits for a second miss
                // or six seconds without an answer; a single blip stays invisible.
                this.failures++;
                const quiet = Date.now() - (this.lastSyncOkAt || 0);
                if (!navigator.onLine) this.setStatus('offline');
                else if (this.failures >= 2 || quiet > 6000) this.setStatus('reconnecting');
                await sleep(Math.min(8000, 500 * Math.pow(2, this.failures)));
                return;
            }
            if (e.code === 'session_expired' || e.code === 'not_a_member') {
                // Rejoin quietly: same member row, same role, and the same connection when the server lets us keep it.
                this.noteRejoin(e.code, 'check-in');
                try { this.onJoined(await this.api.request('POST', '/join', this.joinBody(REJOIN_REASONS[e.code]))); } catch (err) { this.handleError(err); }
                return;
            }
            if (e.code === 'too_many_requests') {
                await sleep(5000);
                return;
            }
            this.handleError(e);
        }

        /** A quiet rejoin gets a line in the console: it says why the server stopped knowing this page. */
        noteRejoin(code, during) {
            this.rejoins.push({ code, at: Date.now() });
            if (this.rejoins.length > 20) this.rejoins.shift();
            console.info('[audio-rooms] rejoining: the server answered "' + code + '" to a ' + during +
                ' (failed check-ins before it: ' + this.failures + ', the last successful one took ' + this.lastSyncMs + ' ms)');
        }

        /** Stop audio and syncing after a final answer from the server. */
        disconnect(status) {
            this.forgetInRoom();
            this.stopSync();
            this.letSleep();
            this.joined = false;
            this.closeAllPeers();
            this.stopMic();
            this.dialog = null;
            this.status = status;
        }

        handleError(e) {
            const code = e && e.code;
            const terminal = { replaced: 'replaced', removed: 'removed', room_ended: 'ended', banned: 'removed' };
            if (terminal[code]) {
                if (e.body && e.body.state) this.setState(e.body.state);
                this.disconnect(terminal[code]);
                const byLimit = code === 'room_ended' && this.state && this.state.room && this.state.room.end_reason === 'time_limit';
                this.notice = { kind: code === 'room_ended' ? 'info' : 'warn', text: this.tr(byLimit ? 'state_time_limit' : 'state_' + terminal[code]), sticky: true };
                this.render();
                return;
            }
            if ((code === 'session_expired' || code === 'not_a_member') && this.joined) {
                // The room session lapsed during an action: reconnect quietly.
                this.noteRejoin(code, 'action');
                this.api.request('POST', '/join', this.joinBody(REJOIN_REASONS[code])).then((data) => this.onJoined(data), (err) => {
                    if (err.code !== code) this.handleError(err);
                });
                return;
            }
            if (e && e.status === 401 && code !== 'session_expired') {
                // Signed out of the site elsewhere (or the login session expired).
                this.disconnect('signed_out');
                this.notice = { kind: 'warn', text: this.tr('signed_out'), action: 'sign_in' };
                this.render();
                return;
            }
            if (e && e.status === 419) {
                // The page's CSRF token expired (e.g. a tab left open overnight).
                this.notice = { kind: 'warn', text: this.tr('page_expired'), action: 'reload' };
                this.render();
                return;
            }
            if (code === 'room_not_live') {
                this.notice = { kind: 'info', text: this.tr('state_not_live'), sticky: true };
                this.render();
                this.scheduleLobbyRefresh();
                return;
            }
            this.notice = { kind: 'error', text: this.errorText(e) };
            this.render();
        }

        setStatus(status) {
            if (this.status === status) return;
            this.status = status;
            this.render();
            if (status === 'reconnecting' || status === 'offline') this.announce(this.tr('state_' + status));
        }

        setState(state, requestedAt) {
            if (!state) return;
            this.stateRequestedAt = requestedAt || Date.now();
            const before = this.state && this.state.me;
            if (this.pendingMute !== null && this.pendingMute !== undefined && state.me && ROLE_SPEAKS[state.me.role] && !state.me.moderator_muted) {
                this.patchSelfMuted(state, this.pendingMute);
            }
            this.state = state;
            this.version = state.room.version;
            this.sfuAudios.forEach((peer, key) => this.applyRemoteMute(key, this.members().find((item) => item.key === key)));
            this.onSelfChanged(before, state.me);
            this.onRequestsChanged(state);
            if (state.room.status === 'ended' && this.joined) {
                this.handleError({ code: 'room_ended', body: {} });
            }
        }

        // ─── My own role / mute changes ────────────────────────────────────

        onSelfChanged(before, me) {
            if (!me || !before || !this.joined) return;
            const couldSpeak = ROLE_SPEAKS[before.role];
            const canSpeak = ROLE_SPEAKS[me.role];

            if (!couldSpeak && canSpeak) this.announce(this.tr('became_speaker'), true);
            if (couldSpeak && !canSpeak) { this.stopMic(); this.announce(this.tr('became_listener'), true); }
            if (before.role !== 'host' && me.role === 'host') this.announce(this.tr('became_host'), true);

            if (!before.moderator_muted && me.moderator_muted) {
                // Stop sending immediately; only the participant can turn it back on.
                this.setTrackEnabled(false);
                this.announce(this.tr('you_were_muted'), true);
            }
            if (before.moderator_muted && !me.moderator_muted) this.announce(this.tr('unmute_allowed'), true);
            if (me.self_muted) this.setTrackEnabled(false);
            if ((!couldSpeak && canSpeak) || (before.moderator_muted && !me.moderator_muted)) this.prepareMic();
            // The invitation card itself is visible; screen readers get it announced.
            if (!before.invited && me.invited) this.announce(this.tr(me.invited_role === 'co_host' ? 'co_host_invitation_title' : 'invitation_title'));
        }

        /** Tell moderators when someone new asks to speak (the queue may be scrolled out of view). */
        onRequestsChanged(state) {
            const requests = state.requests || [];
            if (!this.joined || !state.can.moderate) { this.knownRequests = null; return; }
            const known = this.knownRequests;
            this.knownRequests = new Set(requests.map((r) => r.key));
            if (!known) return;
            const fresh = requests.filter((r) => !known.has(r.key));
            if (!fresh.length) return;
            this.requestAlertAt = Date.now();
            this.announce(fresh.length === 1 ? this.tr('new_request', { name: fresh[0].name }) : this.tr('new_requests', { count: requests.length }), true);
        }

        // ─── Microphone ────────────────────────────────────────────────────

        /**
         * The microphone switches on or off at once, on this device; the server is told in the background
         * (one request at a time, the latest choice wins). A refused unmute turns the microphone back off.
         */
        async toggleMic() {
            const me = this.state && this.state.me;
            if (!me || !ROLE_SPEAKS[me.role]) return;
            const muted = !me.self_muted;
            if (!muted) {
                if (me.moderator_muted) {
                    this.notice = { kind: 'warn', text: this.t.muted_by_moderator || this.tr('muted_by_host') };
                    this.render();
                    return;
                }
                const ok = await this.ensureMic();
                if (!ok) return;
            }
            this.pendingMute = muted;
            this.setLocalMute(muted);
            this.flushMute();
        }

        /** Show and apply a mute choice on this device straight away. */
        setLocalMute(muted) {
            this.setTrackEnabled(!muted);
            this.patchSelfMuted(this.state, muted);
            this.render();
        }

        /** The server's state may predate a choice still on its way; show the choice instead. */
        patchSelfMuted(state, muted) {
            if (!state || !state.me) return;
            state.me.self_muted = muted;
            ['hosts', 'speakers'].forEach((list) => (state[list] || []).forEach((m) => { if (m.key === state.me.key) m.self_muted = muted; }));
        }

        async flushMute() {
            if (this.muteBusy) return;
            this.muteBusy = true;
            try {
                let sent = null;
                while (this.pendingMute !== null && this.pendingMute !== sent) {
                    const want = this.pendingMute;
                    sent = want;
                    const result = await this.action('/mute', { muted: want });
                    if (result || this.pendingMute !== want) continue;
                    if (want) {
                        // Muting must reach the server (others' screens): try again shortly; the microphone is already off.
                        this.muteRetries = (this.muteRetries || 0) + 1;
                        if (this.muteRetries <= 5 && this.joined) setTimeout(() => this.flushMute(), 1500);
                        else this.pendingMute = null;
                        return;
                    }
                    // Unmute refused (muted by a moderator, no longer a speaker) or lost: never stay live without the server.
                    this.pendingMute = null;
                    this.setLocalMute(true);
                    return;
                }
                this.pendingMute = null;
                this.muteRetries = 0;
            } finally {
                this.muteBusy = false;
            }
        }

        /**
         * Through the SFU a microphone needs its own connection before anyone hears it, which the first unmute
         * would otherwise wait for (and listeners would miss the first words). Someone who may speak, and has
         * already allowed the microphone on this site, gets it opened and connected now, switched off. Without
         * that permission nothing happens here: the browser asks on the first unmute, as before.
         */
        async prepareMic() {
            const me = this.state && this.state.me;
            if (this.config.prepare_microphone === false || this.transportMode !== 'sfu') return;
            if (!this.joined || !me || !ROLE_SPEAKS[me.role] || me.moderator_muted || this.localStream || this.micStarting) return;
            let allowed = false;
            try {
                allowed = Boolean(navigator.permissions) && (await navigator.permissions.query({ name: 'microphone' })).state === 'granted';
            } catch (e) { /* this browser does not say: wait for the first unmute */ }
            const now = this.state && this.state.me;
            if (!allowed || !this.joined || !now || !ROLE_SPEAKS[now.role] || now.moderator_muted || this.localStream || this.micStarting) return;
            await this.ensureMic(true);
        }

        /** quiet: opened ahead of the first unmute (prepareMic), so a failure is not reported and nothing shows as starting. */
        async ensureMic(quiet) {
            if (this.localStream && this.localStream.getAudioTracks().some((t) => t.readyState === 'live')) return true;
            if (this.micOpening) {
                // Already being opened ahead of time: wait for that; if it failed, an unmute tries again and says why.
                const ok = await this.micOpening;
                if (ok || quiet) return ok;
            }
            if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                if (quiet) return false;
                this.notice = { kind: 'error', text: this.tr('mic_insecure') };
                this.render();
                return false;
            }
            this.micOpening = this.openMic(quiet).finally(() => { this.micOpening = null; });
            return this.micOpening;
        }

        async openMic(quiet) {
            if (!quiet) {
                this.micStarting = true;
                this.render();
            }
            try {
                this.localStream = await navigator.mediaDevices.getUserMedia({
                    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
                    video: false,
                });
                const me = this.state && this.state.me;
                if (!this.joined || !me || !ROLE_SPEAKS[me.role]) {
                    // Left or stopped being a speaker while the microphone was opening: let go of it.
                    this.localStream.getTracks().forEach((t) => t.stop());
                    this.localStream = null;
                    return false;
                }
                const track = this.localStream.getAudioTracks()[0];
                track.enabled = false;
                track.addEventListener('ended', () => {
                    // Unplugged headset or OS revoked access.
                    this.localStream = null;
                    this.action('/mute', { muted: true });
                    this.notice = { kind: 'warn', text: this.tr('mic_failed') };
                    this.render();
                });
                this.attachLocalTrack();
                this.meterStream('__me', this.localStream);
                return true;
            } catch (e) {
                if (quiet) return false;
                const map = { NotAllowedError: 'mic_denied', SecurityError: 'mic_denied', NotFoundError: 'mic_missing', OverconstrainedError: 'mic_missing', NotReadableError: 'mic_busy', AbortError: 'mic_busy' };
                this.notice = { kind: 'error', text: this.tr(map[e && e.name] || 'mic_failed') };
                return false;
            } finally {
                if (!quiet) {
                    this.micStarting = false;
                    this.render();
                }
            }
        }

        stopMic() {
            if (this.localStream) {
                this.localStream.getTracks().forEach((t) => t.stop());
                this.localStream = null;
            }
            this.peers.forEach((peer) => {
                peer.pc.getTransceivers().forEach((tr) => {
                    if (tr.sender && tr.sender.track) tr.sender.replaceTrack(null).catch(() => {});
                });
            });
            if (this.sfuPublisher && this.sfuPublisher.sender) {
                this.sfuPublisher.sender.replaceTrack(null).catch(() => {});
            }
        }

        setTrackEnabled(enabled) {
            if (!this.localStream) return;
            this.localStream.getAudioTracks().forEach((t) => { t.enabled = enabled; });
            this.attachLocalTrack();
        }

        localTrack() {
            return this.localStream ? this.localStream.getAudioTracks()[0] || null : null;
        }

        /**
         * The track connections should carry: the microphone only while it is on. A switched-off
         * track still sends silence frames to every member (and through a relay, which is billed),
         * so muted speakers send nothing at all instead (direct links; the SFU uses sfuTrack).
         */
        sendingTrack() {
            const track = this.localTrack();
            return track && track.enabled && track.readyState === 'live' ? track : null;
        }

        /**
         * The track the SFU publisher carries: the microphone even while switched off, which sends only
         * silence. Cloudflare cannot hand over a track that carries no packets, so a muted speaker who sent
         * nothing would be unreachable for listeners joining or reconnecting until they unmuted.
         */
        sfuTrack() {
            const track = this.localTrack();
            return track && track.readyState === 'live' ? track : null;
        }

        /** The server refuses a new SFU publisher while the host has muted this speaker. */
        canStartSfuPublisher() {
            return !(this.state && this.state.me && this.state.me.moderator_muted);
        }

        attachLocalTrack() {
            if (this.transportMode === 'sfu') {
                const track = this.sfuTrack();
                if (this.sfuPublisher && this.sfuPublisher.sender) {
                    if (this.sfuPublisher.sender.track !== track) this.sfuPublisher.sender.replaceTrack(track).catch(() => {});
                } else if (track && this.canStartSfuPublisher()) {
                    this.startSfuPublisher(track);
                }
                return;
            }
            const track = this.sendingTrack();
            this.peers.forEach((peer) => {
                const tr = peer.pc.getTransceivers()[0];
                if (tr && (tr.direction === 'sendrecv' || tr.direction === 'sendonly') && tr.sender.track !== track) {
                    tr.sender.replaceTrack(track).then(() => { if (track) this.applyBitrate(peer); }).catch(() => {});
                }
            });
        }

        /** Cap upload per link: a speaker sends one copy per member, so this keeps phones' uplinks small. */
        applyBitrate(peer) {
            if (!this.maxBitrate) return;
            peer.pc.getSenders().forEach((sender) => {
                if (!sender.track || !sender.getParameters || !sender.setParameters) return;
                try {
                    const params = sender.getParameters();
                    if (!params.encodings || !params.encodings.length) return; // not negotiated yet
                    if (params.encodings[0].maxBitrate === this.maxBitrate) return;
                    params.encodings[0].maxBitrate = this.maxBitrate;
                    sender.setParameters(params).catch(() => {});
                } catch (e) { /* optional: some browsers do not allow changing it */ }
            });
        }

        // ─── Peer connections ──────────────────────────────────────────────

        members() {
            if (!this.state) return [];
            return [].concat(this.state.hosts || [], this.state.speakers || [], this.state.listeners || [], this.state.monitors || []);
        }

        /**
         * Cloudflare takes the candidates inside the description, so they are gathered first. Gathering can
         * take most of a minute to report "complete" on a device with several network adapters, long after
         * every usable candidate is in. The description is ready once it carries the hardest kind to get (a
         * relay candidate when a relay is configured, otherwise a public one), plus a moment for stragglers.
         */
        waitForIceGathering(pc) {
            if (pc.iceGatheringState === 'complete') return Promise.resolve();
            const urls = [];
            (this.iceServers || []).forEach((server) => [].concat(server.urls || server.url || []).forEach((url) => urls.push(String(url))));
            const want = urls.some((url) => /^turns?:/i.test(url)) ? 'relay' : (urls.some((url) => /^stuns?:/i.test(url)) ? 'srflx' : 'host');
            const has = (text) => new RegExp(' typ ' + want + '( |$)', 'm').test(text || '');
            return new Promise((resolve) => {
                let settle = null;
                const done = () => {
                    clearTimeout(timer);
                    clearTimeout(settle);
                    pc.removeEventListener('icegatheringstatechange', check);
                    pc.removeEventListener('icecandidate', check);
                    resolve();
                };
                const check = (event) => {
                    if (pc.iceGatheringState === 'complete') { done(); return; }
                    if (settle) return;
                    const candidate = event && event.candidate;
                    if ((candidate && (candidate.type === want || has(candidate.candidate))) || has(pc.localDescription && pc.localDescription.sdp)) {
                        settle = setTimeout(done, ICE_SETTLE_MS);
                    }
                };
                const timer = setTimeout(done, ICE_GATHERING_MAX_MS);
                pc.addEventListener('icegatheringstatechange', check);
                pc.addEventListener('icecandidate', check);
                check();
            });
        }

        waitForPeerConnected(pc, timeoutMs) {
            if (pc.connectionState === 'connected') return Promise.resolve();
            return new Promise((resolve, reject) => {
                const finish = (error) => {
                    clearTimeout(timer);
                    pc.removeEventListener('connectionstatechange', check);
                    error ? reject(error) : resolve();
                };
                const check = () => {
                    if (pc.connectionState === 'connected') finish();
                    else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') finish(new Error('Cloudflare SFU could not establish an audio connection.'));
                };
                const timer = setTimeout(() => finish(new Error('Cloudflare SFU connection timed out. Please check the network and retry.')), timeoutMs || 20000);
                pc.addEventListener('connectionstatechange', check);
                check();
            });
        }

        async startSfuPublisher(track) {
            if (this.sfuPublisherStarting || this.sfuPublisher || !this.joined) return this.sfuPublisherStarting;
            this.sfuPublisherStarting = (async () => {
                const pc = new RTCPeerConnection({ iceServers: this.iceServers, bundlePolicy: 'max-bundle' });
                // The same upload cap as direct links, so a phone on a weak uplink is not asked for more than speech needs.
                const init = { direction: 'sendonly' };
                if (this.maxBitrate) init.sendEncodings = [{ maxBitrate: this.maxBitrate }];
                let transceiver;
                try { transceiver = pc.addTransceiver(track, init); } catch (e) { delete init.sendEncodings; transceiver = pc.addTransceiver(track, init); }
                const publisher = { pc, sender: transceiver.sender, mid: null, sessionId: null, ready: false, disconnectTimer: null };
                this.sfuPublisher = publisher;
                // A dropped link is rebuilt soon: a short grace for the blips a network switch causes, then a fresh
                // session. Repeated drops back off (sfuRebuildDelay) so a dead network is not hammered.
                const rebuild = () => {
                    if (this.sfuPublisher !== publisher) return;
                    this.closeSfuPublisher(true);
                    setTimeout(() => this.attachLocalTrack(), this.sfuRebuildDelay());
                };
                pc.addEventListener('connectionstatechange', () => {
                    if (pc.connectionState === 'connected') { clearTimeout(publisher.disconnectTimer); this.sfuRebuilds = 0; }
                    if (publisher.ready && pc.connectionState === 'disconnected') {
                        clearTimeout(publisher.disconnectTimer);
                        publisher.disconnectTimer = setTimeout(() => { if (pc.connectionState === 'disconnected') rebuild(); }, SFU_DISCONNECT_GRACE_MS);
                    }
                    if (publisher.ready && pc.connectionState === 'failed') {
                        clearTimeout(publisher.disconnectTimer);
                        rebuild();
                    }
                });
                try {
                    const offer = await pc.createOffer();
                    await pc.setLocalDescription(offer);
                    await this.waitForIceGathering(pc);
                    publisher.mid = transceiver.mid;
                    const response = await this.api.request('POST', '/sfu/publish', {
                        session_description: { type: pc.localDescription.type, sdp: pc.localDescription.sdp },
                        mid: transceiver.mid,
                    });
                    if (this.sfuPublisher !== publisher || !this.joined) {
                        pc.close();
                        if (this.joined) this.api.request('POST', '/sfu/unpublish', {}).catch(() => {});
                        return;
                    }
                    await pc.setRemoteDescription(response.session_description);
                    publisher.sessionId = response.session_id;
                    await this.waitForPeerConnected(pc);
                    await this.api.request('POST', '/sfu/ready', { session_id: response.session_id });
                    publisher.ready = true;
                    publisher.readyAt = Date.now();
                    this.sfuPublisherRetryAt = 0;
                    this.sfuPublisherRetryDelay = 1500;
                    this.applyBitrate(publisher);
                    if (publisher.sender.track !== this.sfuTrack()) await publisher.sender.replaceTrack(this.sfuTrack()).catch(() => {});
                    if (pc.connectionState === 'failed') {
                        this.closeSfuPublisher(true);
                        setTimeout(() => this.attachLocalTrack(), this.sfuRebuildDelay());
                        return;
                    }
                    this.reconcileSfu();
                } catch (e) {
                    if (this.sfuPublisher === publisher) this.sfuPublisher = null;
                    try { pc.close(); } catch (ignore) { /* already closed */ }
                    // Turned away for asking too often: nothing was published, and another request would only add to the count.
                    const refused = e instanceof ApiError && e.status === 429;
                    if (this.joined && !refused) this.api.request('POST', '/sfu/unpublish', {}).catch(() => {});
                    this.sfuPublisherRetryAt = Date.now() + this.sfuPublisherRetryDelay;
                    this.sfuPublisherRetryDelay = Math.min(30000, this.sfuPublisherRetryDelay * 2);
                    // Left meanwhile, asked too often, or Cloudflare dropped the session: nothing to tell; the next check-in publishes again.
                    if (!this.joined || refused || (e instanceof ApiError && e.code === 'sfu_session_gone')) return;
                    this.notice = { kind: 'error', text: (e && e.message) || this.tr('error_generic') };
                    this.render();
                }
            })().finally(() => { this.sfuPublisherStarting = null; });
            return this.sfuPublisherStarting;
        }

        /**
         * Pause before rebuilding a dropped SFU link: short the first time, doubling to a cap while links keep
         * dropping. Reset whenever a link connects or the network comes back.
         */
        sfuRebuildDelay() {
            const n = this.sfuRebuilds = (this.sfuRebuilds || 0) + 1;
            return Math.min(SFU_REBUILD_MAX_MS, SFU_REBUILD_BASE_MS * Math.pow(2, n - 1));
        }

        closeSfuPublisher(unpublish) {
            const publisher = this.sfuPublisher;
            if (!publisher) return;
            this.sfuPublisher = null;
            try { publisher.pc.close(); } catch (e) { /* already closed */ }
            if (unpublish && this.joined) this.api.request('POST', '/sfu/unpublish', {}).catch(() => {});
        }

        closeSfuReceiver() {
            if (this.sfuReceiver) {
                try { this.sfuReceiver.pc.close(); } catch (e) { /* already closed */ }
                this.sfuReceiver = null;
            }
            this.sfuReceiverSignature = '';
            Array.from(this.sfuAudios.keys()).forEach((key) => this.dropSfuAudio(key));
        }

        /**
         * Take speakers the room no longer lists (or lists with a newer microphone session) out of the receiving
         * connection: their sound and their place in it go, the connection and everyone else's sound stay.
         */
        dropSfuSpeakers(receiver, publishers) {
            Array.from(receiver.publishers.entries()).forEach(([key, sessionId]) => {
                const member = publishers.find((item) => item.key === key);
                if (member && member.sfu_publisher === sessionId) return;
                receiver.publishers.delete(key);
                Array.from(receiver.byMid.entries()).forEach(([mid, owner]) => {
                    if (owner !== key) return;
                    receiver.byMid.delete(mid);
                    receiver.retired = (receiver.retired || 0) + 1;
                });
                this.dropSfuAudio(key);
            });
        }

        dropSfuAudio(key) {
            const peer = this.sfuAudios.get(key);
            if (!peer) return;
            if (peer.audio) { peer.audio.srcObject = null; peer.audio.remove(); }
            if (peer.analyser) peer.analyser.source.disconnect();
            this.speaking.delete(key);
            this.sfuAudios.delete(key);
        }

        async reconcileSfu() {
            if (!this.joined || !this.state || !this.state.me) return;
            const me = this.state.me;
            if (me.role === 'monitor') {
                if (this.sfuPublisher) this.closeSfuPublisher(true);
                this.closeSfuReceiver();
                return;
            }
            if (!ROLE_SPEAKS[me.role] && this.sfuPublisher) this.closeSfuPublisher(true);
            // The server stops advertising a microphone Cloudflare reports missing. A state asked for after this
            // publisher went live that no longer lists it means exactly that, so publish again.
            const published = this.sfuPublisher;
            if (published && published.ready && this.stateRequestedAt > published.readyAt) {
                const mine = this.members().find((member) => member.key === me.key);
                if (mine && mine.sfu_publisher !== published.sessionId) this.closeSfuPublisher(false);
            }
            const track = this.sfuTrack();
            if (track && this.canStartSfuPublisher() && !this.sfuPublisher && !this.sfuPublisherStarting && Date.now() >= this.sfuPublisherRetryAt) this.startSfuPublisher(track);

            const publishers = this.members().filter((member) => member.key !== me.key && member.sfu_publisher && ROLE_SPEAKS[member.role]);
            const signature = publishers.map((member) => member.key + ':' + member.conn + ':' + member.sfu_publisher).sort().join('|');
            if (this.sfuReceiverStarting) { this.sfuReceiverWanted = signature; return; }
            if (this.sfuReceiver && ['failed', 'closed'].includes(this.sfuReceiver.pc.connectionState)) this.closeSfuReceiver();
            if (this.sfuReceiver && this.sfuReceiverSignature === signature) return;
            // A speaker who left, stopped speaking or published again is taken out by itself: everyone else
            // keeps playing on the same connection, and a new or returning speaker is added to it below.
            if (this.sfuReceiver) this.dropSfuSpeakers(this.sfuReceiver, publishers);
            // With nobody left to hear the connection is closed; so is one that has collected many ended
            // speakers, which starts clean.
            if (this.sfuReceiver && (!publishers.length || this.sfuReceiver.retired > SFU_RECEIVER_MAX_RETIRED)) this.closeSfuReceiver();
            if (!publishers.length) return;

            this.sfuReceiverWanted = signature;
            this.sfuReceiverStarting = (async () => {
                let pc = null;
                const current = this.sfuReceiver;
                const canAdd = Boolean(current);
                try {
                    const additions = canAdd ? publishers.filter((member) => current.publishers.get(member.key) !== member.sfu_publisher) : publishers;
                    if (canAdd && !additions.length) {
                        this.sfuReceiverSignature = signature;
                        return;
                    }
                    const subscribe = await this.api.request('POST', '/sfu/subscribe', {
                        publishers: additions.map((member) => member.key),
                        ...(canAdd ? { session_id: current.sessionId } : (this.sfuSpareSession ? { session_id: this.sfuSpareSession, spare: true } : {})),
                    });
                    if (canAdd) {
                        // Safety net: a connection that has had speakers taken out and then keeps failing to take a
                        // new one in is replaced by a fresh one, which is what every change used to do.
                        const missed = !subscribe.subscriptions || !subscribe.subscriptions.length || Boolean(subscribe.unavailable && subscribe.unavailable.length);
                        current.misses = missed ? (current.misses || 0) + 1 : 0;
                        if (current.retired > 0 && current.misses >= SFU_ADD_MISSES_BEFORE_REBUILD && this.sfuReceiver === current) {
                            this.closeSfuReceiver();
                            setTimeout(() => this.reconcileSfu(), 0);
                            return;
                        }
                    }
                    if (!subscribe.session_description || !subscribe.subscriptions || !subscribe.subscriptions.length) {
                        // No speaker could be reached yet: keep the empty session for the next attempt.
                        if (!canAdd) this.sfuSpareSession = subscribe.session_id || null;
                        return;
                    }
                    if (!canAdd) this.sfuSpareSession = null;
                    pc = canAdd ? current.pc : new RTCPeerConnection({ iceServers: this.iceServers, bundlePolicy: 'max-bundle' });
                    const receiver = canAdd ? current : { pc, sessionId: subscribe.session_id, byMid: new Map(), publishers: new Map(), retired: 0 };
                    subscribe.subscriptions.forEach((item) => receiver.byMid.set(String(item.mid), item.key));
                    subscribe.subscriptions.forEach((item) => {
                        const member = additions.find((publisher) => publisher.key === item.key);
                        if (member) receiver.publishers.set(item.key, member.sfu_publisher);
                    });
                    if (!canAdd) {
                        this.sfuReceiver = receiver;
                        pc.addEventListener('track', (event) => {
                            const key = receiver.byMid.get(String(event.transceiver.mid));
                            if (key) this.onSfuRemoteTrack(key, event);
                        });
                        let disconnectTimer = null;
                        const rebuild = () => {
                            if (this.sfuReceiver !== receiver) return;
                            this.closeSfuReceiver();
                            setTimeout(() => this.reconcileSfu(), this.sfuRebuildDelay());
                        };
                        pc.addEventListener('connectionstatechange', () => {
                            if (pc.connectionState === 'connected') {
                                clearTimeout(disconnectTimer);
                                this.sfuRebuilds = 0;
                                this.render();
                            }
                            if (pc.connectionState === 'disconnected') {
                                clearTimeout(disconnectTimer);
                                disconnectTimer = setTimeout(() => { if (pc.connectionState === 'disconnected') rebuild(); }, SFU_DISCONNECT_GRACE_MS);
                            }
                            if (pc.connectionState === 'failed') {
                                clearTimeout(disconnectTimer);
                                rebuild();
                            }
                        });
                    }
                    await pc.setRemoteDescription(subscribe.session_description);
                    // A speaker added on a line the connection already had raises no "track" event: play it from the line.
                    subscribe.subscriptions.forEach((item) => {
                        if (this.sfuAudios.has(item.key)) return;
                        const line = pc.getTransceivers().find((transceiver) => String(transceiver.mid) === String(item.mid));
                        if (line && line.receiver && line.receiver.track) this.onSfuRemoteTrack(item.key, { receiver: line.receiver, track: line.receiver.track, streams: [] });
                    });
                    const answer = await pc.createAnswer();
                    await pc.setLocalDescription(answer);
                    await this.waitForIceGathering(pc);
                    await this.api.request('POST', '/sfu/renegotiate', {
                        session_id: subscribe.session_id,
                        session_description: { type: pc.localDescription.type, sdp: pc.localDescription.sdp },
                    });
                    this.sfuReceiver = receiver;
                    // Speakers Cloudflare could not hand over yet stay outstanding, so the next check-in asks for them again.
                    this.sfuReceiverSignature = subscribe.unavailable && subscribe.unavailable.length ? '' : signature;
                    this.render();
                } catch (e) {
                    this.sfuSpareSession = null;
                    // Cloudflare no longer has this receiving session (the link behind it dropped): start a new one.
                    const gone = e instanceof ApiError && e.code === 'sfu_session_gone';
                    // Adding a speaker to the running connection went wrong part-way: that connection is replaced too.
                    const addBroke = canAdd && pc !== null;
                    if (this.sfuReceiver && (this.sfuReceiver.pc === pc || (gone && canAdd && this.sfuReceiver === current))) this.closeSfuReceiver();
                    else if (pc && !canAdd) try { pc.close(); } catch (ignore) { /* already closed */ }
                    if (!this.joined) return;
                    if (gone || addBroke) {
                        // Quietly: the fresh connection reports its own failure if it has one.
                        setTimeout(() => this.reconcileSfu(), this.sfuRebuildDelay());
                        return;
                    }
                    // Asked too often for a moment: nothing is wrong with the audio already playing; ask again shortly.
                    if (e instanceof ApiError && e.code === 'too_many_requests') {
                        setTimeout(() => this.reconcileSfu(), 5000);
                        return;
                    }
                    this.notice = { kind: 'error', text: (e && e.message) || this.tr('error_generic') };
                    this.render();
                }
            })().finally(() => {
                this.sfuReceiverStarting = null;
                if (this.sfuReceiverWanted !== signature) this.reconcileSfu();
            });
        }

        /**
         * Connect to everyone where at least one side speaks. The speaker starts;
         * between two speakers the smaller key starts. Role changes rebuild the link.
         */
        /** The links this person should have: key -> { member, signature, iStart } (iStart: this side sends the offer). */
        wantedLinks() {
            const wanted = new Map();
            if (!this.joined || !this.state || !this.state.me) return wanted;
            const me = this.state.me;
            const iSpeak = ROLE_SPEAKS[me.role];
            this.members().forEach((m) => {
                if (m.key === me.key) return;
                const theySpeak = ROLE_SPEAKS[m.role];
                if (!iSpeak && !theySpeak) return;
                wanted.set(m.key, { member: m, signature: (iSpeak ? 'S' : 'L') + (theySpeak ? 'S' : 'L'), iStart: iSpeak && (!theySpeak || me.key < m.key) });
            });
            return wanted;
        }

        reconcilePeers() {
            if (!this.joined || !this.state || !this.state.me) return;
            if (this.transportMode === 'sfu') {
                this.reconcileSfu();
                return;
            }
            const wanted = this.wantedLinks();

            this.peers.forEach((peer, key) => {
                const want = wanted.get(key);
                const reconnected = want && peer.conn && want.member.conn && peer.conn !== want.member.conn;
                if (!want || want.signature !== peer.signature) this.closePeer(key, true);
                else if (reconnected) this.closePeer(key, false);
            });

            wanted.forEach((want, key) => {
                if (!this.peers.has(key) && want.iStart) this.startPeer(key, want.signature, want.member.conn);
                this.applyRemoteMute(key, want.member);
            });
        }

        newPeer(key, signature) {
            const attempt = (this.linkAttempts.get(key) || 0) + 1;
            this.linkAttempts.set(key, attempt);
            const config = { iceServers: this.iceServers, bundlePolicy: 'max-bundle' };
            // Relay-only only when a relay was handed out (otherwise links could never form), and only for the
            // first try: if the relay cannot be reached, later tries may also connect directly.
            if (this.iceTransportPolicy === 'relay' && this.hasRelay() && attempt === 1) config.iceTransportPolicy = 'relay';
            const pc = new RTCPeerConnection(config);
            const peer = { pc, signature, audio: null, stream: null, pending: [], outbox: [], outboxTimer: null, restarts: 0, remoteSet: false, attempt, candidateTypes: new Set(), watchdog: null, initiator: false, createdAt: Date.now() };
            this.peers.set(key, peer);
            this.armWatchdog(key, 15000);

            pc.addEventListener('icecandidate', (e) => {
                if (!e.candidate) return;
                peer.candidateTypes.add(candidateType(e.candidate));
                // Candidates arrive in bursts; send them together instead of one request each.
                peer.outbox.push(e.candidate.toJSON());
                if (!peer.outboxTimer) peer.outboxTimer = setTimeout(() => this.flushOutbox(key, peer), 150);
            });
            pc.addEventListener('track', (e) => this.onRemoteTrack(key, e));
            pc.addEventListener('connectionstatechange', () => this.onPeerState(key));
            pc.addEventListener('iceconnectionstatechange', () => this.onPeerState(key));
            return peer;
        }

        async startPeer(key, signature, conn) {
            const peer = this.newPeer(key, signature);
            peer.initiator = true;
            peer.conn = conn || null;
            const theySpeak = signature.charAt(1) === 'S';
            const init = { direction: theySpeak ? 'sendrecv' : 'sendonly' };
            if (this.maxBitrate) init.sendEncodings = [{ maxBitrate: this.maxBitrate }];
            let tr;
            try { tr = peer.pc.addTransceiver('audio', init); } catch (e) { delete init.sendEncodings; tr = peer.pc.addTransceiver('audio', init); }
            const track = this.sendingTrack();
            if (track) await tr.sender.replaceTrack(track).catch(() => {});
            await this.sendOffer(key, peer);
        }

        async sendOffer(key, peer, iceRestart) {
            try {
                const offer = await peer.pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
                await peer.pc.setLocalDescription(offer);
                await this.signal(key, 'offer', { type: offer.type, sdp: offer.sdp });
            } catch (e) {
                this.closePeer(key, false);
            }
        }

        async onSignal(message) {
            const key = message.from;
            let payload = null;
            try { payload = JSON.parse(message.payload); } catch (e) { return; }
            const me = this.state && this.state.me;
            if (!me) return;

            if (message.type === 'bye') {
                // Only close the link the sender closed; a newer link may already exist.
                const existing = this.peers.get(key);
                const theirs = payload && payload.sig ? payload.sig.split('').reverse().join('') : null;
                if (existing && (!theirs || existing.signature === theirs)) this.closePeer(key, false);
                // The other side wants a fresh link (or left): rebuild what is still wanted.
                setTimeout(() => this.reconcilePeers(), 300);
                return;
            }

            if (message.type === 'offer') {
                const member = this.members().find((m) => m.key === key);
                if (!member) return;
                const signature = (ROLE_SPEAKS[me.role] ? 'S' : 'L') + (ROLE_SPEAKS[member.role] ? 'S' : 'L');
                let peer = this.peers.get(key);
                // A new offer from a new connection (they reconnected) replaces the old link.
                if (peer && (peer.conn !== message.conn || peer.signature !== signature)) { this.closePeer(key, false); peer = null; }
                if (!peer) peer = this.newPeer(key, signature);
                peer.conn = message.conn;
                const early = this.earlyCandidates.get(key);
                this.earlyCandidates.delete(key);
                if (early && early.conn === message.conn) peer.pending.push(...early.list);
                try {
                    await peer.pc.setRemoteDescription(payload);
                    peer.remoteSet = true;
                    const tr = peer.pc.getTransceivers()[0];
                    if (tr) {
                        if (ROLE_SPEAKS[me.role]) {
                            tr.direction = 'sendrecv';
                            const track = this.sendingTrack();
                            if (track) await tr.sender.replaceTrack(track).catch(() => {});
                        } else {
                            // Listeners only ever receive.
                            tr.direction = 'recvonly';
                        }
                    }
                    const answer = await peer.pc.createAnswer();
                    await peer.pc.setLocalDescription(answer);
                    await this.flushCandidates(peer);
                    await this.signal(key, 'answer', { type: answer.type, sdp: answer.sdp });
                } catch (e) {
                    this.closePeer(key, false);
                }
                return;
            }

            const candidates = message.type === 'candidates' ? (Array.isArray(payload) ? payload : [])
                : message.type === 'candidate' ? [payload] : null;
            const peer = this.peers.get(key);
            if (!peer) {
                // Candidates can overtake the offer they belong to; keep them briefly.
                if (candidates) {
                    const early = this.earlyCandidates.get(key);
                    const list = early && early.conn === message.conn ? early.list : [];
                    this.earlyCandidates.set(key, { conn: message.conn, list: list.concat(candidates).slice(-60) });
                }
                return;
            }
            if (message.type === 'answer') {
                if (peer.pc.signalingState !== 'have-local-offer') return;
                if (peer.conn && message.conn && peer.conn !== message.conn) return;
                peer.conn = message.conn;
                try {
                    await peer.pc.setRemoteDescription(payload);
                    peer.remoteSet = true;
                    await this.flushCandidates(peer);
                } catch (e) { this.closePeer(key, false); }
                return;
            }
            if (candidates) {
                if (peer.conn && message.conn && peer.conn !== message.conn) return;
                if (!peer.remoteSet) { peer.pending.push(...candidates); return; }
                for (const candidate of candidates) {
                    try { await peer.pc.addIceCandidate(candidate); } catch (e) { /* stale candidate */ }
                }
            }
        }

        flushOutbox(key, peer) {
            peer.outboxTimer = null;
            if (this.peers.get(key) !== peer || !peer.outbox.length) return;
            this.signal(key, 'candidates', peer.outbox.splice(0, 30));
            if (peer.outbox.length) peer.outboxTimer = setTimeout(() => this.flushOutbox(key, peer), 50);
        }

        async flushCandidates(peer) {
            const pending = peer.pending.splice(0);
            for (const candidate of pending) {
                try { await peer.pc.addIceCandidate(candidate); } catch (e) { /* stale candidate */ }
            }
        }

        onPeerState(key) {
            const peer = this.peers.get(key);
            if (!peer) return;
            const state = linkState(peer.pc);
            if (state === 'connected') {
                clearTimeout(peer.watchdog);
                peer.restarts = 0;
                peer.failed = false;
                this.linkAttempts.set(key, 0);
                this.unreachable.delete(key);
                this.applyBitrate(peer);
                this.render();
                return;
            }
            // A short drop usually recovers by itself; a long one is handled like a failure.
            if (state === 'disconnected') { this.armWatchdog(key, 6000); return; }
            if (state === 'failed') this.recoverLink(key, peer, 'failed');
        }

        armWatchdog(key, ms) {
            const peer = this.peers.get(key);
            if (!peer) return;
            clearTimeout(peer.watchdog);
            peer.watchdog = setTimeout(() => {
                const current = this.peers.get(key);
                if (current === peer && linkState(peer.pc) !== 'connected') this.recoverLink(key, peer, 'timeout');
            }, ms);
        }

        /**
         * A link did not come up (or dropped). First an ICE restart from the side
         * that started it, then a brand-new connection (either side can ask for
         * one by closing its end), up to three fresh attempts.
         */
        recoverLink(key, peer, why) {
            if (this.peers.get(key) !== peer || !this.joined) return;
            const member = this.members().find((m) => m.key === key);
            const name = member ? member.name : key;
            if (this.diagnostics) console.info('[audio-rooms] link to ' + name + ' ' + why + ' (attempt ' + peer.attempt + ', gathered: ' + (Array.from(peer.candidateTypes).join(',') || 'none') + ', relay configured: ' + (this.hasRelay() ? 'yes' : 'no') + ')');

            if (peer.attempt >= 3) {
                peer.failed = true;
                clearTimeout(peer.watchdog);
                this.unreachable.add(key);
                const hint = this.state.can.moderate && !this.hasRelay() ? ' ' + this.tr('no_relay_hint') : '';
                this.notice = { kind: 'warn', text: this.tr('cannot_reach', { name }) + hint, action: 'retry-links' };
                this.render();
                return;
            }
            if (peer.initiator && peer.restarts < 1) {
                peer.restarts++;
                this.sendOffer(key, peer, true);
                this.armWatchdog(key, 12000);
                return;
            }
            // Start over: close this end (the other side drops its end on the bye) and rebuild.
            this.closePeer(key, true);
            this.render();
            setTimeout(() => this.reconcilePeers(), 300);
        }

        hasRelay() {
            return (this.iceServers || []).some((s) => [].concat(s.urls || []).some((u) => /^turns?:/i.test(String(u))));
        }

        /** Try again with everyone that could not be reached. */
        retryLinks() {
            this.notice = null;
            this.unreachable.clear();
            this.linkAttempts.clear();
            Array.from(this.peers.entries()).forEach(([key, peer]) => { if (peer.failed || linkState(peer.pc) !== 'connected') this.closePeer(key, true); });
            this.render();
            setTimeout(() => this.reconcilePeers(), 300);
        }

        /** 'ok', 'linking' or 'failed' for a member this browser should have an audio link with; null otherwise. */
        linkStatus(m) {
            const me = this.state && this.state.me;
            if (!this.joined || !me || m.key === me.key) return null;
            if (!ROLE_SPEAKS[me.role] && !ROLE_SPEAKS[m.role]) return null;
            if (this.transportMode === 'sfu') {
                if (!ROLE_SPEAKS[m.role] || m.self_muted || m.moderator_muted) return null;
                if (!m.sfu_publisher) return 'linking';
                return this.sfuReceiver && this.sfuReceiver.pc.connectionState === 'connected'
                    && this.sfuReceiver.publishers && this.sfuReceiver.publishers.get(m.key) === m.sfu_publisher ? 'ok' : 'linking';
            }
            const peer = this.peers.get(m.key);
            if (peer) return peer.failed ? 'failed' : (linkState(peer.pc) === 'connected' ? 'ok' : 'linking');
            return this.unreachable.has(m.key) ? 'failed' : 'linking';
        }

        onRemoteTrack(key, event) {
            const peer = this.peers.get(key);
            if (!peer) return;
            peer.receiver = event.receiver;
            const stream = (event.streams && event.streams[0]) || new MediaStream([event.track]);
            peer.stream = stream;
            if (!peer.audio) {
                peer.audio = document.createElement('audio');
                peer.audio.autoplay = true;
                peer.audio.setAttribute('playsinline', '');
                peer.audio.hidden = true;
                this.el.appendChild(peer.audio);
            }
            peer.audio.srcObject = stream;
            this.applyRemoteMute(key, this.members().find((m) => m.key === key));
            this.play(peer.audio);
            this.meterStream(key, stream);
        }

        onSfuRemoteTrack(key, event) {
            const member = this.members().find((item) => item.key === key);
            if (!member || !ROLE_SPEAKS[member.role]) return;
            const peer = this.sfuAudios.get(key) || {};
            const stream = (event.streams && event.streams[0]) || new MediaStream([event.track]);
            peer.receiver = event.receiver;
            peer.stream = stream;
            if (!peer.audio) {
                peer.audio = document.createElement('audio');
                peer.audio.autoplay = true;
                peer.audio.setAttribute('playsinline', '');
                peer.audio.hidden = true;
                this.el.appendChild(peer.audio);
            }
            peer.audio.srcObject = stream;
            this.sfuAudios.set(key, peer);
            this.applyRemoteMute(key, member);
            this.play(peer.audio);
            this.meterStream(key, stream);
            this.render();
        }

        /** Receiver-side enforcement: never play someone who is not allowed to speak. */
        applyRemoteMute(key, member) {
            const peer = this.sfuAudios.get(key) || this.peers.get(key);
            if (!peer || !peer.audio) return;
            peer.audio.muted = !member || !ROLE_SPEAKS[member.role] || member.moderator_muted;
        }

        play(audio) {
            const attempt = audio.play();
            if (attempt && attempt.catch) {
                attempt.catch(() => {
                    this.audioBlocked = true;
                    this.render();
                });
            }
        }

        unlockAudio() {
            // Called from a tap so the browser allows playback.
            if (!this.audioContext) {
                const Ctx = window.AudioContext || window.webkitAudioContext;
                if (Ctx) this.audioContext = new Ctx();
            }
            if (this.audioContext && this.audioContext.state !== 'running') this.audioContext.resume().catch(() => {});
            if (this.audioContext && !this.audioContext.onstatechange) {
                // iOS marks the context "interrupted" during calls; resume when it comes back.
                this.audioContext.onstatechange = () => {
                    if (this.joined && this.audioContext.state !== 'running' && !document.hidden) this.audioContext.resume().catch(() => {});
                };
            }
            this.peers.forEach((peer) => { if (peer.audio) peer.audio.play().catch(() => {}); });
            this.sfuAudios.forEach((peer) => { if (peer.audio) peer.audio.play().catch(() => {}); });
            this.audioBlocked = false;
            this.setMediaSession();
        }

        /**
         * Lock-screen / notification / browser media controls: room title and host, and (where the browser
         * offers them) microphone and hang-up buttons. Also helps mobile browsers keep audio playing in the background.
         */
        setMediaSession() {
            if (!('mediaSession' in navigator)) return;
            const ms = navigator.mediaSession;
            if (!this.joined || !this.state) {
                if (this.mediaSessionOn) {
                    try { ms.metadata = null; ms.playbackState = 'none'; } catch (e) { /* optional */ }
                    ['togglemicrophone', 'hangup'].forEach((a) => { try { ms.setActionHandler(a, null); } catch (e) { /* unsupported */ } });
                    this.mediaSessionOn = false;
                    this.mediaSessionKey = null;
                }
                return;
            }
            const s = this.state;
            const key = s.room.id + '|' + s.room.title + '|' + (s.host ? s.host.name + s.host.avatar_url : '');
            if (this.mediaSessionKey !== key && typeof window.MediaMetadata === 'function') {
                const art = s.host && safeUrl(s.host.avatar_url) ? [{ src: s.host.avatar_url }] : [];
                try {
                    ms.metadata = new window.MediaMetadata({
                        title: s.room.title,
                        artist: s.host ? this.tr('hosted_by', { name: s.host.name }) : '',
                        album: (this.config.branding && this.config.branding.name) || '',
                        artwork: art,
                    });
                    this.mediaSessionKey = key;
                } catch (e) { /* optional */ }
            }
            try { ms.playbackState = 'playing'; } catch (e) { /* optional */ }
            if (!this.mediaSessionOn) {
                try { ms.setActionHandler('togglemicrophone', () => this.toggleMic()); } catch (e) { /* unsupported */ }
                try { ms.setActionHandler('hangup', () => this.leave(false)); } catch (e) { /* unsupported */ }
                this.mediaSessionOn = true;
            }
            const me = s.me;
            if (typeof ms.setMicrophoneActive === 'function' && me && ROLE_SPEAKS[me.role]) {
                try { ms.setMicrophoneActive(!me.self_muted); } catch (e) { /* optional */ }
            }
        }

        // ─── Pop-out window, media controls and the bar on other pages ──────

        afterRender() {
            if (this.pip && !this.joined) { this.closePip(); return; }
            this.renderPip();
            this.setMediaSession();
            this.announcePresence();
        }

        /**
         * Document Picture-in-Picture: a small always-on-top window (Chrome and Edge on desktop). Phones and
         * tablets have no such window (desktop browsers emulating a phone report the API but cannot open it).
         */
        pipSupported() {
            const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
            const mobile = navigator.userAgentData ? navigator.userAgentData.mobile : /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
            return Boolean(this.joined && window.isSecureContext && 'documentPictureInPicture' in window && !touch && !mobile);
        }

        async openPip() {
            if (this.pip || !this.pipSupported()) return;
            let win;
            try {
                win = await window.documentPictureInPicture.requestWindow({ width: 340, height: 440 });
            } catch (e) {
                this.notice = { kind: 'warn', text: this.tr('pop_out_unavailable') };
                this.render();
                return;
            }
            // The room's styles, ready from the first frame (rules already loaded in this page), with the
            // stylesheet link as a fallback where they cannot be read or adopted.
            document.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
                if (!/audio-rooms\.css/.test(link.href)) return;
                try {
                    const sheet = new win.CSSStyleSheet();
                    sheet.replaceSync(Array.from(link.sheet.cssRules).map((r) => r.cssText).join('\n'));
                    win.document.adoptedStyleSheets = [sheet];
                } catch (e) { /* the link below still loads them */ }
                const copy = win.document.createElement('link');
                copy.rel = 'stylesheet';
                copy.href = link.href;
                win.document.head.appendChild(copy);
            });
            win.document.title = this.state ? this.state.room.title : '';
            win.document.body.className = 'car-pip-body';
            const root = win.document.createElement('div');
            root.className = 'car-root car-pip';
            root.setAttribute('data-theme', this.el.getAttribute('data-theme') || 'light');
            if (this.el.getAttribute('style')) root.setAttribute('style', this.el.getAttribute('style'));
            win.document.body.appendChild(root);
            root.addEventListener('click', (e) => this.onPipClick(e));
            win.addEventListener('pagehide', () => {
                if (this.pip && this.pip.win === win) {
                    this.pip = null;
                    this.render();
                }
            });
            this.pip = { win, root, leaveArmedAt: 0 };
            this.render();
        }

        closePip() {
            if (!this.pip) return;
            const win = this.pip.win;
            this.pip = null;
            try { win.close(); } catch (e) { /* already closed */ }
            this.render();
        }

        renderPip() {
            const pip = this.pip;
            if (!pip || !this.state) return;
            const s = this.state;
            const me = s.me;
            const nameOf = (m) => (me && m.key === me.key ? this.tr('you') : m.name);
            const voices = (s.hosts || []).concat(s.speakers || []);
            const people = voices.map((m) => {
                const muted = m.self_muted || m.moderator_muted;
                const role = m.role === 'host' || m.role === 'co_host'
                    ? '<span class="car-pip-role car-pip-role--' + esc(m.role) + '">' + (m.role === 'host' ? ICONS.crown : ICONS.star) + esc(this.tr(m.role)) + '</span>'
                    : '<span class="car-pip-role">' + esc(this.tr('speaker')) + '</span>';
                return '<li class="car-pip-person" data-person="' + esc(m.key) + '">' +
                    avatarHtml(m, 'md', muted ? '<span class="car-pip-muted" title="' + esc(this.tr('muted')) + '">' + ICONS.micOff + '</span>' : '') +
                    '<span class="car-pip-name">' + esc(nameOf(m)) + '</span>' + role + '</li>';
            }).join('');
            const listeners = s.listeners || [];
            const shown = listeners.slice(0, 6);
            const listenerRow = listeners.length
                ? '<div class="car-pip-listeners"><span class="car-pip-section">' + ICONS.headphones + esc(this.tr('listeners')) + ' · ' + listeners.length + '</span>' +
                    '<span class="car-pip-faces">' + shown.map((m) => '<span title="' + esc(nameOf(m)) + '">' + avatarHtml(m, 'xs') + '</span>').join('') +
                    (listeners.length > shown.length ? '<span class="car-pip-more">+' + (listeners.length - shown.length) + '</span>' : '') + '</span></div>'
                : '';
            const controls = [];
            if (me && ROLE_SPEAKS[me.role]) {
                const live = !me.self_muted;
                controls.push('<button type="button" class="car-btn ' + (live ? 'car-btn--primary' : 'car-btn--mic-off') + '" data-action="mic" aria-pressed="' + live + '">' +
                    (live ? ICONS.mic : ICONS.micOff) + '<span>' + esc(this.tr(live ? 'mic_on' : 'mic_off')) + '</span></button>');
            } else if (s.can.request_to_speak) {
                controls.push('<button type="button" class="car-btn car-btn--hand' + (me.hand_raised ? ' car-btn--primary is-raised' : '') + '" data-action="hand" aria-pressed="' + Boolean(me.hand_raised) + '">' + ICONS.hand +
                    '<span>' + esc(this.tr(me.hand_raised ? 'lower_hand' : 'raise_hand')) + '</span></button>');
            }
            controls.push('<span class="car-controls-spacer"></span>');
            controls.push('<button type="button" class="car-btn car-btn--icon" data-action="pip-back" title="' + esc(this.tr('pop_in')) + '" aria-label="' + esc(this.tr('pop_in')) + '">' + ICONS.pip + '</button>');
            const armed = Date.now() - pip.leaveArmedAt < 4000;
            controls.push('<button type="button" class="car-btn car-btn--icon' + (armed ? ' car-btn--danger' : '') + '" data-action="pip-leave" title="' + esc(armed ? this.tr('pop_leave_again') : this.tr('leave')) + '" aria-label="' + esc(armed ? this.tr('pop_leave_again') : this.tr('leave')) + '">' +
                ICONS.leave + (armed ? '<span>' + esc(this.tr('pop_leave_confirm')) + '</span>' : '') + '</button>');
            // Only connection problems belong here; other messages stay on the room page.
            const note = this.notice && this.notice.action === 'retry-links' ? '<p class="car-pip-note">' + esc(this.notice.text) + '</p>' : '';
            pip.root.innerHTML =
                '<header class="car-pip-head"><span class="car-badge car-badge--live">' + esc(this.tr('live')) + '</span>' +
                    '<span class="car-pip-title">' + esc(s.room.title) + '</span>' +
                    '<span class="car-pip-count" title="' + esc(this.tr('people_count', { count: s.counts.people })) + '">' + ICONS.users + esc(String(s.counts.people)) + '</span></header>' +
                note +
                '<div class="car-pip-main"><span class="car-pip-section">' + ICONS.mic + esc(this.tr('speakers')) + '</span>' +
                '<ul class="car-pip-people">' + (people || '<li class="car-pip-empty">' + esc(this.tr('empty_stage')) + '</li>') + '</ul>' +
                listenerRow + '</div>' +
                '<div class="car-controls car-pip-controls">' + controls.join('') + '</div>';
            pip.root.querySelectorAll('[data-person]').forEach((node) => node.classList.toggle('is-speaking', this.speaking.has(node.getAttribute('data-person'))));
        }

        async onPipClick(e) {
            const button = e.target.closest('[data-action]');
            if (!button || !this.pip) return;
            switch (button.getAttribute('data-action')) {
                case 'mic': return this.toggleMic();
                case 'hand': return this.action('/hand', { raised: !(this.state.me && this.state.me.hand_raised) });
                case 'pip-back':
                    this.closePip();
                    try { window.focus(); } catch (err) { /* not allowed */ }
                    return;
                case 'pip-leave':
                    // No dialog in the small window: a second tap within a few seconds leaves.
                    if (Date.now() - this.pip.leaveArmedAt < 4000) { await this.leave(false); return; }
                    this.pip.leaveArmedAt = Date.now();
                    this.renderPip();
                    setTimeout(() => this.renderPip(), 4100);
                    return;
                default:
                    return;
            }
        }

        /** Tell other pages of this site (same browser) that this tab is in a room; see audio-rooms-bar.js. */
        announcePresence(force) {
            if (!this.channel) return;
            if (!this.joined || !this.state) {
                if (this.presenceRoom) {
                    this.channel.postMessage({ type: 'left', room: this.presenceRoom, reason: this.status });
                    this.presenceRoom = null;
                    this.presenceSig = null;
                }
                return;
            }
            const s = this.state;
            const me = s.me;
            const info = {
                type: 'room',
                room: s.room.id,
                title: s.room.title,
                url: window.location.href.split('#')[0],
                monitor: Boolean(this.asMonitor),
                speaks: Boolean(me && ROLE_SPEAKS[me.role]),
                muted: Boolean(!me || me.self_muted),
                moderator_muted: Boolean(me && me.moderator_muted),
                speaking: this.speakingNames(),
                speaking_self: Boolean(me && this.speaking.has(me.key)),
                // The microphone can be switched on from another page only when it is already open here (no hidden permission prompt).
                mic_ready: Boolean(this.localStream && this.localStream.getAudioTracks().some((t) => t.readyState === 'live')),
            };
            const sig = JSON.stringify(info);
            if (!force && sig === this.presenceSig && Date.now() - (this.presenceAt || 0) < 2900) return;
            this.presenceSig = sig;
            this.presenceAt = Date.now();
            this.presenceRoom = s.room.id;
            this.channel.postMessage(Object.assign({ at: Date.now() }, info));
        }

        /**
         * Microphone button in the bar on another tab. Turning it on when this tab has not opened the microphone
         * yet would show the browser's permission prompt here, out of sight: only go ahead when the site already
         * has permission (the bar asks for it in its own tab first); otherwise ask the person to come to the room.
         */
        async toggleMicFromElsewhere() {
            const me = this.state && this.state.me;
            if (!me || !ROLE_SPEAKS[me.role]) return;
            const opening = me.self_muted && !(this.localStream && this.localStream.getAudioTracks().some((t) => t.readyState === 'live'));
            if (opening) {
                let state = 'unknown';
                try { state = (await navigator.permissions.query({ name: 'microphone' })).state; } catch (e) { /* not supported */ }
                if (state !== 'granted') {
                    if (this.channel) this.channel.postMessage({ type: 'mic-needs-room', room: this.state.room.id });
                    return;
                }
            }
            this.toggleMic();
        }

        /** Runs after the page's own handlers: a link they already handled (menus, modals) is left alone. */
        keepRoomOnLinkClick(e) {
            if (!this.joined || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
            if (!link || this.el.contains(link) || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
            const raw = (link.getAttribute('href') || '').trim();
            if (raw === '' || raw.startsWith('#') || /^(javascript|mailto|tel):/i.test(raw)) return;
            let url;
            try { url = new URL(link.href, window.location.href); } catch (err) { return; }
            if (url.origin !== window.location.origin) return;
            if (url.pathname === window.location.pathname && url.search === window.location.search) return;
            e.preventDefault();
            window.open(url.href, '_blank');
        }

        /** A bar on another tab of this browser showed this room in the last few seconds. */
        watchedRecently() {
            return Boolean(this.watchedAt && Date.now() - this.watchedAt < 9000);
        }

        /** Names of the others speaking now (for the bar on other tabs; the person themselves is speaking_self). */
        speakingNames() {
            const me = this.state && this.state.me;
            const names = [];
            this.speaking.forEach((key) => {
                const m = this.members().find((x) => x.key === key);
                if (m && !(me && key === me.key)) names.push(m.name);
            });
            return names.slice(0, 3);
        }

        /**
         * Replaced by another tab of this same browser: watch that tab. When it is closed (or its check-ins stop,
         * as when a phone discards it) without the person leaving, take the room back here. Never for a takeover
         * from another device, and only for half an hour.
         */
        watchForTakeBack() {
            this.stopTakeBack();
            const started = Date.now();
            this.takeBack = { seenAt: started };
            this.takeBack.timer = setInterval(() => {
                if (this.status !== 'replaced' || Date.now() - started > 30 * 60 * 1000) { this.stopTakeBack(); return; }
                if (Date.now() - this.takeBack.seenAt > 8000) this.maybeTakeBack({ room: this.state.room.id });
            }, 2000);
        }

        stopTakeBack() {
            if (this.takeBack) clearInterval(this.takeBack.timer);
            this.takeBack = null;
        }

        /**
         * This tab was replaced by another tab of this browser, and that tab has now been closed (not left):
         * take the room back here, unless the other tab was only reloading (it rejoins by itself).
         */
        maybeTakeBack(msg) {
            if (!this.takeBack || this.status !== 'replaced' || !this.state || msg.room !== this.state.room.id || this.state.room.status === 'ended') return;
            if (this.takeBack.pending) return;
            this.takeBack.pending = true;
            clearTimeout(this.takeBackTimer);
            this.takeBackTimer = setTimeout(() => {
                const check = new BroadcastChannel('creators-audio-rooms');
                let answered = false;
                check.onmessage = (e) => { if (e.data && e.data.type === 'room' && e.data.room === msg.room) answered = true; };
                if (this.takeBack) this.takeBack.pending = false;
                check.postMessage({ type: 'ping' });
                setTimeout(() => {
                    check.close();
                    if (answered || this.status !== 'replaced') return;
                    this.stopTakeBack();
                    this.notice = null;
                    this.join(Boolean(this.asMonitor), 'take_back');
                }, 1200);
            }, 2500);
        }

        onChannelMessage(msg) {
            if (msg && !this.joined && this.takeBack && this.state && msg.room === this.state.room.id) {
                if (msg.type === 'room') this.takeBack.seenAt = Date.now();
                // Closed: take the room back. Left on purpose (or removed, ended…): stay out.
                if (msg.type === 'left') { if (msg.reason === 'closed') this.maybeTakeBack(msg); else this.stopTakeBack(); }
                return;
            }
            if (!msg || !this.joined || !this.state) return;
            if (msg.type === 'ping') { this.announcePresence(true); return; }
            if (msg.type === 'watching' && msg.room === this.state.room.id) { this.watchedAt = Date.now(); return; }
            if (msg.type === 'taken-over' && msg.room === this.state.room.id) {
                this.handleError({ code: 'replaced', body: {} });
                this.watchForTakeBack();
                return;
            }
            if (msg.type !== 'command' || msg.room !== this.state.room.id) return;
            if (msg.action === 'mic') this.toggleMicFromElsewhere();
            if (msg.action === 'leave') this.leave(false);
        }

        closePeer(key, notify) {
            const peer = this.peers.get(key);
            if (!peer) return;
            this.peers.delete(key);
            clearTimeout(peer.outboxTimer);
            clearTimeout(peer.watchdog);
            try { peer.pc.close(); } catch (e) { /* already closed */ }
            if (peer.audio) { peer.audio.srcObject = null; peer.audio.remove(); }
            if (peer.analyser) peer.analyser.source.disconnect();
            this.speaking.delete(key);
            if (notify && this.joined) this.signal(key, 'bye', { sig: peer.signature });
        }

        closeAllPeers() {
            Array.from(this.peers.keys()).forEach((key) => this.closePeer(key, false));
            this.closeSfuPublisher(false);
            this.closeSfuReceiver();
            this.sfuSpareSession = null;
        }

        // Connection setup messages to one person go out in order. If the server is briefly busy or
        // unreachable (5xx, 429, network), a message is retried a few times instead of being lost, which
        // used to leave a half-made audio link until the watchdog rebuilt it.
        signal(to, type, payload) {
            const body = { to, type, payload: JSON.stringify(payload) };
            const previous = this.outbox.get(to) || Promise.resolve();
            const next = previous.then(() => this.sendSignal(body));
            this.outbox.set(to, next);
            next.then(() => { if (this.outbox.get(to) === next) this.outbox.delete(to); });
            return next;
        }

        async sendSignal(body) {
            const waits = [300, 800, 1600, 3000];
            for (let attempt = 0; ; attempt++) {
                try {
                    const reply = await this.api.request('POST', '/signal', Object.assign({ since: this.cursor }, body));
                    if (this.joined) await this.consume(reply);
                    return;
                } catch (e) {
                    if (e instanceof ApiError && ['replaced', 'removed', 'room_ended', 'session_expired'].includes(e.code)) {
                        this.onSyncError(e);
                        return;
                    }
                    const passing = !(e instanceof ApiError) || e.status >= 500 || e.status === 429;
                    if (!passing || attempt >= waits.length || !this.joined) return;
                    await sleep(waits[attempt]);
                }
            }
        }

        // ─── Speaking indicators ───────────────────────────────────────────

        meterStream(key, stream) {
            if (!this.audioContext) return;
            try {
                const source = this.audioContext.createMediaStreamSource(stream);
                const analyser = this.audioContext.createAnalyser();
                analyser.fftSize = 512;
                source.connect(analyser);
                const target = key === '__me' ? this : (this.sfuAudios.get(key) || this.peers.get(key));
                if (target) target.analyser = { source, analyser, data: new Uint8Array(analyser.fftSize) };
            } catch (e) { /* metering is optional */ }
        }

        /** Audio level reported by WebRTC itself for a remote speaker (0–1), or 0 if unknown/stale. */
        remoteLevel(peer) {
            let best = 0;
            (peer.receiver ? [peer.receiver] : peer.pc.getReceivers()).forEach((receiver) => {
                if (!receiver.getSynchronizationSources) return;
                receiver.getSynchronizationSources().forEach((source) => {
                    const fresh = source.timestamp == null || performance.now() - source.timestamp < 1000 || Date.now() - source.timestamp < 1000;
                    if (fresh && typeof source.audioLevel === 'number') best = Math.max(best, source.audioLevel);
                });
            });
            return best;
        }

        /**
         * Average level of a remote speaker since the previous check, from the receiver's
         * energy counters. Unlike a snapshot it also catches short sounds between checks.
         */
        async energyLevel(peer) {
            const receiver = peer.receiver || peer.pc.getReceivers()[0];
            if (peer.energyPending || !receiver || !receiver.getStats) return 0;
            peer.energyPending = true;
            try {
                let current = null;
                (await receiver.getStats()).forEach((r) => {
                    if (r.type === 'inbound-rtp' && typeof r.totalAudioEnergy === 'number') current = { energy: r.totalAudioEnergy, duration: r.totalSamplesDuration };
                });
                const previous = peer.energy;
                peer.energy = current;
                if (!current || !previous || !(current.duration > previous.duration)) return 0;
                return Math.sqrt(Math.max(0, current.energy - previous.energy) / (current.duration - previous.duration));
            } catch (e) {
                return 0;
            } finally {
                peer.energyPending = false;
            }
        }

        /** Level of the microphone being sent (0–1), from the first connection's statistics; 0 if unknown. */
        async sentLevel() {
            if (this.sentLevelPending) return 0;
            const peer = Array.from(this.peers.values()).find((p) => p.pc.getSenders().some((sender) => sender.track));
            if (!peer) return 0;
            this.sentLevelPending = true;
            try {
                let level = 0;
                (await peer.pc.getStats()).forEach((r) => {
                    if (r.type === 'media-source' && r.kind === 'audio' && typeof r.audioLevel === 'number') level = Math.max(level, r.audioLevel);
                });
                return level;
            } catch (e) {
                return 0;
            } finally {
                this.sentLevelPending = false;
            }
        }

        startLevelMeter() {
            clearInterval(this.levelTimer);
            this.heardAt = new Map(); // key -> last time sound was detected
            const HOLD_MS = 600;       // keeps the ring steady between words
            const rms = (meter) => {
                meter.analyser.getByteTimeDomainData(meter.data);
                let sum = 0;
                for (let i = 0; i < meter.data.length; i++) { const v = (meter.data[i] - 128) / 128; sum += v * v; }
                return Math.sqrt(sum / meter.data.length);
            };
            this.levelTimer = setInterval(() => {
                // Hidden tab: only keep measuring while the mini player or a bar on another tab shows it.
                if (document.hidden && !this.pip && !this.watchedRecently()) return;
                const me = this.state && this.state.me;
                const now = Date.now();
                const audioPeers = this.transportMode === 'sfu' ? this.sfuAudios : this.peers;
                audioPeers.forEach((peer, key) => {
                    if (!peer.audio || peer.audio.muted) return;
                    if (this.remoteLevel(peer) > 0.02 || (peer.analyser && rms(peer.analyser) > 0.04)) this.heardAt.set(key, now);
                    // Result lands before the next tick.
                    this.energyLevel(peer).then((level) => { if (level > 0.02) this.heardAt.set(key, Date.now()); });
                });
                if (me && !me.self_muted) {
                    // Own voice: from the page's audio meter, which browsers keep paused until someone clicks on this
                    // page (it may never happen: "Go live" joins by itself, the bar can switch the microphone on), so
                    // also from what the connections report about the microphone being sent.
                    if (this.analyser && this.audioContext && this.audioContext.state === 'running' && rms(this.analyser) > 0.04) this.heardAt.set(me.key, now);
                    this.sentLevel().then((level) => { if (level > 0.02 && this.state && this.state.me && !this.state.me.self_muted) this.heardAt.set(me.key, Date.now()); });
                }

                // Background tabs only get their timers about once a second: hold longer there, or speech
                // would look like it stops between every word (mini player and bar).
                const hold = document.hidden ? 1600 : HOLD_MS;
                const next = new Set();
                this.heardAt.forEach((at, key) => {
                    const peer = (this.transportMode === 'sfu' ? this.sfuAudios : this.peers).get(key);
                    const audible = me && key === me.key ? !me.self_muted : Boolean(peer && peer.audio && !peer.audio.muted);
                    if (audible && now - at < hold) next.add(key);
                    else if (now - at >= hold) this.heardAt.delete(key);
                });

                const changed = next.size !== this.speaking.size || Array.from(next).some((k) => !this.speaking.has(k));
                if (!changed) return;
                this.speaking = next;
                this.el.querySelectorAll('[data-person]').forEach((node) => {
                    node.classList.toggle('is-speaking', next.has(node.getAttribute('data-person')));
                });
                if (this.pip) this.pip.root.querySelectorAll('[data-person]').forEach((node) => {
                    node.classList.toggle('is-speaking', next.has(node.getAttribute('data-person')));
                });
                this.announcePresence();
            }, 200);
        }

        // ─── Browser lifecycle ─────────────────────────────────────────────

        bindLifecycle() {
            document.addEventListener('visibilitychange', () => {
                if (!document.hidden && this.joined) {
                    // Back on the page: catch up now and resume audio if the browser paused it.
                    if (this.audioContext && this.audioContext.state === 'suspended') this.audioContext.resume().catch(() => {});
                    this.peers.forEach((peer) => { if (peer.audio && peer.audio.paused) this.play(peer.audio); });
                    this.sfuAudios.forEach((peer) => { if (peer.audio && peer.audio.paused) this.play(peer.audio); });
                    this.scheduleSync(0);
                    this.keepAwake();
                }
            });
            window.addEventListener('online', () => {
                if (!this.joined) return;
                this.scheduleSync(0);
                // Back on a network: rebuild dropped SFU links now rather than waiting for them to time out.
                if (this.transportMode === 'sfu') {
                    this.sfuRebuilds = 0;
                    if (this.sfuPublisher && ['disconnected', 'failed'].includes(this.sfuPublisher.pc.connectionState)) {
                        this.closeSfuPublisher(true);
                        setTimeout(() => this.attachLocalTrack(), 300);
                    }
                    if (this.sfuReceiver && ['disconnected', 'failed'].includes(this.sfuReceiver.pc.connectionState)) {
                        this.closeSfuReceiver();
                        setTimeout(() => this.reconcileSfu(), 300);
                    }
                }
            });
            window.addEventListener('offline', () => { if (this.joined) this.setStatus('offline'); });
            window.addEventListener('pagehide', (e) => {
                if (this.joined && !e.persisted) {
                    // Still "in the room" for this tab: a reload goes straight back in (resumeAfterReload).
                    this.rememberInRoom();
                    this.api.request('POST', '/leave', {}, { keepalive: true }).catch(() => {});
                }
            });
        }

        // ─── Actions ───────────────────────────────────────────────────────

        async action(path, body) {
            this.touchActivity();
            try {
                const requestedAt = Date.now();
                const state = await this.api.request('POST', path, body || {});
                this.setState(state, requestedAt);
                this.render();
                this.reconcilePeers();
                return state;
            } catch (e) {
                this.handleError(e);
                return null;
            }
        }

        async onClick(e) {
            if (this.audioBlocked || (this.audioContext && this.audioContext.state !== 'running')) this.unlockAudio();
            if (this.dialog && e.target.hasAttribute && e.target.hasAttribute('data-dialog-backdrop')) { this.closeDialog(false); return; }
            // A click anywhere outside the open member menu closes it (its own toggle button handles itself).
            if (this.openMenu && !e.target.closest('.car-menu') && !e.target.closest('[data-action="menu"]')) {
                this.openMenu = null;
                this.render();
                if (!e.target.isConnected) return;
            }
            const button = e.target.closest('[data-action]');
            if (!button || !this.el.contains(button)) return;
            const action = button.getAttribute('data-action');
            const target = button.getAttribute('data-target');
            const name = button.getAttribute('data-name') || '';

            switch (action) {
                case 'join': return this.join(false);
                case 'join-monitor': return this.join(true);
                case 'leave':
                    if (await this.confirmLeave()) await this.leave(false);
                    return;
                case 'start':
                    this.unlockAudio();
                    return this.action('/start');
                case 'end':
                    if (await this.confirm(this.tr('end_confirm'), this.tr('end'))) await this.action('/end');
                    return;
                case 'extend': {
                    const state = await this.action('/extend');
                    if (state) {
                        this.notice = { kind: 'ok', text: this.tr('extended', { minutes: state.room.time_limit_minutes || '' }) };
                        this.render();
                    }
                    return;
                }
                case 'mic': return this.toggleMic();
                case 'pip': return this.pip ? this.closePip() : this.openPip();
                case 'hand': {
                    const raised = Boolean(this.state.me && this.state.me.hand_raised);
                    const ok = raised
                        ? await this.confirm(this.tr('lower_hand_confirm'), this.tr('lower_hand'), { tone: 'primary', cancelLabel: this.tr('keep_request') })
                        : await this.confirm(this.tr('raise_hand_confirm'), this.tr('raise_hand'), { tone: 'primary', body: this.tr('raise_hand_confirm_body') });
                    if (ok) await this.action('/hand', { raised: !raised });
                    return;
                }
                case 'invite-accept': return this.action('/invitation', { accept: true });
                case 'invite-decline': return this.action('/invitation', { accept: false });
                case 'show-requests': {
                    const first = this.el.querySelector('#' + this.uid + '-req [data-action="approve_speaker"]');
                    if (first) { first.scrollIntoView({ block: 'center', behavior: 'smooth' }); first.focus({ preventScroll: true }); }
                    return;
                }
                case 'unlock-audio': this.unlockAudio(); this.render(); return;
                case 'reload': window.location.reload(); return;
                case 'retry-links': return this.retryLinks();
                case 'diag': this.showDiag = this.diagnostics && !this.showDiag; this.render(); return;
                case 'dismiss': this.notice = null; this.render(); return;
                case 'dialog-confirm': return this.closeDialog(true);
                case 'dialog-cancel': return this.closeDialog(false);
                case 'menu':
                    this.openMenu = this.openMenu === target ? null : target;
                    this.menuJustOpened = Boolean(this.openMenu);
                    this.render();
                    return;
                case 'remove':
                case 'ban':
                    this.closeMenu();
                    if (!(await this.confirm(this.tr(action + '_confirm', { name }), this.tr(action)))) return;
                    return this.action('/moderate', { action, target });
                default:
                    if (['approve_speaker', 'invite_speaker', 'cancel_invite', 'decline_request', 'make_co_host', 'demote', 'mute', 'allow_unmute'].includes(action)) {
                        this.closeMenu();
                        return this.action('/moderate', { action, target });
                    }
            }
        }

        /** Explains what leaving means for a host (handover, or the room ending without one). */
        confirmLeave() {
            const s = this.state;
            const me = s && s.me;
            if (!this.joined || !me) return Promise.resolve(true);
            let body = '';
            let tone = 'primary';
            if (me.role === 'host') {
                const next = (s.hosts || []).find((m) => m.role === 'co_host' && m.key !== me.key);
                if (next) body = this.tr('leave_confirm_handover', { name: next.name });
                else { body = this.tr('leave_confirm_host'); tone = 'danger'; }
            }
            return this.confirm(this.tr('leave_confirm'), this.tr('leave'), { tone, body });
        }

        /** Close the member menu and return focus to the person it was opened for. */
        closeMenu() {
            if (!this.openMenu) return;
            this.pendingFocus = '[data-action="menu"][data-target="' + cssEsc(this.openMenu) + '"]';
            this.openMenu = null;
            this.render();
        }

        // ─── Confirmation dialog (replaces window.confirm) ─────────────────

        /** options: { tone: 'danger' | 'primary', body, cancelLabel } */
        confirm(title, confirmLabel, options) {
            if (this.dialog) this.dialog.resolve(false);
            const opts = options || {};
            return new Promise((resolve) => {
                const active = document.activeElement;
                this.dialog = { title, confirmLabel, body: opts.body || '', tone: opts.tone || 'danger', cancelLabel: opts.cancelLabel || '', resolve, returnTo: active && this.el.contains(active) ? active : null };
                this.pendingFocus = '[data-action="dialog-cancel"]';
                this.render();
            });
        }

        closeDialog(result) {
            const dialog = this.dialog;
            if (!dialog) return;
            this.dialog = null;
            this.render();
            if (dialog.returnTo && dialog.returnTo.isConnected) dialog.returnTo.focus({ preventScroll: true });
            dialog.resolve(result);
        }

        renderDialog() {
            if (!this.dialog) return '';
            const id = this.uid + '-dialog';
            return '<div class="car-dialog-backdrop" data-dialog-backdrop><div class="car-dialog" role="alertdialog" aria-modal="true" aria-labelledby="' + id + '">' +
                '<p class="car-dialog-title" id="' + id + '">' + esc(this.dialog.title) + '</p>' +
                (this.dialog.body ? '<p class="car-dialog-body">' + esc(this.dialog.body) + '</p>' : '') +
                '<div class="car-dialog-actions">' +
                    '<button type="button" class="car-btn" data-action="dialog-cancel">' + esc(this.dialog.cancelLabel || this.tr('cancel')) + '</button>' +
                    '<button type="button" class="car-btn ' + (this.dialog.tone === 'primary' ? 'car-btn--primary' : 'car-btn--danger-solid') + '" data-action="dialog-confirm">' + esc(this.dialog.confirmLabel) + '</button>' +
                '</div></div></div>';
        }

        // ─── Keyboard ──────────────────────────────────────────────────────

        onKeydown(e) {
            if (this.dialog) {
                if (e.key === 'Escape') { e.preventDefault(); this.closeDialog(false); return; }
                if (e.key === 'Tab') {
                    // Keep focus inside the dialog.
                    const buttons = Array.from(this.el.querySelectorAll('.car-dialog button'));
                    const i = buttons.indexOf(document.activeElement);
                    const next = e.shiftKey ? (i <= 0 ? buttons.length - 1 : i - 1) : (i + 1) % buttons.length;
                    e.preventDefault();
                    if (buttons[next]) buttons[next].focus();
                }
                return;
            }
            if (!this.openMenu) return;
            if (e.key === 'Escape') { e.preventDefault(); this.closeMenu(); return; }

            const menu = this.el.querySelector('.car-menu');
            if (!menu) return;
            if (e.key === 'Tab') { this.closeMenu(); return; } // focus moves on from the menu button
            const items = Array.from(menu.querySelectorAll('[role="menuitem"]'));
            if (!items.length) return;
            const i = items.indexOf(document.activeElement);
            const move = { ArrowDown: (i + 1) % items.length, ArrowUp: (i <= 0 ? items.length : i) - 1, Home: 0, End: items.length - 1 }[e.key];
            if (move === undefined) return;
            e.preventDefault();
            items[move].focus();
        }

        announce(text, visible) {
            const live = this.el.querySelector('[data-live]');
            if (live) live.textContent = text;
            // Visible messages never hide an error the participant has not dismissed.
            if (visible && !(this.notice && this.notice.kind === 'error')) { this.notice = { kind: 'ok', text }; this.render(); }
        }

        /**
         * Passing messages ("You are now the host", "A host muted you") hide by themselves.
         * Errors, messages with a button and room-state messages stay until dismissed.
         */
        scheduleNoticeHide() {
            const n = this.notice;
            if (!n || n === this.noticeTimerFor) return;
            clearTimeout(this.noticeTimer);
            this.noticeTimerFor = n;
            // Errors fade too: the participant has read them by then, and the log keeps the detail.
            if (n.sticky || n.action) return;
            this.noticeTimer = setTimeout(() => {
                if (this.notice !== n) return;
                // Leave it while the pointer or keyboard focus is on it; try again shortly.
                const banner = this.el.querySelector('.car-banner--notice');
                if (banner && (banner.matches(':hover') || banner.contains(document.activeElement))) {
                    this.noticeTimerFor = null;
                    this.scheduleNoticeHide();
                    return;
                }
                this.notice = null;
                this.render();
            }, n.kind === 'ok' ? 5000 : (n.kind === 'error' ? 10000 : 8000));
        }

        // ─── Rendering ─────────────────────────────────────────────────────

        /** Selector for the focused control, so focus survives a re-render. */
        focusedSelector() {
            const active = document.activeElement;
            if (!active || !this.el.contains(active) || active === this.el) return null;
            const action = active.getAttribute('data-action');
            if (!action) return null;
            const target = active.getAttribute('data-target');
            return '[data-action="' + cssEsc(action) + '"]' + (target ? '[data-target="' + cssEsc(target) + '"]' : '');
        }

        render() {
            if (!this.state) {
                this.el.innerHTML = this.notice ? this.renderBanner()
                    : '<div class="car-loading" role="status">' + esc(this.tr('state_connecting')) + '</div>';
                this.el.innerHTML += this.liveRegion();
                return;
            }
            const focus = this.pendingFocus || this.focusedSelector();
            this.pendingFocus = null;
            const s = this.state;
            const room = s.room;
            const statusBadge = room.status === 'live'
                ? '<span class="car-badge car-badge--live">' + esc(this.tr('live')) + '</span>'
                : '<span class="car-badge">' + esc(this.tr(room.status === 'ended' ? 'ended' : 'scheduled')) + '</span>';

            const meta = [];
            if (s.host) meta.push('<span class="car-meta-host">' + avatarHtml(s.host, 'xs') + esc(this.tr('hosted_by', { name: s.host.name })) + '</span>');
            if (room.status === 'live') {
                meta.push('<span class="car-meta-item">' + ICONS.clock + '<span data-live-for="' + esc(room.started_at || '') + '">' + esc(liveFor(room.started_at, this.t)) + '</span></span>');
                if (room.ends_at) {
                    const extend = this.joined && s.can && s.can.extend && this.closingSoon()
                        ? '<button type="button" class="car-btn car-btn--small car-btn--primary car-extend" data-action="extend">' + esc(this.tr('extend', { minutes: room.time_limit_minutes || '' })) + '</button>'
                        : '';
                    meta.push('<span class="car-meta-item car-meta-item--deadline' + (this.closingSoon() ? ' is-closing' : '') + '"><span data-ends-at="' + esc(room.ends_at) + '">' + esc(endsIn(room.ends_at, this.t)) + '</span>' + extend + '</span>');
                }
                meta.push('<span class="car-meta-item">' + ICONS.users + esc(this.tr('people_count', { count: s.counts.people })) + '</span>');
            }
            if (room.audience_label) meta.push('<span class="car-meta-item">' + ICONS.lock + esc(this.tr('for_audience', { names: room.audience_label })) + '</span>');

            const audio = Array.from(this.el.querySelectorAll('audio'));
            // The same live-region node is kept, so screen readers neither miss nor repeat announcements.
            const live = this.el.querySelector('[data-live]');
            const opening = this.menuJustOpened;
            this.el.innerHTML =
                '<header class="car-header"><div class="car-header-top"><div class="car-header-main">' +
                    '<h2 class="car-title">' + esc(room.title) + '</h2>' +
                    (meta.length ? '<div class="car-meta car-meta--dots">' + meta.join('') + '</div>' : '') +
                '</div>' + statusBadge + '</div>' +
                (room.description ? '<p class="car-description">' + esc(room.description) + '</p>' : '') +
                this.renderMonitorNote() +
                '</header>' +
                this.renderBanner() +
                this.renderInvitation() +
                '<div class="car-body">' + this.renderSections() + this.renderDiagnostics() + '</div>' +
                this.renderControls() +
                (live ? '' : this.liveRegion()) +
                this.renderDialog();
            // Keep playing audio elements across re-renders.
            if (live) this.el.appendChild(live);
            audio.forEach((a) => this.el.appendChild(a));
            this.el.querySelectorAll('[data-person]').forEach((node) => {
                node.classList.toggle('is-speaking', this.speaking.has(node.getAttribute('data-person')));
            });
            this.placeMenu();
            if (this.showDiag) {
                this.refreshDiagnostics();
                if (!this.diagTimer) this.diagTimer = setInterval(() => this.refreshDiagnostics(), 2000);
            } else if (this.diagTimer) {
                clearInterval(this.diagTimer);
                this.diagTimer = null;
            }
            if (focus && !opening) {
                const node = this.el.querySelector(focus);
                if (node) node.focus({ preventScroll: true });
            }
            this.afterRender();
        }

        /** Keep an open member menu on screen (flip it toward the other edge near the side of the page). */
        placeMenu() {
            const menu = this.el.querySelector('.car-menu');
            if (!menu) return;
            const rect = menu.getBoundingClientRect();
            const rtl = window.getComputedStyle(this.el).direction === 'rtl';
            if (rtl ? rect.left < 8 : rect.right > window.innerWidth - 8) menu.classList.add('car-menu--flip');
            if (rect.bottom > window.innerHeight - 8 && rect.height < menu.parentElement.getBoundingClientRect().top - 8) menu.classList.add('car-menu--up');
            if (this.menuJustOpened) {
                // Focus the first item only when the menu opens, not on every refresh.
                this.menuJustOpened = false;
                const first = menu.querySelector('[role="menuitem"]');
                if (first) first.focus({ preventScroll: true });
            }
        }

        liveRegion() {
            return '<div class="car-sr" aria-live="polite" data-live></div>';
        }

        renderBanner() {
            const parts = [];
            const status = {
                reconnecting: ['warn', 'state_reconnecting'], offline: ['warn', 'state_offline'],
            }[this.status];
            if (status) parts.push(this.banner(status[0], this.tr(status[1])));
            if (this.audioBlocked && this.joined) {
                parts.push(this.banner('warn', this.tr('audio_blocked'), '<button type="button" class="car-btn car-btn--small car-btn--primary" data-action="unlock-audio">' + ICONS.play + esc(this.tr('audio_blocked')) + '</button>'));
            }
            if (this.notice) {
                const actions = [];
                if (this.notice.action === 'retry-links') {
                    actions.push('<button type="button" class="car-btn car-btn--small car-btn--primary" data-action="retry-links">' + esc(this.tr('retry')) + '</button>');
                    if (this.diagnostics) actions.push('<button type="button" class="car-btn car-btn--small" data-action="diag">' + esc(this.tr('connection_details')) + '</button>');
                }
                if (this.notice.action === 'reload') {
                    actions.push('<button type="button" class="car-btn car-btn--small car-btn--primary" data-action="reload">' + esc(this.tr('refresh')) + '</button>');
                }
                if (this.notice.action === 'extend' && this.state && this.state.can && this.state.can.extend) {
                    actions.push('<button type="button" class="car-btn car-btn--small car-btn--primary" data-action="extend">' + esc(this.tr('extend', { minutes: this.state.room.time_limit_minutes || '' })) + '</button>');
                }
                const login = safeUrl(this.config.login_url);
                if (this.notice.action === 'sign_in' && login) {
                    actions.push('<a class="car-btn car-btn--small car-btn--primary" href="' + esc(login) + '">' + esc(this.tr('sign_in')) + '</a>');
                }
                actions.push('<button type="button" class="car-btn car-btn--small" data-action="dismiss" aria-label="' + esc(this.tr('dismiss')) + '">×</button>');
                parts.push(this.banner(this.notice.kind, this.notice.text, '<div class="car-banner-actions">' + actions.join('') + '</div>', 'car-banner--notice'));
                this.scheduleNoticeHide();
            }
            return parts.join('');
        }

        renderDiagnostics() {
            if (!this.showDiag) return '';
            return '<section class="car-diag" aria-label="' + esc(this.tr('connection_details')) + '"><p class="car-diag-title">' + esc(this.tr('connection_details')) +
                ' <button type="button" class="car-btn car-btn--small" data-action="diag">×</button></p><div data-diag-body>…</div></section>';
        }

        /** Per link: state, route type, candidates gathered and traffic. Refreshed while the panel is open. */
        async refreshDiagnostics() {
            const body = this.el.querySelector('[data-diag-body]');
            if (!body || !this.state) return;
            let stun = false, relay = false;
            const rows = [];
            for (const [key, peer] of Array.from(this.peers.entries())) {
                const member = this.members().find((m) => m.key === key);
                const types = Array.from(peer.candidateTypes);
                if (types.indexOf('srflx') !== -1) stun = true;
                if (types.indexOf('relay') !== -1) relay = true;
                let via = '—', inBytes = 0, outBytes = 0;
                try {
                    const stats = await peer.pc.getStats();
                    let pair = null;
                    stats.forEach((r) => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = stats.get(r.selectedCandidatePairId); });
                    if (!pair) stats.forEach((r) => { if (r.type === 'candidate-pair' && (r.selected || r.nominated) && r.state === 'succeeded') pair = r; });
                    if (pair) {
                        const l = stats.get(pair.localCandidateId), r = stats.get(pair.remoteCandidateId);
                        via = ((l && l.candidateType) || '?') + ' → ' + ((r && r.candidateType) || '?');
                    }
                    stats.forEach((r) => {
                        if (r.type === 'inbound-rtp' && r.kind === 'audio') inBytes += r.bytesReceived || 0;
                        if (r.type === 'outbound-rtp' && r.kind === 'audio') outBytes += r.bytesSent || 0;
                    });
                } catch (e) { /* stats unavailable */ }
                rows.push('<div class="car-diag-row"><strong>' + esc(member ? member.name : key) + '</strong> · ' + esc(linkState(peer.pc)) + ' / ice ' + esc(peer.pc.iceConnectionState) +
                    ' · ' + esc(via) + ' · ' + esc(types.length ? types.join(', ') : this.tr('diag_none_yet')) + ' · ↓' + kb(inBytes) + ' ↑' + kb(outBytes) +
                    ' · ' + esc(this.tr('diag_attempt', { n: peer.attempt })) + (peer.restarts ? ' +ice' : '') + (peer.initiator ? ' · offer' : ' · answer') + '</div>');
            }
            if (this.transportMode === 'sfu') {
                for (const [label, endpoint] of [['publish', this.sfuPublisher], ['receive', this.sfuReceiver]]) {
                    if (!endpoint) { rows.push('<div class="car-diag-row">Cloudflare SFU · ' + label + ': not connected</div>'); continue; }
                    let inBytes = 0, outBytes = 0;
                    try {
                        (await endpoint.pc.getStats()).forEach((stat) => {
                            if (stat.type === 'inbound-rtp' && stat.kind === 'audio') inBytes += stat.bytesReceived || 0;
                            if (stat.type === 'outbound-rtp' && stat.kind === 'audio') outBytes += stat.bytesSent || 0;
                        });
                    } catch (e) { /* stats unavailable */ }
                    rows.push('<div class="car-diag-row">Cloudflare SFU · ' + label + ': ' + esc(endpoint.pc.connectionState) + ' · ↓' + kb(inBytes) + ' ↑' + kb(outBytes) + '</div>');
                }
            }
            const yes = this.tr('diag_yes'), no = this.tr('diag_no');
            body.innerHTML = '<div class="car-diag-row">' + esc(this.tr('diag_relay')) + ': <strong>' + esc(this.hasRelay() ? this.tr('diag_configured') : this.tr('diag_not_configured')) + '</strong>' +
                ' · ' + esc(this.tr('diag_stun')) + ': ' + esc(stun ? yes : no) + ' · ' + esc(this.tr('diag_relay_used')) + ': ' + esc(relay ? yes : no) +
                ' · mode ' + esc(this.transportMode) + ' / policy ' + esc(this.iceTransportPolicy) + ' · rejoins ' + this.rejoins.length +
                (this.lastSyncMs ? ' · check-in ' + this.lastSyncMs + ' ms' : '') + '</div>' +
                (rows.length ? rows.join('') : '<div class="car-diag-row">—</div>') +
                '<div class="car-diag-row car-diag-ua">' + esc(navigator.userAgent) + '</div>';
        }

        /** "Monitored by …": monitoring is never hidden from the room. */
        renderMonitorNote() {
            const monitors = this.state.monitors || [];
            if (!monitors.length) return '';
            const names = monitors.slice(0, 2).map((m) => (this.state.me && m.key === this.state.me.key) ? this.tr('you') : m.name);
            if (monitors.length > 2) names.push('+' + (monitors.length - 2));
            return '<p class="car-monitor-note">' + ICONS.eye + '<span>' + esc(this.tr('monitored_by', { names: names.join(', ') })) + '</span></p>';
        }

        /** Shown to someone a host invited to speak or to co-host; nothing changes until they accept. */
        renderInvitation() {
            const me = this.state.me;
            if (!this.joined || !me || !me.invited) return '';
            const coHost = me.invited_role === 'co_host';
            if (coHost ? ['host', 'co_host', 'monitor'].includes(me.role) : me.role !== 'listener') return '';
            const id = this.uid + '-invite';
            return '<div class="car-invite" role="group" aria-labelledby="' + id + '">' +
                '<span class="car-invite-icon">' + (coHost ? ICONS.star : ICONS.invite) + '</span><div class="car-invite-text"><p class="car-invite-title" id="' + id + '">' + esc(this.tr(coHost ? 'co_host_invitation_title' : 'invitation_title')) + '</p>' +
                '<p class="car-invite-body">' + esc(this.tr(coHost ? 'co_host_invitation_body' : 'invitation_body')) + '</p></div>' +
                '<div class="car-invite-actions">' +
                    '<button type="button" class="car-btn car-btn--small" data-action="invite-decline">' + esc(this.tr('not_now')) + '</button>' +
                    '<button type="button" class="car-btn car-btn--small car-btn--primary" data-action="invite-accept">' + (coHost ? ICONS.check : ICONS.mic) + esc(this.tr(coHost ? 'accept_co_host' : 'accept')) + '</button>' +
                '</div></div>';
        }

        banner(kind, text, extra, cls) {
            const icon = { ok: ICONS.check, info: ICONS.info, warn: ICONS.alert, error: ICONS.alert }[kind] || ICONS.info;
            return '<div class="car-banner car-banner--' + esc(kind) + (cls ? ' ' + cls : '') + '" role="' + (kind === 'error' ? 'alert' : 'status') + '"><span class="car-banner-icon">' + icon + '</span><span>' + esc(text) + '</span>' + (extra || '') + '</div>';
        }

        renderSections() {
            const s = this.state;
            const html = [];

            if (s.can.moderate && (s.requests || []).length) {
                const id = this.uid + '-req';
                html.push('<section class="car-section" id="' + id + '" aria-labelledby="' + id + '-title"><h3 class="car-section-title" id="' + id + '-title">' + ICONS.hand + esc(this.tr('requests')) + ' <span class="car-count">' + s.requests.length + '</span></h3><div class="car-requests">' +
                    s.requests.map((m) => '<div class="car-request">' + avatarHtml(m, 'sm') + '<span class="car-request-name">' + esc(m.name) + '</span>' +
                        '<button type="button" class="car-btn car-btn--small car-btn--primary" data-action="approve_speaker" data-target="' + esc(m.key) + '">' + esc(this.tr('approve')) + '</button>' +
                        '<button type="button" class="car-btn car-btn--small" data-action="decline_request" data-target="' + esc(m.key) + '">' + esc(this.tr('decline')) + '</button></div>').join('') +
                    '</div></section>');
            }

            // Everyone who can speak shares one stage, hosts first.
            const stage = [].concat(s.hosts || [], s.speakers || []);
            const stageId = this.uid + '-stage';
            html.push('<section class="car-section car-stage" aria-labelledby="' + stageId + '"><h3 class="car-section-title" id="' + stageId + '">' + ICONS.mic + esc(this.tr('speakers')) +
                ' <span class="car-count">' + stage.length + '</span></h3>' +
                (stage.length
                    ? '<div class="car-grid car-grid--stage">' + stage.map((m) => this.person(m, 'stage')).join('') + '</div>'
                    : '<p class="car-empty">' + esc(this.tr(s.room.status === 'live' ? 'empty_stage' : 'waiting_for_host')) + '</p>') +
                '</section>');

            const listeners = s.listeners || [];
            const listId = this.uid + '-listeners';
            html.push('<section class="car-section" aria-labelledby="' + listId + '"><h3 class="car-section-title" id="' + listId + '">' + ICONS.headphones + esc(this.tr('listeners')) +
                ' <span class="car-count">' + listeners.length + '</span></h3>' +
                (listeners.length
                    ? '<div class="car-grid car-grid--listeners">' + listeners.map((m) => this.person(m, 'compact')).join('') + '</div>'
                    : '<p class="car-empty">' + esc(this.tr('empty_listeners')) + '</p>') +
                '</section>');
            return html.join('');
        }

        person(m, variant) {
            const s = this.state;
            const me = s.me;
            const isMe = me && m.key === me.key;
            const speaks = ROLE_SPEAKS[m.role];
            const roleLabel = m.role === 'host' || m.role === 'co_host' ? this.tr(m.role) : '';
            const badges = [];
            if (speaks && (m.self_muted || m.moderator_muted)) {
                badges.push('<span class="car-icon-badge car-icon-badge--' + (m.moderator_muted ? 'danger' : 'muted') + '" title="' + esc(this.tr(m.moderator_muted ? 'muted_by_host' : 'muted')) + '">' + ICONS.micOff + '</span>');
            } else if (speaks) {
                badges.push(SPEAKING_BARS);
            }
            const link = this.linkStatus(m);
            if (link === 'linking') badges.push('<span class="car-icon-badge car-icon-badge--link car-icon-badge--linking" title="' + esc(this.tr('link_connecting')) + '"><i></i></span>');
            else if (link === 'failed') badges.push('<span class="car-icon-badge car-icon-badge--link car-icon-badge--unreachable" title="' + esc(this.tr('link_failed')) + '">' + ICONS.alert + '</span>');
            const invitedLabel = m.invited_role === 'co_host' ? 'co_host_invited_badge' : 'invited_badge';
            if (m.hand_raised) badges.push('<span class="car-icon-badge car-icon-badge--hand" title="' + esc(this.tr('hand_raised')) + '">' + ICONS.hand + '</span>');
            else if (m.invited) badges.push('<span class="car-icon-badge car-icon-badge--invite" title="' + esc(this.tr(invitedLabel)) + '">' + (m.invited_role === 'co_host' ? ICONS.star : ICONS.invite) + '</span>');

            const canAct = s.can.moderate && !isMe && m.role !== 'monitor' && !(m.role === 'host' && !['host', 'monitor'].includes(me.role));
            const states = [m.hand_raised ? this.tr('hand_raised') : (m.invited ? this.tr(invitedLabel) : '')].filter(Boolean);
            const label = esc(m.name) + (isMe ? ' (' + esc(this.tr('you')) + ')' : '') + (roleLabel ? ', ' + esc(roleLabel) : '') + (states.length ? ', ' + esc(states.join(', ')) : '');
            // Moderators open the member menu from the card (it has a "View profile" item); others get a plain link.
            const profile = !canAct && !isMe ? safeUrl(m.profile_url) : null;
            const nameText = esc(isMe ? this.tr('you') : m.name);

            let html = '<div class="car-person car-person--' + (variant || 'stage') + (m.connected === false ? ' is-disconnected' : '') + (m.invited ? ' is-invited' : '') + '" data-person="' + esc(m.key) + '">' +
                avatarHtml(m, variant === 'compact' ? 'md' : 'lg', badges.join('')) +
                (profile
                    ? '<a class="car-person-name" href="' + esc(profile) + '" target="_blank" rel="noopener noreferrer" title="' + esc(this.tr('view_profile')) + ': ' + esc(m.name) + '">' + nameText + '</a>'
                    : '<span class="car-person-name" title="' + esc(m.name) + '">' + nameText + '</span>') +
                // Only in the state for viewers the app allows (see details_visible_to_types).
                (m.details ? '<span class="car-person-details" title="' + esc(m.details) + '">' + esc(m.details) + '</span>' : '') +
                (roleLabel ? '<span class="car-role-chip' + (m.role === 'host' ? ' car-role-chip--host' : '') + '">' + (m.role === 'host' ? ICONS.crown : ICONS.star) + esc(roleLabel) + '</span>' : '');

            if (canAct) {
                html += '<button type="button" class="car-person-menu" data-action="menu" data-target="' + esc(m.key) + '" aria-haspopup="true" aria-expanded="' + (this.openMenu === m.key) + '" aria-label="' + esc(this.tr('actions_for', { name: m.name })) + '"></button>';
                if (this.openMenu === m.key) html += this.menu(m);
            } else {
                html = html.replace('class="car-person', 'aria-label="' + label + '" class="car-person');
            }
            return html + '</div>';
        }

        menu(m) {
            const s = this.state;
            const labels = { approve_speaker: 'approve', invite_speaker: 'invite' };
            const btn = (action, cls) => '<button type="button" role="menuitem" tabindex="-1"' + (cls ? ' class="' + cls + '"' : '') + ' data-action="' + action + '" data-target="' + esc(m.key) + '" data-name="' + esc(m.name) + '">' + esc(this.tr(labels[action] || action)) + '</button>';
            const items = [];
            const profile = safeUrl(m.profile_url);
            if (profile) items.push('<a role="menuitem" tabindex="-1" href="' + esc(profile) + '" target="_blank" rel="noopener noreferrer">' + esc(this.tr('view_profile')) + '</a><div class="car-menu-sep" role="separator"></div>');
            // Any open invitation (to speak or to co-host) can be withdrawn; nobody takes a role without accepting.
            if (m.invited) items.push(btn('cancel_invite'));
            if (m.role === 'listener') {
                // A raised hand is consent, so approving promotes; otherwise the listener gets an invitation to accept.
                if (!m.invited && (s.counts.speakers ?? s.counts.voices) < s.room.limits.speakers) items.push(btn(m.hand_raised ? 'approve_speaker' : 'invite_speaker'));
                if (m.hand_raised) items.push(btn('decline_request'));
            }
            const actingAsMonitor = s.me && s.me.role === 'monitor';
            if (ROLE_SPEAKS[m.role] && (m.role !== 'host' || actingAsMonitor)) {
                if (!m.moderator_muted) items.push(btn('mute')); else items.push(btn('allow_unmute'));
            }
            if (ROLE_SPEAKS[m.role] && m.role !== 'host') items.push(btn('demote'));
            if (m.role !== 'co_host' && m.role !== 'host' && !m.invited && m.can_host !== false && s.counts.hosts < s.room.limits.hosts) items.push(btn('make_co_host'));
            items.push('<div class="car-menu-sep" role="separator"></div>');
            items.push(btn('remove', 'is-danger'));
            items.push(btn('ban', 'is-danger'));
            // The card truncates the details line; the menu shows it in full (only viewers the app allows receive it).
            const details = m.details ? '<div class="car-menu-details">' + esc(m.details) + '</div>' : '';
            return '<div class="car-menu" role="menu" aria-label="' + esc(this.tr('actions_for', { name: m.name })) + '"><div class="car-menu-title" aria-hidden="true">' + esc(m.name) + '</div>' + details + items.join('') + '</div>';
        }

        renderControls() {
            const s = this.state;
            const me = s.me;
            const room = s.room;
            const out = [];

            if (!this.joined) {
                if (room.status === 'ended' || ['removed', 'replaced', 'signed_out'].includes(this.status)) return '';
                const isHost = me && (me.role === 'host' || me.role === 'co_host');
                // Without WebRTC there is nothing to join; the notice explains why.
                const canMonitor = Boolean(s.can.monitor);
                if (!window.RTCPeerConnection || !(room.status === 'live' || isHost || canMonitor)) return '';
                const busy = this.status === 'joining';
                // People who already hold a role (or monitor) always get back in; listener places can run out.
                const full = !isHost && !(me && ['speaker', 'monitor'].includes(me.role)) && s.counts.listeners >= room.limits.listeners;
                if (room.status === 'live' || isHost) {
                    out.push('<button type="button" class="car-btn car-btn--primary car-btn--wide" data-action="join"' + (busy || full ? ' disabled' : '') + '>' + ICONS.headphones +
                        esc(busy ? this.tr('joining') : (room.status === 'live' ? this.tr('join') : this.tr('join_as_host'))) + '</button>');
                }
                if (canMonitor && !isHost) {
                    out.push('<button type="button" class="car-btn' + (full || room.status !== 'live' ? ' car-btn--primary' : '') + '" data-action="join-monitor"' + (busy ? ' disabled' : '') + '>' + ICONS.eye + esc(this.tr('join_as_monitor')) + '</button>');
                }
                const hints = [];
                if (full) hints.push(this.tr('room_full_hint'));
                if (canMonitor && !isHost) hints.push(this.tr('monitor_hint'));
                else if (!isHost && !full) hints.push(this.tr('join_hint'));
                // Phones may pause audio in the background; only worth saying on touch devices.
                const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
                if (touch && this.config.background_note !== false) hints.push(this.tr('background_note'));
                if (hints.length) out.push('<p class="car-join-hint">' + hints.map(esc).join(' ') + '</p>');
                return '<div class="car-controls car-controls--join">' + out.join('') + '</div>';
            }

            if (me && ROLE_SPEAKS[me.role]) {
                const live = !me.self_muted;
                out.push('<button type="button" class="car-btn ' + (live ? 'car-btn--primary' : 'car-btn--mic-off') + '" data-action="mic" aria-pressed="' + live + '"' + (this.micStarting ? ' disabled' : '') + '>' +
                    (live ? ICONS.mic : ICONS.micOff) + '<span>' + esc(this.micStarting ? this.tr('mic_starting') : this.tr(live ? 'mic_on' : 'mic_off')) + '</span></button>');
            } else if (s.can.request_to_speak) {
                out.push('<button type="button" class="car-btn car-btn--hand' + (me.hand_raised ? ' car-btn--primary is-raised' : '') + '" data-action="hand" aria-pressed="' + Boolean(me.hand_raised) + '">' + ICONS.hand +
                    '<span>' + esc(this.tr(me.hand_raised ? 'lower_hand' : 'raise_hand')) + '</span></button>');
            }
            if (me && me.role === 'monitor') out.push('<span class="car-chip car-chip--monitor">' + ICONS.eye + esc(this.tr('monitoring')) + '</span>');
            if (s.can.start) out.push('<button type="button" class="car-btn car-btn--primary" data-action="start">' + esc(this.tr('start')) + '</button>');
            const waiting = (s.requests || []).length;
            if (s.can.moderate && waiting) {
                const nudge = Date.now() - this.requestAlertAt < 1500 ? ' is-attention' : '';
                out.push('<button type="button" class="car-btn' + nudge + '" data-action="show-requests" aria-label="' + esc(this.tr('new_requests', { count: waiting })) + '">' + ICONS.hand +
                    '<span class="car-btn-label--hide-sm">' + esc(this.tr('requests')) + '</span><span class="car-btn-count">' + waiting + '</span></button>');
            }

            if (this.pipSupported()) {
                out.push('<button type="button" class="car-btn" data-action="pip" aria-pressed="' + Boolean(this.pip) + '" title="' + esc(this.tr('pop_out_hint')) + '" aria-label="' + esc(this.tr(this.pip ? 'pop_in' : 'pop_out')) + '">' + ICONS.pip +
                    '<span class="car-btn-label--hide-sm">' + esc(this.tr(this.pip ? 'pop_in' : 'pop_out')) + '</span></button>');
            }
            out.push('<span class="car-controls-spacer"></span>');
            if (s.can.end) out.push('<button type="button" class="car-btn car-btn--danger" data-action="end" aria-label="' + esc(this.tr('end')) + '">' + ICONS.end + '<span class="car-btn-label--hide-sm">' + esc(this.tr('end')) + '</span></button>');
            out.push('<button type="button" class="car-btn" data-action="leave">' + ICONS.leave + '<span class="car-btn-label--hide-sm">' + esc(this.tr('leave')) + '</span></button>');
            return '<div class="car-controls" role="toolbar" aria-label="' + esc(this.tr('rooms')) + '">' + out.join('') + '</div>';
        }
    }

    // ─── Create-room form (room list page) ──────────────────────────────────

    /** "Who can join": Everyone vs. chosen audiences, search and a running count. */
    function mountAudiencePicker(form) {
        const picker = form.querySelector('[data-audience-picker]');
        if (!picker) return;
        const everyone = picker.querySelector('[data-audience-everyone]');
        const boxes = () => Array.from(picker.querySelectorAll('input[name="audiences[]"]'));
        const count = picker.querySelector('[data-audience-count]');
        const update = () => {
            const chosen = boxes().filter((b) => b.checked).length;
            // Highlight for browsers without :has().
            picker.querySelectorAll('.car-check').forEach((label) => {
                const input = label.querySelector('input');
                label.classList.toggle('is-checked', Boolean(input && input.checked));
            });
            picker.classList.toggle('is-everyone', Boolean(everyone && everyone.checked));
            if (count) count.textContent = chosen ? fill(picker.getAttribute('data-label-selected'), { count: chosen }) : '';
        };
        picker.addEventListener('change', (e) => {
            if (e.target === everyone && everyone.checked) boxes().forEach((b) => { b.checked = false; });
            if (e.target.name === 'audiences[]' && e.target.checked && everyone) everyone.checked = false;
            if (everyone && !everyone.checked && !boxes().some((b) => b.checked)) everyone.checked = true;
            update();
        });
        const search = picker.querySelector('[data-audience-search]');
        if (search) {
            search.addEventListener('input', () => {
                const q = search.value.trim().toLowerCase();
                picker.querySelectorAll('[data-audience-item]:not([data-remote-item])').forEach((item) => { item.hidden = q !== '' && item.getAttribute('data-search').indexOf(q) === -1; });
                picker.querySelectorAll('[data-audience-list] [data-audience-group]').forEach((group) => { group.hidden = !group.querySelector('[data-audience-item]:not([hidden])'); });
            });
        }
        mountRemoteAudienceSearch(picker, update);
        update();
    }

    /**
     * People looked up on the server as the host types (audiences too large to list, e.g. every
     * student). A match that is ticked moves to "Chosen people" so it stays while the search changes.
     */
    function mountRemoteAudienceSearch(picker, update) {
        const remote = picker.querySelector('[data-audience-remote]');
        if (!remote) return;
        const input = remote.querySelector('[data-audience-remote-input]');
        const results = remote.querySelector('[data-audience-remote-results]');
        const resultsList = remote.querySelector('[data-audience-remote-results-list]');
        const status = remote.querySelector('[data-audience-remote-status]');
        const picked = remote.querySelector('[data-audience-remote-picked]');
        const pickedList = remote.querySelector('[data-audience-remote-picked-list]');
        const api = new Api(remote.getAttribute('data-audience-remote'), null);
        let timer = null;
        let seq = 0;

        const item = (o, checked) => '<label class="car-check" data-audience-item data-remote-item data-search="">' +
            '<input type="checkbox" name="audiences[]" value="' + esc(o.key) + '"' + (checked ? ' checked' : '') + '>' +
            '<span>' + esc(o.label) + (o.group ? '<small>' + esc(o.group) + '</small>' : '') + '</span></label>';

        input.addEventListener('input', () => {
            clearTimeout(timer);
            const q = input.value.trim();
            if (q.length < 2) {
                results.hidden = true;
                status.textContent = q.length ? remote.getAttribute('data-label-hint') : '';
                return;
            }
            timer = setTimeout(async () => {
                const mine = ++seq;
                results.hidden = false;
                status.textContent = remote.getAttribute('data-label-searching');
                try {
                    const data = await api.request('GET', '?q=' + encodeURIComponent(q), undefined, { retry: false });
                    if (mine !== seq) return;
                    const chosen = new Set(Array.from(pickedList.querySelectorAll('input')).map((b) => b.value));
                    const options = (data.options || []).filter((o) => !chosen.has(o.key));
                    resultsList.innerHTML = options.map((o) => item(o, false)).join('');
                    status.textContent = options.length ? '' : remote.getAttribute('data-label-no-results');
                } catch (e) {
                    if (mine === seq) status.textContent = e.message || remote.getAttribute('data-label-no-results');
                }
            }, 300);
        });

        remote.addEventListener('change', (e) => {
            const box = e.target;
            if (!box.matches || !box.matches('input[name="audiences[]"]')) return;
            const row = box.closest('[data-remote-item]');
            if (!row) return;
            if (box.checked && resultsList.contains(row)) {
                pickedList.appendChild(row);
                picked.hidden = false;
            } else if (!box.checked && pickedList.contains(row)) {
                row.remove();
                picked.hidden = pickedList.children.length === 0;
            }
            update();
        });
    }

    function mountCreateForm(form) {
        mountAudiencePicker(form);
        // "Start a room" is a dialog: it closes from its Close and Cancel buttons, Escape, or a tap on the
        // dimmed page behind it; while open the page behind does not scroll and the title field has focus.
        const panel = form.closest('details');
        if (panel) {
            const close = () => {
                panel.open = false;
                const summary = panel.querySelector('summary');
                if (summary) summary.focus({ preventScroll: true });
            };
            panel.addEventListener('click', (e) => {
                // The backdrop is the <details> element's own pseudo-element: a click there targets <details>.
                if (e.target === panel) close();
            });
            form.querySelectorAll('[data-create-close]').forEach((button) => button.addEventListener('click', close));
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && panel.open) close();
            });
            panel.addEventListener('toggle', () => {
                document.body.style.overflow = panel.open ? 'hidden' : '';
                if (panel.open) {
                    const title = form.elements.title;
                    if (title) setTimeout(() => title.focus({ preventScroll: true }), 30);
                }
            });
        }
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const error = form.querySelector('[data-error]');
            const button = form.querySelector('button[type="submit"]');
            if (error) error.textContent = '';
            button.disabled = true;
            try {
                const api = new Api(form.getAttribute('action'), form.getAttribute('data-csrf'));
                const data = await api.request('POST', '', {
                    title: form.elements.title.value,
                    description: form.elements.description ? form.elements.description.value : null,
                    audiences: Array.from(form.querySelectorAll('input[name="audiences[]"]:checked')).map((b) => b.value),
                    start: true,
                });
                if (data.url) window.location.href = data.url + (data.url.indexOf('?') === -1 ? '?' : '&') + 'enter=1';
            } catch (err) {
                const errors = err.body && err.body.errors;
                if (error) error.textContent = errors ? Object.values(errors).flat()[0] : err.message;
                button.disabled = false;
            }
        });
    }

    // ─── Room list (refreshes in the background) ────────────────────────────

    function mountRoomList(el) {
        let config;
        try { config = JSON.parse(el.getAttribute('data-audio-rooms-list')); } catch (e) { return; }
        const t = config.labels || {};
        const api = new Api(config.api, null);
        let last = null;

        const card = (room) => {
            const href = safeUrl(room.url);
            const live = room.status === 'live';
            const top = [live
                ? '<span class="car-badge car-badge--live">' + esc(t.live) + '</span><span class="car-card-time">' + ICONS.clock + '<span data-live-for="' + esc(room.started_at || '') + '">' + esc(liveFor(room.started_at, t)) + '</span></span>'
                : '<span class="car-badge">' + esc(t.scheduled) + '</span>'];
            if (room.is_mine) top.push('<span class="car-chip">' + esc(t.yours) + '</span>');

            const stage = room.stage || [];
            const extra = Math.max(0, (room.stage_count || 0) - stage.length);
            const stack = live && stage.length
                ? '<span class="car-stack" aria-hidden="true">' + stage.map((p) => avatarHtml(p, 'sm')).join('') + (extra ? '<span class="car-stack-more">+' + extra + '</span>' : '') + '</span>'
                : '';
            const host = room.host ? '<span class="car-card-host">' + avatarHtml(room.host, 'xs') + '<span>' + esc(fill(t.hosted_by, { name: room.host.name })) + '</span></span>' : '';
            const action = live ? t.join_short : (room.is_mine ? t.open_room : t.view_room);
            const people = live ? '<span class="car-card-people">' + ICONS.users + esc(fill(t.people_count, { count: room.people })) + '</span>' : '';

            return '<article class="car-card' + (live ? ' is-live' : '') + '">' +
                '<div class="car-card-top">' + top.join('') + '</div>' +
                '<h3 class="car-card-title">' + (href ? '<a class="car-card-link" href="' + esc(href) + '">' + esc(room.title) + '</a>' : esc(room.title)) + '</h3>' +
                (room.description ? '<p class="car-card-description">' + esc(room.description) + '</p>' : '') +
                (room.audience_label ? '<p class="car-card-audience">' + ICONS.lock + '<span>' + esc(fill(t.for_audience || ':names', { names: room.audience_label })) + '</span></p>' : '') +
                host +
                '<div class="car-card-foot">' + stack + people +
                    (href ? '<a class="car-btn car-btn--small' + (live ? ' car-btn--primary' : '') + '" href="' + esc(href) + '" tabindex="-1" aria-hidden="true">' + esc(action) + '</a>' : '') +
                '</div></article>';
        };

        const render = (rooms) => {
            const html = rooms.length
                ? '<div class="car-cards">' + rooms.map(card).join('') + '</div>'
                : '<div class="car-empty-state"><span class="car-empty-icon">' + ICONS.mic + '</span><p class="car-empty-title">' + esc(t.no_rooms) + '</p><p class="car-empty-hint">' + esc(t.no_rooms_hint) + '</p></div>';
            // Skip identical updates so focus and hover are not disturbed.
            if (html !== last) { last = html; el.innerHTML = html; }
        };

        const refresh = async () => {
            if (document.hidden) return;
            try { render((await api.request('GET', '')).rooms || []); } catch (e) { /* keep the current list */ }
        };

        render(config.rooms || []);
        setInterval(refresh, 15000);
        setInterval(() => {
            el.querySelectorAll('[data-live-for]').forEach((node) => { node.textContent = liveFor(node.getAttribute('data-live-for'), t); });
        }, 30000);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    }

    // ─── "Live now" strip (home pages, dashboards) ──────────────────────────

    function mountLiveNow(el) {
        let config;
        try { config = JSON.parse(el.getAttribute('data-audio-rooms-live')); } catch (e) { return; }
        const t = config.labels || {};
        const api = new Api(config.api, null);
        let last = null;

        const item = (room) => {
            const href = safeUrl(room.url);
            const faces = (room.stage || []).slice(0, 3);
            const sub = [room.host ? fill(t.hosted_by, { name: room.host.name }) : '', fill(t.people_count, { count: room.people })].filter(Boolean).join(' · ');
            const tag = href ? 'a' : 'div';
            return '<' + tag + (href ? ' href="' + esc(href) + '"' : '') + ' class="car-live-item">' +
                (faces.length ? '<span class="car-stack" aria-hidden="true">' + faces.map((p) => avatarHtml(p, 'sm')).join('') + '</span>' : '') +
                '<span class="car-live-text"><span class="car-live-title">' + esc(room.title) + '</span><span class="car-live-sub">' + esc(sub) + '</span></span>' +
                '<span class="car-btn car-btn--small car-btn--primary car-live-listen" aria-hidden="true">' + ICONS.headphones + '<span>' + esc(t.listen) + '</span></span>' +
                '</' + tag + '>';
        };

        const render = (rooms) => {
            // The room already open on this page is not advertised again.
            const here = window.location.pathname.replace(/\/$/, '');
            // Phones show fewer, so the strip never pushes the page far down.
            const narrow = window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
            const max = narrow ? Math.min(config.limit || 6, 3) : (config.limit || 6);
            const live = rooms.filter((r) => r.status === 'live' && !(r.url && safeUrl(r.url) && new URL(r.url, window.location.href).pathname.replace(/\/$/, '') === here)).slice(0, max);
            const allLive = rooms.filter((r) => r.status === 'live').length;
            const more = safeUrl(config.all_url) && allLive > live.length
                ? '<a class="car-live-more" href="' + esc(safeUrl(config.all_url)) + '">' + esc(fill(t.see_all, { count: allLive })) + '</a>'
                : '';
            const html = live.length
                ? '<div class="car-live-strip"><div class="car-live-head"><span class="car-live-label"><i></i>' + esc(t.live_now) + '</span>' + more + '</div><div class="car-live-items">' + live.map(item).join('') + '</div></div>'
                : '';
            if (html === last) return;
            last = html;
            el.innerHTML = html;
            el.hidden = !live.length;
        };

        let latest = config.rooms || [];
        const show = (rooms) => { latest = rooms; render(rooms); };
        show(latest);
        if (window.matchMedia) {
            const query = window.matchMedia('(max-width: 640px)');
            const redraw = () => render(latest);
            if (query.addEventListener) query.addEventListener('change', redraw); else if (query.addListener) query.addListener(redraw);
        }
        const refresh = async () => {
            if (document.hidden) return;
            try { show((await api.request('GET', '')).rooms || []); } catch (e) { /* keep what is shown */ }
        };
        setInterval(refresh, 20000);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    }

    function mountAll() {
        document.querySelectorAll('[data-audio-room]:not([data-car-mounted])').forEach((el) => {
            el.setAttribute('data-car-mounted', '');
            try {
                el.audioRoom = new AudioRoom(el, JSON.parse(el.getAttribute('data-audio-room')));
            } catch (e) {
                el.textContent = 'Audio room could not start.';
            }
        });
        document.querySelectorAll('[data-audio-rooms-create]:not([data-car-mounted])').forEach((form) => {
            form.setAttribute('data-car-mounted', '');
            mountCreateForm(form);
        });
        document.querySelectorAll('[data-audio-rooms-live]:not([data-car-mounted])').forEach((strip) => {
            strip.setAttribute('data-car-mounted', '');
            mountLiveNow(strip);
        });
        document.querySelectorAll('[data-audio-rooms-list]:not([data-car-mounted])').forEach((list) => {
            list.setAttribute('data-car-mounted', '');
            mountRoomList(list);
        });
    }

    window.CreatorsAudioRooms = { mount: mountAll, AudioRoom };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountAll);
    else mountAll();
})();
