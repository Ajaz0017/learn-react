import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bell, Camera, ChevronLeft, KeyRound, Loader2, LogOut, Moon, Sun } from 'lucide-react';
import { useAuth } from '../store/auth.js';
import { useUI, toast } from '../store/ui.js';
import { api, post } from '../lib/api.js';
import { uploadFile } from '../lib/upload.js';
import Avatar from '../components/Avatar.jsx';

function Row({ icon: Icon, label, children, onClick, danger }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={`flex w-full items-center gap-3 border-b border-line px-4 py-3.5 text-left last:border-0 ${onClick ? 'transition hover:bg-glass active:bg-glass' : ''} ${danger ? 'text-rose-400' : ''}`}>
      <Icon className="size-5 shrink-0" />
      <span className="flex-1 font-medium">{label}</span>
      {children}
    </Tag>
  );
}

export default function Profile() {
  const { user, setUser, logout } = useAuth();
  const { theme, toggleTheme } = useUI();
  const [name, setName] = useState(user.displayName);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [pw, setPw] = useState(null);
  const [notify, setNotify] = useState(
    'Notification' in window && Notification.permission === 'granted' && localStorage.getItem('notify') !== 'off',
  );
  const fileRef = useRef(null);

  async function saveName() {
    if (!name.trim() || name === user.displayName) return;
    setSaving(true);
    try {
      const { user: u } = await api('/users/me', { method: 'PATCH', body: { displayName: name } });
      setUser(u);
      toast('Saved ✨');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function changeAvatar(file) {
    if (!file) return;
    try {
      setUploading(0.02);
      const media = await uploadFile(file, { kind: 'avatar', resourceType: 'image', onProgress: setUploading });
      const { user: u } = await api('/users/me', { method: 'PATCH', body: { avatarUrl: media.url } });
      setUser(u);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setUploading(0);
    }
  }

  async function toggleNotify() {
    if (!('Notification' in window)) return toast('Notifications are not supported here');
    if (notify) {
      localStorage.setItem('notify', 'off');
      return setNotify(false);
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      localStorage.removeItem('notify');
      setNotify(true);
    } else toast('Notifications are blocked in browser settings', 'error');
  }

  async function changePassword(e) {
    e.preventDefault();
    try {
      await post('/auth/password', pw);
      setPw(null);
      toast('Password changed');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  return (
    <motion.div initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} className="flex h-full flex-col overflow-y-auto">
      <header className="flex items-center gap-2 px-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <Link to="/" className="icon-btn" aria-label="Back"><ChevronLeft className="size-6" /></Link>
        <h1 className="text-lg font-bold">Profile</h1>
      </header>

      <div className="mx-auto w-full max-w-md px-4 pb-10">
        <div className="mt-4 flex flex-col items-center">
          <button onClick={() => fileRef.current?.click()} className="group relative rounded-full transition active:scale-95">
            <Avatar user={user} size={112} ring />
            <span className="grad absolute bottom-1 right-1 flex size-9 items-center justify-center rounded-full border-4 border-app text-white">
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
            </span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => changeAvatar(e.target.files[0])} />
          <p className="mt-3 text-sm text-muted">@{user.username}</p>
        </div>

        <label className="mt-6 block text-xs font-semibold uppercase tracking-wider text-muted">Display name</label>
        <div className="mt-2 flex gap-2">
          <input className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveName()} />
          <button onClick={saveName} disabled={saving || name === user.displayName} className="btn-primary px-4">
            {saving ? <Loader2 className="size-4 animate-spin" /> : 'Save'}
          </button>
        </div>

        <div className="glass mt-6 overflow-hidden rounded-3xl">
          <Row icon={theme === 'light' ? Sun : Moon} label="Dark mode" onClick={toggleTheme}>
            <Switch on={theme !== 'light'} />
          </Row>
          <Row icon={Bell} label="Message notifications" onClick={toggleNotify}>
            <Switch on={notify} />
          </Row>
          <Row icon={KeyRound} label="Change password" onClick={() => setPw(pw ? null : { currentPassword: '', newPassword: '' })} />
          {pw && (
            <form onSubmit={changePassword} className="space-y-2 border-b border-line p-4">
              <input className="field" type="password" placeholder="Current password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
              <input className="field" type="password" placeholder="New password (6+ chars)" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required minLength={6} />
              <button className="btn-primary w-full">Update password</button>
            </form>
          )}
          <Row icon={LogOut} label="Log out" onClick={logout} danger />
        </div>

        <p className="mt-8 text-center text-xs text-muted">Made with 💖 just for us</p>
      </div>
    </motion.div>
  );
}

function Switch({ on }) {
  return (
    <span className={`relative h-7 w-12 rounded-full transition-colors ${on ? 'grad' : 'bg-ink/15'}`}>
      <motion.span layout transition={{ type: 'spring', stiffness: 700, damping: 35 }} className={`absolute top-1 size-5 rounded-full bg-white shadow ${on ? 'right-1' : 'left-1'}`} />
    </span>
  );
}
