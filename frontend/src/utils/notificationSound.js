const STORAGE_KEY = 'erp_notification_sound_enabled';

let sharedAudioCtx = null;

function getAudioContext() {
    if (typeof window === 'undefined')
        return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx)
        return null;
    if (!sharedAudioCtx) {
        sharedAudioCtx = new AudioCtx();
    }
    return sharedAudioCtx;
}

export function isNotificationSoundEnabled() {
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        return stored === null ? true : stored === 'true';
    }
    catch {
        return true;
    }
}

export function setNotificationSoundEnabled(enabled) {
    try {
        window.localStorage.setItem(STORAGE_KEY, String(Boolean(enabled)));
    }
    catch {
        // ignore storage errors
    }
}

export function unlockNotificationAudio() {
    const ctx = getAudioContext();
    if (!ctx)
        return;
    if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
    }
}

/**
 * Plays a gentle dual-tone Web Audio chime without requiring external audio files.
 */
export async function playNotificationSound(type = 'PRICE_TARGET_REACHED') {
    if (!isNotificationSoundEnabled())
        return false;

    const ctx = getAudioContext();
    if (!ctx)
        return false;

    try {
        if (ctx.state === 'suspended') {
            await ctx.resume();
        }
        const now = ctx.currentTime;

        const isAlertTone = type === 'ADMIN_ROLE_APPLICATION' || type === 'LOW_STOCK_ALERT';
        const notes = isAlertTone
            ? [
                { freq: 880, start: 0, duration: 0.16, peak: 0.11 },
                { freq: 1174.66, start: 0.13, duration: 0.24, peak: 0.12 },
            ]
            : [
                { freq: 783.99, start: 0, duration: 0.15, peak: 0.11 },
                { freq: 1046.5, start: 0.11, duration: 0.28, peak: 0.13 },
            ];

        for (const note of notes) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(note.freq, now + note.start);

            gain.gain.setValueAtTime(0.0001, now + note.start);
            gain.gain.exponentialRampToValueAtTime(note.peak, now + note.start + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

            osc.connect(gain);
            gain.connect(ctx.destination);

            osc.start(now + note.start);
            osc.stop(now + note.start + note.duration + 0.02);
        }

        return true;
    }
    catch {
        return false;
    }
}
