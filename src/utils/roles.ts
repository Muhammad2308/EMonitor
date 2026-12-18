export const ADMIN_ROLES = [
  'state_admin',
  'state_master_admin',
  'national_master_admin',
  'cybernet_superadmin',
  'admin',
  'superadmin',
];

/**
 * Field roles that share the observer capability set. Party agents and the
 * LGA/ward agents are distinct roles (so they are reported and user-coded
 * independently) but behave exactly like an observer throughout the app.
 */
export const OBSERVER_ROLES = ['observer', 'party_agent', 'lga_agent', 'ward_agent'];

export const isAdminRole = (role?: string | null): boolean => {
  if (!role) return false;
  const normalized = String(role).toLowerCase().trim();
  return ADMIN_ROLES.includes(normalized);
};

export const isObserverRole = (role?: string | null): boolean => {
  if (!role) return false;
  const normalized = String(role).toLowerCase().trim();
  return OBSERVER_ROLES.includes(normalized);
};

export const homeRouteForRole = (role?: string | null): string =>
  isAdminRole(role) ? '/admin/dashboard' : '/dashboard';
