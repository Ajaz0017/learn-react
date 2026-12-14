import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, EyeOff, Heart, KeyRound, Loader2, Lock, Smile, User } from 'lucide-react';
import { useAuth } from '../store/auth.js';

function Field({ icon: Icon, right, ...props }) {
  return (
    <label className="relative block">
      <Icon className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
      <input {...props} className="field pl-12 pr-12" />
      {right && <span className="absolute right-2 top-1/2 -translate-y-1/2">{right}</span>}
    </label>
  );
}

export default function AuthPage({ mode }) {
  const isSignup = mode === 'signup';
  const navigate = useNavigate();
  const location = useLocation();
  const { login, signup } = useAuth();
  const [form, setForm] = useState({ username: '', displayName: '', password: '', code: '' });
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (isSignup) await signup(form);
      else await login(form.username, form.password);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center p-5 pt-safe pb-safe">
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        className="glass w-full max-w-sm rounded-[2rem] p-7 shadow-2xl shadow-black/20"
      >
        <div className="mb-7 flex flex-col items-center text-center">
          <motion.div
            initial={{ rotate: -20, scale: 0.6 }}
            animate={{ rotate: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 14, delay: 0.1 }}
            className="grad mb-4 flex size-16 items-center justify-center rounded-3xl shadow-xl shadow-fuchsia-600/40"
          >
            <Heart className="size-8 fill-white text-white" />
          </motion.div>
          <h1 className="text-3xl font-extrabold tracking-tight">
            <span className="grad-text">{isSignup ? 'Join us' : 'Welcome back'}</span>
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {isSignup ? 'A private space, just for the two of you' : 'Your private space is waiting'}
          </p>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <Field icon={User} placeholder="Username" autoComplete="username" autoCapitalize="none" value={form.username} onChange={set('username')} required />
          <AnimatePresence initial={false}>
            {isSignup && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <Field icon={Smile} placeholder="Your name" value={form.displayName} onChange={set('displayName')} />
              </motion.div>
            )}
          </AnimatePresence>
          <Field
            icon={Lock}
            type={showPw ? 'text' : 'password'}
            placeholder="Password"
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            value={form.password}
            onChange={set('password')}
            required
            right={
              <button type="button" className="icon-btn size-9" onClick={() => setShowPw(!showPw)} aria-label="Show password">
                {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            }
          />
          {isSignup && (
            <Field icon={KeyRound} type="password" placeholder="Secret sign-up code" value={form.code} onChange={set('code')} required />
          )}

          <AnimatePresence>
            {error && (
              <motion.p
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: [0, -6, 6, -3, 0] }}
                exit={{ opacity: 0 }}
                className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-400"
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>

          <button className="btn-primary mt-2 w-full" disabled={busy}>
            {busy && <Loader2 className="size-5 animate-spin" />}
            {isSignup ? 'Create account' : 'Log in'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          {isSignup ? 'Already have an account? ' : 'New here? '}
          <Link to={isSignup ? '/login' : '/signup'} className="font-semibold text-fuchsia-400 hover:underline">
            {isSignup ? 'Log in' : 'Sign up'}
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
