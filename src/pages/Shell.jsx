import { Outlet, useLocation } from 'react-router-dom';
import ChatList from '../components/ChatList.jsx';

/** Mobile: list OR page. Desktop: list + page side by side. */
export default function Shell() {
  const { pathname } = useLocation();
  const atRoot = pathname === '/';
  return (
    <div className="mx-auto flex h-full max-w-[1400px] md:gap-3 md:p-3">
      <aside className={`${atRoot ? 'flex' : 'hidden md:flex'} h-full w-full flex-col md:w-[380px] md:shrink-0`}>
        <ChatList />
      </aside>
      <main className={`${atRoot ? 'hidden md:flex' : 'flex'} relative h-full min-w-0 flex-1 flex-col md:glass md:overflow-hidden md:rounded-[2rem]`}>
        <Outlet />
      </main>
    </div>
  );
}
