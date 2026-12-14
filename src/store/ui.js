import { create } from 'zustand';

const savedTheme = localStorage.getItem('theme') || 'dark';
const applyTheme = (t) => {
  document.documentElement.classList.toggle('light', t === 'light');
  document.documentElement.classList.toggle('dark', t !== 'light');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#fbf6fc' : '#0b0614');
};
applyTheme(savedTheme);

let toastId = 0;

export const useUI = create((set, get) => ({
  theme: savedTheme,
  toggleTheme() {
    const theme = get().theme === 'light' ? 'dark' : 'light';
    localStorage.setItem('theme', theme);
    applyTheme(theme);
    set({ theme });
  },

  viewer: null, // { kind: 'image'|'video', src, poster, downloadSrc }
  openViewer: (viewer) => set({ viewer }),
  closeViewer: () => set({ viewer: null }),

  snapViewer: null, // message
  openSnap: (message) => set({ snapViewer: message }),
  closeSnap: () => set({ snapViewer: null }),

  toasts: [],
  toast(text, tone = 'info') {
    const id = ++toastId;
    set({ toasts: [...get().toasts, { id, text, tone }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 3200);
  },
}));

export const toast = (text, tone) => useUI.getState().toast(text, tone);
