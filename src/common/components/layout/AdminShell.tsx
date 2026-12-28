import { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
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
    faBars,
    faXmark,
    faCircleDot,
    faUserAstronaut,
    faTrophy,
} from '@fortawesome/free-solid-svg-icons';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { MAIN_SITE_URL } from '@/spacetimedb/config';
import { ExternalLink } from '@/common/components/ExternalLink';

interface AdminShellProps {
    currentPath: string;
    children: ComponentChildren;
}

interface NavItem {
    path: string;
    label: string;
    icon: IconDefinition;
    visible: boolean;
    badge: number;
    badgeTone?: 'warning' | 'cyan' | 'lime';
    pulse?: boolean;
}

interface NavGroup {
    id: string;
    label: string;
    items: NavItem[];
}

const BADGE_CLASSES: Record<NonNullable<NavItem['badgeTone']>, string> = {
    warning: 'bg-vj-yellow/20 border-vj-yellow/50 text-vj-yellow',
    cyan: 'bg-vj-cyan/15 border-vj-cyan/45 text-vj-cyan',
    lime: 'bg-vj-lime/15 border-vj-lime/45 text-vj-lime',
};

export const AdminShell = ({ currentPath, children }: AdminShellProps) => {
    const { authUser, isConnected, data, can, logout } = useBackoffice();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const pendingSubmissionsCount = data.gameSubmissions.filter(
        (s) => s.status === 'pending_review'
    ).length;
    const pendingDeveloperCount =
        data.developerClaims.filter((c) => c.status === 'pending').length +
        data.developerEditRequests.filter((e) => e.status === 'pending_review').length;
    const summaryDirty =
        (data.catalogSummary?.dirtyCount ?? 0) + (data.catalogSummary?.conflictCount ?? 0);
    const localDirty = data.catalogGames.filter(
        (g) => g.syncState === 'dirty_local' || g.syncState === 'conflict'
    ).length;
    const dirtyCatalogCount = Math.max(summaryDirty, localDirty);
    const activeSyncRunning =
        (data.catalogSummary?.activeSyncCount ?? 0) > 0 ||
        data.syncJobs.some((j) => j.status === 'running' || j.status === 'queued');
    const activeLootDropsCount = data.lootDrops.filter(
        (d) => d.status === 'active' && (d.expiresAtMs === 0 || d.expiresAtMs >= Date.now())
    ).length;
    const draftPatchNotesCount = data.patchNotes.filter((p) => p.status === 'draft').length;
    const pendingJamsCount = (data.jamEvents ?? []).filter(
        (j) => j.publicationStatus === 'pending_review'
    ).length;

    const rawGroups: NavGroup[] = [
        {
            id: 'general',
            label: 'General',
            items: [
                {
                    path: '/',
                    label: 'Resumen',
                    icon: faGaugeHigh,
                    visible: true,
                    badge: 0,
                },
            ],
        },
        {
            id: 'catalog',
            label: 'Catálogo',
            items: [
                {
                    path: '/submissions',
                    label: 'Moderación Juegos',
                    icon: faInbox,
                    visible:
                        can(PERMISSIONS.CATALOG_VIEW_ENTRIES) ||
                        can(PERMISSIONS.CATALOG_MODERATE_SUBMISSIONS),
                    badge: pendingSubmissionsCount,
                    badgeTone: 'warning',
                },
                {
                    path: '/developers',
                    label: 'Desarrolladores',
                    icon: faUserAstronaut,
                    visible:
                        can(PERMISSIONS.DEVELOPER_MANAGE_AUTHORSHIP) ||
                        can(PERMISSIONS.CATALOG_MODERATE_SUBMISSIONS) ||
                        can(PERMISSIONS.CATALOG_VIEW_ENTRIES),
                    badge: pendingDeveloperCount,
                    badgeTone: 'warning',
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
                    badgeTone: 'cyan',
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
            ],
        },
        {
            id: 'community',
            label: 'Contenido y Comunidad',
            items: [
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
                },
                {
                    path: '/patch-notes',
                    label: 'Notas de Parches',
                    icon: faBullhorn,
                    visible:
                        can(PERMISSIONS.PATCH_NOTES_VIEW_ENTRIES) ||
                        can(PERMISSIONS.PATCH_NOTES_WRITE_ENTRY) ||
                        can(PERMISSIONS.PATCH_NOTES_DELETE_ENTRY),
                    badge: draftPatchNotesCount,
                    badgeTone: 'warning',
                },
                {
                    path: '/community-banners',
                    label: 'Comunidad y Redes',
                    icon: faShareNodes,
                    visible:
                        can(PERMISSIONS.COMMUNITY_MANAGE_BANNERS) ||
                        can(PERMISSIONS.SYSTEM_MANAGE_CONFIG),
                    badge: 0,
                },
                {
                    path: '/newsletter',
                    label: 'Newsletter',
                    icon: faEnvelope,
                    visible:
                        can(PERMISSIONS.NEWSLETTER_VIEW_SUBSCRIBERS) ||
                        can(PERMISSIONS.NEWSLETTER_MANAGE_SUBSCRIBERS),
                    badge: 0,
                },
                {
                    path: '/loot-drops',
                    label: 'Sorteos & Keys',
                    icon: faGift,
                    visible:
                        can(PERMISSIONS.LOOT_VIEW_DROPS) ||
                        can(PERMISSIONS.LOOT_MANAGE_DROPS),
                    badge: activeLootDropsCount,
                    badgeTone: 'lime',
                },
                {
                    path: '/jams',
                    label: 'Game Jams',
                    icon: faTrophy,
                    visible:
                        can(PERMISSIONS.JAM_MODERATE_PAGES) ||
                        can(PERMISSIONS.JAM_EDIT_ANY_PAGE) ||
                        can(PERMISSIONS.JAM_MANAGE_ORGANIZERS) ||
                        can(PERMISSIONS.JAM_DELETE_ANY_PAGE),
                    badge: pendingJamsCount,
                    badgeTone: 'warning',
                },
            ],
        },
        {
            id: 'access',
            label: 'Acceso y Seguridad',
            items: [
                {
                    path: '/users',
                    label: 'Usuarios y Permisos',
                    icon: faUsersGear,
                    visible:
                        can(PERMISSIONS.SYSTEM_MANAGE_PERMISSIONS) ||
                        can(PERMISSIONS.SYSTEM_MANAGE_ROLES),
                    badge: 0,
                },
                {
                    path: '/roles',
                    label: 'Roles RBAC',
                    icon: faShieldHalved,
                    visible: can(PERMISSIONS.SYSTEM_MANAGE_ROLES),
                    badge: 0,
                },
            ],
        },
        {
            id: 'system',
            label: 'Sistema',
            items: [
                {
                    path: '/site-config',
                    label: 'Config Frontend',
                    icon: faSliders,
                    visible: can(PERMISSIONS.SYSTEM_MANAGE_CONFIG),
                    badge: 0,
                },
                {
                    path: '/data',
                    label: 'Datos SpacetimeDB',
                    icon: faDatabase,
                    visible: can(PERMISSIONS.SYSTEM_MANAGE_DATA),
                    badge: 0,
                },
                {
                    path: '/audit',
                    label: 'Auditoría',
                    icon: faClockRotateLeft,
                    visible: can(PERMISSIONS.SYSTEM_VIEW_AUDIT),
                    badge: 0,
                },
            ],
        },
    ];

    const navGroups = rawGroups
        .map((group) => ({ ...group, items: group.items.filter((i) => i.visible) }))
        .filter((group) => group.items.length > 0);

    const isItemActive = (path: string) =>
        path === '/' ? currentPath === '/' || currentPath === '' : currentPath.startsWith(path);

    let activeGroupLabel = 'General';
    let activeItemLabel = 'Resumen';
    for (const group of navGroups) {
        const match = group.items.find((item) => isItemActive(item.path));
        if (match) {
            activeGroupLabel = group.label;
            activeItemLabel = match.label;
            break;
        }
    }

    const displayName = authUser?.name || authUser?.email || authUser?.sub || 'Administrador';
    const initials = displayName.trim().slice(0, 2).toUpperCase();
    const roleNames = data.myRoleSlugs.map((s) => data.rolesBySlug[s]?.label || s);

    const handleNav = (path: string) => {
        route(path);
        setMobileMenuOpen(false);
    };

    const renderNavGroups = () => (
        <div className="space-y-5">
            {navGroups.map((group) => (
                <div key={group.id} className="space-y-1">
                    <div className="px-3 text-[10px] font-black uppercase tracking-[0.14em] text-vj-muted/85">
                        {group.label}
                    </div>
                    <div className="space-y-0.5">
                        {group.items.map((item) => {
                            const active = isItemActive(item.path);
                            const badgeTone = item.badgeTone ?? 'warning';
                            return (
                                <button
                                    key={item.path}
                                    type="button"
                                    onClick={() => handleNav(item.path)}
                                    aria-current={active ? 'page' : undefined}
                                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-vj-sm text-[13px] font-bold transition-all cursor-pointer border-l-2 ${
                                        active
                                            ? 'bg-vj-surface-2 text-vj-text border-vj-yellow shadow-sm'
                                            : 'border-transparent text-vj-text-soft/80 hover:text-vj-text hover:bg-vj-surface/70'
                                    }`}
                                >
                                    <FontAwesomeIcon
                                        icon={item.icon}
                                        className={`w-4 text-xs shrink-0 ${
                                            active ? 'text-vj-yellow' : 'text-vj-muted'
                                        }`}
                                        aria-hidden="true"
                                    />
                                    <span className="flex-1 text-left truncate">{item.label}</span>
                                    {item.badge > 0 && (
                                        <span
                                            className={`px-1.5 py-0.5 rounded-vj-sm border text-[10px] font-black tabular-nums leading-none ${BADGE_CLASSES[badgeTone]}`}
                                        >
                                            {item.badge}
                                        </span>
                                    )}
                                    {item.pulse && (
                                        <span
                                            className="w-2 h-2 rounded-full bg-vj-cyan animate-pulse shrink-0"
                                            title="Sincronización activa"
                                        />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>
            ))}
        </div>
    );

    return (
        <div className="min-h-screen flex flex-col bg-vj-bg text-vj-text">
            {/* Top 3px Venezuela tricolor stripe */}
            <div className="sticky top-0 z-50 w-full h-[3px] flex shrink-0" aria-hidden="true">
                <div className="flex-1 bg-vj-yellow" />
                <div className="flex-1 bg-vj-blue" />
                <div className="flex-1 bg-vj-red" />
            </div>

            <div className="flex-1 flex flex-col lg:flex-row min-h-0">
                {/* Mobile Header */}
                <header className="lg:hidden sticky top-[3px] z-40 flex items-center justify-between gap-3 px-4 py-3 bg-vj-bg-deep/95 backdrop-blur-xl border-b border-vj-border/70">
                    <div className="flex items-center gap-3 min-w-0">
                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen((v) => !v)}
                            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú de navegación'}
                            aria-expanded={mobileMenuOpen}
                            className="w-10 h-10 rounded-vj-sm border border-vj-border bg-vj-surface flex items-center justify-center text-vj-text hover:border-vj-yellow transition-colors cursor-pointer shrink-0"
                        >
                            <FontAwesomeIcon icon={mobileMenuOpen ? faXmark : faBars} />
                        </button>
                        <div className="min-w-0">
                            <div className="text-xs font-black tracking-wider text-vj-text truncate">
                                VENEZUELA JUEGA
                            </div>
                            <div className="text-[11px] font-bold text-vj-yellow truncate">
                                {activeItemLabel}
                            </div>
                        </div>
                    </div>

                    <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-vj-pill border text-[11px] font-bold shrink-0 ${
                            isConnected
                                ? 'border-vj-lime/40 bg-vj-lime/10 text-vj-lime'
                                : 'border-vj-yellow/45 bg-vj-yellow/10 text-vj-yellow'
                        }`}
                    >
                        <FontAwesomeIcon icon={faCircleDot} className="text-[9px]" aria-hidden="true" />
                        <span>{isConnected ? 'En vivo' : 'Reconectando'}</span>
                    </span>
                </header>

                {/* Mobile Drawer */}
                {mobileMenuOpen && (
                    <div className="lg:hidden fixed inset-x-0 top-[63px] bottom-0 z-40 bg-vj-bg-deep/95 backdrop-blur-xl overflow-y-auto p-4 flex flex-col justify-between gap-6 border-b border-vj-border animate-fade-in-fast">
                        <nav aria-label="Navegación del backoffice">{renderNavGroups()}</nav>
                        <div className="pt-4 border-t border-vj-border/60 space-y-3">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-vj-sm bg-vj-yellow/15 border border-vj-yellow/40 text-vj-yellow text-xs font-black flex items-center justify-center shrink-0">
                                    {initials}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="text-xs font-bold text-vj-text truncate">{displayName}</div>
                                    <div className="text-[11px] text-vj-muted truncate">
                                        {roleNames.join(' · ') || 'Equipo Backoffice'}
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <ExternalLink
                                    href={MAIN_SITE_URL}
                                    className="btn btn-outline border-vj-border btn-sm flex-1 gap-1.5 text-xs"
                                >
                                    <FontAwesomeIcon icon={faArrowUpRightFromSquare} />
                                    Ir al sitio
                                </ExternalLink>
                                <button
                                    type="button"
                                    onClick={logout}
                                    className="btn btn-ghost btn-sm text-vj-muted hover:text-[#FF8A95] gap-1.5 text-xs"
                                >
                                    <FontAwesomeIcon icon={faRightFromBracket} />
                                    Salir
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Desktop Sidebar */}
                <aside className="hidden lg:flex lg:w-72 lg:sticky lg:top-[3px] lg:h-[calc(100vh-3px)] bg-vj-bg-deep border-r border-vj-border/65 flex-col shrink-0">
                    {/* Brand Header */}
                    <div className="px-5 py-4 border-b border-vj-hairline flex items-center justify-between gap-2">
                        <button
                            type="button"
                            onClick={() => handleNav('/')}
                            className="flex items-center gap-3 text-left group cursor-pointer min-w-0"
                        >
                            <span className="w-9 h-9 rounded-vj-sm bg-vj-yellow text-vj-ink font-black text-xs flex items-center justify-center shadow-sm shrink-0 group-hover:brightness-105 transition-all">
                                VJ
                            </span>
                            <div className="min-w-0">
                                <div className="text-sm font-black tracking-wide text-vj-text leading-tight truncate">
                                    VENEZUELA JUEGA
                                </div>
                                <div className="text-[10px] font-black uppercase tracking-[0.18em] text-vj-yellow">
                                    Backoffice
                                </div>
                            </div>
                        </button>
                        <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                isConnected
                                    ? 'bg-vj-lime shadow-[0_0_10px_rgba(163,230,53,0.65)]'
                                    : 'bg-vj-yellow animate-pulse'
                            }`}
                            title={isConnected ? 'Conectado a Maincloud' : 'Reconectando con Maincloud'}
                        />
                    </div>

                    {/* Grouped Navigation */}
                    <nav
                        aria-label="Navegación principal del backoffice"
                        className="p-3.5 overflow-y-auto flex-1"
                    >
                        {renderNavGroups()}
                    </nav>

                    {/* User Footer */}
                    <div className="p-4 border-t border-vj-hairline bg-vj-surface/40 space-y-3">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-vj-sm bg-vj-cyan/15 border border-vj-cyan/40 text-vj-cyan text-xs font-black flex items-center justify-center shrink-0">
                                {initials}
                            </div>
                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="text-xs font-bold text-vj-text truncate">{displayName}</div>
                                {roleNames.length > 0 && (
                                    <div className="flex flex-wrap gap-1">
                                        {roleNames.map((r) => (
                                            <span
                                                key={r}
                                                className="px-1.5 py-0.5 rounded-vj-sm bg-vj-surface-2 border border-vj-border text-vj-cyan text-[10px] font-black leading-none"
                                            >
                                                {r}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <ExternalLink
                                href={MAIN_SITE_URL}
                                className="btn btn-outline border-vj-border hover:border-vj-yellow hover:bg-vj-surface-2 btn-xs flex-1 gap-1.5 text-vj-text-soft"
                            >
                                <FontAwesomeIcon icon={faArrowUpRightFromSquare} />
                                Sitio
                            </ExternalLink>
                            <button
                                type="button"
                                onClick={logout}
                                className="btn btn-ghost btn-xs text-vj-muted hover:text-[#FF8A95] gap-1.5"
                            >
                                <FontAwesomeIcon icon={faRightFromBracket} />
                                Salir
                            </button>
                        </div>
                    </div>
                </aside>

                {/* Main Content Column */}
                <div className="flex-1 min-w-0 flex flex-col">
                    {/* Desktop Contextual Topbar */}
                    <div className="hidden lg:flex sticky top-[3px] z-30 items-center justify-between gap-4 px-8 py-3 bg-vj-bg/85 backdrop-blur-xl border-b border-vj-hairline">
                        <div className="flex items-center gap-2 text-xs">
                            <span className="font-bold uppercase tracking-wider text-vj-muted">
                                {activeGroupLabel}
                            </span>
                            <span className="text-vj-border">/</span>
                            <span className="font-black text-vj-text">{activeItemLabel}</span>
                        </div>

                        <div className="flex items-center gap-3">
                            {pendingSubmissionsCount > 0 && !currentPath.startsWith('/submissions') && (
                                <button
                                    type="button"
                                    onClick={() => handleNav('/submissions')}
                                    className="inline-flex items-center gap-2 px-3 py-1 rounded-vj-sm border border-vj-yellow/50 bg-vj-yellow/15 text-vj-yellow hover:bg-vj-yellow hover:text-vj-ink text-xs font-black transition-colors cursor-pointer"
                                >
                                    <FontAwesomeIcon icon={faInbox} className="text-[11px]" aria-hidden="true" />
                                    <span>
                                        {pendingSubmissionsCount} juego{pendingSubmissionsCount === 1 ? '' : 's'} por moderar
                                    </span>
                                </button>
                            )}
                            {pendingJamsCount > 0 && !currentPath.startsWith('/jams') && (
                                <button
                                    type="button"
                                    onClick={() => handleNav('/jams')}
                                    className="inline-flex items-center gap-2 px-3 py-1 rounded-vj-sm border border-vj-yellow/50 bg-vj-yellow/15 text-vj-yellow hover:bg-vj-yellow hover:text-vj-ink text-xs font-black transition-colors cursor-pointer"
                                >
                                    <FontAwesomeIcon icon={faTrophy} className="text-[11px]" aria-hidden="true" />
                                    <span>
                                        {pendingJamsCount} jam{pendingJamsCount === 1 ? '' : 's'} por moderar
                                    </span>
                                </button>
                            )}
                            <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-vj-pill border text-[11px] font-bold ${
                                    isConnected
                                        ? 'border-vj-lime/35 bg-vj-lime/10 text-vj-lime'
                                        : 'border-vj-yellow/45 bg-vj-yellow/10 text-vj-yellow'
                                }`}
                            >
                                <FontAwesomeIcon icon={faCircleDot} className="text-[9px]" aria-hidden="true" />
                                <span>{isConnected ? 'Maincloud en vivo' : 'Reconectando…'}</span>
                            </span>
                        </div>
                    </div>

                    <main className="flex-1 min-w-0 p-5 md:p-8 max-w-7xl w-full mx-auto">
                        {children}
                    </main>
                </div>
            </div>
        </div>
    );
};
