import { useState } from 'preact/hooks';
import { Router } from 'preact-router';
import { BackofficeProvider } from '@/spacetimedb/BackofficeProvider';
import { ToastProvider } from '@/common/components/ui/Toast';
import { AuthGate } from '@/common/components/layout/AuthGate';
import { AdminShell } from '@/common/components/layout/AdminShell';
import AuthCallbackPage from '@/pages/AuthCallbackPage';
import AuthSilentCallbackPage from '@/pages/AuthSilentCallbackPage';
import DashboardPage from '@/features/dashboard/DashboardPage';
import UsersRbacPage from '@/features/rbac/UsersRbacPage';
import RolesPage from '@/features/rbac/RolesPage';
import SiteConfigPage from '@/features/site-config/SiteConfigPage';
import CommunityBannersPage from '@/features/community-banners/CommunityBannersPage';
import NewsletterSubscribersPage from '@/features/newsletter/NewsletterSubscribersPage';
import LootDropsAdminPage from '@/features/loot-drops/LootDropsAdminPage';
import BlogAdminPage from '@/features/blog-admin/BlogAdminPage';
import PatchNotesAdminPage from '@/features/patch-notes/PatchNotesAdminPage';
import DataExplorerPage from '@/features/data-explorer/DataExplorerPage';
import AuditLogPage from '@/features/audit/AuditLogPage';
import SubmissionsModerationPage from '@/features/submissions/SubmissionsModerationPage';
import CatalogCachePage from '@/features/catalog-admin/CatalogCachePage';
import SheetSyncCenterPage from '@/features/catalog-sync/SheetSyncCenterPage';
import DevelopersAdminPage from '@/features/developers/DevelopersAdminPage';
import JamsAdminPage from '@/features/jams-admin/JamsAdminPage';

const App = () => {
    const [currentPath, setCurrentPath] = useState(
        typeof window !== 'undefined' ? window.location.pathname : '/'
    );

    const isCallback = currentPath.startsWith('/auth/callback');
    const isSilentCallback = currentPath.startsWith('/auth/silent-callback');

    const exitCallback = (target: string) => {
        const nextUrl = target || '/';
        if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', nextUrl);
        }
        setCurrentPath(nextUrl);
    };

    return (
        <BackofficeProvider>
            <ToastProvider>
            {isSilentCallback ? (
                <AuthSilentCallbackPage />
            ) : isCallback ? (
                <AuthCallbackPage onNavigate={exitCallback} />
            ) : (
                <AuthGate>
                    <AdminShell currentPath={currentPath}>
                        <Router onChange={(e) => setCurrentPath(e.url)}>
                            <DashboardPage path="/" />
                            <SubmissionsModerationPage path="/submissions" />
                            <DevelopersAdminPage path="/developers" />
                            <CatalogCachePage path="/catalog" />
                            <SheetSyncCenterPage path="/sync" />
                            <UsersRbacPage path="/users" />
                            <RolesPage path="/roles" />
                            <SiteConfigPage path="/site-config" />
                            <CommunityBannersPage path="/community-banners" />
                            <NewsletterSubscribersPage path="/newsletter" />
                            <LootDropsAdminPage path="/loot-drops" />
                            <BlogAdminPage path="/blog" />
                            <JamsAdminPage path="/jams" />
                            <PatchNotesAdminPage path="/patch-notes" />
                            <DataExplorerPage path="/data" />
                            <AuditLogPage path="/audit" />
                            <DashboardPage default />
                        </Router>
                    </AdminShell>
                </AuthGate>
            )}
            </ToastProvider>
        </BackofficeProvider>
    );
};

export default App;
