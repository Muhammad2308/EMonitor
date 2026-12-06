import axios from 'axios';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../../api';
import { db, type ObserverAssignment } from '../../storage/db';
import { useAuthStore } from '../../store/useAuthStore';

type AssignmentRecord = ObserverAssignment & {
  observer_id?: number;
  electionSchedule?: {
    election?: { name?: string; type?: string } | null;
    starts_at?: string | null;
  } | null;
};

interface AssignmentResponse {
  data: AssignmentRecord[];
}

interface AssignmentQueryResult {
  assignments: ObserverAssignment[];
  isOfflineCopy: boolean;
}

const selectionKey = (userId: number) => `observer-active-assignment:${userId}`;

async function loadCachedAssignments(userId: number): Promise<ObserverAssignment[]> {
  const rows = await db.assignments.where('user_id').equals(userId).toArray();
  return rows.sort((a, b) => {
    const dateOrder = b.election_date.localeCompare(a.election_date);
    return dateOrder || b.cached_at.localeCompare(a.cached_at);
  });
}

async function fetchAssignments(userId: number): Promise<AssignmentQueryResult> {
  const cachedCopy = async (reason: unknown): Promise<AssignmentQueryResult> => {
    if (axios.isAxiosError(reason) && reason.response && reason.response.status < 500) {
      throw reason;
    }

    const assignments = await loadCachedAssignments(userId);
    if (assignments.length === 0) throw reason;
    return { assignments, isOfflineCopy: true };
  };

  if (!navigator.onLine) {
    const assignments = await loadCachedAssignments(userId);
    if (assignments.length === 0) {
      throw new Error('You are offline and no saved assignment is available on this device.');
    }
    return { assignments, isOfflineCopy: true };
  }

  try {
    const response = await api.get<AssignmentResponse>('/assignments/mine');
    if (!Array.isArray(response.data)) {
      throw new Error('The assignment service returned an invalid response.');
    }

    const assignments: ObserverAssignment[] = response.data.map((assignment) => ({
      ...assignment,
      user_id: assignment.user_id ?? assignment.observer_id ?? userId,
      cached_at: new Date().toISOString(),
    }));

    await db.transaction('rw', db.assignments, async () => {
      const cached = await db.assignments.where('user_id').equals(userId).toArray();
      const activeIds = new Set(assignments.map((assignment) => assignment.id));
      const staleIds = cached.filter((assignment) => !activeIds.has(assignment.id)).map((assignment) => assignment.id);
      if (staleIds.length > 0) await db.assignments.bulkDelete(staleIds);
      if (assignments.length > 0) await db.assignments.bulkPut(assignments);
    });

    return { assignments, isOfflineCopy: false };
  } catch (error) {
    return cachedCopy(error);
  }
}

export function useMyAssignment() {
  const userId = useAuthStore((state) => state.user?.id);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    if (!userId) {
      const timer = window.setTimeout(() => setSelectedId(null), 0);
      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => {
      const savedId = Number(localStorage.getItem(selectionKey(userId)));
      setSelectedId(Number.isSafeInteger(savedId) && savedId > 0 ? savedId : null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [userId]);

  const query = useQuery({
    queryKey: ['observer', 'assignments', userId],
    queryFn: () => {
      if (!userId) throw new Error('Sign in to load your assignments.');
      return fetchAssignments(userId);
    },
    enabled: userId !== undefined,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const assignments = useMemo(() => query.data?.assignments ?? [], [query.data?.assignments]);
  const assignment =
    assignments.find((item) => item.id === selectedId) ??
    assignments.find((item) => item.status === 'accepted') ??
    assignments[0] ??
    null;

  const selectAssignment = useCallback((id: number) => {
    if (!userId || !assignments.some((item) => item.id === id)) return false;
    localStorage.setItem(selectionKey(userId), String(id));
    setSelectedId(id);
    return true;
  }, [assignments, userId]);

  const refresh = async () => {
    await query.refetch();
  };

  return {
    assignment,
    assignments,
    selectedAssignmentId: assignment?.id ?? null,
    selectAssignment,
    isLoading: query.isLoading,
    isOfflineCopy: query.data?.isOfflineCopy ?? false,
    error: query.error,
    refresh,
  };
}
