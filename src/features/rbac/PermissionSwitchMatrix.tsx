import { useState } from 'preact/hooks';
import {
    PERMISSION_CATALOG,
    PERMISSION_FORMAT_RE,
    PermissionDescriptor,
} from '@/spacetimedb/permissions';

interface PermissionSwitchMatrixProps {
    effectivePermissions: Set<string>;
    inheritedPermissions: Set<string>;
    overridesByPermission: Record<string, boolean>;
    disabled?: boolean;
    onToggle: (permission: string, nextEnabled: boolean) => Promise<void>;
}

const GROUPS: PermissionDescriptor['group'][] = [
    'Sistema & RBAC',
    'Frontend & Datos',
    'Blog & Moderación',
    'Catálogo & Google Sheets',
    'Streams & Esports',
    'Notas de Parches',
    'Newsletter & Audiencia',
    'Sorteos & Keys',
    'Desarrolladores & Autoría',
    'Game Jams',
];

export const PermissionSwitchMatrix = ({
    effectivePermissions,
    inheritedPermissions,
    overridesByPermission,
    disabled = false,
    onToggle,
}: PermissionSwitchMatrixProps) => {
    const [busyPerm, setBusyPerm] = useState<string | null>(null);
    const [customPerm, setCustomPerm] = useState('');
    const [customError, setCustomError] = useState<string | null>(null);

    const catalogKeys = new Set(PERMISSION_CATALOG.map((p) => p.key));
    const extraPermissions = Array.from(
        new Set([
            ...Array.from(effectivePermissions),
            ...Object.keys(overridesByPermission),
        ])
    )
        .filter((k) => !catalogKeys.has(k))
        .sort();

    const handleSwitch = async (permission: string, nextEnabled: boolean) => {
        if (disabled || busyPerm) return;
        setBusyPerm(permission);
        try {
            await onToggle(permission, nextEnabled);
        } finally {
            setBusyPerm(null);
        }
    };

    const handleAddCustom = async (e: Event) => {
        e.preventDefault();
        const normalized = customPerm.trim().toLowerCase();
        if (!PERMISSION_FORMAT_RE.test(normalized)) {
            setCustomError('Usa el formato (feature)_(action)_(sub_feature), ej: jam_manage_entries');
            return;
        }
        setCustomError(null);
        await handleSwitch(normalized, true);
        setCustomPerm('');
    };

    return (
        <div className="space-y-5">
            {GROUPS.map((group) => {
                const items = PERMISSION_CATALOG.filter((p) => p.group === group);
                return (
                    <div key={group} className="space-y-2">
                        <h4 className="text-[11px] font-black uppercase tracking-widest text-base-content/50">
                            {group}
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {items.map((item) => {
                                const isActive = effectivePermissions.has(item.key);
                                const isInherited = inheritedPermissions.has(item.key);
                                const hasOverride = item.key in overridesByPermission;
                                return (
                                    <label
                                        key={item.key}
                                        className="flex items-start justify-between gap-3 rounded-xl border border-surface-700 bg-base-300/35 p-3 cursor-pointer hover:border-surface-600 transition-colors"
                                    >
                                        <div className="min-w-0 space-y-0.5">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="text-xs font-bold text-white">{item.label}</span>
                                                {hasOverride ? (
                                                    <span className="badge badge-xs badge-primary">Override</span>
                                                ) : isInherited ? (
                                                    <span className="badge badge-xs badge-ghost">Por rol</span>
                                                ) : null}
                                            </div>
                                            <div className="text-[11px] font-mono text-accent-teal/90">{item.key}</div>
                                            <p className="text-[11px] text-base-content/60">{item.description}</p>
                                        </div>
                                        <input
                                            type="checkbox"
                                            className="toggle toggle-sm toggle-primary mt-0.5"
                                            checked={isActive}
                                            disabled={disabled || busyPerm === item.key}
                                            aria-label={`Permiso ${item.key}`}
                                            onChange={() => handleSwitch(item.key, !isActive)}
                                        />
                                    </label>
                                );
                            })}
                        </div>
                    </div>
                );
            })}

            {extraPermissions.length > 0 && (
                <div className="space-y-2">
                    <h4 className="text-[11px] font-black uppercase tracking-widest text-base-content/50">
                        Permisos Personalizados
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {extraPermissions.map((perm) => {
                            const isActive = effectivePermissions.has(perm);
                            return (
                                <label
                                    key={perm}
                                    className="flex items-center justify-between gap-3 rounded-xl border border-surface-700 bg-base-300/35 p-3 cursor-pointer"
                                >
                                    <span className="text-xs font-mono text-accent-teal truncate">{perm}</span>
                                    <input
                                        type="checkbox"
                                        className="toggle toggle-sm toggle-primary"
                                        checked={isActive}
                                        disabled={disabled || busyPerm === perm}
                                        aria-label={`Permiso ${perm}`}
                                        onChange={() => handleSwitch(perm, !isActive)}
                                    />
                                </label>
                            );
                        })}
                    </div>
                </div>
            )}

            <form onSubmit={handleAddCustom} className="rounded-xl border border-dashed border-surface-600 p-3 space-y-2">
                <div className="text-[11px] font-bold text-base-content/70">
                    Añadir permiso dinámico sin migración <span className="font-mono text-accent-teal">(feature)_(action)_(sub_feature)</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                    <input
                        type="text"
                        value={customPerm}
                        onInput={(e) => setCustomPerm((e.target as HTMLInputElement).value)}
                        placeholder="ej: jam_manage_entries"
                        className="input input-bordered input-sm bg-base-300/60 font-mono flex-1"
                        disabled={disabled}
                    />
                    <button
                        type="submit"
                        disabled={disabled || !customPerm.trim() || Boolean(busyPerm)}
                        className="btn btn-primary btn-sm rounded-lg font-bold"
                    >
                        Habilitar permiso
                    </button>
                </div>
                {customError && <p className="text-xs text-error">{customError}</p>}
            </form>
        </div>
    );
};
