import { useState } from 'preact/hooks';
import { RoutableProps } from 'preact-router';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { PermissionGate } from '@/common/components/layout/PermissionGate';

const AuditLogPage = (_props: RoutableProps) => {
    const { data } = useBackoffice();
    const [filter, setFilter] = useState('');

    const logs = data.auditLogs.filter((log) => {
        const q = filter.trim().toLowerCase();
        if (!q) return true;
        return (
            log.action.toLowerCase().includes(q) ||
            log.target.toLowerCase().includes(q) ||
            log.actorId.toLowerCase().includes(q)
        );
    });

    return (
        <PermissionGate
            permission={PERMISSIONS.SYSTEM_VIEW_AUDIT}
            fallback={
                <div className="rounded-2xl border border-surface-700 bg-base-200 p-8 text-center text-sm text-base-content/70">
                    Requiere permiso <code className="font-mono text-accent-teal">system_view_audit</code>.
                </div>
            }
        >
            <div className="space-y-6">
                <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-black text-white">Auditoría Administrativa</h1>
                        <p className="text-sm text-base-content/70 mt-1">
                            Registro cronológico de cambios de roles, permisos, configuración y moderación.
                        </p>
                    </div>
                    <input
                        type="search"
                        value={filter}
                        onInput={(e) => setFilter((e.target as HTMLInputElement).value)}
                        placeholder="Filtrar por acción o destino…"
                        className="input input-bordered input-sm bg-base-200 w-full sm:w-64"
                    />
                </header>

                <section className="rounded-2xl border border-surface-700 bg-base-200 p-4 overflow-x-auto">
                    <table className="table table-xs">
                        <thead>
                            <tr>
                                <th>Fecha</th>
                                <th>Acción</th>
                                <th>Destino</th>
                                <th>Actor</th>
                                <th>Detalles</th>
                            </tr>
                        </thead>
                        <tbody>
                            {logs.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="text-center text-xs text-base-content/50 py-8">
                                        Sin registros de auditoría.
                                    </td>
                                </tr>
                            ) : (
                                logs.map((log) => (
                                    <tr key={log.id}>
                                        <td className="whitespace-nowrap text-base-content/60">
                                            {new Date(log.createdAtMs).toLocaleString('es-VE')}
                                        </td>
                                        <td className="font-mono text-accent-teal">{log.action}</td>
                                        <td className="font-mono text-[11px] max-w-[180px] truncate">{log.target}</td>
                                        <td className="font-mono text-[11px] text-base-content/60">
                                            {log.actorId.slice(0, 10)}…
                                        </td>
                                        <td className="font-mono text-[10px] text-base-content/60 max-w-xs truncate">
                                            {log.detailsJson}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </section>
            </div>
        </PermissionGate>
    );
};

export default AuditLogPage;
