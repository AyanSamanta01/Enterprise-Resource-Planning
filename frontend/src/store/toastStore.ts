import { create } from 'zustand';

export interface TopNotification {
  id: number;
  title: string;
  message: string;
  variant: 'success' | 'info' | 'warning';
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastState {
  notification: TopNotification | null;
  showNotification: (payload: Omit<TopNotification, 'id'> & { durationMs?: number }) => void;
  clearNotification: () => void;
}

let hideTimer: ReturnType<typeof setTimeout> | null = null;

export const useToastStore = create<ToastState>((set) => ({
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
