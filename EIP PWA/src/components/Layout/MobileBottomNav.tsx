import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronUp, Ellipsis } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { stateAdminNavItems, superAdminNavItems } from './navItems';

const MobileBottomNav: React.FC = () => {
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const user = useAuthStore((s) => s.user);
  const isSuperAdmin = user?.role === 'cybernet_superadmin' || user?.role_type === 'cybernet_superadmin';
  const navList = isSuperAdmin ? superAdminNavItems : stateAdminNavItems;
  const primaryIds = isSuperAdmin
    ? ['platform-overview', 'elections-schedules', 'tenants-campaigns', 'incident-intelligence']
    : ['dashboard', 'incidents', 'assignments', 'location-reviews'];
  const primaryItems = navList.filter((item) => primaryIds.includes(item.id));
  const moreItems = navList.filter((item) => !primaryIds.includes(item.id));
  const moreIsActive = moreItems.some((item) =>
    location.pathname === item.href || location.pathname.startsWith(`${item.href}/`)
  );

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="relative flex h-16 items-stretch">
        {primaryItems.map((item) => {
          const active = location.pathname === item.href || location.pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              to={item.href}
              aria-current={active ? 'page' : undefined}
              className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold transition-colors ${
                active ? 'text-blue-800 dark:text-blue-300' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Icon size={18} aria-hidden="true" />
              <span className="max-w-full truncate">{item.shortLabel}</span>
            </Link>
          );
        })}
        <button
          type="button"
          aria-expanded={moreOpen}
          aria-haspopup="menu"
          aria-label={moreOpen ? 'Close more navigation options' : 'More navigation options'}
          onClick={() => setMoreOpen((open) => !open)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setMoreOpen(false);
          }}
          className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold transition-colors ${
            moreIsActive || moreOpen ? 'text-blue-800 dark:text-blue-300' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          {moreOpen ? <ChevronUp size={18} aria-hidden="true" /> : <Ellipsis size={18} aria-hidden="true" />}
          <span>More</span>
        </button>
        {moreOpen && (
          <div
            role="menu"
            aria-label="More navigation options"
            className="absolute bottom-full right-2 mb-2 min-w-52 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
          >
            {moreItems.map((item) => {
              const active = location.pathname === item.href || location.pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.id}
                  role="menuitem"
                  to={item.href}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setMoreOpen(false)}
                  className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium ${
                    active
                      ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/50 dark:text-blue-100'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon size={17} aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </nav>
  );
};

export default MobileBottomNav;
