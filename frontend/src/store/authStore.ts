import { create } from 'zustand';
import { REFRESH_STORAGE_KEY, TOKEN_STORAGE_KEY } from '../api/client';
import { erpApi } from '../api/endpoints';
import { Role, User } from '../types/erp';

interface AuthState {
  user: User | null;
  loading: boolean;
  initialized: boolean;
  initAuth: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (
    name: string,
    email: string,
    password: string,
    role?: Role
  ) => Promise<{ verificationRequired: boolean; emailSent: boolean; message: string; email: string }>;
  logout: () => void;
  setUser: (user: User | null) => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  loading: true,
  initialized: false,

  async initAuth() {
    if (get().initialized) return;
    set({ initialized: true });
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
      set({ loading: false, user: null });
      return;
    }
    try {
      const user = await erpApi.me();
      set({ user, loading: false });
    } catch {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(REFRESH_STORAGE_KEY);
      set({ user: null, loading: false });
    }
  },

  async login(email, password) {
    const res = await erpApi.login(email, password);
    localStorage.setItem(TOKEN_STORAGE_KEY, res.tokens.accessToken);
    localStorage.setItem(REFRESH_STORAGE_KEY, res.tokens.refreshToken);
    set({ user: res.user, loading: false });
  },

  async register(name, email, password, role = 'VIEWER') {
    const res = await erpApi.register(name, email, password, role);
    return {
      verificationRequired: res.verificationRequired,
      emailSent: res.emailSent,
      message: res.message,
      email: res.user.email,
    };
  },

  logout() {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      erpApi.logout().catch(() => {});
    }
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(REFRESH_STORAGE_KEY);
    set({ user: null, loading: false });
  },

  setUser(user) {
    set({ user });
  },

  clearSession() {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(REFRESH_STORAGE_KEY);
    set({ user: null, loading: false });
  },
}));

export function useAuthRoles() {
  const user = useAuthStore((s) => s.user);
  return {
    user,
    canEdit: user?.role === 'ADMIN' || user?.role === 'MANAGER',
    isAdmin: user?.role === 'ADMIN',
  };
}
