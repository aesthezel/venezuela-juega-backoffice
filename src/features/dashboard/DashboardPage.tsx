import { RoutableProps, route } from 'preact-router';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';

const DashboardPage = (_props: RoutableProps) => {
    const { data, effectivePermissions, can } = useBackoffice();

    const totalHearts = data.gameStats.reduce((sum, g) => sum + g.totalHearts, 0);
    const totalVisits = data.gameStats.reduce((sum, g) => sum + g.totalVisits, 0);
    const publishedPosts = data.blogPosts.filter((p) => p.status === 'published').length;
    const draftPosts = data.blogPosts.filter((p) => p.status === 'draft').length;

    const cards = [
        { label: 'Usuarios autenticados', value: data.adminUsers.length, hint: 'SpacetimeAuth' },
        { label: 'Luciérnagas en vivo', value: data.fireflies.length, hint: 'Visitantes activos' },
        { label: 'Artículos del blog', value: data.blogPosts.length, hint: `${publishedPosts} pub · ${draftPosts} borr.` },
        { label: 'Interacciones catálogo', value: totalHearts, hint: `${totalVisits.toLocaleString()} visitas` },
    ];

    return (
        <div className="space-y-8">
            <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-black text-white">Panel General</h1>
                    <p className="text-sm text-base-content/70 mt-1">
                        Estado en tiempo real de Venezuela Juega en SpacetimeDB.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {can(PERMISSIONS.SYSTEM_MANAGE_CONFIG) && (
                        <button
                            type="button"
                            onClick={() => route('/site-config')}
                            className="btn btn-primary btn-sm rounded-xl font-bold"
                        >
                            Configurar Frontend
                        </button>
                    )}
                    {can(PERMISSIONS.SYSTEM_MANAGE_PERMISSIONS) && (
                        <button
                            type="button"
                            onClick={() => route('/users')}
                            className="btn btn-outline border-surface-700 btn-sm rounded-xl font-bold"
                        >
                            Gestionar Permisos
                        </button>
                    )}
                </div>
            </header>

            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {cards.map((c) => (
                    <div
                        key={c.label}
                        className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-1 shadow-lg"
                    >
                        <div className="text-[11px] font-bold uppercase tracking-wider text-base-content/60">
                            {c.label}
                        </div>
                        <div className="text-3xl font-black text-white">{c.value}</div>
                        <div className="text-xs text-accent-teal">{c.hint}</div>
                    </div>
                ))}
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-3">
                    <h2 className="text-sm font-black uppercase tracking-wider text-white">
                        Tus permisos efectivos ({effectivePermissions.size})
                    </h2>
                    <div className="flex flex-wrap gap-1.5">
                        {Array.from(effectivePermissions).map((perm) => (
                            <span
                                key={perm}
                                className="badge badge-outline border-accent-teal-dark/60 text-accent-teal font-mono text-[11px]"
                            >
                                {perm}
                            </span>
                        ))}
                    </div>
                </div>

                <div className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                        <h2 className="text-sm font-black uppercase tracking-wider text-white">
                            Actividad administrativa reciente
                        </h2>
                        {can(PERMISSIONS.SYSTEM_VIEW_AUDIT) && (
                            <button
                                type="button"
                                onClick={() => route('/audit')}
                                className="btn btn-ghost btn-xs text-accent-teal"
                            >
                                Ver todo
                            </button>
                        )}
                    </div>
                    {data.auditLogs.length === 0 ? (
                        <p className="text-xs text-base-content/60 italic">
                            Sin eventos recientes registrados.
                        </p>
                    ) : (
                        <ul className="space-y-2 text-xs">
                            {data.auditLogs.slice(0, 6).map((log) => (
                                <li
                                    key={log.id}
                                    className="flex items-center justify-between gap-2 rounded-xl bg-base-300/40 px-3 py-2 border border-surface-700/60"
                                >
                                    <span className="font-mono text-accent-teal">{log.action}</span>
                                    <span className="truncate text-base-content/70 flex-1">{log.target}</span>
                                    <span className="text-[10px] text-base-content/50 whitespace-nowrap">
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
            </section>
        </div>
    );
};

export default DashboardPage;
