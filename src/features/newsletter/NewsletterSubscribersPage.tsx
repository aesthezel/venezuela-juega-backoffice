import { useEffect, useMemo, useState } from 'preact/hooks';
import { RoutableProps } from 'preact-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faDownload,
    faEnvelope,
    faFloppyDisk,
    faPen,
    faPlus,
    faTrash,
    faXmark,
} from '@fortawesome/free-solid-svg-icons';
import {
    useBackoffice,
    type NewsletterSubscriberRow,
    type NewsletterSubscriberStatus,
} from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { PermissionGate } from '@/common/components/layout/PermissionGate';
import { useFeedbackToast } from '@/common/components/ui/Toast';

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

const STATUS_META: Record<NewsletterSubscriberStatus, { label: string; badgeClass: string }> = {
    active: { label: 'Activo', badgeClass: 'badge-success text-black' },
    unsubscribed: { label: 'Baja', badgeClass: 'badge-warning text-black' },
    bounced: { label: 'Rebotado', badgeClass: 'badge-error text-white' },
};

export function paginateSubscribers<T>(items: readonly T[], page: number, pageSize: number) {
    const safePageSize = Math.max(1, pageSize);
    const totalItems = items.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const startOffset = (safePage - 1) * safePageSize;
    const endOffset = Math.min(startOffset + safePageSize, totalItems);
    return {
        pageItems: items.slice(startOffset, endOffset),
        safePage,
        totalPages,
        totalItems,
        startIdx: totalItems === 0 ? 0 : startOffset + 1,
        endIdx: endOffset,
    };
}

function parseTagsInput(raw: string): string[] {
    return Array.from(
        new Set(
            raw
                .split(',')
                .map((t) => t.trim().toLowerCase())
                .filter(Boolean)
        )
    );
}

function escapeCsvCell(value: string): string {
    if (/[",\r\n]/.test(value)) {
        return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
}

function buildSubscribersCsv(rows: readonly NewsletterSubscriberRow[]): string {
    const header = ['email', 'status', 'source', 'locale', 'tags', 'notes', 'created_at'];
    const lines = [header.join(',')];
    for (const r of rows) {
        const createdIso = r.createdAtMs ? new Date(r.createdAtMs).toISOString() : '';
        lines.push(
            [
                escapeCsvCell(r.email),
                escapeCsvCell(r.status),
                escapeCsvCell(r.source),
                escapeCsvCell(r.locale),
                escapeCsvCell(r.tags.join(';')),
                escapeCsvCell(r.notes),
                escapeCsvCell(createdIso),
            ].join(',')
        );
    }
    return `\uFEFF${lines.join('\r\n')}`;
}

function formatDate(ms: number): string {
    if (!ms) return '—';
    try {
        return new Date(ms).toLocaleDateString('es-VE', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    } catch {
        return '—';
    }
}

const NewsletterSubscribersPage = (_props: RoutableProps) => {
    const {
        data,
        can,
        adminAddNewsletterSubscriber,
        adminUpdateNewsletterSubscriber,
        adminDeleteNewsletterSubscriber,
    } = useBackoffice();

    const canManage = can(PERMISSIONS.NEWSLETTER_MANAGE_SUBSCRIBERS);

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | NewsletterSubscriberStatus>('all');
    const [sourceFilter, setSourceFilter] = useState<string>('all');
    const [pageSize, setPageSize] = useState<number>(25);
    const [page, setPage] = useState<number>(1);

    // Manual add form
    const [showAddForm, setShowAddForm] = useState(false);
    const [newEmail, setNewEmail] = useState('');
    const [newTags, setNewTags] = useState('launches');
    const [newNotes, setNewNotes] = useState('');
    const [adding, setAdding] = useState(false);

    // Inline row edit state
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editStatus, setEditStatus] = useState<NewsletterSubscriberStatus>('active');
    const [editTags, setEditTags] = useState('');
    const [editNotes, setEditNotes] = useState('');
    const [savingEdit, setSavingEdit] = useState(false);

    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Newsletter actualizado',
        errorTitle: 'Error en Newsletter',
    });

    const sources = useMemo(() => {
        const unique = new Set<string>();
        for (const r of data.newsletterSubscribers) {
            if (r.source) unique.add(r.source);
        }
        return Array.from(unique).sort();
    }, [data.newsletterSubscribers]);

    const stats = useMemo(() => {
        const now = Date.now();
        let active = 0;
        let recent30d = 0;
        let inactive = 0;
        for (const r of data.newsletterSubscribers) {
            if (r.status === 'active') active += 1;
            else inactive += 1;
            if (r.createdAtMs && now - r.createdAtMs <= THIRTY_DAYS_MS) {
                recent30d += 1;
            }
        }
        return {
            total: data.newsletterSubscribers.length,
            active,
            recent30d,
            inactive,
        };
    }, [data.newsletterSubscribers]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return data.newsletterSubscribers.filter((row) => {
            if (statusFilter !== 'all' && row.status !== statusFilter) return false;
            if (sourceFilter !== 'all' && row.source !== sourceFilter) return false;
            if (!q) return true;
            return (
                row.email.toLowerCase().includes(q) ||
                row.source.toLowerCase().includes(q) ||
                row.notes.toLowerCase().includes(q) ||
                row.tags.some((t) => t.toLowerCase().includes(q))
            );
        });
    }, [data.newsletterSubscribers, search, statusFilter, sourceFilter]);

    useEffect(() => {
        setPage(1);
    }, [search, statusFilter, sourceFilter, pageSize]);

    const { pageItems, safePage, totalPages, totalItems, startIdx, endIdx } = useMemo(
        () => paginateSubscribers(filtered, page, pageSize),
        [filtered, page, pageSize]
    );

    const visiblePageNumbers = useMemo(() => {
        const maxButtons = 5;
        let start = Math.max(1, safePage - Math.floor(maxButtons / 2));
        const end = Math.min(totalPages, start + maxButtons - 1);
        start = Math.max(1, end - maxButtons + 1);
        const nums: number[] = [];
        for (let p = start; p <= end; p++) nums.push(p);
        return nums;
    }, [safePage, totalPages]);

    const handleExportCsv = () => {
        const csv = buildSubscribersCsv(filtered);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `venezuela-juega-newsletter-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setFeedback(`Exportados ${filtered.length} suscriptores en formato CSV.`);
    };

    const handleAddSubmit = async (e: Event) => {
        e.preventDefault();
        if (!canManage || adding) return;
        setAdding(true);
        setError(null);
        setFeedback(null);
        try {
            await adminAddNewsletterSubscriber({
                email: newEmail.trim().toLowerCase(),
                tags: parseTagsInput(newTags),
                notes: newNotes.trim(),
            });
            setFeedback(`Suscriptor "${newEmail.trim().toLowerCase()}" añadido al backlog.`);
            setNewEmail('');
            setNewNotes('');
            setShowAddForm(false);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setAdding(false);
        }
    };

    const startEdit = (row: NewsletterSubscriberRow) => {
        setEditingId(row.id);
        setEditStatus(row.status);
        setEditTags(row.tags.join(', '));
        setEditNotes(row.notes);
        setFeedback(null);
        setError(null);
    };

    const handleSaveEdit = async (row: NewsletterSubscriberRow) => {
        if (!canManage || savingEdit) return;
        setSavingEdit(true);
        setError(null);
        setFeedback(null);
        try {
            await adminUpdateNewsletterSubscriber(row.idBigInt, {
                status: editStatus,
                tags: parseTagsInput(editTags),
                notes: editNotes.trim(),
            });
            setEditingId(null);
            setFeedback(`Suscriptor "${row.email}" actualizado.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setSavingEdit(false);
        }
    };

    const handleDelete = async (row: NewsletterSubscriberRow) => {
        if (!canManage) return;
        if (!window.confirm(`¿Eliminar permanentemente a "${row.email}" del backlog del newsletter?`)) {
            return;
        }
        setError(null);
        setFeedback(null);
        try {
            await adminDeleteNewsletterSubscriber(row.idBigInt);
            if (editingId === row.id) setEditingId(null);
            setFeedback(`Suscriptor "${row.email}" eliminado.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    return (
        <PermissionGate
            anyOf={[
                PERMISSIONS.NEWSLETTER_VIEW_SUBSCRIBERS,
                PERMISSIONS.NEWSLETTER_MANAGE_SUBSCRIBERS,
            ]}
            fallback={
                <div className="rounded-2xl border border-surface-700 bg-base-200 p-8 text-center text-sm text-base-content/70">
                    Requiere permiso{' '}
                    <code className="font-mono text-accent-teal">newsletter_view_subscribers</code> o{' '}
                    <code className="font-mono text-accent-teal">newsletter_manage_subscribers</code>.
                </div>
            }
        >
            <div className="space-y-6">
                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-black text-white flex items-center gap-3">
                            <FontAwesomeIcon icon={faEnvelope} className="text-accent-teal" />
                            Newsletter y Backlog de Suscriptores
                        </h1>
                        <p className="text-sm text-base-content/70 mt-1">
                            Correos captados desde el footer en SpacetimeDB (tabla privada), listos para segmentar y conectar con una API de envío en el futuro.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            disabled={filtered.length === 0}
                            onClick={handleExportCsv}
                            className="btn btn-outline border-surface-700 btn-sm rounded-xl font-bold gap-2"
                        >
                            <FontAwesomeIcon icon={faDownload} />
                            Exportar CSV ({filtered.length})
                        </button>
                        {canManage && (
                            <button
                                type="button"
                                onClick={() => setShowAddForm((prev) => !prev)}
                                className="btn btn-primary btn-sm rounded-xl font-bold gap-2"
                            >
                                <FontAwesomeIcon icon={faPlus} />
                                Añadir correo
                            </button>
                        )}
                    </div>
                </header>

                {feedback && <div className="alert alert-success text-xs rounded-xl">{feedback}</div>}
                {error && <div className="alert alert-error text-xs rounded-xl">{error}</div>}

                {/* KPIs */}
                <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-2xl border border-surface-700 bg-base-200 p-4 space-y-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-base-content/60">
                            Total registrados
                        </div>
                        <div className="text-2xl font-black text-white tabular-nums">{stats.total}</div>
                        <div className="text-[11px] text-accent-teal">Backlog completo</div>
                    </div>
                    <div className="rounded-2xl border border-surface-700 bg-base-200 p-4 space-y-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-base-content/60">
                            Activos para envío
                        </div>
                        <div className="text-2xl font-black text-white tabular-nums">{stats.active}</div>
                        <div className="text-[11px] text-success">Listos para campaña</div>
                    </div>
                    <div className="rounded-2xl border border-surface-700 bg-base-200 p-4 space-y-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-base-content/60">
                            Últimos 30 días
                        </div>
                        <div className="text-2xl font-black text-white tabular-nums">{stats.recent30d}</div>
                        <div className="text-[11px] text-base-content/60">Nuevas suscripciones</div>
                    </div>
                    <div className="rounded-2xl border border-surface-700 bg-base-200 p-4 space-y-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-base-content/60">
                            Bajas / Rebotados
                        </div>
                        <div className="text-2xl font-black text-white tabular-nums">{stats.inactive}</div>
                        <div className="text-[11px] text-warning">Excluidos de envío</div>
                    </div>
                </section>

                {/* Alta manual */}
                {showAddForm && canManage && (
                    <form
                        onSubmit={handleAddSubmit}
                        className="rounded-2xl border border-accent-teal/40 bg-base-200 p-5 space-y-3"
                    >
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-black uppercase tracking-wider text-white">
                                Añadir suscriptor manualmente
                            </h2>
                            <button
                                type="button"
                                onClick={() => setShowAddForm(false)}
                                className="btn btn-ghost btn-xs"
                                aria-label="Cerrar formulario"
                            >
                                <FontAwesomeIcon icon={faXmark} />
                            </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                            <label className="md:col-span-4 space-y-1">
                                <span className="text-[11px] font-bold text-base-content/70">Correo *</span>
                                <input
                                    type="email"
                                    required
                                    value={newEmail}
                                    onInput={(e) => setNewEmail((e.currentTarget as HTMLInputElement).value)}
                                    placeholder="persona@estudio.com"
                                    className="input input-bordered input-sm w-full bg-base-300/60"
                                />
                            </label>
                            <label className="md:col-span-3 space-y-1">
                                <span className="text-[11px] font-bold text-base-content/70">
                                    Etiquetas (separadas por coma)
                                </span>
                                <input
                                    type="text"
                                    value={newTags}
                                    onInput={(e) => setNewTags((e.currentTarget as HTMLInputElement).value)}
                                    placeholder="launches, prensa"
                                    className="input input-bordered input-sm w-full bg-base-300/60 font-mono"
                                />
                            </label>
                            <label className="md:col-span-3 space-y-1">
                                <span className="text-[11px] font-bold text-base-content/70">Nota interna</span>
                                <input
                                    type="text"
                                    value={newNotes}
                                    onInput={(e) => setNewNotes((e.currentTarget as HTMLInputElement).value)}
                                    placeholder="Opcional…"
                                    className="input input-bordered input-sm w-full bg-base-300/60"
                                />
                            </label>
                            <div className="md:col-span-2">
                                <button
                                    type="submit"
                                    disabled={adding}
                                    className="btn btn-primary btn-sm w-full rounded-xl font-bold"
                                >
                                    {adding ? 'Guardando…' : 'Guardar'}
                                </button>
                            </div>
                        </div>
                    </form>
                )}

                {/* Filtros y tabla paginada */}
                <section className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                            {(
                                [
                                    ['all', 'Todos'],
                                    ['active', 'Activos'],
                                    ['unsubscribed', 'Dados de baja'],
                                    ['bounced', 'Rebotados'],
                                ] as const
                            ).map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => setStatusFilter(key)}
                                    className={`btn btn-xs rounded-lg ${
                                        statusFilter === key
                                            ? 'btn-primary font-bold'
                                            : 'btn-ghost text-base-content/70'
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                type="search"
                                value={search}
                                onInput={(e) => setSearch((e.currentTarget as HTMLInputElement).value)}
                                placeholder="Buscar por correo, origen, tag o nota…"
                                className="input input-bordered input-sm bg-base-300/60 w-56 sm:w-64"
                            />

                            {sources.length > 1 && (
                                <select
                                    aria-label="Filtrar por origen"
                                    value={sourceFilter}
                                    onChange={(e) =>
                                        setSourceFilter((e.currentTarget as HTMLSelectElement).value)
                                    }
                                    className="select select-bordered select-sm bg-base-300/60"
                                >
                                    <option value="all">Todos los orígenes</option>
                                    {sources.map((src) => (
                                        <option key={src} value={src}>
                                            {src}
                                        </option>
                                    ))}
                                </select>
                            )}

                            <select
                                aria-label="Filas por página"
                                value={pageSize}
                                onChange={(e) =>
                                    setPageSize(Number((e.currentTarget as HTMLSelectElement).value))
                                }
                                className="select select-bordered select-sm bg-base-300/60"
                            >
                                {PAGE_SIZE_OPTIONS.map((size) => (
                                    <option key={size} value={size}>
                                        {size} / pág.
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="table table-xs">
                            <thead>
                                <tr>
                                    <th>Correo</th>
                                    <th>Estado</th>
                                    <th>Origen</th>
                                    <th>Etiquetas</th>
                                    <th>Registrado</th>
                                    <th>Notas</th>
                                    {canManage && <th className="text-right">Acciones</th>}
                                </tr>
                            </thead>
                            <tbody>
                                {pageItems.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={canManage ? 7 : 6}
                                            className="text-center text-xs text-base-content/50 py-10"
                                        >
                                            No se encontraron suscriptores con los filtros actuales.
                                        </td>
                                    </tr>
                                ) : (
                                    pageItems.map((row) => {
                                        const isEditing = editingId === row.id;
                                        const stMeta = STATUS_META[row.status];
                                        return (
                                            <tr key={row.id}>
                                                <td className="font-mono text-white font-semibold">
                                                    {row.email}
                                                </td>
                                                <td>
                                                    {isEditing ? (
                                                        <select
                                                            aria-label={`Estado de ${row.email}`}
                                                            value={editStatus}
                                                            onChange={(e) =>
                                                                setEditStatus(
                                                                    (e.currentTarget as HTMLSelectElement)
                                                                        .value as NewsletterSubscriberStatus
                                                                )
                                                            }
                                                            className="select select-bordered select-xs bg-base-300/80"
                                                        >
                                                            <option value="active">Activo</option>
                                                            <option value="unsubscribed">Baja</option>
                                                            <option value="bounced">Rebotado</option>
                                                        </select>
                                                    ) : (
                                                        <span className={`badge badge-xs font-bold ${stMeta.badgeClass}`}>
                                                            {stMeta.label}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="font-mono text-[11px] text-base-content/70">
                                                    {row.source}
                                                    {row.locale ? ` · ${row.locale}` : ''}
                                                </td>
                                                <td>
                                                    {isEditing ? (
                                                        <input
                                                            type="text"
                                                            aria-label={`Etiquetas de ${row.email}`}
                                                            value={editTags}
                                                            onInput={(e) =>
                                                                setEditTags((e.currentTarget as HTMLInputElement).value)
                                                            }
                                                            className="input input-bordered input-xs bg-base-300/80 font-mono w-32"
                                                        />
                                                    ) : (
                                                        <div className="flex flex-wrap gap-1">
                                                            {row.tags.map((tag) => (
                                                                <span
                                                                    key={tag}
                                                                    className="badge badge-xs badge-ghost font-mono"
                                                                >
                                                                    {tag}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="whitespace-nowrap text-base-content/65">
                                                    {formatDate(row.createdAtMs)}
                                                </td>
                                                <td className="max-w-[200px]">
                                                    {isEditing ? (
                                                        <input
                                                            type="text"
                                                            aria-label={`Notas de ${row.email}`}
                                                            value={editNotes}
                                                            onInput={(e) =>
                                                                setEditNotes((e.currentTarget as HTMLInputElement).value)
                                                            }
                                                            className="input input-bordered input-xs bg-base-300/80 w-40"
                                                        />
                                                    ) : (
                                                        <span className="text-[11px] text-base-content/70 truncate block">
                                                            {row.notes || '—'}
                                                        </span>
                                                    )}
                                                </td>
                                                {canManage && (
                                                    <td className="text-right whitespace-nowrap">
                                                        {isEditing ? (
                                                            <div className="inline-flex items-center gap-1">
                                                                <button
                                                                    type="button"
                                                                    disabled={savingEdit}
                                                                    onClick={() => handleSaveEdit(row)}
                                                                    className="btn btn-primary btn-xs gap-1"
                                                                >
                                                                    <FontAwesomeIcon icon={faFloppyDisk} />
                                                                    Guardar
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setEditingId(null)}
                                                                    className="btn btn-ghost btn-xs"
                                                                >
                                                                    Cancelar
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <div className="inline-flex items-center gap-1">
                                                                <button
                                                                    type="button"
                                                                    aria-label={`Editar ${row.email}`}
                                                                    onClick={() => startEdit(row)}
                                                                    className="btn btn-ghost btn-xs"
                                                                >
                                                                    <FontAwesomeIcon icon={faPen} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    aria-label={`Eliminar ${row.email}`}
                                                                    onClick={() => handleDelete(row)}
                                                                    className="btn btn-ghost btn-xs text-error"
                                                                >
                                                                    <FontAwesomeIcon icon={faTrash} />
                                                                </button>
                                                            </div>
                                                        )}
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Barra de paginación */}
                    <div
                        data-testid="newsletter-pagination"
                        className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-surface-700 text-xs text-base-content/70"
                    >
                        <span>
                            Mostrando {startIdx}–{endIdx} de {totalItems} suscriptores · Página {safePage} de{' '}
                            {totalPages}
                        </span>

                        <div className="join">
                            <button
                                type="button"
                                aria-label="Primera página"
                                disabled={safePage <= 1}
                                onClick={() => setPage(1)}
                                className="join-item btn btn-xs btn-ghost bg-base-300/60"
                            >
                                «
                            </button>
                            <button
                                type="button"
                                aria-label="Página anterior"
                                disabled={safePage <= 1}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                className="join-item btn btn-xs btn-ghost bg-base-300/60"
                            >
                                ‹
                            </button>
                            {visiblePageNumbers.map((num) => (
                                <button
                                    key={num}
                                    type="button"
                                    aria-current={num === safePage ? 'page' : undefined}
                                    onClick={() => setPage(num)}
                                    className={`join-item btn btn-xs ${
                                        num === safePage
                                            ? 'btn-primary font-bold'
                                            : 'btn-ghost bg-base-300/60'
                                    }`}
                                >
                                    {num}
                                </button>
                            ))}
                            <button
                                type="button"
                                aria-label="Página siguiente"
                                disabled={safePage >= totalPages}
                                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                className="join-item btn btn-xs btn-ghost bg-base-300/60"
                            >
                                ›
                            </button>
                            <button
                                type="button"
                                aria-label="Última página"
                                disabled={safePage >= totalPages}
                                onClick={() => setPage(totalPages)}
                                className="join-item btn btn-xs btn-ghost bg-base-300/60"
                            >
                                »
                            </button>
                        </div>
                    </div>
                </section>
            </div>
        </PermissionGate>
    );
};

export default NewsletterSubscribersPage;
