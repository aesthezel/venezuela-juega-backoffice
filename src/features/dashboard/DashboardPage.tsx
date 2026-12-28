import { RoutableProps, route } from 'preact-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faArrowRight,
    faBullhorn,
    faClockRotateLeft,
    faEnvelope,
    faGamepad,
    faGift,
    faInbox,
    faNewspaper,
    faShieldHalved,
    faSliders,
    faTriangleExclamation,
    faUsers,
    faUserAstronaut,
    faTrophy,
} from '@fortawesome/free-solid-svg-icons';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';

const DashboardPage = (_props: RoutableProps) => {
    const { data, effectivePermissions, can } = useBackoffice();

    const totalHearts = data.gameStats.reduce((sum, g) => sum + g.totalHearts, 0);
    const totalVisits = data.gameStats.reduce((sum, g) => sum + g.totalVisits, 0);
    const publishedPosts = data.blogPosts.filter((p) => p.status === 'published').length;
    const draftPosts = data.blogPosts.filter((p) => p.status === 'draft').length;
    const pendingSubmissions = data.gameSubmissions.filter((s) => s.status === 'pending_review').length;
    const pendingDevClaims = data.developerClaims.filter((c) => c.status === 'pending').length;
    const pendingDevEdits = data.developerEditRequests.filter((e) => e.status === 'pending_review').length;
    const pendingDevTotal = pendingDevClaims + pendingDevEdits;
    const dirtyCatalog = Math.max(
        (data.catalogSummary?.dirtyCount ?? 0) + (data.catalogSummary?.conflictCount ?? 0),
        data.catalogGames.filter(
            (g) => g.syncState === 'dirty_local' || g.syncState === 'conflict'
        ).length
    );
    const catalogCountFromMeta = (() => {
        const metaCfg = data.siteConfigs.find((c) => c.key === 'catalog_sync_meta');
        if (!metaCfg) return 0;
        try {
            const parsed = JSON.parse(metaCfg.valueJson) as { mainCount?: number; jamsCount?: number };
            return Number(parsed.mainCount ?? 0) + Number(parsed.jamsCount ?? 0);
        } catch {
            return 0;
        }
    })();
    const cachedCatalogCount = catalogCountFromMeta || data.catalogGames.length;
    const activeSubscribers = data.newsletterSubscribers.filter((s) => s.status === 'active').length;
    const activeLootDrops = data.lootDrops.filter(
        (d) => d.status === 'active' && (d.expiresAtMs === 0 || d.expiresAtMs >= Date.now())
    ).length;
    const allJams = data.jamEvents ?? [];
    const pendingJams = allJams.filter((j) => j.publicationStatus === 'pending_review').length;
    const publishedJams = allJams.filter((j) => j.isPublished).length;
    const totalJams = allJams.length;

    const kpiCards = [
        {
            label: 'Moderación pendiente',
            value: pendingSubmissions,
            hint:
                pendingSubmissions > 0
                    ? 'Propuestas esperando revisión'
                    : 'Bandeja al día',
            icon: faInbox,
            accent: pendingSubmissions > 0 ? 'border-l-vj-yellow' : 'border-l-vj-lime',
            iconColor: pendingSubmissions > 0 ? 'text-vj-yellow bg-vj-yellow/15 border-vj-yellow/35' : 'text-vj-lime bg-vj-lime/15 border-vj-lime/35',
            path: '/submissions',
            visible:
                can(PERMISSIONS.CATALOG_VIEW_ENTRIES) ||
                can(PERMISSIONS.CATALOG_MODERATE_SUBMISSIONS),
        },
        {
            label: 'Desarrolladores y Autoría',
            value: pendingDevTotal,
            hint:
                pendingDevTotal > 0
                    ? `${pendingDevClaims} autoría · ${pendingDevEdits} ediciones`
                    : `${data.developerAssignments.filter((a) => a.isActive).length} asignaciones activas`,
            icon: faUserAstronaut,
            accent: pendingDevTotal > 0 ? 'border-l-vj-yellow' : 'border-l-vj-cyan',
            iconColor:
                pendingDevTotal > 0
                    ? 'text-vj-yellow bg-vj-yellow/15 border-vj-yellow/35'
                    : 'text-vj-cyan bg-vj-cyan/15 border-vj-cyan/35',
            path: '/developers',
            visible:
                can(PERMISSIONS.DEVELOPER_MANAGE_AUTHORSHIP) ||
                can(PERMISSIONS.CATALOG_MODERATE_SUBMISSIONS) ||
                can(PERMISSIONS.CATALOG_VIEW_ENTRIES),
        },
        {
            label: 'Catálogo cacheado',
            value: cachedCatalogCount,
            hint:
                dirtyCatalog > 0
                    ? `${dirtyCatalog} con cambios sin publicar`
                    : `${totalHearts.toLocaleString()} me gusta · ${totalVisits.toLocaleString()} visitas`,
            icon: faGamepad,
            accent: 'border-l-vj-cyan',
            iconColor: 'text-vj-cyan bg-vj-cyan/15 border-vj-cyan/35',
            path: '/catalog',
            visible:
                can(PERMISSIONS.CATALOG_VIEW_ENTRIES) ||
                can(PERMISSIONS.CATALOG_EDIT_GAMES) ||
                can(PERMISSIONS.CATALOG_SYNC_SHEETS),
        },
        {
            label: 'Usuarios y actividad',
            value: data.adminUsers.length,
            hint: `${totalVisits.toLocaleString()} visitas · ${data.gameStats.length} juegos`,
            icon: faUsers,
            accent: 'border-l-vj-blue',
            iconColor: 'text-vj-blue bg-vj-blue/15 border-vj-blue/35',
            path: '/users',
            visible: true,
        },
        {
            label: 'Artículos del blog',
            value: data.blogPosts.length,
            hint: `${publishedPosts} publicados · ${draftPosts} borradores`,
            icon: faNewspaper,
            accent: 'border-l-vj-magenta',
            iconColor: 'text-vj-magenta bg-vj-magenta/15 border-vj-magenta/35',
            path: '/blog',
            visible: true,
        },
        {
            label: 'Newsletter',
            value: activeSubscribers,
            hint: `${data.newsletterSubscribers.length} registros totales`,
            icon: faEnvelope,
            accent: 'border-l-vj-yellow',
            iconColor: 'text-vj-yellow bg-vj-yellow/15 border-vj-yellow/35',
            path: '/newsletter',
            visible:
                can(PERMISSIONS.NEWSLETTER_VIEW_SUBSCRIBERS) ||
                can(PERMISSIONS.NEWSLETTER_MANAGE_SUBSCRIBERS),
        },
        {
            label: 'Sorteos & Keys',
            value: activeLootDrops,
            hint: `${data.lootDrops.length} drops configurados`,
            icon: faGift,
            accent: 'border-l-vj-lime',
            iconColor: 'text-vj-lime bg-vj-lime/15 border-vj-lime/35',
            path: '/loot-drops',
            visible:
                can(PERMISSIONS.LOOT_VIEW_DROPS) ||
                can(PERMISSIONS.LOOT_MANAGE_DROPS),
        },
        {
            label: 'Game Jams',
            value: totalJams,
            hint:
                pendingJams > 0
                    ? `${pendingJams} esperando moderación`
                    : `${publishedJams} publicadas en vivo`,
            icon: faTrophy,
            accent: pendingJams > 0 ? 'border-l-vj-yellow' : 'border-l-vj-lime',
            iconColor:
                pendingJams > 0
                    ? 'text-vj-yellow bg-vj-yellow/15 border-vj-yellow/35'
                    : 'text-vj-lime bg-vj-lime/15 border-vj-lime/35',
            path: '/jams',
            visible:
                can(PERMISSIONS.JAM_MODERATE_PAGES) ||
                can(PERMISSIONS.JAM_EDIT_ANY_PAGE) ||
                can(PERMISSIONS.JAM_MANAGE_ORGANIZERS) ||
                can(PERMISSIONS.JAM_DELETE_ANY_PAGE),
        },
    ].filter((c) => c.visible);

    const hasAlerts = pendingSubmissions > 0 || dirtyCatalog > 0 || pendingDevTotal > 0 || pendingJams > 0;

    return (
        <div className="space-y-8">
            {/* Header */}
            <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-vj-hairline">
                <div>
                    <span className="inline-block text-[11px] font-black uppercase tracking-[0.16em] text-vj-yellow mb-1">
                        Centro de Control
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-black text-vj-text tracking-tight">
                        Panel General
                    </h1>
                    <p className="text-sm text-vj-text-soft mt-1">
                        Estado operativo en tiempo real de Venezuela Juega en SpacetimeDB.
                    </p>
                </div>

                <div className="flex flex-wrap gap-2">
                    {pendingSubmissions > 0 &&
                        (can(PERMISSIONS.CATALOG_VIEW_ENTRIES) ||
                            can(PERMISSIONS.CATALOG_MODERATE_SUBMISSIONS)) && (
                            <button
                                type="button"
                                onClick={() => route('/submissions')}
                                className="min-h-[38px] px-4 rounded-vj-sm bg-vj-yellow hover:brightness-105 text-vj-ink font-black text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-all cursor-pointer"
                            >
                                <FontAwesomeIcon icon={faInbox} aria-hidden="true" />
                                <span>Moderar ({pendingSubmissions})</span>
                            </button>
                        )}
                    {can(PERMISSIONS.SYSTEM_MANAGE_CONFIG) && (
                        <button
                            type="button"
                            onClick={() => route('/site-config')}
                            className="min-h-[38px] px-4 rounded-vj-sm border border-vj-border bg-vj-surface hover:border-vj-cyan text-vj-text font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-colors cursor-pointer"
                        >
                            <FontAwesomeIcon icon={faSliders} className="text-vj-cyan" aria-hidden="true" />
                            <span>Config Frontend</span>
                        </button>
                    )}
                    {can(PERMISSIONS.PATCH_NOTES_WRITE_ENTRY) && (
                        <button
                            type="button"
                            onClick={() => route('/patch-notes')}
                            className="min-h-[38px] px-4 rounded-vj-sm border border-vj-border bg-vj-surface hover:border-vj-yellow text-vj-text font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-colors cursor-pointer"
                        >
                            <FontAwesomeIcon icon={faBullhorn} className="text-vj-yellow" aria-hidden="true" />
                            <span>Parches</span>
                        </button>
                    )}
                </div>
            </header>

            {/* Operational Attention Strip */}
            {hasAlerts && (
                <section
                    aria-label="Acciones pendientes"
                    className="rounded-vj border border-vj-yellow/45 bg-vj-yellow/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                    <div className="flex items-start sm:items-center gap-3">
                        <span className="w-9 h-9 rounded-vj-sm bg-vj-yellow/20 border border-vj-yellow/40 text-vj-yellow flex items-center justify-center shrink-0">
                            <FontAwesomeIcon icon={faTriangleExclamation} aria-hidden="true" />
                        </span>
                        <div className="text-xs sm:text-sm text-vj-text">
                            <span className="font-black text-vj-yellow">Atención requerida: </span>
                            {pendingSubmissions > 0 && (
                                <span>
                                    Tienes <strong>{pendingSubmissions}</strong> propuesta{pendingSubmissions === 1 ? '' : 's'} de juegos pendiente{pendingSubmissions === 1 ? '' : 's'} de moderación.{' '}
                                </span>
                            )}
                            {pendingDevTotal > 0 && (
                                <span>
                                    Hay <strong>{pendingDevTotal}</strong> solicitud{pendingDevTotal === 1 ? '' : 'es'} de desarrolladores pendiente{pendingDevTotal === 1 ? '' : 's'} ({pendingDevClaims} autoría, {pendingDevEdits} edición).{' '}
                                </span>
                            )}
                            {dirtyCatalog > 0 && (
                                <span>
                                    Hay <strong>{dirtyCatalog}</strong> registro{dirtyCatalog === 1 ? '' : 's'} en el catálogo con ediciones locales sin sincronizar.{' '}
                                </span>
                            )}
                            {pendingJams > 0 && (
                                <span>
                                    Hay <strong>{pendingJams}</strong> Game Jam{pendingJams === 1 ? '' : 's'} pendiente{pendingJams === 1 ? '' : 's'} de moderación.
                                </span>
                            )}
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                        {pendingSubmissions > 0 && (
                            <button
                                type="button"
                                onClick={() => route('/submissions')}
                                className="px-3 py-1.5 rounded-vj-sm bg-vj-yellow text-vj-ink font-black text-xs uppercase tracking-wider cursor-pointer hover:brightness-105"
                            >
                                Ir a Moderación
                            </button>
                        )}
                        {pendingJams > 0 && (
                            <button
                                type="button"
                                onClick={() => route('/jams')}
                                className="px-3 py-1.5 rounded-vj-sm bg-vj-yellow text-vj-ink font-black text-xs uppercase tracking-wider cursor-pointer hover:brightness-105"
                            >
                                Moderar Jams
                            </button>
                        )}
                        {pendingDevTotal > 0 && (
                            <button
                                type="button"
                                onClick={() => route('/developers')}
                                className="px-3 py-1.5 rounded-vj-sm bg-vj-surface border border-vj-yellow/50 text-vj-yellow font-bold text-xs uppercase tracking-wider cursor-pointer hover:bg-vj-surface-2"
                            >
                                Ver Desarrolladores
                            </button>
                        )}
                        {dirtyCatalog > 0 && (
                            <button
                                type="button"
                                onClick={() => route('/catalog')}
                                className="px-3 py-1.5 rounded-vj-sm border border-vj-yellow/50 bg-vj-surface text-vj-yellow font-bold text-xs uppercase tracking-wider cursor-pointer hover:bg-vj-surface-2"
                            >
                                Ver Catálogo
                            </button>
                        )}
                    </div>
                </section>
            )}

            {/* KPI Grid */}
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {kpiCards.map((card) => (
                    <button
                        key={card.label}
                        type="button"
                        onClick={() => route(card.path)}
                        className={`text-left group rounded-vj border border-vj-border/70 border-l-[3px] ${card.accent} bg-vj-surface hover:bg-vj-surface-2/90 p-5 transition-all shadow-lg cursor-pointer flex items-start justify-between gap-4`}
                    >
                        <div className="space-y-1.5 min-w-0">
                            <div className="text-[11px] font-black uppercase tracking-wider text-vj-muted">
                                {card.label}
                            </div>
                            <div className="text-3xl font-black text-vj-text tabular-nums leading-none">
                                {card.value.toLocaleString()}
                            </div>
                            <div className="text-xs text-vj-text-soft/90 truncate pt-0.5">
                                {card.hint}
                            </div>
                        </div>
                        <div className="flex flex-col items-end justify-between self-stretch shrink-0">
                            <span
                                className={`w-10 h-10 rounded-vj-sm border flex items-center justify-center ${card.iconColor}`}
                                aria-hidden="true"
                            >
                                <FontAwesomeIcon icon={card.icon} />
                            </span>
                            <FontAwesomeIcon
                                icon={faArrowRight}
                                className="text-xs text-vj-muted group-hover:text-vj-yellow group-hover:translate-x-0.5 transition-all mt-3"
                                aria-hidden="true"
                            />
                        </div>
                    </button>
                ))}
            </section>

            {/* Activity & Permissions */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Recent Audit Activity */}
                <div className="rounded-vj border border-vj-border/70 bg-vj-surface p-5 space-y-4 shadow-lg">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-vj-hairline">
                        <h2 className="text-xs font-black uppercase tracking-[0.12em] text-vj-text flex items-center gap-2">
                            <FontAwesomeIcon icon={faClockRotateLeft} className="text-vj-cyan" aria-hidden="true" />
                            <span>Actividad administrativa reciente</span>
                        </h2>
                        {can(PERMISSIONS.SYSTEM_VIEW_AUDIT) && (
                            <button
                                type="button"
                                onClick={() => route('/audit')}
                                className="text-xs font-bold text-vj-cyan hover:underline cursor-pointer"
                            >
                                Ver todo →
                            </button>
                        )}
                    </div>
                    {data.auditLogs.length === 0 ? (
                        <p className="text-xs text-vj-muted italic py-4 text-center">
                            Sin eventos recientes registrados.
                        </p>
                    ) : (
                        <ul className="space-y-2 text-xs">
                            {data.auditLogs.slice(0, 7).map((log) => (
                                <li
                                    key={log.id}
                                    className="flex items-center justify-between gap-2 rounded-vj-sm bg-vj-surface-2/80 px-3 py-2 border border-vj-border/50"
                                >
                                    <span className="font-mono font-bold text-vj-cyan shrink-0">
                                        {log.action}
                                    </span>
                                    <span className="truncate text-vj-text-soft flex-1">
                                        {log.target}
                                    </span>
                                    <span className="text-[11px] font-mono text-vj-muted whitespace-nowrap tabular-nums">
                                        {new Date(log.createdAtMs).toLocaleTimeString('es-VE', {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                        })}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                {/* Effective Permissions */}
                <div className="rounded-vj border border-vj-border/70 bg-vj-surface p-5 space-y-4 shadow-lg">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-vj-hairline">
                        <h2 className="text-xs font-black uppercase tracking-[0.12em] text-vj-text flex items-center gap-2">
                            <FontAwesomeIcon icon={faShieldHalved} className="text-vj-yellow" aria-hidden="true" />
                            <span>Tus permisos efectivos ({effectivePermissions.size})</span>
                        </h2>
                        {can(PERMISSIONS.SYSTEM_MANAGE_PERMISSIONS) && (
                            <button
                                type="button"
                                onClick={() => route('/users')}
                                className="text-xs font-bold text-vj-yellow hover:underline cursor-pointer"
                            >
                                Gestionar →
                            </button>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {Array.from(effectivePermissions).map((perm) => (
                            <span
                                key={perm}
                                className="px-2 py-1 rounded-vj-sm border border-vj-border bg-vj-surface-2 text-vj-cyan font-mono text-[11px]"
                            >
                                {perm}
                            </span>
                        ))}
                    </div>
                </div>
            </section>
        </div>
    );
};

export default DashboardPage;
