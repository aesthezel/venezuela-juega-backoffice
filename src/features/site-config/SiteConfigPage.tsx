import { useEffect, useMemo, useState } from 'preact/hooks';
import { RoutableProps, route } from 'preact-router';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { PermissionGate } from '@/common/components/layout/PermissionGate';
import { useFeedbackToast } from '@/common/components/ui/Toast';
import {
    FEATURE_TOGGLES,
    SITE_SECTION_DEFINITIONS,
    parseSectionState,
    type SectionState,
    type SectionStatus,
    type SiteSectionDefinition,
} from './siteSections';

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

    const [pendingSections, setPendingSections] = useState<Record<string, SectionState>>({});
    const [savingSections, setSavingSections] = useState<Record<string, boolean>>({});
    const [sectionMessages, setSectionMessages] = useState<Record<string, string>>({});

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

    useEffect(() => {
        setPendingSections((prev) => {
            const keys = Object.keys(prev);
            if (keys.length === 0) return prev;
            let changed = false;
            const next = { ...prev };
            for (const key of keys) {
                if (key in savingSections) continue;
                const serverState = parseSectionState(configMap[key]);
                if (
                    serverState.status === prev[key].status &&
                    serverState.message === prev[key].message
                ) {
                    delete next[key];
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
    }, [configMap, savingSections]);

    const sectionStates = useMemo(() => {
        const result: Record<string, SectionState> = {};
        for (const def of SITE_SECTION_DEFINITIONS) {
            result[def.key] = pendingSections[def.key] ?? parseSectionState(configMap[def.key]);
        }
        return result;
    }, [configMap, pendingSections]);

    const sectionSummary = useMemo(() => {
        let enabled = 0;
        let maintenance = 0;
        let disabled = 0;
        for (const def of SITE_SECTION_DEFINITIONS) {
            const st = sectionStates[def.key]?.status ?? 'enabled';
            if (st === 'enabled') enabled += 1;
            else if (st === 'maintenance') maintenance += 1;
            else disabled += 1;
        }
        return { enabled, maintenance, disabled };
    }, [sectionStates]);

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

    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Configuración guardada',
        errorTitle: 'Error de configuración',
    });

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

    const updateSectionState = async (
        def: SiteSectionDefinition,
        nextStatus: SectionStatus,
        nextMessage?: string
    ) => {
        const current = sectionStates[def.key] ?? parseSectionState(configMap[def.key]);
        const resolvedMessage =
            nextMessage !== undefined
                ? nextMessage
                : sectionMessages[def.key] ?? current.message;
        const nextState: SectionState = {
            status: nextStatus,
            message: resolvedMessage.trim(),
        };

        setPendingSections((prev) => ({ ...prev, [def.key]: nextState }));
        setSavingSections((prev) => ({ ...prev, [def.key]: true }));
        const ok = await saveConfig(def.key, 'sections', nextState, def.description);
        setSavingSections((prev) => {
            if (!(def.key in prev)) return prev;
            const next = { ...prev };
            delete next[def.key];
            return next;
        });
        if (!ok) {
            setPendingSections((prev) => {
                if (!(def.key in prev)) return prev;
                const next = { ...prev };
                delete next[def.key];
                return next;
            });
        }
    };

    const handleReactivateAllSections = async () => {
        if (!window.confirm('¿Reactivar todas las secciones del sitio en estado Activo?')) {
            return;
        }
        const toReactivate = SITE_SECTION_DEFINITIONS.filter(
            (def) => (sectionStates[def.key]?.status ?? 'enabled') !== 'enabled'
        );
        for (const def of toReactivate) {
            await updateSectionState(def, 'enabled', '');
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

                {/* Funcionalidades */}
                <section className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4">
                    <h2 className="text-sm font-black uppercase tracking-wider text-white">
                        Funcionalidades
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {FEATURE_TOGGLES.map((flag) => {
                            const checked =
                                pendingFlags[flag.key] ??
                                safeParse<boolean>(configMap[flag.key], true);
                            return (
                                <label
                                    key={flag.key}
                                    className="flex items-center justify-between gap-3 rounded-xl border border-surface-700 bg-base-300/40 p-4 cursor-pointer"
                                >
                                    <div>
                                        <div className="text-xs font-bold text-white">{flag.label}</div>
                                        <div className="text-[11px] text-base-content/60">{flag.subtitle}</div>
                                    </div>
                                    <input
                                        type="checkbox"
                                        className="toggle toggle-primary"
                                        checked={checked}
                                        disabled={flag.key in savingFlags}
                                        onChange={(e) =>
                                            toggleFlag(
                                                flag.key,
                                                (e.currentTarget as HTMLInputElement).checked,
                                                flag.description
                                            )
                                        }
                                    />
                                </label>
                            );
                        })}
                    </div>
                </section>

                {/* Secciones del sitio (mantenimiento modular) */}
                <section className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-sm font-black uppercase tracking-wider text-white">
                                Secciones del sitio (mantenimiento modular)
                            </h2>
                            <p className="text-xs text-base-content/60 mt-0.5">
                                Controla cada sección de forma independiente sin activar el mantenimiento global.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="badge badge-sm badge-success badge-outline font-bold">
                                {sectionSummary.enabled} activas
                            </span>
                            <span className="badge badge-sm badge-warning badge-outline font-bold">
                                {sectionSummary.maintenance} en mantenimiento
                            </span>
                            <span className="badge badge-sm badge-error badge-outline font-bold">
                                {sectionSummary.disabled} ocultas
                            </span>
                            {(sectionSummary.maintenance > 0 || sectionSummary.disabled > 0) && (
                                <button
                                    type="button"
                                    onClick={handleReactivateAllSections}
                                    className="btn btn-xs btn-outline btn-success rounded-lg"
                                >
                                    Reactivar todas
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                        {SITE_SECTION_DEFINITIONS.map((def) => {
                            const state = sectionStates[def.key] ?? { status: 'enabled', message: '' };
                            const isSaving = def.key in savingSections;
                            const draftMessage = sectionMessages[def.key] ?? state.message;

                            return (
                                <div
                                    key={def.key}
                                    className="rounded-xl border border-surface-700 bg-base-300/40 p-4 space-y-3 flex flex-col justify-between"
                                >
                                    <div className="space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-white">{def.label}</span>
                                            <span className="font-mono text-[10px] text-accent-teal/80 truncate">
                                                {def.paths[0]}
                                            </span>
                                        </div>
                                        <div className="font-mono text-[10px] text-base-content/50 truncate">
                                            {def.paths.join(' · ')}
                                        </div>
                                    </div>

                                    <div className="join w-full">
                                        <button
                                            type="button"
                                            disabled={isSaving}
                                            onClick={() => updateSectionState(def, 'enabled')}
                                            className={`join-item btn btn-xs flex-1 ${
                                                state.status === 'enabled'
                                                    ? 'btn-success text-black font-bold'
                                                    : 'btn-ghost bg-base-200/70'
                                            }`}
                                        >
                                            Activo
                                        </button>
                                        <button
                                            type="button"
                                            disabled={isSaving}
                                            onClick={() => updateSectionState(def, 'maintenance')}
                                            className={`join-item btn btn-xs flex-1 ${
                                                state.status === 'maintenance'
                                                    ? 'btn-warning text-black font-bold'
                                                    : 'btn-ghost bg-base-200/70'
                                            }`}
                                        >
                                            Mantenimiento
                                        </button>
                                        <button
                                            type="button"
                                            disabled={isSaving}
                                            onClick={() => updateSectionState(def, 'disabled')}
                                            className={`join-item btn btn-xs flex-1 ${
                                                state.status === 'disabled'
                                                    ? 'btn-error text-white font-bold'
                                                    : 'btn-ghost bg-base-200/70'
                                            }`}
                                        >
                                            Oculto
                                        </button>
                                    </div>

                                    {state.status === 'maintenance' && (
                                        <div className="flex items-center gap-2 pt-1">
                                            <input
                                                type="text"
                                                value={draftMessage}
                                                onInput={(e) =>
                                                    setSectionMessages((prev) => ({
                                                        ...prev,
                                                        [def.key]: (e.currentTarget as HTMLInputElement).value,
                                                    }))
                                                }
                                                placeholder="Mensaje de mantenimiento (opcional)…"
                                                className="input input-bordered input-xs flex-1 bg-base-200/80"
                                            />
                                            <button
                                                type="button"
                                                disabled={isSaving}
                                                onClick={() =>
                                                    updateSectionState(def, 'maintenance', draftMessage)
                                                }
                                                className="btn btn-warning btn-xs text-black font-bold"
                                            >
                                                Guardar mensaje
                                            </button>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </section>

                {/* Announcement Banner & Maintenance */}
                <section className="rounded-2xl border border-accent-teal/30 bg-base-200 p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h2 className="text-sm font-black uppercase tracking-wider text-white">
                            Banners de Comunidad y Redes Sociales (HomePage)
                        </h2>
                        <p className="text-xs text-base-content/70 mt-1">
                            Gestiona Discord, Instagram, TikTok, YouTube y más redes desde el editor dedicado con vista previa en vivo.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => route('/community-banners')}
                        className="btn btn-primary btn-sm rounded-xl font-bold"
                    >
                        Abrir Comunidad y Redes
                    </button>
                </section>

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
