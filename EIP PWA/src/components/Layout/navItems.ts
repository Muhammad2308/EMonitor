import {
  LayoutDashboard,
  AlertTriangle,
  Users,
  ShieldCheck,
  Map,
  MapPinned,
  CalendarCheck,
  Building2,
  ShieldAlert,
  MapPin,
  Landmark,
  ClipboardCheck,
  ClipboardList,
  BarChart3,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface NavItem {
  id: string;
  label: string;
  shortLabel: string;
  subtitle?: string;
  icon: LucideIcon;
  href: string;
  badge?: string;
  badgeVariant?: 'default' | 'success' | 'danger' | 'purple';
}

// ── State Admin / Tactical Situation Room Navigation (Untouched) ──────
export const stateAdminNavItems: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard, href: '/admin/dashboard' },
  { id: 'incidents', label: 'Incidents', shortLabel: 'Incidents', icon: AlertTriangle, href: '/admin/incidents' },
  { id: 'assignments', label: 'Assignments', shortLabel: 'Assignments', icon: ClipboardList, href: '/admin/assignments' },
  { id: 'users', label: 'Observers & Users', shortLabel: 'Users', icon: Users, href: '/admin/users' },
  { id: 'roles', label: 'Roles & Permissions', shortLabel: 'Roles', icon: ShieldCheck, href: '/admin/roles' },
  { id: 'map', label: 'Live Map', shortLabel: 'Map', icon: Map, href: '/admin/map' },
  { id: 'polling-units', label: 'Polling Units', shortLabel: 'PUs', icon: MapPinned, href: '/admin/polling-units' },
  { id: 'location-reviews', label: 'Location Reviews', shortLabel: 'Reviews', icon: ClipboardCheck, href: '/admin/polling-unit-submissions' },
  { id: 'results', label: 'Results (EC08)', shortLabel: 'Results', icon: BarChart3, href: '/admin/results' },
];

// Backwards compatibility alias
export const navItems = stateAdminNavItems;

// ── Superadmin / Sovereign Mission Control Navigation (Stitch Design) ──
export const superAdminNavItems: NavItem[] = [
  {
    id: 'platform-overview',
    label: 'Platform Overview',
    shortLabel: 'Overview',
    subtitle: 'Sovereign Telemetry',
    icon: Landmark,
    href: '/admin/dashboard',
  },
  {
    id: 'elections-schedules',
    label: 'Elections & Schedules',
    shortLabel: 'Schedules',
    subtitle: 'Timelines & Polling',
    icon: CalendarCheck,
    href: '/admin/elections',
    badge: 'LIVE',
    badgeVariant: 'purple',
  },
  {
    id: 'tenants-campaigns',
    label: 'Tenants & Campaigns',
    shortLabel: 'Tenants',
    subtitle: 'Parties, NGOs & Licenses',
    icon: Building2,
    href: '/admin/tenants',
  },
  {
    id: 'incident-intelligence',
    label: 'Incident Intelligence',
    shortLabel: 'Incidents',
    subtitle: 'Rapid Triage Grid',
    icon: ShieldAlert,
    href: '/admin/platform-incidents',
    badge: '12 CRITICAL',
    badgeVariant: 'danger',
  },
  {
    id: 'geo-audit',
    label: 'Infrastructure & Geo-Audit',
    shortLabel: 'Geo-Audit',
    subtitle: '176,846 Polling Units',
    icon: MapPin,
    href: '/admin/polling-units',
  },
  {
    id: 'governance-audit',
    label: 'Governance & Audit',
    shortLabel: 'Audit',
    subtitle: 'Access Grants & Logs',
    icon: ShieldCheck,
    href: '/admin/audit',
  },
  {
    id: 'access-control',
    label: 'Access Control',
    shortLabel: 'Access',
    subtitle: 'Roles, Permissions & Users',
    icon: ShieldCheck,
    href: '/admin/access-control',
  },
];
