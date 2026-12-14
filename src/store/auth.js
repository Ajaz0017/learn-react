import { create } from 'zustand';
import { api, post } from '../lib/api.js';

export const useAuth = create((set) => ({
  user: null,
  status: 'loading', // loading | authed | guest
  realtime: false,

  async init() {
    try {
      const { user, realtime } = await api('/auth/me');
      set({ user, realtime, status: 'authed' });
    } catch {
      set({ user: null, status: 'guest' });
    }
  },
  async login(username, password) {
    const { user } = await post('/auth/login', { username, password });
    const { realtime } = await api('/auth/me');
    set({ user, realtime, status: 'authed' });
  },
  async signup(fields) {
    const { user } = await post('/auth/signup', fields);
    const { realtime } = await api('/auth/me');
    set({ user, realtime, status: 'authed' });
  },
  async logout() {
    await post('/auth/logout').catch(() => {});
    set({ user: null, status: 'guest' });
    location.replace('/login');
  },
  setUser: (user) => set({ user }),
  expire: () => set({ user: null, status: 'guest' }),
}));

export const meId = () => useAuth.getState().user?.id;
