import { useEffect, useMemo, useState } from 'preact/hooks';
import { RoutableProps } from 'preact-router';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { PermissionGate } from '@/common/components/layout/PermissionGate';

function safeParse<T>(raw: string | undefined, fallback: T): T {
    if (!raw) return fallback;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}

const SiteConfigPage = (_props: RoutableProps) => {
    const { data, upsertSiteConfig, deleteSiteConfig } = useBackoffice();

    const configMap = useMemo(() => {
        const map: Record<string, string> = {};
        for (const c of data.siteConfigs) map[c.key] = c.valueJson;
        return map;
    }, [data.siteConfigs]);

    const bannerRaw = configMap['banner_announcement'];
    const maintenanceRaw = configMap['maintenance_mode'];

    const [pendingFlags, setPendingFlags] = useState<Record<string, boolean>>({});
    const [savingFlags, setSavingFlags] = useState<Record<string, boolean>>({});

    const firefliesEnabled =
        pendingFlags['feature_fireflies_enabled'] ??
        safeParse<boolean>(configMap['feature_fireflies_enabled'], true);
    const blogEnabled =
        pendingFlags['feature_blog_enabled'] ??
        safeParse<boolean>(configMap['feature_blog_enabled'], true);
    const xpEnabled =
        pendingFlags['feature_xp_enabled'] ??
        safeParse<boolean>(configMap['feature_xp_enabled'], true);
    const streamsEnabled =
        pendingFlags['feature_streams_enabled'] ??
        safeParse<boolean>(configMap['feature_streams_enabled'], true);

    useEffect(() => {
        setPendingFlags((prev) => {
            const keys = Object.keys(prev);
            if (keys.length === 0) return prev;
            let changed = false;
            const next = { ...prev };
            for (const key of keys) {
                if (key in savingFlags) continue;
                const serverVal = safeParse<boolean>(configMap[key], true);
                if (serverVal === prev[key]) {
                    delete next[key];
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
    }, [configMap, savingFlags]);

    const savedBanner = useMemo(
        () =>
            safeParse(bannerRaw, {
                enabled: false,
                title: '',
                message: '',
                url: '',
                ctaLabel: '',
                variant: 'info',
            }),
        [bannerRaw]
    );

    const savedMaintenance = useMemo(
        () => safeParse(maintenanceRaw, { enabled: false, message: '' }),
        [maintenanceRaw]
    );

    const [bannerEnabled, setBannerEnabled] = useState(savedBanner.enabled);
    const [bannerTitle, setBannerTitle] = useState(savedBanner.title);
    const [bannerMessage, setBannerMessage] = useState(savedBanner.message);
    const [bannerUrl, setBannerUrl] = useState(savedBanner.url);
    const [bannerCta, setBannerCta] = useState(savedBanner.ctaLabel);

    const [maintEnabled, setMaintEnabled] = useState(savedMaintenance.enabled);
    const [maintMessage, setMaintMessage] = useState(savedMaintenance.message);

    // Custom config key editor
    const [customKey, setCustomKey] = useState('');
    const [customCat, setCustomCat] = useState('frontend');
    const [customJson, setCustomJson] = useState('true');
    const [customDesc, setCustomDesc] = useState('');

    const [feedback, setFeedback] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setBannerEnabled(savedBanner.enabled);
        setBannerTitle(savedBanner.title);
        setBannerMessage(savedBanner.message);
        setBannerUrl(savedBanner.url);
        setBannerCta(savedBanner.ctaLabel);
    }, [savedBanner]);

    useEffect(() => {
        setMaintEnabled(savedMaintenance.enabled);
        setMaintMessage(savedMaintenance.message);
    }, [savedMaintenance]);

    const saveConfig = async (
        key: string,
        category: string,
        value: unknown,
        description: string
    ): Promise<boolean> => {
        setError(null);
        setFeedback(null);
        try {
            await upsertSiteConfig({
                key,
                category,
                valueJson: JSON.stringify(value),
                description,
            });
            setFeedback(`Configuración "${key}" actualizada en tiempo real.`);
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
            return false;
        }
    };

    const toggleFlag = async (key: string, nextValue: boolean, description: string) => {
        setPendingFlags((prev) => ({ ...prev, [key]: nextValue }));
        setSavingFlags((prev) => ({ ...prev, [key]: true }));
        const ok = await saveConfig(key, 'features', nextValue, description);
        setSavingFlags((prev) => {
            if (!(key in prev)) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
        });
        if (!ok) {
            setPendingFlags((prev) => {
                if (!(key in prev)) return prev;
                const next = { ...prev };
                delete next[key];
                return next;
            });
        }
    };

    const handleCustomSubmit = async (e: Event) => {
        e.preventDefault();
        setError(null);
        setFeedback(null);
        try {
            JSON.parse(customJson);
            await upsertSiteConfig({
                key: customKey.trim().toLowerCase(),
                category: customCat.trim().toLowerCase() || 'general',
                valueJson: customJson,
                description: customDesc.trim(),
            });
            setFeedback(`Clave "${customKey}" guardada.`);
            setCustomKey('');
            setCustomDesc('');
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    return (
        <PermissionGate
            permission={PERMISSIONS.SYSTEM_MANAGE_CONFIG}
            fallback={
                <div className="rounded-2xl border border-surface-700 bg-base-200 p-8 text-center text-sm text-base-content/70">
                    Requiere permiso <code className="font-mono text-accent-teal">system_manage_config</code>.
                </div>
            }
        >
            <div className="space-y-6">
                <header>
                    <h1 className="text-2xl font-black text-white">Configuración en Vivo del Frontend</h1>
                    <p className="text-sm text-base-content/70 mt-1">
                        Los cambios aquí se sincronizan al instante en el frontend principal vía <code className="font-mono text-accent-teal">site_config</code>.
                    </p>
                </header>

                {feedback && <div className="alert alert-success text-xs rounded-xl">{feedback}</div>}
                {error && <div className="alert alert-error text-xs rounded-xl">{error}</div>}

                {/* Feature Flags */}
                <section className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4">
                    <h2 className="text-sm font-black uppercase tracking-wider text-white">
                        Feature Flags del Frontend
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                        <label className="flex items-center justify-between gap-3 rounded-xl border border-surface-700 bg-base-300/40 p-4 cursor-pointer">
                            <div>
                                <div className="text-xs font-bold text-white">Luciérnagas en vivo</div>
                                <div className="text-[11px] text-base-content/60">Overlay de cursores en tiempo real</div>
                            </div>
                            <input
                                type="checkbox"
                                className="toggle toggle-primary"
                                checked={firefliesEnabled}
                                disabled={'feature_fireflies_enabled' in savingFlags}
                                onChange={(e) =>
                                    toggleFlag(
                                        'feature_fireflies_enabled',
                                        (e.currentTarget as HTMLInputElement).checked,
                                        'Muestra las luciérnagas en tiempo real de otros visitantes en el frontend.'
                                    )
                                }
                            />
                        </label>

                        <label className="flex items-center justify-between gap-3 rounded-xl border border-surface-700 bg-base-300/40 p-4 cursor-pointer">
                            <div>
                                <div className="text-xs font-bold text-white">Sección de Blog</div>
                                <div className="text-[11px] text-base-content/60">Visibilidad del blog comunitario</div>
                            </div>
                            <input
                                type="checkbox"
                                className="toggle toggle-primary"
                                checked={blogEnabled}
                                disabled={'feature_blog_enabled' in savingFlags}
                                onChange={(e) =>
                                    toggleFlag(
                                        'feature_blog_enabled',
                                        (e.currentTarget as HTMLInputElement).checked,
                                        'Habilita la sección de Blog de la Comunidad en la navegación principal.'
                                    )
                                }
                            />
                        </label>

                        <label className="flex items-center justify-between gap-3 rounded-xl border border-surface-700 bg-base-300/40 p-4 cursor-pointer">
                            <div>
                                <div className="text-xs font-bold text-white">Sistema de XP</div>
                                <div className="text-[11px] text-base-content/60">Puntos de experiencia y niveles</div>
                            </div>
                            <input
                                type="checkbox"
                                className="toggle toggle-primary"
                                checked={xpEnabled}
                                disabled={'feature_xp_enabled' in savingFlags}
                                onChange={(e) =>
                                    toggleFlag(
                                        'feature_xp_enabled',
                                        (e.currentTarget as HTMLInputElement).checked,
                                        'Habilita el sistema de puntos de experiencia y niveles por descubrimiento.'
                                    )
                                }
                            />
                        </label>

                        <label className="flex items-center justify-between gap-3 rounded-xl border border-surface-700 bg-base-300/40 p-4 cursor-pointer">
                            <div>
                                <div className="text-xs font-bold text-white">Sección de Streams</div>
                                <div className="text-[11px] text-base-content/60">Streams, torneos esports y co-streams</div>
                            </div>
                            <input
                                type="checkbox"
                                className="toggle toggle-primary"
                                checked={streamsEnabled}
                                disabled={'feature_streams_enabled' in savingFlags}
                                onChange={(e) =>
                                    toggleFlag(
                                        'feature_streams_enabled',
                                        (e.currentTarget as HTMLInputElement).checked,
                                        'Habilita la sección de Streams, Torneos Esports y Co-Streams en el frontend.'
                                    )
                                }
                            />
                        </label>
                    </div>
                </section>

                {/* Announcement Banner & Maintenance */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <section className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-black uppercase tracking-wider text-white">
                                Banner de Anuncio Global
                            </h2>
                            <input
                                type="checkbox"
                                className="toggle toggle-sm toggle-primary"
                                checked={bannerEnabled}
                                onChange={(e) => setBannerEnabled((e.target as HTMLInputElement).checked)}
                            />
                        </div>
                        <div className="space-y-3">
                            <input
                                type="text"
                                value={bannerTitle}
                                onInput={(e) => setBannerTitle((e.target as HTMLInputElement).value)}
                                placeholder="Título corto (ej: ¡Inscripciones abiertas!)"
                                className="input input-bordered input-sm w-full bg-base-300/60"
                            />
                            <input
                                type="text"
                                value={bannerMessage}
                                onInput={(e) => setBannerMessage((e.target as HTMLInputElement).value)}
                                placeholder="Mensaje del anuncio"
                                className="input input-bordered input-sm w-full bg-base-300/60"
                            />
                            <div className="grid grid-cols-2 gap-2">
                                <input
                                    type="text"
                                    value={bannerUrl}
                                    onInput={(e) => setBannerUrl((e.target as HTMLInputElement).value)}
                                    placeholder="URL (/jams o https://...)"
                                    className="input input-bordered input-sm bg-base-300/60"
                                />
                                <input
                                    type="text"
                                    value={bannerCta}
                                    onInput={(e) => setBannerCta((e.target as HTMLInputElement).value)}
                                    placeholder="Texto botón (Ver más)"
                                    className="input input-bordered input-sm bg-base-300/60"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() =>
                                    saveConfig(
                                        'banner_announcement',
                                        'frontend',
                                        {
                                            enabled: bannerEnabled,
                                            title: bannerTitle.trim(),
                                            message: bannerMessage.trim(),
                                            url: bannerUrl.trim(),
                                            ctaLabel: bannerCta.trim(),
                                            variant: 'info',
                                        },
                                        'Banner global configurable en tiempo real en la parte superior del frontend.'
                                    )
                                }
                                className="btn btn-primary btn-sm rounded-xl font-bold"
                            >
                                Guardar banner
                            </button>
                        </div>
                    </section>

                    <section className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-black uppercase tracking-wider text-white">
                                Modo Mantenimiento
                            </h2>
                            <input
                                type="checkbox"
                                className="toggle toggle-sm toggle-warning"
                                checked={maintEnabled}
                                onChange={(e) => setMaintEnabled((e.target as HTMLInputElement).checked)}
                            />
                        </div>
                        <textarea
                            rows={3}
                            value={maintMessage}
                            onInput={(e) => setMaintMessage((e.target as HTMLTextAreaElement).value)}
                            placeholder="Aviso visible para visitantes mientras se realizan ajustes técnicos…"
                            className="textarea textarea-bordered w-full bg-base-300/60 text-sm"
                        />
                        <button
                            type="button"
                            onClick={() =>
                                saveConfig(
                                    'maintenance_mode',
                                    'system',
                                    { enabled: maintEnabled, message: maintMessage.trim() },
                                    'Muestra un aviso de mantenimiento en el frontend principal.'
                                )
                            }
                            className="btn btn-warning btn-sm rounded-xl font-bold text-black"
                        >
                            Guardar modo mantenimiento
                        </button>
                    </section>
                </div>

                {/* All keys + custom JSON */}
                <section className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4">
                    <h2 className="text-sm font-black uppercase tracking-wider text-white">
                        Claves Avanzadas (`site_config`)
                    </h2>
                    <form onSubmit={handleCustomSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-2">
                        <input
                            type="text"
                            required
                            value={customKey}
                            onInput={(e) => setCustomKey((e.target as HTMLInputElement).value)}
                            placeholder="clave_nueva"
                            className="input input-bordered input-sm bg-base-300/60 font-mono md:col-span-3"
                        />
                        <input
                            type="text"
                            value={customCat}
                            onInput={(e) => setCustomCat((e.target as HTMLInputElement).value)}
                            placeholder="categoría"
                            className="input input-bordered input-sm bg-base-300/60 md:col-span-2"
                        />
                        <input
                            type="text"
                            required
                            value={customJson}
                            onInput={(e) => setCustomJson((e.target as HTMLInputElement).value)}
                            placeholder='{"enabled": true}'
                            className="input input-bordered input-sm bg-base-300/60 font-mono md:col-span-4"
                        />
                        <input
                            type="text"
                            value={customDesc}
                            onInput={(e) => setCustomDesc((e.target as HTMLInputElement).value)}
                            placeholder="Descripción"
                            className="input input-bordered input-sm bg-base-300/60 md:col-span-2"
                        />
                        <button type="submit" className="btn btn-primary btn-sm rounded-lg md:col-span-1">
                            Guardar
                        </button>
                    </form>

                    <div className="overflow-x-auto">
                        <table className="table table-xs">
                            <thead>
                                <tr>
                                    <th>Clave</th>
                                    <th>Categoría</th>
                                    <th>Valor JSON</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.siteConfigs.map((cfg) => (
                                    <tr key={cfg.key}>
                                        <td className="font-mono text-accent-teal">{cfg.key}</td>
                                        <td><span className="badge badge-xs badge-ghost">{cfg.category}</span></td>
                                        <td className="font-mono text-[11px] max-w-md truncate">{cfg.valueJson}</td>
                                        <td className="text-right">
                                            <button
                                                type="button"
                                                onClick={() => deleteSiteConfig(cfg.key)}
                                                className="btn btn-ghost btn-xs text-error"
                                            >
                                                Eliminar
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </PermissionGate>
    );
};

export default SiteConfigPage;
