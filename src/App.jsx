import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './store/auth.js';
import { setUnauthorizedHandler } from './lib/api.js';
import { startRealtime, stopRealtime } from './lib/realtime.js';
import { useChat } from './store/chat.js';
import Background from './components/Background.jsx';
import Toasts from './components/Toasts.jsx';
import Splash from './components/Splash.jsx';
import AuthPage from './pages/AuthPage.jsx';
import Shell from './pages/Shell.jsx';
import Chat from './pages/Chat.jsx';
import EmptyChat from './pages/EmptyChat.jsx';
import Profile from './pages/Profile.jsx';
import MediaViewer from './components/MediaViewer.jsx';
import SnapViewer from './components/SnapViewer.jsx';

const SnapCamera = lazy(() => import('./snap/SnapCamera.jsx'));

function Protected({ children }) {
  const status = useAuth((s) => s.status);
  const location = useLocation();
  if (status === 'loading') return <Splash />;
  if (status !== 'authed') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

function GuestOnly({ children }) {
  const status = useAuth((s) => s.status);
  if (status === 'loading') return <Splash />;
  if (status === 'authed') return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const user = useAuth((s) => s.user);
  const navigate = useNavigate();

  useEffect(() => {
    useAuth.getState().init();
    setUnauthorizedHandler(() => {
      useAuth.getState().expire();
      navigate('/login', { replace: true });
    });
  }, [navigate]);

  useEffect(() => {
    if (!user?.id) return;
    useChat.getState().loadConversations().catch(() => {});
    startRealtime(user);
    return stopRealtime;
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Unread count in the tab title.
  const unread = useChat((s) => s.conversations.reduce((n, c) => n + (c.unread || 0), 0));
  useEffect(() => {
    document.title = unread ? `(${unread}) Us` : 'Us';
    navigator.setAppBadge?.(unread).catch?.(() => {});
  }, [unread]);

  return (
    <>
      <Background />
      <Routes>
        <Route path="/login" element={<GuestOnly><AuthPage mode="login" /></GuestOnly>} />
        <Route path="/signup" element={<GuestOnly><AuthPage mode="signup" /></GuestOnly>} />
        <Route
          path="/snap/:convId"
          element={
            <Protected>
              <Suspense fallback={<Splash label="Opening camera…" />}>
                <SnapCamera />
              </Suspense>
            </Protected>
          }
        />
        <Route path="/" element={<Protected><Shell /></Protected>}>
          <Route index element={<EmptyChat />} />
          <Route path="c/:id" element={<Chat />} />
          <Route path="profile" element={<Profile />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <MediaViewer />
      <SnapViewer />
      <Toasts />
    </>
  );
}
