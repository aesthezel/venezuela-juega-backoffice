import { useEffect, useMemo, useState } from 'preact/hooks';
import { RoutableProps } from 'preact-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faArrowDown,
    faArrowRight,
    faArrowUp,
    faFloppyDisk,
    faPlus,
    faShareNodes,
    faSliders,
    faTrash,
} from '@fortawesome/free-solid-svg-icons';
import {
    useBackoffice,
    type CommunityBannerLayoutMode,
    type CommunityBannerRow,
} from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { PermissionGate } from '@/common/components/layout/PermissionGate';
import { useFeedbackToast } from '@/common/components/ui/Toast';
import {
    COMMUNITY_ICON_OPTIONS,
    COMMUNITY_NETWORK_PRESETS,
    QUICK_ACCENT_SWATCHES,
    getCommunityIconDefinition,
    getContrastTextColor,
    type CommunityNetworkPreset,
} from './communityIcons';

function slugifyBanner(text: string): string {
    return text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);
}

function parseGlobalSettings(rawJson: string | undefined): {
    enabled: boolean;
    autoRotateMs: number;
    layoutMode: CommunityBannerLayoutMode;
} {
    if (!rawJson) {
        return { enabled: true, autoRotateMs: 6500, layoutMode: 'carousel' };
    }
    try {
        const parsed = JSON.parse(rawJson) as Record<string, unknown>;
        return {
            enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
            autoRotateMs:
                typeof parsed.autoRotateMs === 'number' && parsed.autoRotateMs >= 2500
                    ? parsed.autoRotateMs
                    : 6500,
            layoutMode: parsed.layoutMode === 'grid' ? 'grid' : 'carousel',
        };
    } catch {
        return { enabled: true, autoRotateMs: 6500, layoutMode: 'carousel' };
    }
}

const CommunityBannersPage = (_props: RoutableProps) => {
    const {
        data,
        createCommunityBanner,
        updateCommunityBanner,
        setCommunityBannerEnabled,
        reorderCommunityBanners,
        deleteCommunityBanner,
        updateCommunityBannersSettings,
    } = useBackoffice();

    const savedSettings = useMemo(() => {
        const row = data.siteConfigs.find((c) => c.key === 'home_promo_banners');
        return parseGlobalSettings(row?.valueJson);
    }, [data.siteConfigs]);

    const [sectionEnabled, setSectionEnabled] = useState(savedSettings.enabled);
    const [autoRotateMs, setAutoRotateMs] = useState(savedSettings.autoRotateMs);
    const [layoutMode, setLayoutMode] = useState<CommunityBannerLayoutMode>(savedSettings.layoutMode);
    const [savingSettings, setSavingSettings] = useState(false);

    useEffect(() => {
        setSectionEnabled(savedSettings.enabled);
        setAutoRotateMs(savedSettings.autoRotateMs);
        setLayoutMode(savedSettings.layoutMode);
    }, [savedSettings]);

    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [isCreating, setIsCreating] = useState(false);

    // Editor fields
    const [slug, setSlug] = useState('');
    const [slugTouched, setSlugTouched] = useState(false);
    const [eyebrow, setEyebrow] = useState('');
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [secondaryText, setSecondaryText] = useState('');
    const [ctaLabel, setCtaLabel] = useState('');
    const [ctaUrl, setCtaUrl] = useState('');
    const [isExternal, setIsExternal] = useState(true);
    const [isExternalTouched, setIsExternalTouched] = useState(false);
    const [iconKey, setIconKey] = useState('discord');
    const [accentColor, setAccentColor] = useState('#5865F2');
    const [accentSecondary, setAccentSecondary] = useState('#22D3EE');
    const [backgroundImage, setBackgroundImage] = useState('');
    const [sortOrder, setSortOrder] = useState(1);
    const [isEnabled, setIsEnabled] = useState(true);

    const [saving, setSaving] = useState(false);
    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Comunidad actualizada',
        errorTitle: 'Error en Comunidad',
    });

    const selectedBanner = useMemo(
        () => data.communityBanners.find((b) => b.id === selectedId) ?? null,
        [data.communityBanners, selectedId]
    );

    const nextSortOrder = useMemo(() => {
        if (data.communityBanners.length === 0) return 1;
        return Math.max(...data.communityBanners.map((b) => b.sortOrder)) + 1;
    }, [data.communityBanners]);

    const activeCount = useMemo(
        () => data.communityBanners.filter((b) => b.isEnabled).length,
        [data.communityBanners]
    );

    const openBannerInEditor = (banner: CommunityBannerRow) => {
        setIsCreating(false);
        setSelectedId(banner.id);
        setSlug(banner.slug);
        setSlugTouched(true);
        setEyebrow(banner.eyebrow);
        setTitle(banner.title);
        setDescription(banner.description);
        setSecondaryText(banner.secondaryText);
        setCtaLabel(banner.ctaLabel);
        setCtaUrl(banner.ctaUrl);
        setIsExternal(banner.isExternal);
        setIsExternalTouched(true);
        setIconKey(banner.iconKey || 'globe');
        setAccentColor(banner.accentColor || '#FFD02B');
        setAccentSecondary(banner.accentSecondary || '');
        setBackgroundImage(banner.backgroundImage || '');
        setSortOrder(banner.sortOrder);
        setIsEnabled(banner.isEnabled);
        setFeedback(null);
        setError(null);
    };

    const startNewBanner = (preset?: CommunityNetworkPreset) => {
        setIsCreating(true);
        setSelectedId(null);
        setFeedback(null);
        setError(null);

        if (preset) {
            const existingSlugs = new Set(data.communityBanners.map((b) => b.slug));
            let candidateSlug = preset.slug;
            let suffix = 2;
            while (existingSlugs.has(candidateSlug)) {
                candidateSlug = `${preset.slug}-${suffix}`;
                suffix += 1;
            }
            setSlug(candidateSlug);
            setSlugTouched(false);
            setEyebrow(preset.eyebrow);
            setTitle(preset.title);
            setDescription(preset.description);
            setSecondaryText(preset.secondaryText);
            setCtaLabel(preset.ctaLabel);
            setCtaUrl(preset.ctaUrl);
            setIsExternal(preset.isExternal);
            setIsExternalTouched(false);
            setIconKey(preset.iconKey);
            setAccentColor(preset.accentColor);
            setAccentSecondary(preset.accentSecondary);
            setBackgroundImage('');
            setSortOrder(nextSortOrder);
            setIsEnabled(true);
            return;
        }

        setSlug('');
        setSlugTouched(false);
        setEyebrow('COMUNIDAD · RED');
        setTitle('');
        setDescription('');
        setSecondaryText('');
        setCtaLabel('Unirme ahora');
        setCtaUrl('https://');
        setIsExternal(true);
        setIsExternalTouched(false);
        setIconKey('globe');
        setAccentColor('#FFD02B');
        setAccentSecondary('#22D3EE');
        setBackgroundImage('');
        setSortOrder(nextSortOrder);
        setIsEnabled(true);
    };

    const handleTitleChange = (nextTitle: string) => {
        setTitle(nextTitle);
        if (!slugTouched) {
            setSlug(slugifyBanner(nextTitle));
        }
    };

    const handleUrlChange = (nextUrl: string) => {
        setCtaUrl(nextUrl);
        if (!isExternalTouched) {
            setIsExternal(/^https?:\/\//i.test(nextUrl.trim()));
        }
    };

    const handleSaveSettings = async (e: Event) => {
        e.preventDefault();
        setSavingSettings(true);
        setError(null);
        setFeedback(null);
        try {
            await updateCommunityBannersSettings({
                enabled: sectionEnabled,
                autoRotateMs: Math.max(2500, Math.min(60000, Math.round(Number(autoRotateMs) || 6500))),
                layoutMode,
            });
            setFeedback('Ajustes globales de la sección de Comunidad actualizados en vivo.');
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setSavingSettings(false);
        }
    };

    const handleSaveBanner = async (e: Event) => {
        e.preventDefault();
        setSaving(true);
        setError(null);
        setFeedback(null);

        const resolvedSlug = slug.trim() || slugifyBanner(title);
        const payload = {
            slug: resolvedSlug,
            eyebrow: eyebrow.trim(),
            title: title.trim(),
            description: description.trim(),
            secondaryText: secondaryText.trim(),
            ctaLabel: ctaLabel.trim(),
            ctaUrl: ctaUrl.trim(),
            isExternal,
            iconKey,
            accentColor: accentColor.trim().toUpperCase(),
            accentSecondary: accentSecondary.trim().toUpperCase(),
            backgroundImage: backgroundImage.trim(),
            sortOrder: Math.round(Number(sortOrder) || 1),
            isEnabled,
        };

        try {
            if (isCreating || !selectedBanner) {
                await createCommunityBanner(payload);
                setFeedback(`Banner "${payload.title}" creado y sincronizado en tiempo real.`);
                setIsCreating(false);
            } else {
                await updateCommunityBanner(selectedBanner.idBigInt, payload);
                setFeedback(`Banner "${payload.title}" actualizado en tiempo real.`);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setSaving(false);
        }
    };

    const handleToggleEnabled = async (banner: CommunityBannerRow, nextVal: boolean) => {
        setError(null);
        setFeedback(null);
        try {
            await setCommunityBannerEnabled(banner.idBigInt, nextVal);
            if (selectedId === banner.id) setIsEnabled(nextVal);
            setFeedback(`Banner "${banner.title}" ${nextVal ? 'activado' : 'ocultado'}.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    const handleMove = async (index: number, direction: -1 | 1) => {
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= data.communityBanners.length) return;
        const reordered = [...data.communityBanners];
        const [moved] = reordered.splice(index, 1);
        reordered.splice(targetIndex, 0, moved);

        setError(null);
        setFeedback(null);
        try {
            await reorderCommunityBanners(reordered.map((b) => b.idBigInt));
            setFeedback('Orden de los banners actualizado.');
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    const handleDelete = async (banner: CommunityBannerRow) => {
        if (!window.confirm(`¿Eliminar permanentemente el banner "${banner.title}"?`)) {
            return;
        }
        setError(null);
        setFeedback(null);
        try {
            await deleteCommunityBanner(banner.idBigInt);
            if (selectedId === banner.id) {
                setSelectedId(null);
                setIsCreating(false);
            }
            setFeedback(`Banner "${banner.title}" eliminado.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    const previewIcon = getCommunityIconDefinition(iconKey);
    const previewAccent = /^#[0-9a-fA-F]{6}$/.test(accentColor.trim())
        ? accentColor.trim()
        : '#FFD02B';
    const previewSecondary = /^#[0-9a-fA-F]{6}$/.test(accentSecondary.trim())
        ? accentSecondary.trim()
        : previewAccent;
    const previewCtaText = getContrastTextColor(previewAccent);

    return (
        <PermissionGate
            anyOf={[PERMISSIONS.COMMUNITY_MANAGE_BANNERS, PERMISSIONS.SYSTEM_MANAGE_CONFIG]}
            fallback={
                <div className="rounded-2xl border border-surface-700 bg-base-200 p-8 text-center text-sm text-base-content/70">
                    Requiere permiso{' '}
                    <code className="font-mono text-accent-teal">community_manage_banners</code> o{' '}
                    <code className="font-mono text-accent-teal">system_manage_config</code>.
                </div>
            }
        >
            <div className="space-y-6">
                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-black text-white flex items-center gap-3">
                            <FontAwesomeIcon icon={faShareNodes} className="text-accent-teal" />
                            Comunidad y Redes Sociales (HomePage)
                        </h1>
                        <p className="text-sm text-base-content/70 mt-1">
                            Edita Discord, Instagram o añade nuevas redes y banners de comunidad en SpacetimeDB con actualización en vivo.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => startNewBanner()}
                        className="btn btn-primary btn-sm rounded-xl font-bold gap-2"
                    >
                        <FontAwesomeIcon icon={faPlus} />
                        Añadir red / banner
                    </button>
                </header>

                {feedback && <div className="alert alert-success text-xs rounded-xl">{feedback}</div>}
                {error && <div className="alert alert-error text-xs rounded-xl">{error}</div>}

                {/* Ajustes globales de la sección */}
                <form
                    onSubmit={handleSaveSettings}
                    className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4"
                >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <FontAwesomeIcon icon={faSliders} className="text-accent-teal text-sm" />
                            <h2 className="text-sm font-black uppercase tracking-wider text-white">
                                Configuración de la sección en HomePage
                            </h2>
                        </div>
                        <span className="badge badge-sm badge-outline border-accent-teal/50 text-accent-teal font-bold">
                            {activeCount} activos de {data.communityBanners.length}
                        </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                        <label className="md:col-span-4 flex items-center justify-between gap-3 rounded-xl border border-surface-700 bg-base-300/40 px-4 py-2.5 cursor-pointer">
                            <div>
                                <div className="text-xs font-bold text-white">Mostrar en HomePage</div>
                                <div className="text-[11px] text-base-content/60">
                                    Activa o pausa toda la sección
                                </div>
                            </div>
                            <input
                                type="checkbox"
                                className="toggle toggle-sm toggle-primary"
                                checked={sectionEnabled}
                                onChange={(e) => setSectionEnabled((e.currentTarget as HTMLInputElement).checked)}
                            />
                        </label>

                        <label className="md:col-span-3 space-y-1">
                            <span className="text-[11px] font-bold text-base-content/70">Formato visual</span>
                            <select
                                value={layoutMode}
                                onChange={(e) =>
                                    setLayoutMode(
                                        (e.currentTarget as HTMLSelectElement).value as CommunityBannerLayoutMode
                                    )
                                }
                                className="select select-bordered select-sm w-full bg-base-300/60"
                            >
                                <option value="carousel">Carrusel rotativo (1 banner a la vez)</option>
                                <option value="grid">Cuadrícula (varias redes visibles)</option>
                            </select>
                        </label>

                        <label className="md:col-span-3 space-y-1">
                            <span className="text-[11px] font-bold text-base-content/70">
                                Rotación automática (ms)
                            </span>
                            <input
                                type="number"
                                min={2500}
                                max={60000}
                                step={500}
                                value={autoRotateMs}
                                onInput={(e) =>
                                    setAutoRotateMs(Number((e.currentTarget as HTMLInputElement).value))
                                }
                                className="input input-bordered input-sm w-full bg-base-300/60 font-mono"
                            />
                        </label>

                        <div className="md:col-span-2">
                            <button
                                type="submit"
                                disabled={savingSettings}
                                className="btn btn-primary btn-sm w-full rounded-xl font-bold"
                            >
                                {savingSettings ? 'Guardando…' : 'Guardar ajustes'}
                            </button>
                        </div>
                    </div>
                </form>

                {/* Workspace 2 columnas */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Columna izquierda: Lista + Plantillas rápidas */}
                    <section className="lg:col-span-4 rounded-2xl border border-surface-700 bg-base-200 p-4 space-y-4">
                        <div className="space-y-2">
                            <div className="text-[11px] font-black uppercase tracking-wider text-base-content/60">
                                Plantillas rápidas de redes
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {COMMUNITY_NETWORK_PRESETS.map((preset) => (
                                    <button
                                        key={preset.id}
                                        type="button"
                                        onClick={() => startNewBanner(preset)}
                                        className="btn btn-xs btn-ghost border border-surface-700 hover:border-accent-teal/60 rounded-lg gap-1.5"
                                    >
                                        <FontAwesomeIcon
                                            icon={getCommunityIconDefinition(preset.iconKey)}
                                            style={{ color: preset.accentColor }}
                                        />
                                        <span>{preset.label}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="border-t border-surface-700 pt-3 space-y-2">
                            <div className="text-[11px] font-black uppercase tracking-wider text-base-content/60">
                                Banners configurados ({data.communityBanners.length})
                            </div>

                            {data.communityBanners.length === 0 ? (
                                <div className="rounded-xl border border-dashed border-surface-700 p-6 text-center text-xs text-base-content/60">
                                    No hay banners creados todavía. Usa una plantilla rápida o pulsa &ldquo;Añadir red / banner&rdquo;.
                                </div>
                            ) : (
                                <div className="space-y-2 max-h-[65vh] overflow-y-auto pr-1">
                                    {data.communityBanners.map((banner, index) => {
                                        const isSelected = !isCreating && selectedId === banner.id;
                                        return (
                                            <div
                                                key={banner.id}
                                                onClick={() => openBannerInEditor(banner)}
                                                className={`rounded-xl border p-3 cursor-pointer transition-all space-y-2 ${
                                                    isSelected
                                                        ? 'border-accent-teal/70 bg-accent-teal-dark/15'
                                                        : 'border-surface-700 bg-base-300/40 hover:bg-base-300/70'
                                                }`}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <span
                                                            className="w-8 h-8 rounded-lg flex items-center justify-center border shrink-0"
                                                            style={{
                                                                backgroundColor: `${banner.accentColor}22`,
                                                                borderColor: `${banner.accentColor}55`,
                                                                color: banner.accentColor,
                                                            }}
                                                        >
                                                            <FontAwesomeIcon
                                                                icon={getCommunityIconDefinition(banner.iconKey)}
                                                                className="text-sm"
                                                            />
                                                        </span>
                                                        <div className="min-w-0">
                                                            <div className="text-[10px] font-black uppercase tracking-wider truncate" style={{ color: banner.accentColor }}>
                                                                {banner.eyebrow || banner.slug}
                                                            </div>
                                                            <div className="text-xs font-bold text-white truncate">
                                                                {banner.title}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <input
                                                        type="checkbox"
                                                        className="toggle toggle-xs toggle-success shrink-0 mt-1"
                                                        checked={banner.isEnabled}
                                                        aria-label={`Activar banner ${banner.title}`}
                                                        onClick={(e) => e.stopPropagation()}
                                                        onChange={(e) =>
                                                            handleToggleEnabled(
                                                                banner,
                                                                (e.currentTarget as HTMLInputElement).checked
                                                            )
                                                        }
                                                    />
                                                </div>

                                                <div className="flex items-center justify-between gap-2 pt-1 border-t border-surface-700/60">
                                                    <span className="font-mono text-[10px] text-base-content/50 truncate">
                                                        #{banner.sortOrder} · {banner.ctaUrl}
                                                    </span>
                                                    <div
                                                        className="flex items-center gap-1 shrink-0"
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <button
                                                            type="button"
                                                            disabled={index === 0}
                                                            aria-label={`Subir ${banner.title}`}
                                                            onClick={() => handleMove(index, -1)}
                                                            className="btn btn-ghost btn-xs px-1.5"
                                                        >
                                                            <FontAwesomeIcon icon={faArrowUp} className="text-[10px]" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={index === data.communityBanners.length - 1}
                                                            aria-label={`Bajar ${banner.title}`}
                                                            onClick={() => handleMove(index, 1)}
                                                            className="btn btn-ghost btn-xs px-1.5"
                                                        >
                                                            <FontAwesomeIcon icon={faArrowDown} className="text-[10px]" />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </section>

                    {/* Columna derecha: Vista previa en vivo + Formulario */}
                    <section className="lg:col-span-8 rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-5">
                        {!isCreating && !selectedBanner ? (
                            <div className="py-16 text-center space-y-3">
                                <FontAwesomeIcon icon={faShareNodes} className="text-3xl text-base-content/30" />
                                <p className="text-sm text-base-content/70">
                                    Selecciona un banner de la izquierda para editarlo o crea una nueva red social con las plantillas rápidas.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => startNewBanner()}
                                    className="btn btn-primary btn-sm rounded-xl font-bold gap-2"
                                >
                                    <FontAwesomeIcon icon={faPlus} />
                                    Crear nuevo banner
                                </button>
                            </div>
                        ) : (
                            <>
                                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-700 pb-3">
                                    <h2 className="text-sm font-black uppercase tracking-wider text-white">
                                        {isCreating
                                            ? 'Nuevo Banner de Comunidad'
                                            : `Editando: ${selectedBanner?.title}`}
                                    </h2>
                                    {!isCreating && selectedBanner && (
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(selectedBanner)}
                                            className="btn btn-xs btn-ghost text-error gap-1"
                                        >
                                            <FontAwesomeIcon icon={faTrash} />
                                            Eliminar
                                        </button>
                                    )}
                                </div>

                                {/* Vista previa en vivo 1:1 con HomeCommunityBanner */}
                                <div className="space-y-2">
                                    <div className="text-[11px] font-black uppercase tracking-wider text-base-content/60">
                                        Vista previa en vivo (HomePage)
                                    </div>
                                    <div
                                        data-testid="community-banner-live-preview"
                                        className="relative overflow-hidden rounded-xl border border-white/10 bg-[#0D0A19] min-h-[136px] px-6 py-5 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-lg"
                                    >
                                        {backgroundImage.trim() && (
                                            <img
                                                src={backgroundImage.trim()}
                                                alt=""
                                                aria-hidden="true"
                                                className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-25"
                                            />
                                        )}
                                        <div
                                            className="pointer-events-none absolute inset-0"
                                            style={{
                                                background: `radial-gradient(ellipse 65% 130% at 8% 50%, ${previewAccent}2E 0%, rgba(13,10,25,0.88) 58%, rgba(13,10,25,0.96) 100%)`,
                                            }}
                                        />
                                        <div
                                            className="pointer-events-none absolute top-0 left-0 right-0 h-[2px]"
                                            style={{
                                                background: `linear-gradient(to right, ${previewAccent}, ${previewSecondary}, transparent)`,
                                            }}
                                        />

                                        <div className="relative z-10 flex items-start gap-4 max-w-2xl min-w-0">
                                            <span
                                                className="hidden sm:flex w-11 h-11 rounded-lg items-center justify-center border shrink-0 mt-0.5"
                                                style={{
                                                    backgroundColor: `${previewAccent}1F`,
                                                    borderColor: `${previewAccent}55`,
                                                    color: previewAccent,
                                                }}
                                            >
                                                <FontAwesomeIcon icon={previewIcon} className="text-lg" />
                                            </span>
                                            <div className="space-y-1 min-w-0">
                                                {eyebrow.trim() && (
                                                    <p
                                                        className="text-[11px] font-black uppercase tracking-[0.14em]"
                                                        style={{ color: previewAccent }}
                                                    >
                                                        {eyebrow.trim()}
                                                    </p>
                                                )}
                                                <h3 className="text-lg sm:text-xl font-black text-white tracking-tight leading-snug">
                                                    {title.trim() || 'Título del banner de comunidad'}
                                                </h3>
                                                <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                                                    {description.trim() ||
                                                        'Descripción que invita a la comunidad a unirse a esta red social.'}
                                                </p>
                                                {secondaryText.trim() && (
                                                    <p className="text-[11px] font-semibold text-white/85 pt-0.5">
                                                        {secondaryText.trim()}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        <div className="relative z-10 shrink-0">
                                            <span
                                                className="inline-flex items-center justify-center gap-2.5 h-10 px-4 rounded-lg font-black text-xs uppercase tracking-[0.06em]"
                                                style={{
                                                    backgroundColor: previewAccent,
                                                    color: previewCtaText,
                                                    boxShadow: `0 10px 24px -8px ${previewAccent}80`,
                                                }}
                                            >
                                                <FontAwesomeIcon icon={previewIcon} className="text-sm" />
                                                <span>{ctaLabel.trim() || 'Unirme'}</span>
                                                <FontAwesomeIcon icon={faArrowRight} className="text-[11px]" />
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Formulario editable */}
                                <form onSubmit={handleSaveBanner} className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                                        <label className="sm:col-span-5 space-y-1">
                                            <span className="text-[11px] font-bold text-base-content/70">
                                                Etiqueta superior (Eyebrow)
                                            </span>
                                            <input
                                                type="text"
                                                value={eyebrow}
                                                onInput={(e) =>
                                                    setEyebrow((e.currentTarget as HTMLInputElement).value)
                                                }
                                                placeholder="COMUNIDAD · TIKTOK"
                                                className="input input-bordered input-sm w-full bg-base-300/60"
                                            />
                                        </label>
                                        <label className="sm:col-span-7 space-y-1">
                                            <span className="text-[11px] font-bold text-base-content/70">
                                                Título principal *
                                            </span>
                                            <input
                                                type="text"
                                                required
                                                value={title}
                                                onInput={(e) =>
                                                    handleTitleChange((e.currentTarget as HTMLInputElement).value)
                                                }
                                                placeholder="Ej: Únete a nuestro servidor de Discord"
                                                className="input input-bordered input-sm w-full bg-base-300/60"
                                            />
                                        </label>
                                    </div>

                                    <label className="block space-y-1">
                                        <span className="text-[11px] font-bold text-base-content/70">
                                            Descripción principal *
                                        </span>
                                        <textarea
                                            rows={2}
                                            required
                                            value={description}
                                            onInput={(e) =>
                                                setDescription((e.currentTarget as HTMLTextAreaElement).value)
                                            }
                                            placeholder="Explica por qué vale la pena unirse a esta red o comunidad…"
                                            className="textarea textarea-bordered w-full bg-base-300/60 text-sm"
                                        />
                                    </label>

                                    <label className="block space-y-1">
                                        <span className="text-[11px] font-bold text-base-content/70">
                                            Descripción secundaria / nota destacada (opcional)
                                        </span>
                                        <input
                                            type="text"
                                            value={secondaryText}
                                            onInput={(e) =>
                                                setSecondaryText((e.currentTarget as HTMLInputElement).value)
                                            }
                                            placeholder="Ej: +500 desarrolladores activos · Canales de Game Jams y feedback"
                                            className="input input-bordered input-sm w-full bg-base-300/60"
                                        />
                                    </label>

                                    {/* Selector visual de icono */}
                                    <div className="space-y-2">
                                        <span className="text-[11px] font-bold text-base-content/70">
                                            Icono de la red / comunidad
                                        </span>
                                        <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                                            {COMMUNITY_ICON_OPTIONS.map((opt) => {
                                                const active = iconKey === opt.key;
                                                return (
                                                    <button
                                                        key={opt.key}
                                                        type="button"
                                                        onClick={() => setIconKey(opt.key)}
                                                        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                                                            active
                                                                ? 'border-accent-teal bg-accent-teal-dark/20 text-white'
                                                                : 'border-surface-700 bg-base-300/40 text-base-content/70 hover:text-white hover:bg-base-300/70'
                                                        }`}
                                                    >
                                                        <FontAwesomeIcon
                                                            icon={opt.icon}
                                                            className="text-sm shrink-0"
                                                            style={active ? { color: previewAccent } : undefined}
                                                        />
                                                        <span className="truncate">{opt.label}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Colores */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <span className="text-[11px] font-bold text-base-content/70">
                                                Color principal *
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="color"
                                                    aria-label="Selector de color principal"
                                                    value={previewAccent}
                                                    onInput={(e) =>
                                                        setAccentColor(
                                                            (e.currentTarget as HTMLInputElement).value.toUpperCase()
                                                        )
                                                    }
                                                    className="w-10 h-8 rounded-lg border border-surface-700 bg-transparent cursor-pointer"
                                                />
                                                <input
                                                    type="text"
                                                    required
                                                    value={accentColor}
                                                    onInput={(e) =>
                                                        setAccentColor((e.currentTarget as HTMLInputElement).value)
                                                    }
                                                    placeholder="#5865F2"
                                                    className="input input-bordered input-sm flex-1 bg-base-300/60 font-mono"
                                                />
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {QUICK_ACCENT_SWATCHES.map((swatch) => (
                                                    <button
                                                        key={swatch}
                                                        type="button"
                                                        aria-label={`Color ${swatch}`}
                                                        onClick={() => setAccentColor(swatch)}
                                                        className="w-5 h-5 rounded-md border border-white/20 cursor-pointer transition-transform hover:scale-110"
                                                        style={{ backgroundColor: swatch }}
                                                    />
                                                ))}
                                            </div>
                                        </div>

                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[11px] font-bold text-base-content/70">
                                                    Color secundario (degradado superior)
                                                </span>
                                                {accentSecondary && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setAccentSecondary('')}
                                                        className="text-[10px] text-base-content/60 hover:text-white cursor-pointer"
                                                    >
                                                        Usar mismo color
                                                    </button>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="color"
                                                    aria-label="Selector de color secundario"
                                                    value={previewSecondary}
                                                    onInput={(e) =>
                                                        setAccentSecondary(
                                                            (e.currentTarget as HTMLInputElement).value.toUpperCase()
                                                        )
                                                    }
                                                    className="w-10 h-8 rounded-lg border border-surface-700 bg-transparent cursor-pointer"
                                                />
                                                <input
                                                    type="text"
                                                    value={accentSecondary}
                                                    onInput={(e) =>
                                                        setAccentSecondary(
                                                            (e.currentTarget as HTMLInputElement).value
                                                        )
                                                    }
                                                    placeholder="#22D3EE (opcional)"
                                                    className="input input-bordered input-sm flex-1 bg-base-300/60 font-mono"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Botón CTA y enlace */}
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                                        <label className="sm:col-span-4 space-y-1">
                                            <span className="text-[11px] font-bold text-base-content/70">
                                                Texto del botón *
                                            </span>
                                            <input
                                                type="text"
                                                required
                                                value={ctaLabel}
                                                onInput={(e) =>
                                                    setCtaLabel((e.currentTarget as HTMLInputElement).value)
                                                }
                                                placeholder="Unirme a Discord"
                                                className="input input-bordered input-sm w-full bg-base-300/60"
                                            />
                                        </label>
                                        <label className="sm:col-span-5 space-y-1">
                                            <span className="text-[11px] font-bold text-base-content/70">
                                                Link del botón *
                                            </span>
                                            <input
                                                type="text"
                                                required
                                                value={ctaUrl}
                                                onInput={(e) =>
                                                    handleUrlChange((e.currentTarget as HTMLInputElement).value)
                                                }
                                                placeholder="https://discord.gg/... o /jams"
                                                className="input input-bordered input-sm w-full bg-base-300/60 font-mono"
                                            />
                                        </label>
                                        <label className="sm:col-span-3 flex items-center gap-2 h-8 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={isExternal}
                                                onChange={(e) => {
                                                    setIsExternalTouched(true);
                                                    setIsExternal((e.currentTarget as HTMLInputElement).checked);
                                                }}
                                                className="checkbox checkbox-sm checkbox-primary"
                                            />
                                            <span className="text-xs font-semibold text-base-content/80">
                                                Nueva pestaña
                                            </span>
                                        </label>
                                    </div>

                                    {/* Slug, imagen de fondo, orden y estado */}
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                                        <label className="sm:col-span-4 space-y-1">
                                            <span className="text-[11px] font-bold text-base-content/70">
                                                Slug único *
                                            </span>
                                            <input
                                                type="text"
                                                required
                                                value={slug}
                                                onInput={(e) => {
                                                    setSlugTouched(true);
                                                    setSlug((e.currentTarget as HTMLInputElement).value);
                                                }}
                                                placeholder="community-discord"
                                                className="input input-bordered input-sm w-full bg-base-300/60 font-mono"
                                            />
                                        </label>
                                        <label className="sm:col-span-4 space-y-1">
                                            <span className="text-[11px] font-bold text-base-content/70">
                                                Imagen de fondo (URL opcional)
                                            </span>
                                            <input
                                                type="text"
                                                value={backgroundImage}
                                                onInput={(e) =>
                                                    setBackgroundImage((e.currentTarget as HTMLInputElement).value)
                                                }
                                                placeholder="https://... o /images/..."
                                                className="input input-bordered input-sm w-full bg-base-300/60"
                                            />
                                        </label>
                                        <label className="sm:col-span-2 space-y-1">
                                            <span className="text-[11px] font-bold text-base-content/70">
                                                Orden
                                            </span>
                                            <input
                                                type="number"
                                                value={sortOrder}
                                                onInput={(e) =>
                                                    setSortOrder(Number((e.currentTarget as HTMLInputElement).value))
                                                }
                                                className="input input-bordered input-sm w-full bg-base-300/60 font-mono"
                                            />
                                        </label>
                                        <label className="sm:col-span-2 flex items-center gap-2 h-8 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={isEnabled}
                                                onChange={(e) =>
                                                    setIsEnabled((e.currentTarget as HTMLInputElement).checked)
                                                }
                                                className="checkbox checkbox-sm checkbox-success"
                                            />
                                            <span className="text-xs font-semibold text-base-content/80">
                                                Activo
                                            </span>
                                        </label>
                                    </div>

                                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-surface-700">
                                        <button
                                            type="submit"
                                            disabled={saving}
                                            className="btn btn-primary btn-sm rounded-xl font-bold gap-2"
                                        >
                                            <FontAwesomeIcon icon={faFloppyDisk} />
                                            {saving
                                                ? 'Guardando…'
                                                : isCreating
                                                  ? 'Crear banner'
                                                  : 'Guardar cambios'}
                                        </button>
                                    </div>
                                </form>
                            </>
                        )}
                    </section>
                </div>
            </div>
        </PermissionGate>
    );
};

export default CommunityBannersPage;
