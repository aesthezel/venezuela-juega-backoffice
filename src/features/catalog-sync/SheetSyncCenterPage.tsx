import { useEffect, useMemo, useState } from 'preact/hooks';
import { RoutableProps } from 'preact-router';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { PermissionGate } from '@/common/components/layout/PermissionGate';
import { useFeedbackToast } from '@/common/components/ui/Toast';
import {
    CatalogCronConfig,
    CatalogSyncMeta,
    SYNC_SOURCE_CATALOG,
    SyncSourceKey,
    parseJsonSafe,
} from '@/spacetimedb/catalogTypes';

const DEFAULT_CRON: CatalogCronConfig = {
    enabled: true,
    intervalHours: 24,
    sources: ['pull_sheets', 'form', 'repair', 'steam', 'itch', 'playstore', 'jams_itch'],
    autoTriggerStaticBuild: true,
    lastRunAtMs: 0,
    nextRunAtMs: 0,
};

const DEFAULT_META: CatalogSyncMeta = {
    envLabel: 'staging',
    mainSheetUpdatedAtMs: 0,
    jamsSheetUpdatedAtMs: 0,
    lastStaticBuildTriggeredAtMs: 0,
    mainCount: 0,
    jamsCount: 0,
};

const SheetSyncCenterPage = (_props: RoutableProps) => {
    const {
        data,
        can,
        acquireDomain,
        startMultiSourceSyncJob,
        cancelCatalogSyncJob,
        updateCatalogCronConfig,
        upsertJamCollectionSource,
        deleteJamCollectionSource,
        triggerStaticBuildDispatch,
        backfillCatalogGameUids,
    } = useBackoffice();

    const canSync = can(PERMISSIONS.CATALOG_SYNC_SHEETS);

    useEffect(() => acquireDomain?.('syncJobs'), [acquireDomain]);

    const syncMeta = useMemo<CatalogSyncMeta>(() => {
        const cfg = data.siteConfigs.find((c) => c.key === 'catalog_sync_meta');
        return cfg ? { ...DEFAULT_META, ...parseJsonSafe<Partial<CatalogSyncMeta>>(cfg.valueJson, {}) } : DEFAULT_META;
    }, [data.siteConfigs]);

    const cronFromDb = useMemo<CatalogCronConfig>(() => {
        const cfg = data.siteConfigs.find((c) => c.key === 'catalog_cron_config');
        return cfg ? { ...DEFAULT_CRON, ...parseJsonSafe<Partial<CatalogCronConfig>>(cfg.valueJson, {}) } : DEFAULT_CRON;
    }, [data.siteConfigs]);

    // Estado del lanzador manual / forzado multi-selector
    const [manualSources, setManualSources] = useState<SyncSourceKey[]>([
        'pull_sheets',
        'form',
        'repair',
        'steam',
        'playstore',
        'itch',
    ]);
    const [forceOverwrite, setForceOverwrite] = useState(false);
    const [dryRun, setDryRun] = useState(false);

    // Estado del formulario Cron 24h
    const [cronEnabled, setCronEnabled] = useState(cronFromDb.enabled);
    const [cronHours, setCronHours] = useState(cronFromDb.intervalHours);
    const [cronSources, setCronSources] = useState<SyncSourceKey[]>(cronFromDb.sources);
    const [cronAutoBuild, setCronAutoBuild] = useState(cronFromDb.autoTriggerStaticBuild);

    useEffect(() => {
        setCronEnabled(cronFromDb.enabled);
        setCronHours(cronFromDb.intervalHours);
        setCronSources(cronFromDb.sources);
        setCronAutoBuild(cronFromDb.autoTriggerStaticBuild);
    }, [cronFromDb]);

    // Estado para añadir colección de Jam
    const [jamName, setJamName] = useState('');
    const [jamUrl, setJamUrl] = useState('');
    const [jamOrgUid, setJamOrgUid] = useState('');
    const [jamEdition, setJamEdition] = useState('2026');

    const [busy, setBusy] = useState(false);
    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Sincronización',
        errorTitle: 'Error de sincronización',
    });
    const [uidBackfillScope, setUidBackfillScope] = useState<'all' | 'main' | 'jams'>('all');
    const [uidBackfillPreview, setUidBackfillPreview] = useState<string | null>(null);

    const handleBackfillUids = async (isDryRun: boolean) => {
        setBusy(true);
        setError(null);
        setFeedback(null);
        setUidBackfillPreview(null);
        try {
            const raw = await backfillCatalogGameUids(uidBackfillScope, isDryRun, !isDryRun);
            const res = parseJsonSafe<{
                dryRun?: boolean;
                envLabel?: string;
                totalAssigned?: number;
                summary?: Record<
                    string,
                    {
                        totalRows: number;
                        alreadyValid: number;
                        assignedCount: number;
                        rebuiltRows: number;
                        preview: Array<{ rowNumber: number; title: string; previousUid: string; assignedUid: string }>;
                    }
                >;
            }>(raw, {});
            const label = res.envLabel || 'env';
            if (isDryRun) {
                setFeedback(
                    `[DRY-RUN ${label}] Se generarían ${res.totalAssigned ?? 0} UIDs inmutables (vj_<16 base32>).`
                );
            } else {
                setFeedback(
                    `Backfill completado (${label}): ${res.totalAssigned ?? 0} UIDs escritos en Google Sheets y caché reconstruido.`
                );
            }
            if (res.summary) {
                const lines: string[] = [];
                for (const [k, s] of Object.entries(res.summary)) {
                    lines.push(
                        `[${k}] total=${s.totalRows} · válidos=${s.alreadyValid} · nuevos=${s.assignedCount}${
                            !isDryRun ? ` · caché=${s.rebuiltRows}` : ''
                        }`
                    );
                    for (const p of s.preview.slice(0, 8)) {
                        lines.push(`  Fila ${p.rowNumber}: "${p.title}" (${p.previousUid} → ${p.assignedUid})`);
                    }
                }
                setUidBackfillPreview(lines.join('\n'));
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const toggleManualSource = (key: SyncSourceKey) => {
        setManualSources((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
        );
    };

    const toggleCronSource = (key: SyncSourceKey) => {
        setCronSources((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
        );
    };

    const handleLaunchManualSync = async () => {
        if (manualSources.length === 0) {
            setError('Selecciona al menos una fuente para ejecutar.');
            return;
        }
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            const jobId = await startMultiSourceSyncJob(manualSources, forceOverwrite, dryRun, 0n);
            setFeedback(`Job #${jobId.toString()} encolado en SpacetimeDB (${manualSources.join(', ')}).`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleSaveCron = async (e: Event) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await updateCatalogCronConfig({
                enabled: cronEnabled,
                intervalHours: cronHours,
                sources: cronSources,
                autoTriggerStaticBuild: cronAutoBuild,
            });
            setFeedback(`Cron automático actualizado (${cronEnabled ? `cada ${cronHours}h` : 'pausado'}).`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleTriggerBuild = async () => {
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            const raw = await triggerStaticBuildDispatch('manual_sync_center');
            const res = JSON.parse(raw) as { dispatched?: boolean; message?: string };
            if (res.dispatched) setFeedback(res.message || 'GitHub Action disparada.');
            else setError(res.message || 'No se pudo disparar GitHub Action.');
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleAddJamCollection = async (e: Event) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await upsertJamCollectionSource({
                id: 0n,
                name: jamName,
                collectionUrl: jamUrl,
                jamOrgUid,
                jamEdition,
                isActive: true,
            });
            setJamName('');
            setJamUrl('');
            setJamOrgUid('');
            setFeedback('Colección de Game Jam registrada.');
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const fmtTime = (ms: number) => (ms > 0 ? new Date(ms).toLocaleString() : 'Nunca');

    return (
        <PermissionGate
            permission={PERMISSIONS.CATALOG_VIEW_ENTRIES}
            fallback={
                <div className="rounded-2xl border border-surface-700 bg-base-200 p-8 text-center text-sm text-base-content/70">
                    Requiere permiso <code className="font-mono text-accent-teal">catalog_view_entries</code>.
                </div>
            }
        >
            <div className="space-y-6">
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <h1 className="text-2xl font-black text-white">Sincronización & Tiendas</h1>
                            <span
                                className={`badge badge-sm font-black uppercase ${
                                    syncMeta.envLabel === 'production' ? 'badge-error' : 'badge-warning'
                                }`}
                            >
                                {syncMeta.envLabel}
                            </span>
                        </div>
                        <p className="text-sm text-base-content/70 mt-1">
                            Motor interno de SpacetimeDB (reemplazo de <code className="font-mono">manage_sheets.py</code>): Cron cada 24h y lanzador forzado multi-selector.
                        </p>
                    </div>
                    {canSync && (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={handleTriggerBuild}
                            className="btn btn-sm btn-outline border-accent-teal text-accent-teal rounded-xl font-bold"
                        >
                            Disparar Build Estático (GitHub Pages)
                        </button>
                    )}
                </header>

                {feedback && <div className="alert alert-success text-xs rounded-xl">{feedback}</div>}
                {error && <div className="alert alert-error text-xs rounded-xl">{error}</div>}

                {/* Resumen de última sincronización */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-xl border border-surface-700 bg-base-200 p-3.5">
                        <div className="text-[10px] uppercase font-bold text-base-content/60">Hoja Principal</div>
                        <div className="text-lg font-black text-white mt-0.5">{syncMeta.mainCount} juegos</div>
                        <div className="text-[11px] text-base-content/50">Último push: {fmtTime(syncMeta.mainSheetUpdatedAtMs)}</div>
                    </div>
                    <div className="rounded-xl border border-surface-700 bg-base-200 p-3.5">
                        <div className="text-[10px] uppercase font-bold text-base-content/60">Hoja Game Jams</div>
                        <div className="text-lg font-black text-white mt-0.5">{syncMeta.jamsCount} juegos</div>
                        <div className="text-[11px] text-base-content/50">Último push: {fmtTime(syncMeta.jamsSheetUpdatedAtMs)}</div>
                    </div>
                    <div className="rounded-xl border border-surface-700 bg-base-200 p-3.5">
                        <div className="text-[10px] uppercase font-bold text-base-content/60">GitHub Pages Estático</div>
                        <div className="text-sm font-bold text-accent-teal mt-1">
                            {fmtTime(syncMeta.lastStaticBuildTriggeredAtMs)}
                        </div>
                        <div className="text-[11px] text-base-content/50">Último dispatch `catalog-updated`</div>
                    </div>
                </div>

                {/* Lanzador Manual / Forzado con Múltiples Selectores */}
                <section className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-sm font-black uppercase tracking-wider text-white">
                                Lanzador Manual / Forzado (Multi-Selector)
                            </h2>
                            <p className="text-xs text-base-content/60">
                                Elige libremente qué fuentes y tiendas ejecutar en secuencia dentro de SpacetimeDB.
                            </p>
                        </div>
                        <div className="flex gap-1.5">
                            <button
                                type="button"
                                onClick={() => setManualSources(['steam', 'playstore', 'itch'])}
                                className="btn btn-xs btn-ghost"
                            >
                                Solo Tiendas
                            </button>
                            <button
                                type="button"
                                onClick={() => setManualSources(['pull_sheets', 'form', 'repair', 'steam', 'playstore', 'itch', 'jams_itch'])}
                                className="btn btn-xs btn-ghost"
                            >
                                Preset Sync
                            </button>
                            <button
                                type="button"
                                onClick={() => setManualSources(SYNC_SOURCE_CATALOG.map((s) => s.key))}
                                className="btn btn-xs btn-ghost"
                            >
                                Todas
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {SYNC_SOURCE_CATALOG.map((src) => {
                            const checked = manualSources.includes(src.key);
                            return (
                                <label
                                    key={src.key}
                                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                                        checked
                                            ? 'border-accent-teal bg-accent-teal-dark/15'
                                            : 'border-surface-700 bg-base-300/30 hover:bg-base-300/50'
                                    }`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleManualSource(src.key)}
                                        className="checkbox checkbox-xs checkbox-primary mt-0.5"
                                    />
                                    <div className="min-w-0">
                                        <div className="text-xs font-bold text-white">{src.label}</div>
                                        <div className="text-[11px] text-base-content/60 leading-snug mt-0.5">
                                            {src.description}
                                        </div>
                                    </div>
                                </label>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-surface-700">
                        <div className="flex flex-wrap gap-5">
                            <label className="flex items-center gap-2 text-xs cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={forceOverwrite}
                                    onChange={(e) => setForceOverwrite((e.target as HTMLInputElement).checked)}
                                    className="toggle toggle-xs toggle-warning"
                                />
                                <span className="font-bold">Forzar sobrescritura (<code className="font-mono">--force</code>)</span>
                            </label>
                            <label className="flex items-center gap-2 text-xs cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={dryRun}
                                    onChange={(e) => setDryRun((e.target as HTMLInputElement).checked)}
                                    className="toggle toggle-xs toggle-info"
                                />
                                <span className="font-bold">Modo simulación (<code className="font-mono">--dry-run</code>)</span>
                            </label>
                        </div>

                        {canSync && (
                            <button
                                type="button"
                                disabled={busy || manualSources.length === 0}
                                onClick={handleLaunchManualSync}
                                className="btn btn-primary btn-sm rounded-xl font-bold"
                            >
                                Ejecutar Sincronización ({manualSources.length})
                            </button>
                        )}
                    </div>
                </section>

                {/* Migración / Backfill de UIDs Inmutables (vj_<16 base32>) */}
                {canSync && (
                    <section className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-sm font-black uppercase tracking-wider text-white">
                                    UIDs Inmutables (<code className="font-mono text-accent-teal">vj_&lt;16 base32&gt;</code>)
                                </h2>
                                <p className="text-xs text-base-content/60">
                                    Reemplaza números posicionales legacy o celdas vacías en Google Sheets (<code className="font-mono">main</code> y <code className="font-mono">jams</code>) por identificadores únicos fijos en texto plano y reconstruye el caché <code className="font-mono">catalog_game</code>.
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <select
                                    value={uidBackfillScope}
                                    onChange={(e) =>
                                        setUidBackfillScope((e.target as HTMLSelectElement).value as 'all' | 'main' | 'jams')
                                    }
                                    className="select select-xs select-bordered bg-base-300"
                                >
                                    <option value="all">Principal + Game Jams</option>
                                    <option value="main">Solo Principal</option>
                                    <option value="jams">Solo Game Jams</option>
                                </select>
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleBackfillUids(true)}
                                    className="btn btn-xs btn-outline rounded-xl font-bold"
                                >
                                    Simular Backfill (--dry-run)
                                </button>
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleBackfillUids(false)}
                                    className="btn btn-xs btn-warning rounded-xl font-bold"
                                >
                                    Aplicar Backfill + Reconstruir Caché
                                </button>
                            </div>
                        </div>
                        {uidBackfillPreview && (
                            <pre className="rounded-xl bg-base-300/70 border border-surface-700 p-3 text-[11px] font-mono text-base-content/85 overflow-x-auto whitespace-pre-wrap">
                                {uidBackfillPreview}
                            </pre>
                        )}
                    </section>
                )}

                {/* Cron Automático 24h + Colecciones de Game Jams */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <form
                        onSubmit={handleSaveCron}
                        className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4"
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <h2 className="text-sm font-black uppercase tracking-wider text-white">
                                    Cron Automático (24h)
                                </h2>
                                <p className="text-xs text-base-content/60">
                                    Última corrida: {fmtTime(cronFromDb.lastRunAtMs)}
                                </p>
                            </div>
                            <input
                                type="checkbox"
                                disabled={!canSync}
                                checked={cronEnabled}
                                onChange={(e) => setCronEnabled((e.target as HTMLInputElement).checked)}
                                className="toggle toggle-sm toggle-success"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <label className="form-control">
                                <span className="label-text text-xs font-bold">Intervalo (horas)</span>
                                <input
                                    type="number"
                                    min={1}
                                    max={168}
                                    disabled={!canSync}
                                    value={cronHours}
                                    onInput={(e) => setCronHours(Number((e.target as HTMLInputElement).value || 24))}
                                    className="input input-bordered input-sm bg-base-300/60"
                                />
                            </label>
                            <label className="flex items-center gap-2 text-xs cursor-pointer pt-5">
                                <input
                                    type="checkbox"
                                    disabled={!canSync}
                                    checked={cronAutoBuild}
                                    onChange={(e) => setCronAutoBuild((e.target as HTMLInputElement).checked)}
                                    className="checkbox checkbox-xs checkbox-success"
                                />
                                <span>Disparar GitHub Action al terminar</span>
                            </label>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {SYNC_SOURCE_CATALOG.filter((s) => s.key !== 'trigger_github_build').map((src) => (
                                <label
                                    key={src.key}
                                    className="flex items-center gap-1.5 text-[11px] bg-base-300/50 px-2.5 py-1.5 rounded-lg cursor-pointer"
                                >
                                    <input
                                        type="checkbox"
                                        disabled={!canSync}
                                        checked={cronSources.includes(src.key)}
                                        onChange={() => toggleCronSource(src.key)}
                                        className="checkbox checkbox-xs checkbox-primary"
                                    />
                                    <span>{src.label}</span>
                                </label>
                            ))}
                        </div>

                        {canSync && (
                            <button type="submit" disabled={busy} className="btn btn-sm btn-primary rounded-xl font-bold">
                                Guardar configuración del Cron
                            </button>
                        )}
                    </form>

                    {/* Colecciones Itch.io Game Jams */}
                    <section className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4">
                        <h2 className="text-sm font-black uppercase tracking-wider text-white">
                            Colecciones de Game Jams (Itch.io)
                        </h2>
                        <div className="space-y-2 max-h-44 overflow-y-auto">
                            {data.jamCollections.map((col) => (
                                <div
                                    key={col.id}
                                    className="flex items-center justify-between gap-2 rounded-xl border border-surface-700 bg-base-300/35 p-2.5 text-xs"
                                >
                                    <div className="min-w-0">
                                        <div className="font-bold text-white truncate">
                                            {col.name} <span className="text-accent-teal">({col.jamEdition})</span>
                                        </div>
                                        <div className="text-[10px] font-mono text-base-content/50 truncate">
                                            Org UID {col.jamOrgUid} · {col.collectionUrl}
                                        </div>
                                    </div>
                                    {canSync && (
                                        <button
                                            type="button"
                                            onClick={() => deleteJamCollectionSource(col.idBigInt)}
                                            className="btn btn-ghost btn-xs text-error"
                                        >
                                            Quitar
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>

                        {canSync && (
                            <form onSubmit={handleAddJamCollection} className="grid grid-cols-2 gap-2 pt-2 border-t border-surface-700">
                                <input
                                    type="text"
                                    required
                                    value={jamName}
                                    onInput={(e) => setJamName((e.target as HTMLInputElement).value)}
                                    placeholder="Nombre (ej: Global Game Jam 2026)"
                                    className="input input-bordered input-xs bg-base-300/60 col-span-2"
                                />
                                <input
                                    type="url"
                                    required
                                    value={jamUrl}
                                    onInput={(e) => setJamUrl((e.target as HTMLInputElement).value)}
                                    placeholder="https://itch.io/c/..."
                                    className="input input-bordered input-xs bg-base-300/60 col-span-2 font-mono"
                                />
                                <input
                                    type="text"
                                    required
                                    value={jamOrgUid}
                                    onInput={(e) => setJamOrgUid((e.target as HTMLInputElement).value)}
                                    placeholder="Jam_Org_UID (ej: 8)"
                                    className="input input-bordered input-xs bg-base-300/60 font-mono"
                                />
                                <input
                                    type="text"
                                    required
                                    value={jamEdition}
                                    onInput={(e) => setJamEdition((e.target as HTMLInputElement).value)}
                                    placeholder="Edición (ej: 2026)"
                                    className="input input-bordered input-xs bg-base-300/60 font-mono"
                                />
                                <button type="submit" disabled={busy} className="btn btn-xs btn-primary col-span-2 rounded-lg font-bold">
                                    + Añadir colección de Jam
                                </button>
                            </form>
                        )}
                    </section>
                </div>

                {/* Historial y consola en vivo de Jobs */}
                <section className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-3">
                    <h2 className="text-sm font-black uppercase tracking-wider text-white">
                        Ejecuciones Recientes y Progreso en Vivo ({data.syncJobs.length})
                    </h2>
                    {data.syncJobs.length === 0 ? (
                        <p className="text-xs text-base-content/50 py-6 text-center">
                            No se han ejecutado jobs de sincronización todavía.
                        </p>
                    ) : (
                        <div className="space-y-3">
                            {data.syncJobs.slice(0, 8).map((job) => (
                                <div
                                    key={job.id}
                                    className="rounded-xl border border-surface-700 bg-base-300/35 p-3.5 space-y-2"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2 text-xs">
                                            <span className="font-mono font-bold text-white">Job #{job.id}</span>
                                            <span
                                                className={`badge badge-xs font-bold ${
                                                    job.status === 'completed'
                                                        ? 'badge-success'
                                                        : job.status === 'running' || job.status === 'queued'
                                                          ? 'badge-info'
                                                          : job.status === 'failed'
                                                            ? 'badge-error'
                                                            : 'badge-ghost'
                                                }`}
                                            >
                                                {job.status}
                                            </span>
                                            <span className="badge badge-xs badge-outline">{job.triggerKind}</span>
                                            {job.forceOverwrite && <span className="badge badge-xs badge-warning">--force</span>}
                                            {job.dryRun && <span className="badge badge-xs badge-info">--dry-run</span>}
                                        </div>
                                        <div className="flex items-center gap-2 text-[11px] text-base-content/60">
                                            <span>
                                                Procesados: {job.processedItems} · Actualizados: {job.updatedItems} · Fallos: {job.failedItems}
                                            </span>
                                            {canSync && (job.status === 'running' || job.status === 'queued') && (
                                                <button
                                                    type="button"
                                                    onClick={() => cancelCatalogSyncJob(job.idBigInt)}
                                                    className="btn btn-xs btn-error btn-outline rounded-lg"
                                                >
                                                    Cancelar
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {job.logs.length > 0 && (
                                        <div className="rounded-lg bg-base-100/80 p-2.5 font-mono text-[10px] text-base-content/80 max-h-36 overflow-y-auto space-y-0.5">
                                            {job.logs.slice(-12).map((entry, idx) => (
                                                <div key={idx}>
                                                    <span className="text-base-content/40">
                                                        [{new Date(entry.tsMs).toLocaleTimeString()}]
                                                    </span>{' '}
                                                    {entry.msg}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </PermissionGate>
    );
};

export default SheetSyncCenterPage;
