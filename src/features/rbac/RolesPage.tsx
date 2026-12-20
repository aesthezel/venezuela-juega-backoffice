import { useState } from 'preact/hooks';
import { RoutableProps } from 'preact-router';
import { useBackoffice, RbacRoleRow } from '@/spacetimedb/BackofficeProvider';
import { DEFAULT_USER_ROLE_SLUG, PERMISSIONS, PERMISSION_CATALOG } from '@/spacetimedb/permissions';
import { PermissionGate } from '@/common/components/layout/PermissionGate';
import { useFeedbackToast } from '@/common/components/ui/Toast';

const RolesPage = (_props: RoutableProps) => {
    const { data, upsertRbacRole, deleteRbacRole } = useBackoffice();

    const [slug, setSlug] = useState('');
    const [label, setLabel] = useState('');
    const [description, setDescription] = useState('');
    const [selectedPerms, setSelectedPerms] = useState<Set<string>>(
        new Set([PERMISSIONS.BACKOFFICE_ACCESS_PANEL])
    );
    const [busy, setBusy] = useState(false);
    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Roles RBAC',
        errorTitle: 'Error en Roles',
    });

    const loadRole = (role: RbacRoleRow) => {
        setSlug(role.slug);
        setLabel(role.label);
        setDescription(role.description);
        setSelectedPerms(new Set(role.permissions));
        setFeedback(null);
        setError(null);
    };

    const togglePerm = (perm: string) => {
        setSelectedPerms((prev) => {
            const next = new Set(prev);
            if (next.has(perm)) next.delete(perm);
            else next.add(perm);
            return next;
        });
    };

    const handleSubmit = async (e: Event) => {
        e.preventDefault();
        if (busy || !slug.trim() || !label.trim()) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await upsertRbacRole({
                slug: slug.trim().toLowerCase(),
                label: label.trim(),
                description: description.trim(),
                permissions: Array.from(selectedPerms),
            });
            setFeedback(`Rol "${slug.trim().toLowerCase()}" guardado.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleDelete = async (roleSlug: string) => {
        setError(null);
        setFeedback(null);
        try {
            await deleteRbacRole(roleSlug);
            setFeedback(`Rol "${roleSlug}" eliminado.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    return (
        <PermissionGate
            permission={PERMISSIONS.SYSTEM_MANAGE_ROLES}
            fallback={
                <div className="rounded-2xl border border-surface-700 bg-base-200 p-8 text-center text-sm text-base-content/70">
                    Requiere permiso <code className="font-mono text-accent-teal">system_manage_roles</code>.
                </div>
            }
        >
            <div className="space-y-6">
                <header>
                    <h1 className="text-2xl font-black text-white">Roles RBAC Dinámicos</h1>
                    <p className="text-sm text-base-content/70 mt-1">
                        Crea y personaliza conjuntos de permisos reutilizables sin migraciones de base de datos.
                    </p>
                </header>

                {feedback && <div className="alert alert-success text-xs rounded-xl">{feedback}</div>}
                {error && <div className="alert alert-error text-xs rounded-xl">{error}</div>}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <section className="lg:col-span-5 space-y-3">
                        {data.roles.map((role) => (
                            <div
                                key={role.slug}
                                className="rounded-2xl border border-surface-700 bg-base-200 p-4 space-y-2"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="font-bold text-white text-sm">{role.label}</span>
                                            <span className="font-mono text-[11px] text-accent-teal">{role.slug}</span>
                                            {role.slug === DEFAULT_USER_ROLE_SLUG && (
                                                <span className="badge badge-xs badge-info text-black font-bold">
                                                    Por defecto
                                                </span>
                                            )}
                                            {role.isSystem && <span className="badge badge-xs badge-ghost">Sistema</span>}
                                        </div>
                                        <p className="text-xs text-base-content/60 mt-0.5">{role.description}</p>
                                    </div>
                                    <div className="flex gap-1">
                                        <button
                                            type="button"
                                            onClick={() => loadRole(role)}
                                            className="btn btn-ghost btn-xs"
                                        >
                                            Editar
                                        </button>
                                        {!role.isSystem && (
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(role.slug)}
                                                className="btn btn-ghost btn-xs text-error"
                                            >
                                                Eliminar
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <div className="flex flex-wrap gap-1">
                                    {role.permissions.map((p) => (
                                        <span key={p} className="badge badge-xs badge-outline border-surface-600 font-mono">
                                            {p}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </section>

                    <form
                        onSubmit={handleSubmit}
                        className="lg:col-span-7 rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4 h-fit"
                    >
                        <h2 className="text-sm font-black uppercase tracking-wider text-white">
                            Crear o editar rol
                        </h2>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <label className="form-control">
                                <span className="label-text text-xs font-bold text-base-content/60 mb-1">Slug *</span>
                                <input
                                    type="text"
                                    required
                                    value={slug}
                                    onInput={(e) => setSlug((e.target as HTMLInputElement).value)}
                                    placeholder="ej: jam_organizer"
                                    className="input input-bordered input-sm bg-base-300/60 font-mono"
                                />
                            </label>
                            <label className="form-control">
                                <span className="label-text text-xs font-bold text-base-content/60 mb-1">Nombre visible *</span>
                                <input
                                    type="text"
                                    required
                                    value={label}
                                    onInput={(e) => setLabel((e.target as HTMLInputElement).value)}
                                    placeholder="Organizador de Jam"
                                    className="input input-bordered input-sm bg-base-300/60"
                                />
                            </label>
                        </div>

                        <label className="form-control">
                            <span className="label-text text-xs font-bold text-base-content/60 mb-1">Descripción</span>
                            <input
                                type="text"
                                value={description}
                                onInput={(e) => setDescription((e.target as HTMLInputElement).value)}
                                placeholder="Qué puede hacer este rol"
                                className="input input-bordered input-sm bg-base-300/60"
                            />
                        </label>

                        <div className="space-y-2">
                            <span className="text-xs font-bold text-base-content/60">Permisos incluidos</span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {PERMISSION_CATALOG.map((item) => (
                                    <label
                                        key={item.key}
                                        className="flex items-center justify-between gap-2 rounded-xl border border-surface-700 bg-base-300/40 px-3 py-2 cursor-pointer"
                                    >
                                        <div className="min-w-0">
                                            <div className="text-xs font-bold text-white truncate">{item.label}</div>
                                            <div className="text-[10px] font-mono text-accent-teal truncate">{item.key}</div>
                                        </div>
                                        <input
                                            type="checkbox"
                                            className="toggle toggle-xs toggle-primary"
                                            checked={selectedPerms.has(item.key)}
                                            onChange={() => togglePerm(item.key)}
                                        />
                                    </label>
                                ))}
                            </div>
                        </div>

                        <button type="submit" disabled={busy} className="btn btn-primary btn-sm rounded-xl font-bold">
                            {busy ? 'Guardando…' : 'Guardar rol'}
                        </button>
                    </form>
                </div>
            </div>
        </PermissionGate>
    );
};

export default RolesPage;
