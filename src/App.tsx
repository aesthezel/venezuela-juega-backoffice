import { useState } from 'preact/hooks';
import { Router } from 'preact-router';
import { BackofficeProvider } from '@/spacetimedb/BackofficeProvider';
import { AuthGate } from '@/common/components/layout/AuthGate';
import { AdminShell } from '@/common/components/layout/AdminShell';
import AuthCallbackPage from '@/pages/AuthCallbackPage';
import DashboardPage from '@/features/dashboard/DashboardPage';
import UsersRbacPage from '@/features/rbac/UsersRbacPage';
import RolesPage from '@/features/rbac/RolesPage';
import SiteConfigPage from '@/features/site-config/SiteConfigPage';
import BlogAdminPage from '@/features/blog-admin/BlogAdminPage';
import DataExplorerPage from '@/features/data-explorer/DataExplorerPage';
import AuditLogPage from '@/features/audit/AuditLogPage';

const App = () => {
    const [currentPath, setCurrentPath] = useState(
        typeof window !== 'undefined' ? window.location.pathname : '/'
    );

    const isCallback = currentPath.startsWith('/auth/callback');

    return (
        <BackofficeProvider>
            {isCallback ? (
                <Router onChange={(e) => setCurrentPath(e.url)}>
                    <AuthCallbackPage path="/auth/callback" />
                </Router>
            ) : (
                <AuthGate>
                    <AdminShell currentPath={currentPath}>
                        <Router onChange={(e) => setCurrentPath(e.url)}>
                            <DashboardPage path="/" />
                            <UsersRbacPage path="/users" />
                            <RolesPage path="/roles" />
                            <SiteConfigPage path="/site-config" />
                            <BlogAdminPage path="/blog" />
                            <DataExplorerPage path="/data" />
                            <AuditLogPage path="/audit" />
                            <DashboardPage default />
                        </Router>
                    </AdminShell>
                </AuthGate>
            )}
        </BackofficeProvider>
    );
};

export default App;
