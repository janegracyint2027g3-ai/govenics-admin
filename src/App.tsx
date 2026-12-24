import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AdminAuthProvider, AdminProtectedRoute } from "@/context/AdminAuthContext";
import { AdminErrorBoundary } from "@/components/admin/AdminErrorBoundary";
import AdminLoginPage from "@/pages/admin/AdminLoginPage";
import AuthCallbackPage from "@/pages/AuthCallbackPage";
import AccessDeniedPage from "@/pages/AccessDeniedPage";
import AdminOverviewPage from "@/pages/admin/AdminOverviewPage";
import AdminUsersPage from "@/pages/admin/AdminUsersPage";
import AdminApplicationsPage from "@/pages/admin/AdminApplicationsPage";
import AdminLeadsPage from "@/pages/admin/AdminLeadsPage";
import AdminConsultationsPage from "@/pages/admin/AdminConsultationsPage";
import AdminAnalyticsPage from "@/pages/admin/AdminAnalyticsPage";
import AdminKnowledgeLibraryPage from "@/pages/admin/AdminKnowledgeLibraryPage";
import AdminKnowledgeGraphPage from "@/pages/admin/AdminKnowledgeGraphPage";
import AdminAgentsPage from "@/pages/admin/AdminAgentsPage";
import AdminRolesPage from "@/pages/admin/AdminRolesPage";
import AdminIntegrationsPage from "@/pages/admin/AdminIntegrationsPage";
import AdminAuditLogsPage from "@/pages/admin/AdminAuditLogsPage";
import AdminSettingsPage from "@/pages/admin/AdminSettingsPage";
import AdminSystemHealthPage from "@/pages/admin/AdminSystemHealthPage";
import AdminAutomationMonitorPage from "@/pages/admin/AdminAutomationMonitorPage";
import AdminSecurityPage from "@/pages/admin/AdminSecurityPage";
import AdminReportsPage from "@/pages/admin/AdminReportsPage";

export default function App() {
  return (
    <AdminErrorBoundary>
      <BrowserRouter>
        <AdminAuthProvider>
          <Routes>
          <Route path="/login" element={<AdminLoginPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/access-denied" element={<AccessDeniedPage />} />

          <Route path="/" element={<AdminProtectedRoute><AdminOverviewPage /></AdminProtectedRoute>} />
          <Route path="/users" element={<AdminProtectedRoute><AdminUsersPage /></AdminProtectedRoute>} />
          <Route path="/applications" element={<AdminProtectedRoute><AdminApplicationsPage /></AdminProtectedRoute>} />
          <Route path="/leads" element={<AdminProtectedRoute><AdminLeadsPage /></AdminProtectedRoute>} />
          <Route path="/consultations" element={<AdminProtectedRoute><AdminConsultationsPage /></AdminProtectedRoute>} />
          <Route path="/analytics" element={<AdminProtectedRoute><AdminAnalyticsPage /></AdminProtectedRoute>} />
          <Route path="/knowledge-library" element={<AdminProtectedRoute><AdminKnowledgeLibraryPage /></AdminProtectedRoute>} />
          <Route path="/knowledge-graph" element={<AdminProtectedRoute><AdminKnowledgeGraphPage /></AdminProtectedRoute>} />
          <Route path="/agents" element={<AdminProtectedRoute><AdminAgentsPage /></AdminProtectedRoute>} />
          <Route path="/roles" element={<AdminProtectedRoute><AdminRolesPage /></AdminProtectedRoute>} />
          <Route path="/integrations" element={<AdminProtectedRoute><AdminIntegrationsPage section="overview" /></AdminProtectedRoute>} />
          <Route path="/integrations/database" element={<AdminProtectedRoute><AdminIntegrationsPage section="database" /></AdminProtectedRoute>} />
          <Route path="/integrations/communication" element={<AdminProtectedRoute><AdminIntegrationsPage section="communication" /></AdminProtectedRoute>} />
          <Route path="/integrations/cms" element={<AdminProtectedRoute><AdminIntegrationsPage section="cms" /></AdminProtectedRoute>} />
          <Route path="/integrations/workflow" element={<AdminProtectedRoute><AdminIntegrationsPage section="workflow" /></AdminProtectedRoute>} />
          <Route path="/audit-logs" element={<AdminProtectedRoute><AdminAuditLogsPage /></AdminProtectedRoute>} />
          <Route path="/security" element={<AdminProtectedRoute><AdminSecurityPage /></AdminProtectedRoute>} />
          <Route path="/system-health" element={<AdminProtectedRoute><AdminSystemHealthPage /></AdminProtectedRoute>} />
          <Route path="/automation-monitor" element={<AdminProtectedRoute><AdminAutomationMonitorPage /></AdminProtectedRoute>} />
          <Route path="/reports" element={<AdminProtectedRoute><AdminReportsPage /></AdminProtectedRoute>} />
          <Route path="/settings" element={<AdminProtectedRoute><AdminSettingsPage /></AdminProtectedRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AdminAuthProvider>
      </BrowserRouter>
    </AdminErrorBoundary>
  );
}
