import { create } from 'zustand';

let hideTimer = null;

export const useToastStore = create((set) => ({
    notification: null,

    showNotification({ durationMs = 4500, ...rest }) {
        if (hideTimer) {
            clearTimeout(hideTimer);
            hideTimer = null;
        }
        const id = Date.now();
        set({ notification: { id, ...rest } });

        if (durationMs > 0) {
            hideTimer = setTimeout(() => {
                set((state) => (state.notification?.id === id ? { notification: null } : state));
            }, durationMs);
        }
    },

    clearNotification() {
        if (hideTimer) {
            clearTimeout(hideTimer);
            hideTimer = null;
        }
        set({ notification: null });
    },
}));
