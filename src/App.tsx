import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from './store/useAuthStore';
import { isAdminRole, homeRouteForRole } from './utils/roles';
import { Login } from './features/Auth/Login';
import { Dashboard } from './features/Dashboard/Dashboard';
import { CheckIn } from './features/Tracking/CheckIn';
import { AssignmentDetails } from './features/Assignments/AssignmentDetails';
import './index.css';

const AdminDashboard = lazy(() => import('./features/Admin/AdminDashboard'));
const UsersPage = lazy(() => import('./features/Admin/UsersPage'));
const RolesPage = lazy(() => import('./features/Admin/RolesPage'));
const IncidentsPage = lazy(() => import('./features/Admin/IncidentsPage'));
const AssignmentsPage = lazy(() => import('./features/Admin/AssignmentsPage'));
const MapView = lazy(() => import('./features/Admin/MapView'));
const PollingUnitReviewPage = lazy(() => import('./features/Admin/PollingUnitReviewPage'));
const RegisterPollingUnit = lazy(() => import('./features/PollingUnits/RegisterPollingUnit'));
const ElectionMonitoring = lazy(() => import('./features/Observer/ElectionMonitoring'));
const IncidentForm = lazy(() => import('./features/Incidents/IncidentForm').then((module) => ({ default: module.IncidentForm })));
const InstallInvitationPage = lazy(() => import('./features/Observer/InstallInvitationPage').then((module) => ({ default: module.InstallInvitationPage })));
const ElectionsSwitcherPage = lazy(() => import('./features/Observer/ElectionsSwitcherPage').then((module) => ({ default: module.ElectionsSwitcherPage })));
const ObserverMapPage = lazy(() => import('./features/Observer/ObserverMapPage').then((module) => ({ default: module.ObserverMapPage })));
const ObserverNotificationsPage = lazy(() => import('./features/Observer/ObserverNotificationsPage').then((module) => ({ default: module.ObserverNotificationsPage })));
const ObserverReportsPage = lazy(() => import('./features/Observer/ObserverReportsPage').then((module) => ({ default: module.ObserverReportsPage })));
const ObserverSettingsPage = lazy(() => import('./features/Observer/ObserverSettingsPage').then((module) => ({ default: module.ObserverSettingsPage })));
const ObserverHelpPage = lazy(() => import('./features/Observer/ObserverHelpPage').then((module) => ({ default: module.ObserverHelpPage })));
const SuperAdminGeoAuditPage = lazy(() => import('./features/Admin/SuperAdmin/SuperAdminGeoAuditPage'));
const SuperAdminIncidentsPage = lazy(() => import('./features/Admin/SuperAdmin/SuperAdminIncidentsPage'));
const ElectionsPage = lazy(() => import('./features/Admin/SuperAdmin/ElectionsPage'));
const AccessControlPage = lazy(() => import('./features/Admin/SuperAdmin/AccessControlPage'));
const AcceptStateAdminInvitationPage = lazy(() => import('./features/Auth/AcceptStateAdminInvitationPage').then((module) => ({ default: module.AcceptStateAdminInvitationPage })));
const ForcePasswordChangePage = lazy(() => import('./features/Auth/ForcePasswordChangePage').then((module) => ({ default: module.ForcePasswordChangePage })));

const ObserverRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const role = user?.role || user?.role_type;
  const location = useLocation();
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />;
  if (user?.must_change_password) return <Navigate to="/change-initial-password" replace />;
  if (role !== 'observer') return <Navigate to={homeRouteForRole(role)} replace />;
  return <>{children}</>;
};

// Admin Route wrapper — authenticated AND holding an admin-tier role
const AdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const role = user?.role || user?.role_type;
  if (!isAuthenticated) return <Navigate to="/login" />;
  if (user?.must_change_password) return <Navigate to="/change-initial-password" replace />;
  if (!isAdminRole(role)) return <Navigate to="/dashboard" />;
  return <>{children}</>;
};

const StateAdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const role = user?.role || user?.role_type;
  if (!isAuthenticated) return <Navigate to="/login" />;
  if (user?.must_change_password) return <Navigate to="/change-initial-password" replace />;
  if (role !== 'state_admin' && role !== 'state_master_admin') {
    return <Navigate to={homeRouteForRole(role)} />;
  }
  return <>{children}</>;
};

const App: React.FC = () => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const role = useAuthStore((s) => s.user?.role || s.user?.role_type);
  const isSuperAdmin = role === 'cybernet_superadmin';

  return (
    <Router>
      <div className="min-h-screen bg-slate-900 text-slate-100">
        <Suspense fallback={
          <div className="min-h-screen flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
          </div>
        }>
          <Routes>
            <Route path="/login" element={isAuthenticated ? <Navigate to={homeRouteForRole(role)} replace /> : <Login />} />
            <Route path="/install" element={<InstallInvitationPage />} />
            <Route path="/accept-state-admin-invitation" element={<AcceptStateAdminInvitationPage />} />
            <Route
              path="/change-initial-password"
              element={isAuthenticated ? <ForcePasswordChangePage /> : <Navigate to="/login" replace />}
            />

            {/* Observer field app */}
            <Route path="/dashboard" element={<ObserverRoute><Dashboard /></ObserverRoute>} />
            <Route path="/report" element={<ObserverRoute><IncidentForm /></ObserverRoute>} />
            <Route path="/checkin" element={<ObserverRoute><CheckIn /></ObserverRoute>} />
            <Route path="/assignment" element={<ObserverRoute><AssignmentDetails /></ObserverRoute>} />
            <Route path="/election-monitoring" element={<ObserverRoute><ElectionMonitoring /></ObserverRoute>} />
            <Route path="/register-polling-unit" element={<ObserverRoute><RegisterPollingUnit /></ObserverRoute>} />
            <Route path="/observer/elections" element={<ObserverRoute><ElectionsSwitcherPage /></ObserverRoute>} />
            <Route path="/observer/map" element={<ObserverRoute><ObserverMapPage /></ObserverRoute>} />
            <Route path="/observer/notifications" element={<ObserverRoute><ObserverNotificationsPage /></ObserverRoute>} />
            <Route path="/observer/reports" element={<ObserverRoute><ObserverReportsPage /></ObserverRoute>} />
            <Route path="/observer/settings" element={<ObserverRoute><ObserverSettingsPage /></ObserverRoute>} />
            <Route path="/observer/help" element={<ObserverRoute><ObserverHelpPage /></ObserverRoute>} />

            {/* Admin / situation-room console */}
            <Route path="/admin/elections" element={<AdminRoute>{isSuperAdmin ? <ElectionsPage /> : <Navigate to={homeRouteForRole(role)} replace />}</AdminRoute>} />
            <Route path="/admin/dashboard" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
            <Route path="/admin/users" element={<AdminRoute><UsersPage /></AdminRoute>} />
            <Route path="/admin/roles" element={<AdminRoute><RolesPage /></AdminRoute>} />
            <Route path="/admin/incidents" element={<AdminRoute><IncidentsPage /></AdminRoute>} />
            <Route path="/admin/assignments" element={<StateAdminRoute><AssignmentsPage /></StateAdminRoute>} />
            <Route path="/admin/map" element={<AdminRoute><MapView /></AdminRoute>} />
            <Route
              path="/admin/polling-unit-submissions"
              element={<StateAdminRoute><PollingUnitReviewPage initialTab="submissions" submissionsOnly /></StateAdminRoute>}
            />
            {/* Superadmin Sovereign vs State Situation Room Polling Units */}
            <Route
              path="/admin/polling-units"
              element={
                <AdminRoute>
                  {isSuperAdmin ? <SuperAdminGeoAuditPage /> : <PollingUnitReviewPage />}
                </AdminRoute>
              }
            />
            <Route
              path="/admin/geo-audit"
              element={<AdminRoute><SuperAdminGeoAuditPage /></AdminRoute>}
            />

            {/* Superadmin Incident Intelligence */}
            <Route
              path="/admin/platform-incidents"
              element={<AdminRoute><SuperAdminIncidentsPage /></AdminRoute>}
            />

            {/* Superadmin Access Control — roles, permissions & users */}
            <Route
              path="/admin/access-control"
              element={
                <AdminRoute>
                  {isSuperAdmin ? <AccessControlPage /> : <Navigate to={homeRouteForRole(role)} replace />}
                </AdminRoute>
              }
            />

            <Route path="/observer" element={<Navigate to="/dashboard" replace />} />
            <Route path="/" element={<Navigate to={isAuthenticated ? homeRouteForRole(role) : '/login'} replace />} />
          </Routes>
        </Suspense>
      </div>
    </Router>
  );
};

export default App;
