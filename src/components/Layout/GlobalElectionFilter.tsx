import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { useElectionScopeStore, PRESET_SCOPES } from '../../store/useElectionScopeStore';

export const GlobalElectionFilter: React.FC = () => {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { currentScope, setScope } = useElectionScopeStore();

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getStatusDot = (status: string) => {
    switch (status) {
      case 'active':
        return <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)] animate-pulse" />;
      case 'upcoming':
        return <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)]" />;
      default:
        return <span className="w-2 h-2 rounded-full bg-indigo-400" />;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-900/90 border border-slate-700/80 hover:border-indigo-500/60 shadow-lg text-xs font-semibold text-white transition-all duration-200 backdrop-blur-md"
      >
        {getStatusDot(currentScope.status)}
        <span className="font-mono text-slate-400 uppercase text-[10px] tracking-wider">SCOPE:</span>
        <span className="truncate max-w-[260px] text-slate-100">{currentScope.label}</span>
        <ChevronDown size={14} className={`text-slate-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-slate-950/95 border border-slate-800 shadow-2xl backdrop-blur-2xl z-50 overflow-hidden animate-[fadeIn_0.15s_ease-out]">
          <div className="px-3.5 py-2.5 border-b border-slate-800/80 bg-slate-900/60 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>Jurisdiction Scope Switcher</span>
            <span className="text-indigo-400">FED-DIS-01</span>
          </div>

          <div className="p-1.5 flex flex-col gap-1 max-h-80 overflow-y-auto custom-scrollbar">
            {PRESET_SCOPES.map((scope) => {
              const isSelected = scope.id === currentScope.id;
              return (
                <button
                  key={scope.id}
                  onClick={() => {
                    setScope(scope.id);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition-all flex items-start justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-indigo-600/20 border border-indigo-500/40 text-white'
                      : 'hover:bg-slate-900 text-slate-300 hover:text-white border border-transparent'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="mt-1 shrink-0">{getStatusDot(scope.status)}</div>
                    <div className="min-w-0">
                      <p className="font-medium text-xs leading-tight truncate">{scope.label}</p>
                      <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400 font-mono">
                        <span>{scope.electionType || 'Official Contest'}</span>
                        <span>·</span>
                        <span>{scope.puCount.toLocaleString()} PUs</span>
                      </div>
                    </div>
                  </div>
                  {isSelected && <Check size={14} className="text-indigo-400 shrink-0 mt-1" />}
                </button>
              );
            })}
          </div>

          <div className="px-3 py-2 border-t border-slate-800/80 bg-slate-900/40 text-[10px] text-slate-400 flex items-center justify-between font-mono">
            <span>Dynamic Cascade:</span>
            <span className="text-emerald-400">All Metrics Synced</span>
          </div>
        </div>
      )}
    </div>
  );
};
