import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useUiStore = create()(persist((set, get) => ({
    theme: 'night',
    selectedProductId: '',
    forecastHorizonDays: 14,

    setTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        set({ theme });
    },

    toggleTheme() {
        const next = get().theme === 'night' ? 'corporate' : 'night';
        document.documentElement.setAttribute('data-theme', next);
        set({ theme: next });
    },

    setSelectedProductId(selectedProductId) {
        set({ selectedProductId });
    },

    setForecastHorizonDays(forecastHorizonDays) {
        set({ forecastHorizonDays });
    },
}), {
    name: 'pulse-erp-ui',
    partialize: (state) => ({
        theme: state.theme,
        forecastHorizonDays: state.forecastHorizonDays,
    }),
    onRehydrateStorage: () => (state) => {
        if (state?.theme) {
            document.documentElement.setAttribute('data-theme', state.theme);
        }
    },
}));
