import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface ElectionScope {
  id: string;
  label: string;
  stateId: number | null;
  stateName: string;
  status: 'active' | 'upcoming' | 'scheduled' | 'all';
  puCount: number;
  electionType?: string;
}

export const PRESET_SCOPES: ElectionScope[] = [
  {
    id: 'all',
    label: 'Nationwide (36 States + FCT)',
    stateId: null,
    stateName: 'Nationwide',
    status: 'all',
    puCount: 176846,
    electionType: 'Multi-Contest Overview',
  },
  {
    id: 'katsina-2026',
    label: 'Katsina State - 2026 Governorship (Active Today)',
    stateId: 20,
    stateName: 'Katsina',
    status: 'active',
    puCount: 6652,
    electionType: 'Governorship Election',
  },
  {
    id: 'edo-2026',
    label: 'Edo State - 2026 Gubernatorial (T-3 Days)',
    stateId: 12,
    stateName: 'Edo',
    status: 'active',
    puCount: 4519,
    electionType: 'Off-Cycle Governorship',
  },
  {
    id: 'ondo-2026',
    label: 'Ondo State - Governorship (Nov 2026 Scheduled)',
    stateId: 28,
    stateName: 'Ondo',
    status: 'upcoming',
    puCount: 3933,
    electionType: 'Gubernatorial Scheduled',
  },
  {
    id: 'kano',
    label: 'Kano State - Local Council Reference',
    stateId: 19,
    stateName: 'Kano',
    status: 'scheduled',
    puCount: 11222,
    electionType: 'Local Government Elections',
  },
  {
    id: 'lagos',
    label: 'Lagos State - Baseline Registry',
    stateId: 24,
    stateName: 'Lagos',
    status: 'scheduled',
    puCount: 13325,
    electionType: 'State Baseline Registry',
  },
];

interface ElectionScopeStore {
  currentScope: ElectionScope;
  setScope: (scopeId: string) => void;
  availableScopes: ElectionScope[];
}

export const useElectionScopeStore = create<ElectionScopeStore>()(
  persist(
    (set) => ({
      currentScope: PRESET_SCOPES[1], // Default to Katsina (Active Today) matching Stitch design
      availableScopes: PRESET_SCOPES,
      setScope: (scopeId: string) => {
        const found = PRESET_SCOPES.find((s) => s.id === scopeId);
        if (found) {
          set({ currentScope: found });
        }
      },
    }),
    {
      name: 'electwatch-superadmin-scope',
    }
  )
);
