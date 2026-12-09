import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { ThemeToggle } from '../UI/ThemeToggle';

const MobileTopBar: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const role = user?.role ?? user?.role_type;
  const roleLabel = role === 'state_master_admin'
    ? 'State master administrator'
    : role === 'state_admin'
      ? 'State administrator'
      : 'Administrator';

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950 lg:hidden">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-sm font-bold text-white">
          E
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold leading-none text-slate-950 dark:text-white">ElectWatch</p>
          <p className="mt-0.5 truncate text-[10px] text-slate-600 dark:text-slate-400">
            {user?.state_name ? `${user.state_name} · ${roleLabel}` : roleLabel}
          </p>
        </div>
      </div>
      <div className="ml-2 flex shrink-0 items-center gap-2">
        <ThemeToggle compact />
      <button
        onClick={() => { logout(); navigate('/login'); }}
        aria-label="Log out"
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
      >
        <LogOut size={18} aria-hidden="true" />
      </button>
      </div>
    </header>
  );
};

export default MobileTopBar;
