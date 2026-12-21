import { useMemo, useState } from 'preact/hooks';
import { RoutableProps, route } from 'preact-router';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import {
    DEFAULT_USER_ROLE_SLUG,
    PERMISSIONS,
    resolveEffectivePermissions,
} from '@/spacetimedb/permissions';
import { PermissionGate } from '@/common/components/layout/PermissionGate';
import { PermissionSwitchMatrix } from './PermissionSwitchMatrix';
import { useFeedbackToast } from '@/common/components/ui/Toast';

const UsersRbacPage = (_props: RoutableProps) => {
    const {
        data,
        can,
        assignUserRole,
        removeUserRole,
        setUserPermission,
        setUserPermissionBySubject,
    } = useBackoffice();

    const [search, setSearch] = useState('');
    const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Permisos actualizados',
        errorTitle: 'Error en Permisos',
    });

    // Quick assign by SpacetimeAuth subject (user_...)
    const [quickSubject, setQuickSubject] = useState('');
    const [quickPerm, setQuickPerm] = useState<string>(PERMISSIONS.BLOG_WRITE_POST);
    const [quickBusy, setQuickBusy] = useState(false);

    const filteredUsers = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return data.adminUsers;
        return data.adminUsers.filter(
            (u) =>
                u.subject.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                u.name.toLowerCase().includes(q) ||
                u.id.toLowerCase().includes(q)
        );
    }, [data.adminUsers, search]);

    const selectedUser = useMemo(
        () =>
            filteredUsers.find((u) => u.id === selectedUserId) ??
            data.adminUsers.find((u) => u.id === selectedUserId) ??
            filteredUsers[0] ??
            null,
        [filteredUsers, data.adminUsers, selectedUserId]
    );

    const userRoleSlugs = useMemo(() => {
        if (!selectedUser) return new Set<string>();
        return new Set(
            data.adminUserRoles
                .filter((r) => r.userId === selectedUser.id)
                .map((r) => r.roleSlug)
        );
    }, [selectedUser, data.adminUserRoles]);

    const userOverrides = useMemo(() => {
        if (!selectedUser) return [];
        return data.adminUserPermissions.filter((p) => p.userId === selectedUser.id);
    }, [selectedUser, data.adminUserPermissions]);

    const overridesByPermission = useMemo(() => {
        const map: Record<string, boolean> = {};
        for (const ov of userOverrides) map[ov.permission] = ov.enabled;
        return map;
    }, [userOverrides]);

    const inheritedPermissions = useMemo(
        () => resolveEffectivePermissions(userRoleSlugs, data.rolesBySlug, []),
        [userRoleSlugs, data.rolesBySlug]
    );

    const effectivePermissions = useMemo(
        () => resolveEffectivePermissions(userRoleSlugs, data.rolesBySlug, userOverrides),
        [userRoleSlugs, data.rolesBySlug, userOverrides]
    );

    const handleRoleToggle = async (roleSlug: string) => {
        if (!selectedUser) return;
        setError(null);
        setFeedback(null);
        try {
            if (userRoleSlugs.has(roleSlug)) {
                await removeUserRole(selectedUser.id, roleSlug);
                setFeedback(`Rol "${roleSlug}" removido de ${selectedUser.name || selectedUser.subject}.`);
            } else {
                await assignUserRole(selectedUser.id, roleSlug);
                setFeedback(`Rol "${roleSlug}" asignado a ${selectedUser.name || selectedUser.subject}.`);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    const handlePermToggle = async (permission: string, nextEnabled: boolean) => {
        if (!selectedUser) return;
        setError(null);
        setFeedback(null);
        try {
            await setUserPermission(selectedUser.id, permission, nextEnabled);
            setFeedback(
                `Permiso "${permission}" ${nextEnabled ? 'habilitado' : 'deshabilitado'} para ${selectedUser.name || selectedUser.subject}.`
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    const handleQuickAssign = async (e: Event) => {
        e.preventDefault();
        if (quickBusy || !quickSubject.trim() || !quickPerm.trim()) return;
        setQuickBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await setUserPermissionBySubject(quickSubject.trim(), quickPerm.trim(), true);
            setFeedback(`Permiso "${quickPerm}" habilitado para ${quickSubject.trim()}.`);
            setQuickSubject('');
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setQuickBusy(false);
        }
    };

    return (
        <PermissionGate
            anyOf={[PERMISSIONS.SYSTEM_MANAGE_PERMISSIONS, PERMISSIONS.SYSTEM_MANAGE_ROLES]}
            fallback={
                <div className="rounded-2xl border border-surface-700 bg-base-200 p-8 text-center">
                    <p className="text-sm text-base-content/70">
                        Requiere permiso <code className="font-mono text-accent-teal">system_manage_permissions</code> o <code className="font-mono text-accent-teal">system_manage_roles</code>.
                    </p>
                </div>
            }
        >
            <div className="space-y-6">
                <header>
                    <h1 className="text-2xl font-black text-white">Usuarios, Roles y Permisos</h1>
                    <p className="text-sm text-base-content/70 mt-1">
                        Asigna roles RBAC o activa/desactiva permisos granulares por usuario en tiempo real.
                    </p>
                </header>

                {feedback && <div className="alert alert-success text-xs rounded-xl">{feedback}</div>}
                {error && <div className="alert alert-error text-xs rounded-xl">{error}</div>}

                {/* Quick assign by SpacetimeAuth subject */}
                {can(PERMISSIONS.SYSTEM_MANAGE_PERMISSIONS) && (
                    <form
                        onSubmit={handleQuickAssign}
                        className="rounded-2xl border border-surface-700 bg-base-200 p-4 flex flex-col md:flex-row gap-3 items-end"
                    >
                        <label className="form-control flex-1 w-full">
                            <span className="label-text text-[11px] font-bold text-base-content/60 mb-1">
                                Asignación rápida por ID SpacetimeAuth (`user_...`)
                            </span>
                            <input
                                type="text"
                                value={quickSubject}
                                onInput={(e) => setQuickSubject((e.target as HTMLInputElement).value)}
                                placeholder="ej: user_42l5IR5g0dau8buDcnkhfj"
                                className="input input-bordered input-sm bg-base-300/60 font-mono"
                            />
                        </label>
                        <label className="form-control w-full md:w-64">
                            <span className="label-text text-[11px] font-bold text-base-content/60 mb-1">
                                Permiso
                            </span>
                            <input
                                type="text"
                                value={quickPerm}
                                onInput={(e) => setQuickPerm((e.target as HTMLInputElement).value)}
                                className="input input-bordered input-sm bg-base-300/60 font-mono"
                            />
                        </label>
                        <button
                            type="submit"
                            disabled={quickBusy || !quickSubject.trim()}
                            className="btn btn-primary btn-sm rounded-xl font-bold"
                        >
                            Otorgar permiso
                        </button>
                    </form>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* User List */}
                    <section className="lg:col-span-4 rounded-2xl border border-surface-700 bg-base-200 p-4 space-y-3">
                        <input
                            type="search"
                            value={search}
                            onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
                            placeholder="Buscar por nombre, correo o user_..."
                            className="input input-bordered input-sm w-full bg-base-300/60"
                        />

                        <div className="space-y-1.5 max-h-[62vh] overflow-y-auto pr-1">
                            {filteredUsers.length === 0 ? (
                                <p className="text-xs text-base-content/50 italic py-6 text-center">
                                    No hay usuarios autenticados que coincidan.
                                </p>
                            ) : (
                                filteredUsers.map((u) => {
                                    const active = selectedUser?.id === u.id;
                                    const rowRoles = data.adminUserRoles
                                        .filter((r) => r.userId === u.id)
                                        .map((r) => r.roleSlug);
                                    const rowOverrides = data.adminUserPermissions.filter(
                                        (p) => p.userId === u.id
                                    );
                                    const rowEffective = resolveEffectivePermissions(
                                        rowRoles,
                                        data.rolesBySlug,
                                        rowOverrides
                                    );
                                    const hasLootAccess = rowEffective.has(PERMISSIONS.LOOT_CLAIM_DROPS);
                                    const assignedGamesCount = data.developerAssignments.filter(
                                        (a) => a.userId === u.id && a.isActive
                                    ).length;
                                    return (
                                        <button
                                            key={u.id}
                                            type="button"
                                            onClick={() => setSelectedUserId(u.id)}
                                            className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                                                active
                                                    ? 'bg-accent-teal-dark/20 border-accent-teal-dark/50'
                                                    : 'bg-base-300/30 border-surface-700/60 hover:bg-base-300/60'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="text-xs font-bold text-white truncate">
                                                    {u.name || u.email || 'Usuario sin nombre'}
                                                </div>
                                                {hasLootAccess && (
                                                    <span
                                                        className="badge badge-xs badge-warning text-black font-bold flex-shrink-0"
                                                        title="Tiene permiso para ver y reclamar cajas misteriosas"
                                                    >
                                                        Keys
                                                    </span>
                                                )}
                                                {assignedGamesCount > 0 && (
                                                    <span
                                                        className="badge badge-xs badge-info text-black font-bold flex-shrink-0"
                                                        title={`${assignedGamesCount} juego(s) asignado(s) como desarrollador`}
                                                    >
                                                        {assignedGamesCount} {assignedGamesCount === 1 ? 'juego' : 'juegos'}
                                                    </span>
                                                )}
                                            </div>
                                            {u.email && (
                                                <div className="text-[11px] text-base-content/60 truncate">{u.email}</div>
                                            )}
                                            <div className="flex flex-wrap items-center gap-1 mt-1">
                                                {rowRoles.length > 0 ? (
                                                    rowRoles.map((slug) => (
                                                        <span
                                                            key={slug}
                                                            className="badge badge-xs badge-ghost font-mono text-[10px]"
                                                        >
                                                            {slug}
                                                        </span>
                                                    ))
                                                ) : (
                                                    <span className="badge badge-xs badge-info text-black font-bold text-[10px]">
                                                        {DEFAULT_USER_ROLE_SLUG} (por defecto)
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-[10px] font-mono text-accent-teal/80 truncate mt-0.5">
                                                {u.subject}
                                            </div>
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </section>

                    {/* Selected User RBAC Controls */}
                    <section className="lg:col-span-8 rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-6">
                        {!selectedUser ? (
                            <p className="text-sm text-base-content/60 text-center py-12">
                                Selecciona un usuario para administrar sus roles y permisos.
                            </p>
                        ) : (
                            <>
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-surface-700">
                                    <div className="min-w-0">
                                        <h2 className="text-lg font-black text-white truncate">
                                            {selectedUser.name || selectedUser.email || selectedUser.subject}
                                        </h2>
                                        <div className="text-xs font-mono text-accent-teal truncate">
                                            {selectedUser.subject}
                                        </div>
                                        <div className="text-[11px] font-mono text-base-content/50 truncate">
                                            Identity: {selectedUser.id}
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="badge badge-outline border-surface-600 text-xs">
                                            {effectivePermissions.size} permisos activos
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => route('/developers')}
                                            className="btn btn-xs btn-outline border-accent-teal/50 text-accent-teal hover:bg-accent-teal hover:text-black rounded-lg font-bold"
                                        >
                                            Gestionar juegos ({data.developerAssignments.filter((a) => a.userId === selectedUser.id && a.isActive).length}) →
                                        </button>
                                    </div>
                                </div>

                                {/* Roles chips */}
                                <div className="space-y-2.5">
                                    <h3 className="text-xs font-black uppercase tracking-wider text-white">
                                        Roles asignados
                                    </h3>
                                    <div className="flex flex-wrap gap-2">
                                        {data.roles.map((role) => {
                                            const assigned = userRoleSlugs.has(role.slug);
                                            const isImplicitDefault =
                                                userRoleSlugs.size === 0 &&
                                                role.slug === DEFAULT_USER_ROLE_SLUG;
                                            return (
                                                <button
                                                    key={role.slug}
                                                    type="button"
                                                    disabled={!can(PERMISSIONS.SYSTEM_MANAGE_ROLES)}
                                                    onClick={() => handleRoleToggle(role.slug)}
                                                    className={`btn btn-sm rounded-xl font-bold ${
                                                        assigned
                                                            ? 'btn-primary'
                                                            : isImplicitDefault
                                                              ? 'btn-info text-black'
                                                              : 'btn-outline border-surface-700 text-base-content/70'
                                                    }`}
                                                >
                                                    {assigned ? '✓ ' : isImplicitDefault ? '★ ' : '+ '}
                                                    {role.label}
                                                    {isImplicitDefault ? ' (Por defecto)' : ''}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Switch Matrix */}
                                <PermissionSwitchMatrix
                                    effectivePermissions={effectivePermissions}
                                    inheritedPermissions={inheritedPermissions}
                                    overridesByPermission={overridesByPermission}
                                    disabled={!can(PERMISSIONS.SYSTEM_MANAGE_PERMISSIONS)}
                                    onToggle={handlePermToggle}
                                />
                            </>
                        )}
                    </section>
                </div>
            </div>
        </PermissionGate>
    );
};

export default UsersRbacPage;
