import { useEffect, useMemo, useState } from 'preact/hooks';
import { RoutableProps } from 'preact-router';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { PermissionGate } from '@/common/components/layout/PermissionGate';
import {
    CatalogGameRecord,
    GameSubmissionRow,
    SheetKind,
    createEmptyRecord,
} from '@/spacetimedb/catalogTypes';
import { CatalogRecordEditor } from '@/features/catalog-admin/CatalogRecordEditor';
import { useFeedbackToast } from '@/common/components/ui/Toast';

const STORE_OPTIONS = [
    { key: 'steam', label: 'Steam' },
    { key: 'itch', label: 'Itch.io' },
    { key: 'playstore', label: 'Play Store' },
    { key: 'ggj', label: 'GGJ' },
];

const SOURCE_LABELS: Record<string, string> = {
    web_form: 'Web /add-game',
    google_form: 'Google Form',
    itch_jam_collection: 'Itch Jam',
    backoffice_manual: 'Manual Backoffice',
};

const SubmissionsModerationPage = (_props: RoutableProps) => {
    const {
        data,
        can,
        submitGameProposal,
        updateSubmissionDraft,
        rejectGameSubmission,
        enrichEntityFromStores,
        approveAndPublishSubmission,
    } = useBackoffice();

    const [statusFilter, setStatusFilter] = useState<'pending_review' | 'published' | 'rejected' | 'all'>('pending_review');
    const [sourceFilter, setSourceFilter] = useState<string>('all');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [draftRecord, setDraftRecord] = useState<CatalogGameRecord>(createEmptyRecord());
    const [draftTargetSheet, setDraftTargetSheet] = useState<SheetKind>('main');
    const [reviewNotes, setReviewNotes] = useState('');
    const [selectedStores, setSelectedStores] = useState<string[]>(['steam', 'itch', 'playstore', 'ggj']);
    const [triggerBuildOnApprove, setTriggerBuildOnApprove] = useState(true);

    const [creatingNew, setCreatingNew] = useState(false);
    const [newTitle, setNewTitle] = useState('');
    const [newLink, setNewLink] = useState('');
    const [newSheet, setNewSheet] = useState<SheetKind>('main');

    const [busy, setBusy] = useState(false);
    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Moderación actualizada',
        errorTitle: 'Error en Moderación',
    });

    const canModerate = can(PERMISSIONS.CATALOG_MODERATE_SUBMISSIONS);

    const filtered = useMemo(
        () =>
            data.gameSubmissions.filter((s) => {
                if (statusFilter !== 'all' && s.status !== statusFilter) return false;
                if (sourceFilter !== 'all' && s.source !== sourceFilter) return false;
                return true;
            }),
        [data.gameSubmissions, statusFilter, sourceFilter]
    );

    const selectedSub: GameSubmissionRow | null = useMemo(
        () => data.gameSubmissions.find((s) => s.id === selectedId) || null,
        [data.gameSubmissions, selectedId]
    );

    useEffect(() => {
        if (selectedSub) {
            setDraftRecord(selectedSub.payload);
            setDraftTargetSheet(selectedSub.targetSheet);
            setReviewNotes(selectedSub.reviewNotes);
        }
    }, [selectedSub?.id, selectedSub?.updatedAtMs]);

    const toggleStore = (key: string) => {
        setSelectedStores((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
        );
    };

    const handleCreateManual = async (e: Event) => {
        e.preventDefault();
        if (!newTitle.trim()) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            const rec = createEmptyRecord();
            rec.title = newTitle.trim();
            rec.links = newLink.trim();
            await submitGameProposal(newSheet, rec, 'backoffice_manual');
            setNewTitle('');
            setNewLink('');
            setCreatingNew(false);
            setFeedback('Propuesta manual añadida a la bandeja de moderación.');
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleSaveDraft = async () => {
        if (!selectedSub) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await updateSubmissionDraft(selectedSub.idBigInt, draftTargetSheet, draftRecord, reviewNotes);
            setFeedback('Borrador de propuesta guardado en SpacetimeDB.');
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleEnrich = async (force: boolean) => {
        if (!selectedSub) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            // Guardar primero cualquier cambio de enlace hecho en el formulario
            await updateSubmissionDraft(selectedSub.idBigInt, draftTargetSheet, draftRecord, reviewNotes);
            const raw = await enrichEntityFromStores('submission', selectedSub.idBigInt, selectedStores, force);
            const res = JSON.parse(raw) as { updatedKeys?: string[]; warnings?: string[]; sourcesUsed?: string[] };
            setFeedback(
                `Enriquecimiento (${(res.sourcesUsed || []).join(', ') || 'ninguna tienda'}): ${
                    res.updatedKeys?.length || 0
                } campo(s) actualizado(s).${res.warnings?.length ? ` Avisos: ${res.warnings.join(', ')}` : ''}`
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleApprove = async (dryRun: boolean) => {
        if (!selectedSub) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await updateSubmissionDraft(selectedSub.idBigInt, draftTargetSheet, draftRecord, reviewNotes);
            const raw = await approveAndPublishSubmission(
                selectedSub.idBigInt,
                dryRun,
                !dryRun && triggerBuildOnApprove
            );
            const res = JSON.parse(raw) as {
                dryRun?: boolean;
                envLabel?: string;
                targetRow?: number;
                rowNumber?: number;
                assignedUid?: number;
                cellsCount?: number;
                cellsWritten?: number;
                githubDispatch?: { dispatched?: boolean; message?: string } | null;
            };
            if (res.dryRun) {
                setFeedback(
                    `[DRY-RUN ${res.envLabel}] Se escribirían ${res.cellsCount} celdas en fila ${res.targetRow} con UID ${res.assignedUid}.`
                );
            } else {
                setFeedback(
                    `¡Aprobado y publicado en Google Sheets (${res.envLabel})! Fila ${res.rowNumber}, UID ${res.assignedUid} (${res.cellsWritten} celdas). ${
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

    const handleReject = async () => {
        if (!selectedSub) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await rejectGameSubmission(selectedSub.idBigInt, reviewNotes || 'Rechazado por moderación.');
            setFeedback(`Propuesta "${selectedSub.title}" marcada como rechazada.`);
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
                <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-black text-white">Moderación de Juegos</h1>
                        <p className="text-sm text-base-content/70 mt-1">
                            Bandeja unificada para propuestas de <code className="font-mono">/add-game</code>, Google Form y colecciones de Game Jams antes de replicar al Excel.
                        </p>
                    </div>
                    {canModerate && (
                        <button
                            type="button"
                            onClick={() => setCreatingNew((v) => !v)}
                            className="btn btn-primary btn-sm rounded-xl font-bold"
                        >
                            {creatingNew ? 'Cerrar formulario' : '+ Añadir juego manual'}
                        </button>
                    )}
                </header>

                {feedback && <div className="alert alert-success text-xs rounded-xl">{feedback}</div>}
                {error && <div className="alert alert-error text-xs rounded-xl">{error}</div>}

                {creatingNew && canModerate && (
                    <form
                        onSubmit={handleCreateManual}
                        className="rounded-2xl border border-accent-teal-dark/50 bg-base-200 p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
                    >
                        <label className="form-control">
                            <span className="label-text text-xs font-bold">Título del juego *</span>
                            <input
                                type="text"
                                required
                                value={newTitle}
                                onInput={(e) => setNewTitle((e.target as HTMLInputElement).value)}
                                placeholder="Ej: Mi Juego Venezolano"
                                className="input input-bordered input-sm bg-base-300/60"
                            />
                        </label>
                        <label className="form-control">
                            <span className="label-text text-xs font-bold">URL Tienda (Steam / Itch / Play Store)</span>
                            <input
                                type="text"
                                value={newLink}
                                onInput={(e) => setNewLink((e.target as HTMLInputElement).value)}
                                placeholder="https://store.steampowered.com/app/..."
                                className="input input-bordered input-sm bg-base-300/60 font-mono"
                            />
                        </label>
                        <label className="form-control">
                            <span className="label-text text-xs font-bold">Hoja destino</span>
                            <select
                                value={newSheet}
                                onChange={(e) => setNewSheet((e.target as HTMLSelectElement).value as SheetKind)}
                                className="select select-bordered select-sm bg-base-300/60"
                            >
                                <option value="main">Principal (Catálogo)</option>
                                <option value="jams">Game Jams</option>
                            </select>
                        </label>
                        <button type="submit" disabled={busy} className="btn btn-primary btn-sm rounded-xl font-bold">
                            Crear borrador en moderación
                        </button>
                    </form>
                )}

                {/* Filtros */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5">
                        {(['pending_review', 'published', 'rejected', 'all'] as const).map((st) => (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setStatusFilter(st)}
                                className={`btn btn-xs rounded-lg ${statusFilter === st ? 'btn-primary' : 'btn-outline border-surface-700'}`}
                            >
                                {st === 'pending_review'
                                    ? `Pendientes (${data.gameSubmissions.filter((x) => x.status === 'pending_review').length})`
                                    : st === 'published'
                                      ? 'Publicados'
                                      : st === 'rejected'
                                        ? 'Rechazados'
                                        : 'Todos'}
                            </button>
                        ))}
                    </div>
                    <select
                        value={sourceFilter}
                        onChange={(e) => setSourceFilter((e.target as HTMLSelectElement).value)}
                        className="select select-bordered select-xs bg-base-200"
                    >
                        <option value="all">Todos los orígenes</option>
                        <option value="web_form">Web /add-game</option>
                        <option value="google_form">Google Form</option>
                        <option value="itch_jam_collection">Itch Jam</option>
                        <option value="backoffice_manual">Manual Backoffice</option>
                    </select>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Lista de propuestas */}
                    <section className="lg:col-span-4 rounded-2xl border border-surface-700 bg-base-200 p-3 space-y-2 max-h-[72vh] overflow-y-auto">
                        {filtered.length === 0 ? (
                            <div className="text-center text-xs text-base-content/50 py-10">
                                No hay propuestas en este filtro.
                            </div>
                        ) : (
                            filtered.map((sub) => {
                                const active = sub.id === selectedId;
                                return (
                                    <button
                                        key={sub.id}
                                        type="button"
                                        onClick={() => setSelectedId(sub.id)}
                                        className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer space-y-1.5 ${
                                            active
                                                ? 'border-accent-teal bg-accent-teal-dark/20'
                                                : 'border-surface-700 bg-base-300/30 hover:bg-base-300/60'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="font-bold text-sm text-white truncate">{sub.title}</div>
                                            <span
                                                className={`badge badge-xs ${
                                                    sub.status === 'pending_review'
                                                        ? 'badge-warning'
                                                        : sub.status === 'published'
                                                          ? 'badge-success'
                                                          : 'badge-ghost'
                                                }`}
                                            >
                                                {sub.status}
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-base-content/60">
                                            <span className="badge badge-xs badge-outline">
                                                {SOURCE_LABELS[sub.source] || sub.source}
                                            </span>
                                            <span className="badge badge-xs badge-ghost">
                                                {sub.targetSheet === 'jams' ? 'Game Jams' : 'Principal'}
                                            </span>
                                            {sub.duplicateWarning && (
                                                <span className="badge badge-xs badge-error font-bold">
                                                    Posible duplicado
                                                </span>
                                            )}
                                        </div>
                                    </button>
                                );
                            })
                        )}
                    </section>

                    {/* Panel de revisión */}
                    <section className="lg:col-span-8 rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4">
                        {!selectedSub ? (
                            <div className="text-center text-sm text-base-content/50 py-16">
                                Selecciona una propuesta de la izquierda para revisarla, autocompletar artes de tiendas y replicarla al Excel.
                            </div>
                        ) : (
                            <>
                                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-700 pb-3">
                                    <div>
                                        <h2 className="text-lg font-black text-white">{selectedSub.title}</h2>
                                        <div className="text-xs text-base-content/60">
                                            Origen: <strong className="text-white">{SOURCE_LABELS[selectedSub.source] || selectedSub.source}</strong> · ID #{selectedSub.id}
                                        </div>
                                    </div>
                                    <select
                                        disabled={!canModerate || selectedSub.status === 'published'}
                                        value={draftTargetSheet}
                                        onChange={(e) => setDraftTargetSheet((e.target as HTMLSelectElement).value as SheetKind)}
                                        className="select select-bordered select-xs bg-base-300"
                                    >
                                        <option value="main">Hoja: Principal</option>
                                        <option value="jams">Hoja: Game Jams</option>
                                    </select>
                                </div>

                                {selectedSub.duplicateWarning && (
                                    <div className="alert alert-warning text-xs rounded-xl">
                                        <span>
                                            <strong>Alerta de duplicado ({selectedSub.duplicateWarning.reason}):</strong> Coincide con{' '}
                                            <code className="font-mono font-bold">"{selectedSub.duplicateWarning.matchedTitle}"</code>{' '}
                                            ({Math.round(selectedSub.duplicateWarning.ratio * 100)}%). Verifica antes de aprobar.
                                        </span>
                                    </div>
                                )}

                                {/* Barra de Enriquecimiento de Tiendas */}
                                {canModerate && selectedSub.status !== 'published' && (
                                    <div className="rounded-xl border border-surface-700 bg-base-300/40 p-3 flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex flex-wrap items-center gap-3">
                                            <span className="text-[11px] font-black uppercase text-accent-teal">Tiendas:</span>
                                            {STORE_OPTIONS.map((opt) => (
                                                <label key={opt.key} className="flex items-center gap-1.5 text-xs cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedStores.includes(opt.key)}
                                                        onChange={() => toggleStore(opt.key)}
                                                        className="checkbox checkbox-xs checkbox-primary"
                                                    />
                                                    <span>{opt.label}</span>
                                                </label>
                                            ))}
                                        </div>
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() => handleEnrich(false)}
                                                className="btn btn-xs btn-info rounded-lg font-bold"
                                            >
                                                Autocompletar vacíos
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() => handleEnrich(true)}
                                                className="btn btn-xs btn-outline border-info text-info rounded-lg font-bold"
                                            >
                                                Forzar scraper
                                            </button>
                                        </div>
                                    </div>
                                )}

                                <CatalogRecordEditor
                                    record={draftRecord}
                                    sheetKind={draftTargetSheet}
                                    onChange={setDraftRecord}
                                    readOnly={!canModerate || selectedSub.status === 'published'}
                                />

                                <label className="form-control">
                                    <span className="label-text text-xs font-bold">Notas de moderación</span>
                                    <input
                                        type="text"
                                        disabled={!canModerate || selectedSub.status === 'published'}
                                        value={reviewNotes}
                                        onInput={(e) => setReviewNotes((e.target as HTMLInputElement).value)}
                                        placeholder="Motivo de rechazo o notas internas..."
                                        className="input input-bordered input-sm bg-base-300/60"
                                    />
                                </label>

                                {canModerate && selectedSub.status !== 'published' && (
                                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-surface-700">
                                        <label className="flex items-center gap-2 text-xs cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={triggerBuildOnApprove}
                                                onChange={(e) =>
                                                    setTriggerBuildOnApprove((e.target as HTMLInputElement).checked)
                                                }
                                                className="checkbox checkbox-xs checkbox-success"
                                            />
                                            <span>Disparar GitHub Action estática al aprobar</span>
                                        </label>

                                        <div className="flex flex-wrap gap-2">
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={handleSaveDraft}
                                                className="btn btn-sm btn-ghost rounded-xl"
                                            >
                                                Guardar borrador
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={handleReject}
                                                className="btn btn-sm btn-outline btn-error rounded-xl"
                                            >
                                                Rechazar
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() => handleApprove(true)}
                                                className="btn btn-sm btn-outline border-surface-700 rounded-xl"
                                            >
                                                Simular (Dry-Run)
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() => handleApprove(false)}
                                                className="btn btn-sm btn-success rounded-xl font-bold"
                                            >
                                                Aprobar y Replicar al Excel
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </section>
                </div>
            </div>
        </PermissionGate>
    );
};

export default SubmissionsModerationPage;
