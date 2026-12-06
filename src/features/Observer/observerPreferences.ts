export interface ObserverPreferences {
  browserAlerts: boolean;
  soundAlerts: boolean;
  keepLocalMovementTrail: boolean;
}

const defaults: ObserverPreferences = {
  browserAlerts: false,
  soundAlerts: false,
  keepLocalMovementTrail: false,
};

const storageKey = (userId: number) => `observer-preferences:${userId}`;

export function getObserverPreferences(userId: number): ObserverPreferences {
  const saved = localStorage.getItem(storageKey(userId));
  if (!saved) return defaults;

  const parsed: unknown = JSON.parse(saved);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Saved observer settings could not be read. Clear them in Settings and try again.');
  }

  const values = parsed as Partial<ObserverPreferences>;
  return {
    browserAlerts: values.browserAlerts === true,
    soundAlerts: values.soundAlerts === true,
    keepLocalMovementTrail: values.keepLocalMovementTrail === true,
  };
}

export function saveObserverPreferences(userId: number, preferences: ObserverPreferences): void {
  localStorage.setItem(storageKey(userId), JSON.stringify(preferences));
}

export function getNotificationRoute(data: Record<string, unknown> | null): string {
  const assignmentId = data?.assignment_id;
  const pollingUnitId = data?.polling_unit_id;
  const incidentId = data?.incident_id;

  switch (data?.type) {
    case 'assignment':
      return typeof assignmentId === 'number' || typeof assignmentId === 'string'
        ? `/assignment?assignment=${encodeURIComponent(String(assignmentId))}`
        : '/observer/elections';
    case 'polling_unit_submission':
    case 'polling_unit_location_approved':
    case 'polling_unit_location_rejected':
      return typeof pollingUnitId === 'number' || typeof pollingUnitId === 'string'
        ? `/register-polling-unit?pu=${encodeURIComponent(String(pollingUnitId))}`
        : '/register-polling-unit';
    case 'incident_reported':
    case 'incident_status':
      return typeof incidentId === 'number' || typeof incidentId === 'string'
        ? `/observer/reports?incident=${encodeURIComponent(String(incidentId))}`
        : '/observer/reports';
    default:
      return '/observer/notifications';
  }
}
