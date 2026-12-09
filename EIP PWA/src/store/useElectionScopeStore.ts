import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Lifecycle status of a registered election schedule. */
export type ElectionScopeStatus =
  | 'all'
  | 'scheduled'
  | 'active'
  | 'closed'
  | 'postponed'
  | 'cancelled';

export interface ElectionScope {
  /** 'all' for the aggregate overview, otherwise `schedule-<id>`. */
  id: string;
  label: string;
  stateId: number | null;
  stateName: string;
  status: ElectionScopeStatus;
  electionType?: string;
  /** ISO start time of the election schedule, shown on the secondary line. */
  startsAt?: string;
}

/** Aggregate entry that spans every registered election. */
export const ALL_SCOPE: ElectionScope = {
  id: 'all',
  label: 'All Elections (Nationwide)',
  stateId: null,
  stateName: 'Nationwide',
  status: 'all',
  electionType: 'All registered elections',
};

interface ElectionScopeStore {
  currentScope: ElectionScope;
  setScope: (scope: ElectionScope) => void;
}

export const useElectionScopeStore = create<ElectionScopeStore>()(
  persist(
    (set) => ({
      currentScope: ALL_SCOPE,
      setScope: (scope) => set({ currentScope: scope }),
    }),
    {
      name: 'electwatch-superadmin-scope',
      version: 2,
      partialize: (state) => ({ currentScope: state.currentScope }),
      // Discard scopes persisted by older builds that shipped hard-coded presets.
      migrate: () => ({ currentScope: ALL_SCOPE }),
    }
  )
);
