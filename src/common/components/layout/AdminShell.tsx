import { ComponentChildren } from 'preact';
import { route } from 'preact-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faGaugeHigh,
    faUsersGear,
    faShieldHalved,
    faSliders,
    faNewspaper,
    faDatabase,
    faClockRotateLeft,
    faRightFromBracket,
    faArrowUpRightFromSquare,
    faGamepad,
    faInbox,
    faRotate,
    faBullhorn,
    faShareNodes,
    faEnvelope,
    faGift,
} from '@fortawesome/free-solid-svg-icons';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { MAIN_SITE_URL } from '@/spacetimedb/config';
import { ExternalLink } from '@/common/components/ExternalLink';

interface AdminShellProps {
    currentPath: string;
    children: ComponentChildren;
}

export const AdminShell = ({ currentPath, children }: AdminShellProps) => {
    const { authUser, isConnected, data, can, logout } = useBackoffice();

    const pendingSubmissionsCount = data.gameSubmissions.filter((s) => s.status === 'pending_review').length;
    const dirtyCatalogCount = data.catalogGames.filter(
        (g) => g.syncState === 'dirty_local' || g.syncState === 'conflict'
    ).length;
    const activeSyncRunning = data.syncJobs.some((j) => j.status === 'running' || j.status === 'queued');
    const activeLootDropsCount = data.lootDrops.filter(
        (d) => d.status === 'active' && (d.expiresAtMs === 0 || d.expiresAtMs >= Date.now())
    ).length;

    const navItems = [
        {
            path: '/',
            label: 'Resumen',
            icon: faGaugeHigh,
            visible: true,
            badge: 0,
            pulse: false,
        },
        {
            path: '/submissions',
            label: 'Moderación Juegos',
            icon: faInbox,
            visible:
                can(PERMISSIONS.CATALOG_VIEW_ENTRIES) ||
                can(PERMISSIONS.CATALOG_MODERATE_SUBMISSIONS),
            badge: pendingSubmissionsCount,
            pulse: false,
        },
        {
            path: '/catalog',
            label: 'Catálogo Cacheado',
            icon: faGamepad,
            visible:
                can(PERMISSIONS.CATALOG_VIEW_ENTRIES) ||
                can(PERMISSIONS.CATALOG_EDIT_GAMES) ||
                can(PERMISSIONS.CATALOG_SYNC_SHEETS),
            badge: dirtyCatalogCount,
            pulse: false,
        },
        {
            path: '/sync',
            label: 'Sync & Tiendas',
            icon: faRotate,
            visible:
                can(PERMISSIONS.CATALOG_VIEW_ENTRIES) ||
                can(PERMISSIONS.CATALOG_SYNC_SHEETS),
            badge: 0,
            pulse: activeSyncRunning,
        },
        {
            path: '/users',
            label: 'Usuarios y Permisos',
            icon: faUsersGear,
            visible: can(PERMISSIONS.SYSTEM_MANAGE_PERMISSIONS) || can(PERMISSIONS.SYSTEM_MANAGE_ROLES),
            badge: 0,
            pulse: false,
        },
        {
            path: '/roles',
            label: 'Roles RBAC',
            icon: faShieldHalved,
            visible: can(PERMISSIONS.SYSTEM_MANAGE_ROLES),
            badge: 0,
            pulse: false,
        },
        {
            path: '/site-config',
            label: 'Config Frontend',
            icon: faSliders,
            visible: can(PERMISSIONS.SYSTEM_MANAGE_CONFIG),
            badge: 0,
            pulse: false,
        },
        {
            path: '/community-banners',
            label: 'Comunidad y Redes',
            icon: faShareNodes,
            visible:
                can(PERMISSIONS.COMMUNITY_MANAGE_BANNERS) ||
                can(PERMISSIONS.SYSTEM_MANAGE_CONFIG),
            badge: 0,
            pulse: false,
        },
        {
            path: '/newsletter',
            label: 'Newsletter',
            icon: faEnvelope,
            visible:
                can(PERMISSIONS.NEWSLETTER_VIEW_SUBSCRIBERS) ||
                can(PERMISSIONS.NEWSLETTER_MANAGE_SUBSCRIBERS),
            badge: 0,
            pulse: false,
        },
        {
            path: '/loot-drops',
            label: 'Sorteos & Keys',
            icon: faGift,
            visible:
                can(PERMISSIONS.LOOT_VIEW_DROPS) ||
                can(PERMISSIONS.LOOT_MANAGE_DROPS),
            badge: activeLootDropsCount,
            pulse: false,
        },
        {
            path: '/blog',
            label: 'Blog y Moderación',
            icon: faNewspaper,
            visible:
                can(PERMISSIONS.BLOG_WRITE_POST) ||
                can(PERMISSIONS.BLOG_EDIT_ANY_POST) ||
                can(PERMISSIONS.BLOG_DELETE_ANY_POST) ||
                can(PERMISSIONS.BLOG_DELETE_COMMENTS),
            badge: 0,
            pulse: false,
        },
        {
            path: '/patch-notes',
            label: 'Notas de Parches',
            icon: faBullhorn,
            visible:
                can(PERMISSIONS.PATCH_NOTES_VIEW_ENTRIES) ||
                can(PERMISSIONS.PATCH_NOTES_WRITE_ENTRY) ||
                can(PERMISSIONS.PATCH_NOTES_DELETE_ENTRY),
            badge: data.patchNotes.filter((p) => p.status === 'draft').length,
            pulse: false,
        },
        {
            path: '/data',
            label: 'Datos SpacetimeDB',
            icon: faDatabase,
            visible: can(PERMISSIONS.SYSTEM_MANAGE_DATA),
            badge: 0,
            pulse: false,
        },
        {
            path: '/audit',
            label: 'Auditoría',
            icon: faClockRotateLeft,
            visible: can(PERMISSIONS.SYSTEM_VIEW_AUDIT),
            badge: 0,
            pulse: false,
        },
    ].filter((item) => item.visible);

    const displayName = authUser?.name || authUser?.email || authUser?.sub || 'Administrador';
    const roleNames = data.myRoleSlugs.map((s) => data.rolesBySlug[s]?.label || s);

    return (
        <div className="min-h-screen flex flex-col lg:flex-row bg-base-100 text-base-content">
            {/* Sidebar */}
            <aside className="w-full lg:w-68 lg:min-h-screen bg-base-200 border-b lg:border-b-0 lg:border-r border-surface-700 flex flex-col">
                <div className="p-5 border-b border-surface-700 flex items-center justify-between">
                    <div>
                        <div className="text-sm font-black tracking-wide text-white">VENEZUELA JUEGA</div>
                        <div className="text-[10px] font-black uppercase tracking-[0.2em] text-accent-teal">
                            Backoffice RBAC
                        </div>
                    </div>
                    <span
                        className={`badge badge-xs ${isConnected ? 'badge-success' : 'badge-warning'}`}
                        title={isConnected ? 'Conectado a Maincloud' : 'Reconectando'}
                    />
                </div>

                <nav className="p-3 flex flex-row lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible flex-1">
                    {navItems.map((item) => {
                        const active =
                            item.path === '/'
                                ? currentPath === '/' || currentPath === ''
                                : currentPath.startsWith(item.path);
                        return (
                            <button
                                key={item.path}
                                type="button"
                                onClick={() => route(item.path)}
                                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                                    active
                                        ? 'bg-accent-teal-dark/25 text-white border border-accent-teal-dark/50'
                                        : 'text-base-content/70 hover:text-white hover:bg-white/5 border border-transparent'
                                }`}
                            >
                                <FontAwesomeIcon
                                    icon={item.icon}
                                    className={active ? 'text-accent-teal' : 'text-base-content/50'}
                                />
                                <span className="flex-1 text-left">{item.label}</span>
                                {item.badge > 0 && (
                                    <span className="badge badge-xs badge-warning font-black">
                                        {item.badge}
                                    </span>
                                )}
                                {item.pulse && (
                                    <span className="w-2 h-2 rounded-full bg-info animate-pulse" />
                                )}
                            </button>
                        );
                    })}
                </nav>

                <div className="p-4 border-t border-surface-700 space-y-3 bg-base-300/20">
                    <div className="space-y-1">
                        <div className="text-xs font-bold text-white truncate">{displayName}</div>
                        {roleNames.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                                {roleNames.map((r) => (
                                    <span
                                        key={r}
                                        className="px-2 py-0.5 rounded-full bg-accent-teal-dark/25 border border-accent-teal-dark/40 text-accent-teal text-[10px] font-black"
                                    >
                                        {r}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                        <ExternalLink
                            href={MAIN_SITE_URL}
                            className="btn btn-outline border-surface-700 btn-xs flex-1 rounded-lg gap-1.5"
                        >
                            <FontAwesomeIcon icon={faArrowUpRightFromSquare} />
                            Sitio
                        </ExternalLink>
                        <button
                            type="button"
                            onClick={logout}
                            className="btn btn-ghost btn-xs text-base-content/70 hover:text-error gap-1.5"
                        >
                            <FontAwesomeIcon icon={faRightFromBracket} />
                            Salir
                        </button>
                    </div>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 min-w-0 p-5 md:p-8 max-w-7xl w-full mx-auto">
                {children}
            </main>
        </div>
    );
};
