import { useEffect, useMemo, useState } from 'preact/hooks';
import { RoutableProps } from 'preact-router';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { PermissionGate } from '@/common/components/layout/PermissionGate';
import {
    CatalogGameRecord,
    CatalogGameRow,
    SheetKind,
    createEmptyRecord,
    isValidGameUid,
} from '@/spacetimedb/catalogTypes';
import { CatalogRecordEditor } from './CatalogRecordEditor';
import { useFeedbackToast } from '@/common/components/ui/Toast';

type AuditFilter = 'all' | 'dirty' | 'conflict' | 'missing_hero' | 'steam_no_appid' | 'missing_uid';

const CatalogCachePage = (_props: RoutableProps) => {
    const {
        data,
        can,
        acquireDomain,
        saveCatalogGameDraft,
        discardCatalogGameDraft,
        enrichEntityFromStores,
        pushCatalogGameToSheet,
        pushAllDirtyGamesToSheet,
        pullSheetsToCache,
    } = useBackoffice();

    const [sheetFilter, setSheetFilter] = useState<'all' | SheetKind>('main');
    const [auditFilter, setAuditFilter] = useState<AuditFilter>('all');
    const [search, setSearch] = useState('');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [draftRecord, setDraftRecord] = useState<CatalogGameRecord>(createEmptyRecord());
    const [triggerBuild, setTriggerBuild] = useState(true);
    const [busy, setBusy] = useState(false);
    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Catálogo actualizado',
        errorTitle: 'Error en Catálogo',
    });

    const canEdit = can(PERMISSIONS.CATALOG_EDIT_GAMES);
    const canSync = can(PERMISSIONS.CATALOG_SYNC_SHEETS);

    useEffect(() => acquireDomain?.('catalogGames'), [acquireDomain]);

    const stats = useMemo(() => {
        const subset = data.catalogGames.filter((g) => sheetFilter === 'all' || g.sheetKind === sheetFilter);
        return {
            total: subset.length,
            dirty: subset.filter((g) => g.syncState === 'dirty_local').length,
            conflicts: subset.filter((g) => g.syncState === 'conflict').length,
            missingHero: subset.filter((g) => {
                const r = g.workingRecord;
                return !r.heroUrl && Boolean(r.steamAppId || r.storeUrls.steam || r.storeUrls.itch || r.storeUrls.playStore);
            }).length,
            steamNoAppId: subset.filter(
                (g) => !g.workingRecord.steamAppId && g.workingRecord.storeUrls.steam.includes('steampowered.com/app/')
            ).length,
            missingUid: subset.filter((g) => !isValidGameUid(g.sheetUid)).length,
        };
    }, [data.catalogGames, sheetFilter]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return data.catalogGames.filter((g) => {
            if (sheetFilter !== 'all' && g.sheetKind !== sheetFilter) return false;
            if (
                q &&
                !g.title.toLowerCase().includes(q) &&
                !g.slug.includes(q) &&
                !g.sheetUid.toLowerCase().includes(q)
            ) {
                return false;
            }
            if (auditFilter === 'dirty') return g.syncState === 'dirty_local';
            if (auditFilter === 'conflict') return g.syncState === 'conflict';
            if (auditFilter === 'missing_uid') return !isValidGameUid(g.sheetUid);
            if (auditFilter === 'missing_hero') {
                const r = g.workingRecord;
                return !r.heroUrl && Boolean(r.steamAppId || r.storeUrls.steam || r.storeUrls.itch || r.storeUrls.playStore);
            }
            if (auditFilter === 'steam_no_appid') {
                return !g.workingRecord.steamAppId && g.workingRecord.storeUrls.steam.includes('steampowered.com/app/');
            }
            return true;
        });
    }, [data.catalogGames, sheetFilter, auditFilter, search]);

    const selectedGame: CatalogGameRow | null = useMemo(
        () => data.catalogGames.find((g) => g.id === selectedId) || null,
        [data.catalogGames, selectedId]
    );

    useEffect(() => {
        if (selectedGame) {
            setDraftRecord(selectedGame.workingRecord);
        }
    }, [selectedGame?.id, selectedGame?.updatedAtMs]);

    const handleSavePostEdit = async () => {
        if (!selectedGame) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await saveCatalogGameDraft(selectedGame.idBigInt, draftRecord);
            setFeedback(`Estado Post-edición guardado en SpacetimeDB para "${draftRecord.title}".`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleDiscard = async () => {
        if (!selectedGame) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await discardCatalogGameDraft(selectedGame.idBigInt);
            setFeedback(`Cambios locales revertidos al estado Pre-edición del Google Sheet.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleEnrichOne = async (force: boolean) => {
        if (!selectedGame) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await saveCatalogGameDraft(selectedGame.idBigInt, draftRecord);
            const raw = await enrichEntityFromStores(
                'catalog',
                selectedGame.idBigInt,
                ['steam', 'itch', 'playstore', 'ggj'],
                force
            );
            const res = JSON.parse(raw) as { updatedKeys?: string[]; warnings?: string[]; sourcesUsed?: string[] };
            setFeedback(
                `Scraper (${(res.sourcesUsed || []).join(', ') || 'sin fuente'}): ${
                    res.updatedKeys?.length || 0
                } campo(s) actualizado(s) en Post-edición.${res.warnings?.length ? ` Avisos: ${res.warnings.join(', ')}` : ''}`
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handlePushOne = async (dryRun: boolean, forceConflict = false) => {
        if (!selectedGame) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await saveCatalogGameDraft(selectedGame.idBigInt, draftRecord);
            const raw = await pushCatalogGameToSheet(
                selectedGame.idBigInt,
                forceConflict,
                dryRun,
                !dryRun && triggerBuild
            );
            const res = JSON.parse(raw) as {
                conflict?: boolean;
                message?: string;
                dryRun?: boolean;
                envLabel?: string;
                rowNumber?: number;
                cellsWritten?: number;
                dirtyColumns?: string[];
                githubDispatch?: { message?: string } | null;
            };
            if (res.conflict) {
                setError(res.message || 'Conflicto detectado con Google Sheets.');
            } else if (res.dryRun) {
                setFeedback(
                    `[DRY-RUN ${res.envLabel}] Fila ${res.rowNumber}: modificaría columnas (${(res.dirtyColumns || []).join(', ') || 'ninguna'}).`
                );
            } else {
                setFeedback(
                    `Replicado al Excel (${res.envLabel}) en fila ${res.rowNumber} (${res.cellsWritten} celdas). ${
                        res.githubDispatch?.message || ''
                    }`
                );
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handlePushAllDirty = async (dryRun: boolean) => {
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            const raw = await pushAllDirtyGamesToSheet(sheetFilter, dryRun, !dryRun && triggerBuild);
            const res = JSON.parse(raw) as {
                dryRun?: boolean;
                envLabel?: string;
                pushed?: number;
                conflicts?: number;
                githubDispatch?: { message?: string } | null;
            };
            setFeedback(
                `${res.dryRun ? '[DRY-RUN] ' : ''}Push en lote (${res.envLabel || ''}): ${res.pushed ?? 0} juego(s) replicado(s), ${
                    res.conflicts ?? 0
                } conflicto(s). ${res.githubDispatch?.message || ''}`
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handlePullNow = async () => {
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            const raw = await pullSheetsToCache(sheetFilter);
            setFeedback(`Caché actualizada desde Google Sheets: ${raw}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <PermissionGate
            permission={PERMISSIONS.CATALOG_VIEW_ENTRIES}
            fallback={
                <div className="rounded-2xl border border-surface-700 bg-base-200 p-8 text-center text-sm text-base-content/70">
                    Requiere permiso <code className="font-mono text-accent-teal">catalog_view_entries</code>.
                </div>
            }
        >
            <div className="space-y-5">
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-black text-white">Catálogo Cacheado (Pre / Post Edición)</h1>
                        <p className="text-sm text-base-content/70 mt-1">
                            Espejo reactivo en SpacetimeDB de Google Sheets. Edita localmente, revisa el diff y replica al Excel cuando esté listo.
                        </p>
                    </div>
                    {canSync && (
                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                disabled={busy}
                                onClick={handlePullNow}
                                className="btn btn-sm btn-outline border-surface-700 rounded-xl"
                            >
                                Pull desde Sheets
                            </button>
                            {stats.dirty > 0 && (
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handlePushAllDirty(false)}
                                    className="btn btn-sm btn-success rounded-xl font-bold"
                                >
                                    Publicar {stats.dirty} cambio(s) al Excel
                                </button>
                            )}
                        </div>
                    )}
                </header>

                {feedback && <div className="alert alert-success text-xs rounded-xl">{feedback}</div>}
                {error && <div className="alert alert-error text-xs rounded-xl">{error}</div>}

                {/* Indicadores de salud equivalentes a manage_sheets.py status */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    {[
                        { id: 'all' as AuditFilter, label: 'Total Cacheados', value: stats.total, tone: 'text-white' },
                        { id: 'dirty' as AuditFilter, label: 'Post-Edición Pend.', value: stats.dirty, tone: 'text-warning' },
                        { id: 'conflict' as AuditFilter, label: 'Conflictos Excel', value: stats.conflicts, tone: 'text-error' },
                        { id: 'missing_hero' as AuditFilter, label: 'Sin Arte c/Tienda', value: stats.missingHero, tone: 'text-info' },
                        { id: 'steam_no_appid' as AuditFilter, label: 'Steam sin AppID', value: stats.steamNoAppId, tone: 'text-warning' },
                        { id: 'missing_uid' as AuditFilter, label: 'Sin UID', value: stats.missingUid, tone: 'text-error' },
                    ].map((card) => (
                        <button
                            key={card.id}
                            type="button"
                            onClick={() => setAuditFilter(card.id)}
                            className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                                auditFilter === card.id
                                    ? 'border-accent-teal bg-accent-teal-dark/20'
                                    : 'border-surface-700 bg-base-200 hover:bg-base-300/40'
                            }`}
                        >
                            <div className={`text-xl font-black ${card.tone}`}>{card.value}</div>
                            <div className="text-[10px] uppercase font-bold text-base-content/60 mt-0.5">{card.label}</div>
                        </button>
                    ))}
                </div>

                {/* Filtros de hoja y búsqueda */}
                <div className="flex flex-wrap items-center gap-2">
                    {(['main', 'jams', 'all'] as const).map((sk) => (
                        <button
                            key={sk}
                            type="button"
                            onClick={() => setSheetFilter(sk)}
                            className={`btn btn-xs rounded-lg ${sheetFilter === sk ? 'btn-primary' : 'btn-outline border-surface-700'}`}
                        >
                            {sk === 'main' ? 'Hoja Principal' : sk === 'jams' ? 'Game Jams' : 'Ambas hojas'}
                        </button>
                    ))}
                    <input
                        type="search"
                        value={search}
                        onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
                        placeholder="Buscar por título, slug o UID..."
                        className="input input-bordered input-xs bg-base-200 flex-1 min-w-[220px]"
                    />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Tabla de juegos */}
                    <section className="lg:col-span-5 rounded-2xl border border-surface-700 bg-base-200 p-3 max-h-[72vh] overflow-y-auto space-y-1.5">
                        {filtered.length === 0 ? (
                            <div className="text-center text-xs text-base-content/50 py-12">
                                {data.catalogGames.length === 0
                                    ? 'Aún no hay juegos en caché. Pulsa "Pull desde Sheets" para cargar la hoja.'
                                    : 'No hay juegos que coincidan con los filtros.'}
                            </div>
                        ) : (
                            filtered.slice(0, 200).map((g) => (
                                <button
                                    key={g.id}
                                    type="button"
                                    onClick={() => setSelectedId(g.id)}
                                    className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                        selectedId === g.id
                                            ? 'border-accent-teal bg-accent-teal-dark/20'
                                            : 'border-surface-700 bg-base-300/25 hover:bg-base-300/60'
                                    }`}
                                >
                                    <div className="min-w-0">
                                        <div className="font-bold text-xs text-white truncate">{g.title}</div>
                                        <div className="text-[10px] font-mono text-base-content/50">
                                            UID {g.sheetUid || '—'} · Fila {g.sheetRowNumber || '—'} · {g.sheetKind}
                                        </div>
                                    </div>
                                    <span
                                        className={`badge badge-xs flex-shrink-0 ${
                                            g.syncState === 'synced'
                                                ? 'badge-success badge-outline'
                                                : g.syncState === 'dirty_local'
                                                  ? 'badge-warning'
                                                  : g.syncState === 'conflict'
                                                    ? 'badge-error'
                                                    : 'badge-ghost'
                                        }`}
                                    >
                                        {g.syncState === 'dirty_local'
                                            ? `edit (${g.dirtyFields.length})`
                                            : g.syncState}
                                    </span>
                                </button>
                            ))
                        )}
                    </section>

                    {/* Editor Pre/Post */}
                    <section className="lg:col-span-7 rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4">
                        {!selectedGame ? (
                            <div className="text-center text-sm text-base-content/50 py-16">
                                Selecciona un juego cacheado para inspeccionar su estado Pre/Post edición, enriquecer desde tiendas o replicar cambios al Excel.
                            </div>
                        ) : (
                            <>
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-700 pb-3">
                                    <div>
                                        <h2 className="text-lg font-black text-white">{selectedGame.title}</h2>
                                        <div className="text-[11px] font-mono text-base-content/60">
                                            UID {selectedGame.sheetUid || 'Sin UID (vj_)'} · Fila {selectedGame.sheetRowNumber} · Estado: {selectedGame.syncState}
                                        </div>
                                    </div>
                                    {canEdit && (
                                        <div className="flex gap-1.5">
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() => handleEnrichOne(false)}
                                                className="btn btn-xs btn-info rounded-lg font-bold"
                                            >
                                                Enriquecer Tiendas
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() => handleEnrichOne(true)}
                                                className="btn btn-xs btn-outline border-info text-info rounded-lg"
                                            >
                                                Forzar
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {selectedGame.lastError && (
                                    <div className="alert alert-error text-xs rounded-xl">{selectedGame.lastError}</div>
                                )}
                                {selectedGame.warnings.length > 0 && (
                                    <div className="alert alert-warning text-xs rounded-xl">
                                        Avisos de scraper: {selectedGame.warnings.join(', ')}
                                    </div>
                                )}

                                <CatalogRecordEditor
                                    record={draftRecord}
                                    baseRecord={selectedGame.baseRecord}
                                    dirtyFields={selectedGame.dirtyFields}
                                    sheetKind={selectedGame.sheetKind}
                                    onChange={setDraftRecord}
                                    readOnly={!canEdit}
                                />

                                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-surface-700">
                                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={triggerBuild}
                                            onChange={(e) => setTriggerBuild((e.target as HTMLInputElement).checked)}
                                            className="checkbox checkbox-xs checkbox-success"
                                        />
                                        <span>Disparar GitHub Action estática tras publicar</span>
                                    </label>

                                    <div className="flex flex-wrap gap-2">
                                        {canEdit && selectedGame.syncState !== 'synced' && (
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={handleDiscard}
                                                className="btn btn-sm btn-ghost text-warning rounded-xl"
                                            >
                                                Revertir a Excel
                                            </button>
                                        )}
                                        {canEdit && (
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={handleSavePostEdit}
                                                className="btn btn-sm btn-primary rounded-xl font-bold"
                                            >
                                                Guardar Post-edición
                                            </button>
                                        )}
                                        {canSync && (
                                            <>
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() => handlePushOne(true, selectedGame.syncState === 'conflict')}
                                                    className="btn btn-sm btn-outline border-surface-700 rounded-xl"
                                                >
                                                    Dry-Run
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() => handlePushOne(false, selectedGame.syncState === 'conflict')}
                                                    className="btn btn-sm btn-success rounded-xl font-bold"
                                                >
                                                    {selectedGame.syncState === 'conflict'
                                                        ? 'Sobrescribir en Excel'
                                                        : 'Publicar al Excel'}
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </>
                        )}
                    </section>
                </div>
            </div>
        </PermissionGate>
    );
};

export default CatalogCachePage;
