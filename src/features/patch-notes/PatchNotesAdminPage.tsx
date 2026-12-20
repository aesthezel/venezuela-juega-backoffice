import { useMemo, useState } from 'preact/hooks';
import { RoutableProps } from 'preact-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faBullhorn,
    faPlus,
    faThumbtack,
    faTrash,
    faEye,
    faPen,
    faFloppyDisk,
    faPaperPlane,
    faBoxArchive,
} from '@fortawesome/free-solid-svg-icons';
import {
    useBackoffice,
    type PatchNoteCategory,
    type PatchNoteRow,
    type PatchNoteStatus,
} from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { PermissionGate } from '@/common/components/layout/PermissionGate';
import { useFeedbackToast } from '@/common/components/ui/Toast';

const CATEGORY_META: Record<PatchNoteCategory, { label: string; badgeClass: string }> = {
    major: { label: 'Actualización Mayor', badgeClass: 'badge-warning text-black' },
    feature: { label: 'Nueva Función', badgeClass: 'badge-info text-black' },
    improvement: { label: 'Mejora', badgeClass: 'badge-success text-black' },
    fix: { label: 'Corrección', badgeClass: 'badge-error text-white' },
    announcement: { label: 'Anuncio', badgeClass: 'badge-primary text-black' },
};

const STATUS_META: Record<PatchNoteStatus, { label: string; badgeClass: string }> = {
    published: { label: 'Publicado', badgeClass: 'badge-success' },
    draft: { label: 'Borrador', badgeClass: 'badge-warning' },
    archived: { label: 'Archivado', badgeClass: 'badge-ghost' },
};

function slugifyPatch(version: string, title: string): string {
    return `${version} ${title}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 120);
}

function formatDate(ms: number): string {
    if (!ms) return 'Sin publicar';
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

/**
 * Vista previa ligera de Markdown para el editor del Backoffice.
 */
function SimpleMarkdownPreview({ content }: { content: string }) {
    const lines = content.split(/\r?\n/);
    const elements: preact.JSX.Element[] = [];
    let listItems: string[] = [];
    let inCode = false;
    let codeLines: string[] = [];

    const flushList = (keyBase: number) => {
        if (listItems.length === 0) return;
        elements.push(
            <ul key={`ul-${keyBase}`} className="list-disc pl-5 space-y-1 text-sm text-base-content/85">
                {listItems.map((item, idx) => (
                    <li key={idx}>{item}</li>
                ))}
            </ul>
        );
        listItems = [];
    };

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();

        if (trimmed.startsWith('```')) {
            flushList(i);
            if (!inCode) {
                inCode = true;
                codeLines = [];
            } else {
                elements.push(
                    <pre
                        key={`code-${i}`}
                        className="rounded-xl bg-base-300 border border-surface-700 p-3 text-xs font-mono overflow-x-auto text-accent-teal"
                    >
                        {codeLines.join('\n')}
                    </pre>
                );
                inCode = false;
                codeLines = [];
            }
            continue;
        }

        if (inCode) {
            codeLines.push(line);
            continue;
        }

        if (!trimmed) {
            flushList(i);
            continue;
        }

        if (/^[-*]\s+/.test(trimmed)) {
            listItems.push(trimmed.replace(/^[-*]\s+/, ''));
            continue;
        }

        flushList(i);

        if (trimmed.startsWith('### ')) {
            elements.push(
                <h3 key={`h3-${i}`} className="text-base font-bold text-white pt-2">
                    {trimmed.slice(4)}
                </h3>
            );
        } else if (trimmed.startsWith('## ')) {
            elements.push(
                <h2
                    key={`h2-${i}`}
                    className="text-lg font-black text-white pt-3 pb-1 border-b border-surface-700"
                >
                    {trimmed.slice(3)}
                </h2>
            );
        } else if (trimmed.startsWith('# ')) {
            elements.push(
                <h1 key={`h1-${i}`} className="text-xl font-black text-white pt-2">
                    {trimmed.slice(2)}
                </h1>
            );
        } else if (trimmed.startsWith('> ')) {
            elements.push(
                <blockquote
                    key={`q-${i}`}
                    className="border-l-4 border-accent-teal/60 bg-base-300/50 rounded-r-xl px-4 py-2 text-xs italic text-base-content/80"
                >
                    {trimmed.slice(2)}
                </blockquote>
            );
        } else if (trimmed.startsWith(':::')) {
            // Skip directive markers in simple preview
            continue;
        } else {
            elements.push(
                <p key={`p-${i}`} className="text-sm text-base-content/85 leading-relaxed">
                    {trimmed}
                </p>
            );
        }
    }

    flushList(lines.length);

    if (elements.length === 0) {
        return <p className="text-xs text-base-content/50 italic">Escribe Markdown para ver la vista previa…</p>;
    }

    return <div className="space-y-2.5">{elements}</div>;
}

const DEFAULT_MD_TEMPLATE = `## Novedades principales

- Describe aquí el cambio más importante de esta actualización.
- Añade detalles claros para la comunidad.

## Mejoras y correcciones

- Corrección de errores menores y ajustes de rendimiento.
`;

const PatchNotesAdminPage = (_props: RoutableProps) => {
    const {
        data,
        can,
        createPatchNote,
        updatePatchNote,
        setPatchNoteStatus,
        deletePatchNote,
    } = useBackoffice();

    const canWrite = can(PERMISSIONS.PATCH_NOTES_WRITE_ENTRY);
    const canDelete = can(PERMISSIONS.PATCH_NOTES_DELETE_ENTRY);

    const [statusFilter, setStatusFilter] = useState<'all' | PatchNoteStatus>('all');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [isCreating, setIsCreating] = useState(false);

    // Editor fields
    const [version, setVersion] = useState('v0.8.0');
    const [slug, setSlug] = useState('');
    const [slugTouched, setSlugTouched] = useState(false);
    const [title, setTitle] = useState('');
    const [summary, setSummary] = useState('');
    const [category, setCategory] = useState<PatchNoteCategory>('feature');
    const [coverImage, setCoverImage] = useState('');
    const [contentMd, setContentMd] = useState(DEFAULT_MD_TEMPLATE);
    const [status, setStatus] = useState<PatchNoteStatus>('draft');
    const [isPinned, setIsPinned] = useState(false);

    const [editorTab, setEditorTab] = useState<'write' | 'preview'>('write');
    const [saving, setSaving] = useState(false);
    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Notas de Parches',
        errorTitle: 'Error en Parches',
    });

    const filteredPatches = useMemo(() => {
        if (statusFilter === 'all') return data.patchNotes;
        return data.patchNotes.filter((p) => p.status === statusFilter);
    }, [data.patchNotes, statusFilter]);

    const selectedPatch = useMemo(
        () => data.patchNotes.find((p) => p.id === selectedId) ?? null,
        [data.patchNotes, selectedId]
    );

    const openPatchInEditor = (patch: PatchNoteRow) => {
        setIsCreating(false);
        setSelectedId(patch.id);
        setVersion(patch.version);
        setSlug(patch.slug);
        setSlugTouched(true);
        setTitle(patch.title);
        setSummary(patch.summary);
        setCategory(patch.category);
        setCoverImage(patch.coverImage);
        setContentMd(patch.contentMd);
        setStatus(patch.status);
        setIsPinned(patch.isPinned);
        setEditorTab('write');
        setFeedback(null);
        setError(null);
    };

    const startNewPatch = () => {
        setIsCreating(true);
        setSelectedId(null);
        setVersion('');
        setSlug('');
        setSlugTouched(false);
        setTitle('');
        setSummary('');
        setCategory('feature');
        setCoverImage('');
        setContentMd(DEFAULT_MD_TEMPLATE);
        setStatus('draft');
        setIsPinned(false);
        setEditorTab('write');
        setFeedback(null);
        setError(null);
    };

    const handleVersionChange = (next: string) => {
        setVersion(next);
        if (!slugTouched) {
            setSlug(slugifyPatch(next, title));
        }
    };

    const handleTitleChange = (next: string) => {
        setTitle(next);
        if (!slugTouched) {
            setSlug(slugifyPatch(version, next));
        }
    };

    const insertSnippet = (snippet: string) => {
        setContentMd((prev) => (prev.endsWith('\n') || !prev ? `${prev}${snippet}` : `${prev}\n${snippet}`));
    };

    const handleSave = async (overrideStatus?: PatchNoteStatus) => {
        if (!canWrite) return;
        setSaving(true);
        setError(null);
        setFeedback(null);

        const targetStatus = overrideStatus ?? status;
        const resolvedSlug = slug.trim() || slugifyPatch(version, title);

        try {
            const payload = {
                slug: resolvedSlug,
                version: version.trim(),
                title: title.trim(),
                summary: summary.trim(),
                category,
                coverImage: coverImage.trim(),
                contentMd,
                status: targetStatus,
                isPinned,
            };

            if (isCreating || !selectedPatch) {
                await createPatchNote(payload);
                setFeedback(
                    targetStatus === 'published'
                        ? `Parche "${payload.version}" creado y publicado en vivo.`
                        : `Borrador "${payload.version}" creado correctamente.`
                );
                setIsCreating(false);
            } else {
                await updatePatchNote(selectedPatch.idBigInt, payload);
                setStatus(targetStatus);
                setFeedback(`Parche "${payload.version}" actualizado.`);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setSaving(false);
        }
    };

    const handleQuickStatus = async (patch: PatchNoteRow, nextStatus: PatchNoteStatus) => {
        if (!canWrite) return;
        setError(null);
        setFeedback(null);
        try {
            await setPatchNoteStatus(patch.idBigInt, nextStatus);
            if (selectedId === patch.id) setStatus(nextStatus);
            setFeedback(`Estado de "${patch.version}" cambiado a ${STATUS_META[nextStatus].label}.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    const handleDelete = async (patch: PatchNoteRow) => {
        if (!canDelete) return;
        if (!window.confirm(`¿Eliminar permanentemente la nota de parche "${patch.version} — ${patch.title}"?`)) {
            return;
        }
        setError(null);
        setFeedback(null);
        try {
            await deletePatchNote(patch.idBigInt);
            if (selectedId === patch.id) {
                setSelectedId(null);
                setIsCreating(false);
            }
            setFeedback(`Parche "${patch.version}" eliminado.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    const counts = useMemo(() => {
        let published = 0;
        let draft = 0;
        let archived = 0;
        for (const p of data.patchNotes) {
            if (p.status === 'published') published += 1;
            else if (p.status === 'draft') draft += 1;
            else archived += 1;
        }
        return { published, draft, archived };
    }, [data.patchNotes]);

    return (
        <PermissionGate
            anyOf={[
                PERMISSIONS.PATCH_NOTES_VIEW_ENTRIES,
                PERMISSIONS.PATCH_NOTES_WRITE_ENTRY,
                PERMISSIONS.PATCH_NOTES_DELETE_ENTRY,
            ]}
            fallback={
                <div className="rounded-2xl border border-surface-700 bg-base-200 p-8 text-center text-sm text-base-content/70">
                    Requiere permiso <code className="font-mono text-accent-teal">patch_notes_view_entries</code> o{' '}
                    <code className="font-mono text-accent-teal">patch_notes_write_entry</code>.
                </div>
            }
        >
            <div className="space-y-6">
                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-black text-white flex items-center gap-3">
                            <FontAwesomeIcon icon={faBullhorn} className="text-accent-teal" />
                            Notas de Parches y Actualizaciones
                        </h1>
                        <p className="text-sm text-base-content/70 mt-1">
                            Redacta notas de versión en Markdown para notificar novedades de la plataforma estilo Steam (independiente del Blog).
                        </p>
                    </div>
                    {canWrite && (
                        <button
                            type="button"
                            onClick={startNewPatch}
                            className="btn btn-primary btn-sm rounded-xl font-bold gap-2"
                        >
                            <FontAwesomeIcon icon={faPlus} />
                            Nueva nota de parche
                        </button>
                    )}
                </header>

                {feedback && <div className="alert alert-success text-xs rounded-xl">{feedback}</div>}
                {error && <div className="alert alert-error text-xs rounded-xl">{error}</div>}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Columna izquierda: Listado de parches */}
                    <section className="lg:col-span-4 rounded-2xl border border-surface-700 bg-base-200 p-4 space-y-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                            {(
                                [
                                    ['all', `Todos (${data.patchNotes.length})`],
                                    ['published', `Publicados (${counts.published})`],
                                    ['draft', `Borradores (${counts.draft})`],
                                    ['archived', `Archivados (${counts.archived})`],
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

                        {filteredPatches.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-surface-700 p-6 text-center text-xs text-base-content/60">
                                No hay notas de parches en esta vista.
                            </div>
                        ) : (
                            <div className="space-y-2 max-h-[68vh] overflow-y-auto pr-1">
                                {filteredPatches.map((patch) => {
                                    const active = !isCreating && selectedId === patch.id;
                                    const catMeta = CATEGORY_META[patch.category] ?? CATEGORY_META.feature;
                                    const stMeta = STATUS_META[patch.status] ?? STATUS_META.draft;
                                    return (
                                        <div
                                            key={patch.id}
                                            onClick={() => openPatchInEditor(patch)}
                                            className={`rounded-xl border p-3.5 cursor-pointer transition-all space-y-2 ${
                                                active
                                                    ? 'border-accent-teal/60 bg-accent-teal-dark/15'
                                                    : 'border-surface-700 bg-base-300/40 hover:bg-base-300/70'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <span className="font-mono text-xs font-black text-accent-teal">
                                                        {patch.version}
                                                    </span>
                                                    {patch.isPinned && (
                                                        <FontAwesomeIcon
                                                            icon={faThumbtack}
                                                            className="text-[10px] text-warning"
                                                            title="Fijado"
                                                        />
                                                    )}
                                                </div>
                                                <span className={`badge badge-xs font-bold ${stMeta.badgeClass}`}>
                                                    {stMeta.label}
                                                </span>
                                            </div>
                                            <div className="text-xs font-bold text-white line-clamp-2">
                                                {patch.title}
                                            </div>
                                            <div className="flex items-center justify-between gap-2 text-[10px] text-base-content/60">
                                                <span className={`badge badge-xs ${catMeta.badgeClass}`}>
                                                    {catMeta.label}
                                                </span>
                                                <span>{formatDate(patch.publishedAtMs || patch.updatedAtMs)}</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </section>

                    {/* Columna derecha: Editor / Detalle */}
                    <section className="lg:col-span-8 rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4">
                        {!isCreating && !selectedPatch ? (
                            <div className="py-16 text-center space-y-3">
                                <FontAwesomeIcon icon={faBullhorn} className="text-3xl text-base-content/30" />
                                <p className="text-sm text-base-content/70">
                                    Selecciona una nota de parche de la lista o crea una nueva para empezar.
                                </p>
                                {canWrite && (
                                    <button
                                        type="button"
                                        onClick={startNewPatch}
                                        className="btn btn-primary btn-sm rounded-xl font-bold gap-2"
                                    >
                                        <FontAwesomeIcon icon={faPlus} />
                                        Crear primera nota de parche
                                    </button>
                                )}
                            </div>
                        ) : (
                            <>
                                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-700 pb-3">
                                    <h2 className="text-sm font-black uppercase tracking-wider text-white">
                                        {isCreating ? 'Nueva Nota de Parche' : `Editando ${selectedPatch?.version}`}
                                    </h2>
                                    <div className="flex flex-wrap items-center gap-2">
                                        {!isCreating && selectedPatch && canWrite && selectedPatch.status !== 'published' && (
                                            <button
                                                type="button"
                                                onClick={() => handleQuickStatus(selectedPatch, 'published')}
                                                className="btn btn-xs btn-success text-black font-bold gap-1"
                                            >
                                                <FontAwesomeIcon icon={faPaperPlane} />
                                                Publicar
                                            </button>
                                        )}
                                        {!isCreating && selectedPatch && canWrite && selectedPatch.status === 'published' && (
                                            <button
                                                type="button"
                                                onClick={() => handleQuickStatus(selectedPatch, 'archived')}
                                                className="btn btn-xs btn-ghost border border-surface-700 gap-1"
                                            >
                                                <FontAwesomeIcon icon={faBoxArchive} />
                                                Archivar
                                            </button>
                                        )}
                                        {!isCreating && selectedPatch && canDelete && (
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(selectedPatch)}
                                                className="btn btn-xs btn-ghost text-error gap-1"
                                            >
                                                <FontAwesomeIcon icon={faTrash} />
                                                Eliminar
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                                    <label className="sm:col-span-3 space-y-1">
                                        <span className="text-[11px] font-bold text-base-content/70">Versión *</span>
                                        <input
                                            type="text"
                                            disabled={!canWrite}
                                            value={version}
                                            onInput={(e) => handleVersionChange((e.currentTarget as HTMLInputElement).value)}
                                            placeholder="v0.8.0"
                                            className="input input-bordered input-sm w-full bg-base-300/60 font-mono"
                                        />
                                    </label>
                                    <label className="sm:col-span-5 space-y-1">
                                        <span className="text-[11px] font-bold text-base-content/70">Slug único *</span>
                                        <input
                                            type="text"
                                            disabled={!canWrite}
                                            value={slug}
                                            onInput={(e) => {
                                                setSlugTouched(true);
                                                setSlug((e.currentTarget as HTMLInputElement).value);
                                            }}
                                            placeholder="v0-8-0-mantenimiento-modular"
                                            className="input input-bordered input-sm w-full bg-base-300/60 font-mono"
                                        />
                                    </label>
                                    <label className="sm:col-span-4 space-y-1">
                                        <span className="text-[11px] font-bold text-base-content/70">Tipo de parche</span>
                                        <select
                                            disabled={!canWrite}
                                            value={category}
                                            onChange={(e) =>
                                                setCategory((e.currentTarget as HTMLSelectElement).value as PatchNoteCategory)
                                            }
                                            className="select select-bordered select-sm w-full bg-base-300/60"
                                        >
                                            <option value="major">Actualización Mayor</option>
                                            <option value="feature">Nueva Función</option>
                                            <option value="improvement">Mejora</option>
                                            <option value="fix">Corrección</option>
                                            <option value="announcement">Anuncio</option>
                                        </select>
                                    </label>
                                </div>

                                <label className="block space-y-1">
                                    <span className="text-[11px] font-bold text-base-content/70">Título *</span>
                                    <input
                                        type="text"
                                        disabled={!canWrite}
                                        value={title}
                                        onInput={(e) => handleTitleChange((e.currentTarget as HTMLInputElement).value)}
                                        placeholder="Ej: Mantenimiento modular por sección y mejoras en Streams"
                                        className="input input-bordered input-sm w-full bg-base-300/60"
                                    />
                                </label>

                                <label className="block space-y-1">
                                    <span className="text-[11px] font-bold text-base-content/70">
                                        Resumen corto (aparece en el toast del megáfono y tarjetas)
                                    </span>
                                    <input
                                        type="text"
                                        disabled={!canWrite}
                                        value={summary}
                                        onInput={(e) => setSummary((e.currentTarget as HTMLInputElement).value)}
                                        placeholder="Resumen en una o dos frases de lo más relevante…"
                                        className="input input-bordered input-sm w-full bg-base-300/60"
                                    />
                                </label>

                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                                    <label className="sm:col-span-6 space-y-1">
                                        <span className="text-[11px] font-bold text-base-content/70">
                                            Imagen de portada (URL opcional)
                                        </span>
                                        <input
                                            type="text"
                                            disabled={!canWrite}
                                            value={coverImage}
                                            onInput={(e) => setCoverImage((e.currentTarget as HTMLInputElement).value)}
                                            placeholder="https://... o /images/..."
                                            className="input input-bordered input-sm w-full bg-base-300/60"
                                        />
                                    </label>
                                    <label className="sm:col-span-3 space-y-1">
                                        <span className="text-[11px] font-bold text-base-content/70">Estado</span>
                                        <select
                                            disabled={!canWrite}
                                            value={status}
                                            onChange={(e) =>
                                                setStatus((e.currentTarget as HTMLSelectElement).value as PatchNoteStatus)
                                            }
                                            className="select select-bordered select-sm w-full bg-base-300/60"
                                        >
                                            <option value="draft">Borrador</option>
                                            <option value="published">Publicado</option>
                                            <option value="archived">Archivado</option>
                                        </select>
                                    </label>
                                    <label className="sm:col-span-3 flex items-center gap-2 h-8 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            disabled={!canWrite}
                                            checked={isPinned}
                                            onChange={(e) => setIsPinned((e.currentTarget as HTMLInputElement).checked)}
                                            className="checkbox checkbox-sm checkbox-warning"
                                        />
                                        <span className="text-xs font-semibold text-base-content/80">Fijar arriba</span>
                                    </label>
                                </div>

                                {/* Editor Markdown */}
                                <div className="space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="join">
                                            <button
                                                type="button"
                                                onClick={() => setEditorTab('write')}
                                                className={`join-item btn btn-xs gap-1 ${
                                                    editorTab === 'write' ? 'btn-primary' : 'btn-ghost bg-base-300/60'
                                                }`}
                                            >
                                                <FontAwesomeIcon icon={faPen} />
                                                Markdown
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditorTab('preview')}
                                                className={`join-item btn btn-xs gap-1 ${
                                                    editorTab === 'preview' ? 'btn-primary' : 'btn-ghost bg-base-300/60'
                                                }`}
                                            >
                                                <FontAwesomeIcon icon={faEye} />
                                                Vista previa
                                            </button>
                                        </div>

                                        {canWrite && editorTab === 'write' && (
                                            <div className="flex flex-wrap items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => insertSnippet('## Nueva sección\n')}
                                                    className="btn btn-ghost btn-xs font-mono"
                                                >
                                                    H2
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => insertSnippet('### Subtítulo\n')}
                                                    className="btn btn-ghost btn-xs font-mono"
                                                >
                                                    H3
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => insertSnippet('- Elemento de lista\n')}
                                                    className="btn btn-ghost btn-xs font-mono"
                                                >
                                                    Lista
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        insertSnippet(':::info {title: "Nota"}\nDetalle importante.\n:::\n')
                                                    }
                                                    className="btn btn-ghost btn-xs font-mono"
                                                >
                                                    Callout
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {editorTab === 'write' ? (
                                        <textarea
                                            rows={14}
                                            disabled={!canWrite}
                                            value={contentMd}
                                            onInput={(e) => setContentMd((e.currentTarget as HTMLTextAreaElement).value)}
                                            placeholder="Escribe el contenido del parche en Markdown…"
                                            className="textarea textarea-bordered w-full bg-base-300/60 font-mono text-xs leading-relaxed"
                                        />
                                    ) : (
                                        <div className="rounded-xl border border-surface-700 bg-base-300/40 p-5 min-h-[260px]">
                                            <SimpleMarkdownPreview content={contentMd} />
                                        </div>
                                    )}
                                </div>

                                {canWrite && (
                                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-surface-700">
                                        <button
                                            type="button"
                                            disabled={saving}
                                            onClick={() => handleSave()}
                                            className="btn btn-sm btn-outline border-surface-700 rounded-xl font-bold gap-2"
                                        >
                                            <FontAwesomeIcon icon={faFloppyDisk} />
                                            {saving ? 'Guardando…' : 'Guardar cambios'}
                                        </button>
                                        {status !== 'published' && (
                                            <button
                                                type="button"
                                                disabled={saving}
                                                onClick={() => handleSave('published')}
                                                className="btn btn-sm btn-primary rounded-xl font-bold gap-2"
                                            >
                                                <FontAwesomeIcon icon={faPaperPlane} />
                                                Guardar y publicar
                                            </button>
                                        )}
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

export default PatchNotesAdminPage;
