import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ErpTheme = 'night' | 'corporate';

interface UiState {
  theme: ErpTheme;
  selectedProductId: string;
  forecastHorizonDays: number;
  setTheme: (theme: ErpTheme) => void;
  toggleTheme: () => void;
  setSelectedProductId: (id: string) => void;
  setForecastHorizonDays: (days: number) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      theme: 'night',
      selectedProductId: '',
      forecastHorizonDays: 14,

      setTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        set({ theme });
      },

      toggleTheme() {
        const next: ErpTheme = get().theme === 'night' ? 'corporate' : 'night';
        document.documentElement.setAttribute('data-theme', next);
        set({ theme: next });
      },

      setSelectedProductId(selectedProductId) {
        set({ selectedProductId });
      },

      setForecastHorizonDays(forecastHorizonDays) {
        set({ forecastHorizonDays });
      },
    }),
    {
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
    }
  )
);
