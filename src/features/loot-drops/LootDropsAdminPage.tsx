import { useEffect, useMemo, useState } from 'preact/hooks';
import { RoutableProps } from 'preact-router';
import { useFeedbackToast } from '@/common/components/ui/Toast';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faArrowUpRightFromSquare,
    faBoxOpen,
    faCheck,
    faClock,
    faCopy,
    faEye,
    faEyeSlash,
    faFloppyDisk,
    faGamepad,
    faGift,
    faLink,
    faPause,
    faPen,
    faPlay,
    faPlus,
    faSearch,
    faShareNodes,
    faTrash,
    faWandMagicSparkles,
    faXmark,
} from '@fortawesome/free-solid-svg-icons';
import {
    useBackoffice,
    type LootCampaignRow,
    type LootDropMutationInput,
    type LootDropStatus,
    type LootKeyClaimRow,
    type LootKeyDropRow,
    type LootMagicLinkRow,
    type LootRedeemPlatform,
} from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { MAIN_SITE_URL } from '@/spacetimedb/config';
import { PermissionGate } from '@/common/components/layout/PermissionGate';
import { ExternalLink } from '@/common/components/ExternalLink';
import type { CatalogGameRow } from '@/spacetimedb/catalogTypes';

const PLATFORM_OPTIONS: ReadonlyArray<{ value: LootRedeemPlatform; label: string }> = [
    { value: 'steam', label: 'Steam' },
    { value: 'epic', label: 'Epic Games' },
    { value: 'gog', label: 'GOG' },
    { value: 'itch', label: 'Itch.io' },
    { value: 'playstation', label: 'PlayStation' },
    { value: 'xbox', label: 'Xbox' },
    { value: 'nintendo', label: 'Nintendo' },
    { value: 'other', label: 'Otra plataforma' },
];

const COLOR_SWATCHES = [
    '#FFD02B',
    '#22D3EE',
    '#F245C0',
    '#2F6BFF',
    '#A3E635',
    '#FF3B4E',
] as const;

const STATUS_META: Record<LootDropStatus, { label: string; badgeClass: string }> = {
    active: { label: 'Activa', badgeClass: 'badge-success text-black' },
    disabled: { label: 'Pausada', badgeClass: 'badge-warning text-black' },
    claimed: { label: 'Reclamada', badgeClass: 'badge-info text-black' },
    expired: { label: 'Expirada', badgeClass: 'badge-error text-white' },
};

export function maskKeyDisplay(serial: string): string {
    const trimmed = serial.trim();
    if (trimmed.length <= 4) return '••••';
    return `••••-${trimmed.slice(-4)}`;
}

export function getEffectiveDropStatus(drop: LootKeyDropRow, nowMs = Date.now()): LootDropStatus {
    if (drop.status === 'active' && drop.expiresAtMs > 0 && nowMs > drop.expiresAtMs) {
        return 'expired';
    }
    return drop.status;
}

export function computeLootDropStats(drops: readonly LootKeyDropRow[], nowMs = Date.now()) {
    let active = 0;
    let disabled = 0;
    let claimed = 0;
    let expired = 0;
    for (const drop of drops) {
        const eff = getEffectiveDropStatus(drop, nowMs);
        if (eff === 'active') active += 1;
        else if (eff === 'disabled') disabled += 1;
        else if (eff === 'claimed') claimed += 1;
        else expired += 1;
    }
    return {
        total: drops.length,
        active,
        disabled,
        claimed,
        expired,
    };
}

function toDatetimeLocalValue(ms: number): string {
    if (!ms || ms <= 0) return '';
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(raw: string): number {
    if (!raw.trim()) return 0;
    const ms = new Date(raw).getTime();
    return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

function formatDateTime(ms: number): string {
    if (!ms) return '—';
    try {
        return new Date(ms).toLocaleString('es-VE', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return '—';
    }
}

function getPlatformLabel(platform: LootRedeemPlatform): string {
    return PLATFORM_OPTIONS.find((p) => p.value === platform)?.label ?? 'Otra';
}

function extractCatalogImage(game: CatalogGameRow): string {
    return (
        game.workingRecord.coverUrl ||
        game.workingRecord.cover2xUrl ||
        game.workingRecord.heroUrl ||
        game.workingRecord.miniImageUrl ||
        ''
    ).trim();
}

const DEFAULT_FORM_MESSAGE = '¡Felicidades! Has desbloqueado una key sorpresa en Venezuela Juega.';

function generateSecureMagicToken(): string {
    const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
    const bytes = new Uint8Array(22);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < bytes.length; i += 1) {
            bytes[i] = Math.floor(Math.random() * 256);
        }
    }
    let out = 'vj-';
    for (let i = 0; i < bytes.length; i += 1) {
        out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
}

function buildMagicLinkUrl(token: string): string {
    const base = (MAIN_SITE_URL || 'https://venezuelajuega.com').replace(/\/+$/, '');
    return `${base}/claim/${token}`;
}

function buildWhatsAppShareUrl(magicUrl: string): string {
    const text = `¡Felicidades! Ganaste una caja misteriosa de Venezuela Juega 🎁 Ábrela aquí para descubrir tu premio y obtener tu código: ${magicUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

const LootDropsAdminPage = (_props: RoutableProps) => {
    const {
        data,
        can,
        acquireDomain,
        adminCreateLootDrop,
        adminUpdateLootDrop,
        adminSetLootDropEnabled,
        adminSetLootCampaignEnabled,
        adminCreateLootCampaign,
        adminUpdateLootCampaign,
        adminDeleteLootCampaign,
        adminDeleteLootDrop,
        adminDeleteLootClaim,
        adminUpsertLootMagicLink,
        adminRevokeLootMagicLink,
    } = useBackoffice();

    const canManage = can(PERMISSIONS.LOOT_MANAGE_DROPS);
    const isSuperadmin = (data.myRoleSlugs ?? []).includes('superadmin');

    useEffect(() => acquireDomain?.('catalogGames'), [acquireDomain]);

    const [activeTab, setActiveTab] = useState<'drops' | 'claims'>('drops');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | LootDropStatus>('all');
    const [campaignFilter, setCampaignFilter] = useState<string>('all');

    // Form state
    const [showForm, setShowForm] = useState(false);
    const [editingDropId, setEditingDropId] = useState<bigint | null>(null);
    const [hostGameSearch, setHostGameSearch] = useState('');
    const [useCustomSlug, setUseCustomSlug] = useState(false);
    const [hostGameSlug, setHostGameSlug] = useState('');
    const [hostGameTitle, setHostGameTitle] = useState('');
    const [prizeTitle, setPrizeTitle] = useState('');
    const [prizeImageUrl, setPrizeImageUrl] = useState('');
    const [prizeLogoUrl, setPrizeLogoUrl] = useState('');
    const [serialKey, setSerialKey] = useState('');
    const [showFormSerial, setShowFormSerial] = useState(false);
    const [redeemPlatform, setRedeemPlatform] = useState<LootRedeemPlatform>('steam');
    const [redeemUrl, setRedeemUrl] = useState('');
    const [claimMessage, setClaimMessage] = useState(DEFAULT_FORM_MESSAGE);
    const [cardColor, setCardColor] = useState('#FFD02B');
    const [teaserLabel, setTeaserLabel] = useState('Carcasa Misteriosa');
    const [campaignLabel, setCampaignLabel] = useState('');
    const [clicksRequired, setClicksRequired] = useState(5);
    const [hasExpiration, setHasExpiration] = useState(false);
    const [expiresLocal, setExpiresLocal] = useState('');
    const [isEnabled, setIsEnabled] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    // Campaign manager form state
    const [showCampaignForm, setShowCampaignForm] = useState(false);
    const [editingCampaignId, setEditingCampaignId] = useState<bigint | null>(null);
    const [campFormName, setCampFormName] = useState('');
    const [campFormDesc, setCampFormDesc] = useState('');
    const [campFormActive, setCampFormActive] = useState(true);
    const [savingCampaign, setSavingCampaign] = useState(false);

    // Reveal / Copy states
    const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [busyCampaign, setBusyCampaign] = useState<string | null>(null);

    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Sorteos & Keys',
        errorTitle: 'Error en Sorteos',
    });

    const nowMs = Date.now();
    const stats = useMemo(() => computeLootDropStats(data.lootDrops, nowMs), [data.lootDrops, nowMs]);

    const catalogOptions = useMemo(() => {
        const term = hostGameSearch.trim().toLowerCase();
        const sorted = [...data.catalogGames];
        if (!term) return sorted.slice(0, 40);
        return sorted
            .filter(
                (g) =>
                    g.title.toLowerCase().includes(term) ||
                    g.slug.toLowerCase().includes(term)
            )
            .slice(0, 40);
    }, [data.catalogGames, hostGameSearch]);

    const selectedCatalogGame = useMemo(
        () => data.catalogGames.find((g) => g.slug === hostGameSlug.trim().toLowerCase()) ?? null,
        [data.catalogGames, hostGameSlug]
    );

    const managedCampaigns = useMemo(
        () => [...(data.lootCampaigns ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
        [data.lootCampaigns]
    );

    const magicLinksByDropId = useMemo(() => {
        const map = new Map<string, LootMagicLinkRow>();
        for (const link of data.lootMagicLinks ?? []) {
            map.set(link.dropId, link);
        }
        return map;
    }, [data.lootMagicLinks]);

    const campaigns = useMemo(() => {
        const map = new Map<
            string,
            {
                label: string;
                managed: LootCampaignRow | null;
                active: number;
                disabled: number;
                claimed: number;
                expired: number;
            }
        >();

        for (const camp of managedCampaigns) {
            const key = camp.name.trim().toLowerCase();
            map.set(key, {
                label: camp.name,
                managed: camp,
                active: 0,
                disabled: 0,
                claimed: 0,
                expired: 0,
            });
        }

        for (const drop of data.lootDrops) {
            const label = drop.campaignLabel.trim();
            if (!label) continue;
            const key = label.toLowerCase();
            const entry = map.get(key) ?? {
                label,
                managed: null,
                active: 0,
                disabled: 0,
                claimed: 0,
                expired: 0,
            };
            const eff = getEffectiveDropStatus(drop, nowMs);
            entry[eff] += 1;
            map.set(key, entry);
        }
        return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
    }, [managedCampaigns, data.lootDrops, nowMs]);

    const filteredDrops = useMemo(() => {
        const q = search.trim().toLowerCase();
        return data.lootDrops.filter((d) => {
            const effStatus = getEffectiveDropStatus(d, nowMs);
            if (statusFilter !== 'all' && effStatus !== statusFilter) return false;
            if (
                campaignFilter !== 'all' &&
                d.campaignLabel.trim().toLowerCase() !== campaignFilter.toLowerCase()
            ) {
                return false;
            }
            if (!q) return true;
            return (
                d.hostGameTitle.toLowerCase().includes(q) ||
                d.hostGameSlug.toLowerCase().includes(q) ||
                d.prizeTitle.toLowerCase().includes(q) ||
                d.campaignLabel.toLowerCase().includes(q) ||
                d.claimedByName.toLowerCase().includes(q)
            );
        });
    }, [data.lootDrops, search, statusFilter, campaignFilter, nowMs]);

    const filteredClaims = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return data.lootClaims;
        return data.lootClaims.filter(
            (c) =>
                c.claimerName.toLowerCase().includes(q) ||
                c.hostGameTitle.toLowerCase().includes(q) ||
                c.hostGameSlug.toLowerCase().includes(q) ||
                c.prizeTitle.toLowerCase().includes(q)
        );
    }, [data.lootClaims, search]);

    const resetForm = () => {
        setEditingDropId(null);
        setHostGameSearch('');
        setUseCustomSlug(data.catalogGames.length === 0);
        setHostGameSlug('');
        setHostGameTitle('');
        setPrizeTitle('');
        setPrizeImageUrl('');
        setPrizeLogoUrl('');
        setSerialKey('');
        setShowFormSerial(false);
        setRedeemPlatform('steam');
        setRedeemUrl('');
        setClaimMessage(DEFAULT_FORM_MESSAGE);
        setCardColor('#FFD02B');
        setTeaserLabel('Carcasa Misteriosa');
        setCampaignLabel('');
        setClicksRequired(5);
        setHasExpiration(false);
        setExpiresLocal('');
        setIsEnabled(true);
    };

    const openCreateForm = () => {
        resetForm();
        setShowForm(true);
        setError(null);
        setFeedback(null);
    };

    const openEditForm = (drop: LootKeyDropRow) => {
        setEditingDropId(drop.idBigInt);
        setHostGameSearch('');
        const inCatalog = data.catalogGames.some((g) => g.slug === drop.hostGameSlug);
        setUseCustomSlug(!inCatalog);
        setHostGameSlug(drop.hostGameSlug);
        setHostGameTitle(drop.hostGameTitle);
        setPrizeTitle(drop.prizeTitle);
        setPrizeImageUrl(drop.prizeImageUrl);
        setPrizeLogoUrl(drop.prizeLogoUrl ?? '');
        setSerialKey(drop.serialKey);
        setShowFormSerial(false);
        setRedeemPlatform(drop.redeemPlatform);
        setRedeemUrl(drop.redeemUrl);
        setClaimMessage(drop.claimMessage);
        setCardColor(drop.cardColor || '#FFD02B');
        setTeaserLabel(drop.teaserLabel || 'Carcasa Misteriosa');
        setCampaignLabel(drop.campaignLabel);
        setClicksRequired(drop.clicksRequired || 5);
        const hasExp = drop.expiresAtMs > 0;
        setHasExpiration(hasExp);
        setExpiresLocal(hasExp ? toDatetimeLocalValue(drop.expiresAtMs) : '');
        setIsEnabled(drop.isEnabled);
        setShowForm(true);
        setError(null);
        setFeedback(null);
    };

    const handleSelectCatalogGame = (game: CatalogGameRow) => {
        setHostGameSlug(game.slug);
        setHostGameTitle(game.title);
    };

    const handleUseHostAsPrize = () => {
        if (!selectedCatalogGame) return;
        setPrizeTitle(selectedCatalogGame.title);
        const img = extractCatalogImage(selectedCatalogGame);
        if (img) setPrizeImageUrl(img);
        const logo = (selectedCatalogGame.workingRecord.logoUrl || '').trim();
        if (logo) setPrizeLogoUrl(logo);
    };

    const applyExpirationPreset = (hours: number) => {
        const target = Date.now() + hours * 3600 * 1000;
        setHasExpiration(true);
        setExpiresLocal(toDatetimeLocalValue(target));
    };

    const handleSubmit = async (e: Event) => {
        e.preventDefault();
        setError(null);
        setFeedback(null);

        const expiresAtMs = hasExpiration ? fromDatetimeLocalValue(expiresLocal) : 0;
        if (hasExpiration && expiresAtMs <= 0) {
            setError('Selecciona una fecha y hora válida de expiración o desactiva la expiración.');
            return;
        }

        const payload: LootDropMutationInput = {
            hostGameSlug: hostGameSlug.trim().toLowerCase(),
            hostGameTitle: hostGameTitle.trim() || hostGameSlug.trim().toLowerCase(),
            prizeTitle: prizeTitle.trim(),
            prizeImageUrl: prizeImageUrl.trim(),
            prizeLogoUrl: prizeLogoUrl.trim(),
            serialKey: serialKey.trim(),
            redeemPlatform,
            redeemUrl: redeemUrl.trim(),
            claimMessage: claimMessage.trim(),
            cardColor: cardColor.trim() || '#FFD02B',
            teaserLabel: teaserLabel.trim() || 'Carcasa Misteriosa',
            campaignLabel: campaignLabel.trim(),
            clicksRequired: Math.min(10, Math.max(3, Math.round(clicksRequired || 5))),
            isEnabled,
            expiresAtMs,
        };

        setSubmitting(true);
        try {
            if (editingDropId !== null) {
                await adminUpdateLootDrop(editingDropId, payload);
                setFeedback(`Key oculta "${payload.prizeTitle}" actualizada correctamente.`);
            } else {
                await adminCreateLootDrop(payload);
                setFeedback(`Key oculta "${payload.prizeTitle}" escondida en /game/${payload.hostGameSlug}.`);
            }
            setShowForm(false);
            resetForm();
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setSubmitting(false);
        }
    };

    const handleToggleDropEnabled = async (drop: LootKeyDropRow) => {
        setError(null);
        setFeedback(null);
        setBusyId(drop.id);
        try {
            await adminSetLootDropEnabled(drop.idBigInt, !drop.isEnabled);
            setFeedback(
                `Drop "${drop.prizeTitle}" ${!drop.isEnabled ? 'activado' : 'pausado'}.`
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusyId(null);
        }
    };

    const resetCampaignForm = () => {
        setEditingCampaignId(null);
        setCampFormName('');
        setCampFormDesc('');
        setCampFormActive(true);
    };

    const openCreateCampaignForm = () => {
        resetCampaignForm();
        setShowCampaignForm(true);
        setError(null);
        setFeedback(null);
    };

    const openEditCampaignForm = (camp: LootCampaignRow) => {
        setEditingCampaignId(camp.idBigInt);
        setCampFormName(camp.name);
        setCampFormDesc(camp.description);
        setCampFormActive(camp.isActive);
        setShowCampaignForm(true);
        setError(null);
        setFeedback(null);
    };

    const handleSubmitCampaign = async (e: Event) => {
        e.preventDefault();
        setError(null);
        setFeedback(null);
        const trimmedName = campFormName.trim();
        if (!trimmedName) {
            setError('El nombre de la campaña es obligatorio.');
            return;
        }
        setSavingCampaign(true);
        try {
            if (editingCampaignId !== null) {
                await adminUpdateLootCampaign(editingCampaignId, {
                    name: trimmedName,
                    description: campFormDesc.trim(),
                    isActive: campFormActive,
                });
                setFeedback(`Campaña "${trimmedName}" actualizada.`);
            } else {
                await adminCreateLootCampaign({
                    name: trimmedName,
                    description: campFormDesc.trim(),
                    isActive: campFormActive,
                });
                setFeedback(`Campaña "${trimmedName}" creada y lista para enlazar keys.`);
                if (showForm) {
                    setCampaignLabel(trimmedName);
                }
            }
            setShowCampaignForm(false);
            resetCampaignForm();
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setSavingCampaign(false);
        }
    };

    const handleDeleteCampaign = async (camp: LootCampaignRow, claimedCount: number) => {
        const claimedNote =
            claimedCount > 0
                ? ` Las ${claimedCount} key(s) ya ganadas NO se borrarán y conservarán el nombre "${camp.name}" ligado en el historial.`
                : '';
        if (
            !window.confirm(
                `¿Eliminar la campaña "${camp.name}"? Las keys sin reclamar quedarán sueltas (sin campaña).${claimedNote}`
            )
        ) {
            return;
        }
        setError(null);
        setFeedback(null);
        setBusyCampaign(camp.name);
        try {
            await adminDeleteLootCampaign(camp.idBigInt);
            if (campaignFilter.toLowerCase() === camp.name.toLowerCase()) {
                setCampaignFilter('all');
            }
            if (campaignLabel.toLowerCase() === camp.name.toLowerCase()) {
                setCampaignLabel('');
            }
            setFeedback(
                claimedCount > 0
                    ? `Campaña "${camp.name}" eliminada. Se conservaron ${claimedCount} premio(s) ya reclamados con su referencia.`
                    : `Campaña "${camp.name}" eliminada.`
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusyCampaign(null);
        }
    };

    const handleToggleCampaign = async (label: string, nextEnabled: boolean) => {
        setError(null);
        setFeedback(null);
        setBusyCampaign(label);
        try {
            await adminSetLootCampaignEnabled(label, nextEnabled);
            setFeedback(
                `Campaña "${label}" ${nextEnabled ? 'activada en vivo' : 'pausada'}.`
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusyCampaign(null);
        }
    };

    const handleDeleteDrop = async (drop: LootKeyDropRow) => {
        const confirmMsg =
            drop.status === 'claimed'
                ? `⚠️ Acción de Superadmin: ¿Eliminar permanentemente la key YA RECLAMADA "${drop.prizeTitle}" (ganada por ${drop.claimedByName || 'un usuario'})? También se eliminará del historial de ganadores y de las métricas.`
                : `¿Eliminar el drop "${drop.prizeTitle}" de /game/${drop.hostGameSlug}?`;
        if (!window.confirm(confirmMsg)) {
            return;
        }
        setError(null);
        setFeedback(null);
        setBusyId(drop.id);
        try {
            await adminDeleteLootDrop(drop.idBigInt);
            setFeedback(
                drop.status === 'claimed'
                    ? `Drop y registro de ganador de "${drop.prizeTitle}" eliminados permanentemente.`
                    : `Drop "${drop.prizeTitle}" eliminado.`
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusyId(null);
        }
    };

    const handleDeleteClaim = async (claim: LootKeyClaimRow) => {
        if (
            !window.confirm(
                `⚠️ Acción de Superadmin: ¿Eliminar permanentemente el premio ganado "${claim.prizeTitle}" de ${claim.claimerName}? Esto borrará el registro del ganador, la key asociada y no contará en métricas.`
            )
        ) {
            return;
        }
        setError(null);
        setFeedback(null);
        setBusyId(`claim-${claim.id}`);
        try {
            await adminDeleteLootClaim(claim.idBigInt);
            setFeedback(`Premio ganado "${claim.prizeTitle}" de ${claim.claimerName} eliminado permanentemente.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusyId(null);
        }
    };

    const handleCopySerial = async (id: string, serial: string) => {
        try {
            await navigator.clipboard.writeText(serial);
            setCopiedId(id);
            setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
        } catch {
            setError('No se pudo copiar al portapapeles.');
        }
    };

    const handleCreateAndCopyMagicLink = async (drop: LootKeyDropRow) => {
        setError(null);
        setFeedback(null);
        setBusyId(drop.id);
        try {
            const existing = magicLinksByDropId.get(drop.id);
            const token = existing?.isActive ? existing.token : generateSecureMagicToken();
            if (!existing || !existing.isActive) {
                await adminUpsertLootMagicLink({
                    dropId: drop.idBigInt,
                    token,
                    recipientHint: '',
                    isActive: true,
                });
            }
            const url = buildMagicLinkUrl(token);
            try {
                await navigator.clipboard.writeText(url);
                setCopiedId(`magic-${drop.id}`);
                setTimeout(
                    () => setCopiedId((prev) => (prev === `magic-${drop.id}` ? null : prev)),
                    2400
                );
                setFeedback(`Magic Link de "${drop.prizeTitle}" copiado al portapapeles: ${url}`);
            } catch {
                setFeedback(`Magic Link listo para "${drop.prizeTitle}": ${url}`);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusyId(null);
        }
    };

    const handleRevokeMagicLink = async (drop: LootKeyDropRow) => {
        if (!window.confirm(`¿Revocar el Magic Link de "${drop.prizeTitle}"? El enlace anterior dejará de funcionar.`)) {
            return;
        }
        setError(null);
        setFeedback(null);
        setBusyId(drop.id);
        try {
            await adminRevokeLootMagicLink(drop.idBigInt);
            setFeedback(`Magic Link de "${drop.prizeTitle}" revocado.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusyId(null);
        }
    };

    const toggleReveal = (id: string) => {
        setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    return (
        <PermissionGate
            anyOf={[PERMISSIONS.LOOT_VIEW_DROPS, PERMISSIONS.LOOT_MANAGE_DROPS]}
            fallback={
                <div className="rounded-2xl border border-surface-700 bg-base-200 p-8 text-center text-sm text-base-content/70">
                    Requiere permiso <code className="font-mono text-accent-teal">loot_view_drops</code> o{' '}
                    <code className="font-mono text-accent-teal">loot_manage_drops</code>.
                </div>
            }
        >
            <div className="space-y-6">
                {/* Header */}
                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-black text-white flex items-center gap-2.5">
                            <FontAwesomeIcon icon={faGift} className="text-warning" />
                            <span>Sorteos, Keys y Cajas Misteriosas</span>
                        </h1>
                        <p className="text-sm text-base-content/70 mt-1">
                            Esconde carcasas 3D misteriosas dentro de cualquier ficha del catálogo. Solo usuarios con sesión iniciada pueden reclamarlas.
                        </p>
                    </div>
                    {canManage && (
                        <button
                            type="button"
                            onClick={() => (showForm ? setShowForm(false) : openCreateForm())}
                            className="btn btn-primary btn-sm rounded-xl font-bold gap-2"
                        >
                            <FontAwesomeIcon icon={showForm ? faXmark : faPlus} />
                            <span>{showForm ? 'Cerrar editor' : 'Nueva Key Oculta'}</span>
                        </button>
                    )}
                </header>

                {feedback && <div className="alert alert-success text-xs rounded-xl">{feedback}</div>}
                {error && <div className="alert alert-error text-xs rounded-xl">{error}</div>}

                {/* KPIs */}
                <section className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="rounded-2xl border border-surface-700 bg-base-200 p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-base-content/60">
                            Total Keys
                        </div>
                        <div className="text-2xl font-black text-white mt-1">{stats.total}</div>
                    </div>
                    <div className="rounded-2xl border border-success/30 bg-base-200 p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-success">
                            Activas ahora
                        </div>
                        <div className="text-2xl font-black text-white mt-1">{stats.active}</div>
                    </div>
                    <div className="rounded-2xl border border-warning/30 bg-base-200 p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-warning">
                            Pausadas
                        </div>
                        <div className="text-2xl font-black text-white mt-1">{stats.disabled}</div>
                    </div>
                    <div className="rounded-2xl border border-info/30 bg-base-200 p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-info">
                            Reclamadas
                        </div>
                        <div className="text-2xl font-black text-white mt-1">{stats.claimed}</div>
                    </div>
                    <div className="rounded-2xl border border-error/30 bg-base-200 p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-error">
                            Expiradas
                        </div>
                        <div className="text-2xl font-black text-white mt-1">{stats.expired}</div>
                    </div>
                </section>

                {/* Live Campaign Manager & Quick Controls */}
                <section className="rounded-2xl border border-accent-teal/30 bg-base-200 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-xs font-black uppercase tracking-wider text-white">
                                Campañas / Charlas en Vivo ({managedCampaigns.length})
                            </h2>
                            <p className="text-[11px] text-base-content/60">
                                Crea campañas aquí para elegirlas desde un dropdown al cargar keys sin errores de tipeo. Lanza, pausa o elimina campañas; las keys ya ganadas siempre se conservan con el nombre de la campaña.
                            </p>
                        </div>
                        {canManage && (
                            <button
                                type="button"
                                onClick={() =>
                                    showCampaignForm ? setShowCampaignForm(false) : openCreateCampaignForm()
                                }
                                className="btn btn-xs btn-outline border-accent-teal/50 text-accent-teal hover:bg-accent-teal hover:text-black font-bold gap-1.5"
                            >
                                <FontAwesomeIcon icon={showCampaignForm ? faXmark : faPlus} />
                                <span>{showCampaignForm ? 'Cerrar' : 'Nueva Campaña'}</span>
                            </button>
                        )}
                    </div>

                    {showCampaignForm && canManage && (
                        <form
                            onSubmit={handleSubmitCampaign}
                            className="rounded-xl border border-surface-700 bg-base-300/60 p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                        >
                            <div className="md:col-span-4">
                                <label className="label py-0.5 text-[11px] font-bold">
                                    Nombre de la campaña / charla *
                                </label>
                                <input
                                    type="text"
                                    required
                                    maxLength={80}
                                    value={campFormName}
                                    onInput={(e) =>
                                        setCampFormName((e.currentTarget as HTMLInputElement).value)
                                    }
                                    placeholder="ej: Charla Unimet 2026"
                                    className="input input-bordered input-sm w-full bg-base-200"
                                />
                            </div>
                            <div className="md:col-span-5">
                                <label className="label py-0.5 text-[11px] font-bold">
                                    Descripción (opcional)
                                </label>
                                <input
                                    type="text"
                                    maxLength={240}
                                    value={campFormDesc}
                                    onInput={(e) =>
                                        setCampFormDesc((e.currentTarget as HTMLInputElement).value)
                                    }
                                    placeholder="ej: Sorteo presencial de cierre con 10 keys"
                                    className="input input-bordered input-sm w-full bg-base-200"
                                />
                            </div>
                            <div className="md:col-span-3 flex items-center justify-end gap-2">
                                <label className="flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer mr-auto">
                                    <input
                                        type="checkbox"
                                        checked={campFormActive}
                                        onChange={(e) =>
                                            setCampFormActive((e.currentTarget as HTMLInputElement).checked)
                                        }
                                        className="checkbox checkbox-xs checkbox-success"
                                    />
                                    <span>Activa</span>
                                </label>
                                <button
                                    type="submit"
                                    disabled={savingCampaign}
                                    className="btn btn-sm btn-primary font-bold gap-1.5"
                                >
                                    <FontAwesomeIcon icon={faFloppyDisk} />
                                    <span>
                                        {savingCampaign
                                            ? 'Guardando…'
                                            : editingCampaignId !== null
                                              ? 'Actualizar'
                                              : 'Crear'}
                                    </span>
                                </button>
                            </div>
                        </form>
                    )}

                    {campaigns.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-surface-700 px-4 py-3 text-xs text-base-content/60">
                            Todavía no has creado campañas. Crea una para agrupar las keys de una charla o evento y lanzarlas todas juntas con un click.
                        </div>
                    ) : (
                        <div className="flex flex-wrap gap-2.5">
                            {campaigns.map((camp) => (
                                <div
                                    key={camp.label}
                                    className="flex flex-wrap items-center gap-3 rounded-xl border border-surface-700 bg-base-300/50 px-3.5 py-2.5"
                                >
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-bold text-white">
                                                {camp.label}
                                            </span>
                                            {camp.managed ? (
                                                <span
                                                    className={`badge badge-xs font-bold ${
                                                        camp.managed.isActive
                                                            ? 'badge-success text-black'
                                                            : 'badge-warning text-black'
                                                    }`}
                                                >
                                                    {camp.managed.isActive ? 'Activa' : 'Pausada'}
                                                </span>
                                            ) : (
                                                <span className="badge badge-xs badge-ghost text-[10px]">
                                                    Histórica
                                                </span>
                                            )}
                                        </div>
                                        {camp.managed?.description && (
                                            <div className="text-[11px] text-base-content/70 truncate max-w-xs">
                                                {camp.managed.description}
                                            </div>
                                        )}
                                        <div className="text-[11px] text-base-content/60">
                                            {camp.active} activas · {camp.disabled} pausadas · {camp.claimed} reclamadas
                                        </div>
                                    </div>
                                    {canManage && (
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                disabled={busyCampaign === camp.label}
                                                onClick={() => handleToggleCampaign(camp.label, true)}
                                                aria-label={`Activar campaña ${camp.label}`}
                                                className="btn btn-xs btn-success text-black font-bold gap-1"
                                            >
                                                <FontAwesomeIcon icon={faPlay} />
                                                Lanzar
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busyCampaign === camp.label}
                                                onClick={() => handleToggleCampaign(camp.label, false)}
                                                aria-label={`Pausar campaña ${camp.label}`}
                                                className="btn btn-xs btn-warning text-black font-bold gap-1"
                                            >
                                                <FontAwesomeIcon icon={faPause} />
                                                Pausar
                                            </button>
                                            {camp.managed && (
                                                <>
                                                    <button
                                                        type="button"
                                                        disabled={busyCampaign === camp.label}
                                                        onClick={() => openEditCampaignForm(camp.managed!)}
                                                        aria-label={`Editar campaña ${camp.label}`}
                                                        title="Editar campaña"
                                                        className="btn btn-xs btn-ghost"
                                                    >
                                                        <FontAwesomeIcon icon={faPen} />
                                                    </button>
                                                    {isSuperadmin && (
                                                        <button
                                                            type="button"
                                                            disabled={busyCampaign === camp.label}
                                                            onClick={() =>
                                                                handleDeleteCampaign(camp.managed!, camp.claimed)
                                                            }
                                                            aria-label={`Eliminar campaña ${camp.label}`}
                                                            title="Solo Superadmin: eliminar campaña (las keys ya ganadas se conservan)"
                                                            className="btn btn-xs btn-ghost text-error"
                                                        >
                                                            <FontAwesomeIcon icon={faTrash} />
                                                        </button>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                {/* Create / Edit Form + Live Preview */}
                {showForm && canManage && (
                    <section className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-5">
                        <div className="flex items-center justify-between border-b border-surface-700 pb-3">
                            <h2 className="text-sm font-black uppercase tracking-wider text-white">
                                {editingDropId !== null ? 'Editar Key Oculta' : 'Crear Nueva Key Oculta'}
                            </h2>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowForm(false);
                                    resetForm();
                                }}
                                className="btn btn-ghost btn-xs"
                            >
                                Cancelar
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                            {/* Left: Form fields */}
                            <div className="xl:col-span-8 space-y-4">
                                {/* Host Game Picker */}
                                <div className="rounded-xl border border-surface-700 bg-base-300/35 p-4 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <label className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-2">
                                            <FontAwesomeIcon icon={faGamepad} className="text-accent-teal" />
                                            <span>1. Juego Anfitrión (donde se esconde la caja)</span>
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => setUseCustomSlug((v) => !v)}
                                            className="btn btn-ghost btn-xs text-accent-teal"
                                        >
                                            {useCustomSlug ? 'Elegir del catálogo' : 'Escribir slug manual'}
                                        </button>
                                    </div>

                                    {!useCustomSlug && data.catalogGames.length > 0 ? (
                                        <div className="space-y-2">
                                            <div className="relative">
                                                <FontAwesomeIcon
                                                    icon={faSearch}
                                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-base-content/50"
                                                />
                                                <input
                                                    type="text"
                                                    value={hostGameSearch}
                                                    onInput={(e) =>
                                                        setHostGameSearch((e.currentTarget as HTMLInputElement).value)
                                                    }
                                                    placeholder="Buscar juego en el catálogo cacheado..."
                                                    className="input input-bordered input-sm w-full pl-8 bg-base-200"
                                                />
                                            </div>
                                            <select
                                                value={hostGameSlug}
                                                onChange={(e) => {
                                                    const slug = (e.currentTarget as HTMLSelectElement).value;
                                                    const match = data.catalogGames.find((g) => g.slug === slug);
                                                    if (match) handleSelectCatalogGame(match);
                                                }}
                                                className="select select-bordered select-sm w-full bg-base-200"
                                            >
                                                <option value="">-- Selecciona un juego anfitrión --</option>
                                                {catalogOptions.map((g) => (
                                                    <option key={g.id} value={g.slug}>
                                                        {g.title} ({g.slug})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                            <div>
                                                <label className="label text-[11px] font-bold">
                                                    Slug del juego anfitrión *
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={hostGameSlug}
                                                    onInput={(e) =>
                                                        setHostGameSlug((e.currentTarget as HTMLInputElement).value)
                                                    }
                                                    placeholder="ej: mi-juego-venezolano"
                                                    className="input input-bordered input-sm w-full bg-base-200 font-mono"
                                                />
                                            </div>
                                            <div>
                                                <label className="label text-[11px] font-bold">
                                                    Nombre visible del juego anfitrión
                                                </label>
                                                <input
                                                    type="text"
                                                    value={hostGameTitle}
                                                    onInput={(e) =>
                                                        setHostGameTitle((e.currentTarget as HTMLInputElement).value)
                                                    }
                                                    placeholder="ej: Mi Juego Venezolano"
                                                    className="input input-bordered input-sm w-full bg-base-200"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {hostGameSlug && (
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                                            <span className="text-base-content/70">
                                                Ruta pública:{' '}
                                                <code className="font-mono text-accent-teal">/game/{hostGameSlug}</code>
                                            </span>
                                            {selectedCatalogGame && (
                                                <button
                                                    type="button"
                                                    onClick={handleUseHostAsPrize}
                                                    className="btn btn-xs btn-outline btn-accent gap-1.5"
                                                >
                                                    <FontAwesomeIcon icon={faWandMagicSparkles} />
                                                    Usar este juego como premio
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Prize & Key Info */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    <div>
                                        <label className="label text-xs font-bold">
                                            Juego que se gana (Premio) *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={prizeTitle}
                                            onInput={(e) =>
                                                setPrizeTitle((e.currentTarget as HTMLInputElement).value)
                                            }
                                            placeholder="ej: Hades II / Hollow Knight / Juego Sorpresa"
                                            className="input input-bordered input-sm w-full bg-base-300/60"
                                        />
                                    </div>
                                    <div>
                                        <label className="label text-xs font-bold">
                                            Plataforma de canje *
                                        </label>
                                        <select
                                            value={redeemPlatform}
                                            onChange={(e) =>
                                                setRedeemPlatform(
                                                    (e.currentTarget as HTMLSelectElement).value as LootRedeemPlatform
                                                )
                                            }
                                            className="select select-bordered select-sm w-full bg-base-300/60"
                                        >
                                            {PLATFORM_OPTIONS.map((opt) => (
                                                <option key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    <div>
                                        <label className="label text-xs font-bold">
                                            Serial KEY para reclamar *
                                        </label>
                                        <div className="join w-full">
                                            <input
                                                type={showFormSerial ? 'text' : 'password'}
                                                required
                                                value={serialKey}
                                                onInput={(e) =>
                                                    setSerialKey((e.currentTarget as HTMLInputElement).value)
                                                }
                                                placeholder="XXXXX-XXXXX-XXXXX"
                                                className="input input-bordered input-sm join-item flex-1 bg-base-300/60 font-mono"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowFormSerial((v) => !v)}
                                                className="btn btn-sm join-item border-surface-700"
                                                aria-label={showFormSerial ? 'Ocultar serial' : 'Mostrar serial'}
                                            >
                                                <FontAwesomeIcon icon={showFormSerial ? faEyeSlash : faEye} />
                                            </button>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="label text-xs font-bold">
                                            URL de imagen / carátula 2:3 (opcional)
                                        </label>
                                        <input
                                            type="url"
                                            value={prizeImageUrl}
                                            onInput={(e) =>
                                                setPrizeImageUrl((e.currentTarget as HTMLInputElement).value)
                                            }
                                            placeholder="https://... (ideal 600×900)"
                                            className="input input-bordered input-sm w-full bg-base-300/60"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="label text-xs font-bold">
                                        URL del logo para estampar en el CD 3D (PNG transparente, opcional)
                                    </label>
                                    <div className="flex flex-wrap items-center gap-3">
                                        <input
                                            type="url"
                                            value={prizeLogoUrl}
                                            onInput={(e) =>
                                                setPrizeLogoUrl((e.currentTarget as HTMLInputElement).value)
                                            }
                                            placeholder="https://shared.fastly.steamstatic.com/.../logo_2x.png"
                                            className="input input-bordered input-sm flex-1 min-w-[220px] bg-base-300/60"
                                        />
                                        {prizeLogoUrl.trim() && (
                                            <div className="h-10 px-3 rounded-xl border border-surface-700 bg-base-300/70 flex items-center justify-center">
                                                <img
                                                    src={prizeLogoUrl.trim()}
                                                    alt="Vista previa logo CD"
                                                    className="max-h-7 max-w-[140px] object-contain"
                                                />
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    <div>
                                        <label className="label text-xs font-bold">
                                            URL directa de canje (opcional)
                                        </label>
                                        <input
                                            type="url"
                                            value={redeemUrl}
                                            onInput={(e) =>
                                                setRedeemUrl((e.currentTarget as HTMLInputElement).value)
                                            }
                                            placeholder="Por defecto usa la de la plataforma (ej. Steam)"
                                            className="input input-bordered input-sm w-full bg-base-300/60"
                                        />
                                    </div>
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <label className="label text-xs font-bold">
                                                Campaña / Charla (opcional)
                                            </label>
                                            <button
                                                type="button"
                                                onClick={openCreateCampaignForm}
                                                className="btn btn-ghost btn-xs text-accent-teal"
                                            >
                                                + Nueva campaña
                                            </button>
                                        </div>
                                        <select
                                            aria-label="Campaña o charla"
                                            value={campaignLabel}
                                            onChange={(e) =>
                                                setCampaignLabel(
                                                    (e.currentTarget as HTMLSelectElement).value
                                                )
                                            }
                                            className="select select-bordered select-sm w-full bg-base-300/60"
                                        >
                                            <option value="">Sin campaña (key suelta)</option>
                                            {managedCampaigns.map((camp) => (
                                                <option key={camp.id} value={camp.name}>
                                                    {camp.name} {camp.isActive ? '' : '(Pausada)'}
                                                </option>
                                            ))}
                                            {campaignLabel.trim() &&
                                                !managedCampaigns.some(
                                                    (c) =>
                                                        c.name.toLowerCase() ===
                                                        campaignLabel.trim().toLowerCase()
                                                ) && (
                                                    <option value={campaignLabel.trim()}>
                                                        {campaignLabel.trim()} (Histórica)
                                                    </option>
                                                )}
                                        </select>
                                    </div>
                                </div>

                                <div>
                                    <label className="label text-xs font-bold">
                                        Mensaje al recibir el juego
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={claimMessage}
                                        onInput={(e) =>
                                            setClaimMessage((e.currentTarget as HTMLTextAreaElement).value)
                                        }
                                        placeholder="¡Gracias por venir a la charla! Disfruta este juegazo."
                                        className="textarea textarea-bordered w-full bg-base-300/60 text-sm"
                                    />
                                </div>

                                {/* Visual & Interactive Settings */}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <div>
                                        <label className="label text-xs font-bold">Color de tarjeta</label>
                                        <div className="flex items-center gap-2">
                                            <input
                                                type="color"
                                                value={/^#[0-9a-fA-F]{6}$/.test(cardColor) ? cardColor : '#FFD02B'}
                                                onInput={(e) =>
                                                    setCardColor((e.currentTarget as HTMLInputElement).value.toUpperCase())
                                                }
                                                className="w-10 h-8 rounded cursor-pointer border border-surface-700 bg-transparent"
                                            />
                                            <input
                                                type="text"
                                                value={cardColor}
                                                onInput={(e) =>
                                                    setCardColor((e.currentTarget as HTMLInputElement).value)
                                                }
                                                className="input input-bordered input-sm flex-1 bg-base-300/60 font-mono"
                                            />
                                        </div>
                                        <div className="flex gap-1.5 mt-2">
                                            {COLOR_SWATCHES.map((hex) => (
                                                <button
                                                    key={hex}
                                                    type="button"
                                                    onClick={() => setCardColor(hex)}
                                                    className="w-5 h-5 rounded-full border border-white/30 cursor-pointer"
                                                    style={{ backgroundColor: hex }}
                                                    aria-label={`Elegir color ${hex}`}
                                                />
                                            ))}
                                        </div>
                                    </div>

                                    <div>
                                        <label className="label text-xs font-bold">
                                            Etiqueta misteriosa (antes de abrir)
                                        </label>
                                        <input
                                            type="text"
                                            value={teaserLabel}
                                            onInput={(e) =>
                                                setTeaserLabel((e.currentTarget as HTMLInputElement).value)
                                            }
                                            placeholder="Carcasa Misteriosa"
                                            className="input input-bordered input-sm w-full bg-base-300/60"
                                        />
                                    </div>

                                    <div>
                                        <label className="label text-xs font-bold">
                                            Clicks para romper sello ({clicksRequired})
                                        </label>
                                        <input
                                            type="range"
                                            min={3}
                                            max={10}
                                            value={clicksRequired}
                                            onInput={(e) =>
                                                setClicksRequired(
                                                    Number((e.currentTarget as HTMLInputElement).value)
                                                )
                                            }
                                            className="range range-primary range-sm mt-1"
                                        />
                                        <div className="flex justify-between text-[10px] text-base-content/50 px-1">
                                            <span>3</span>
                                            <span>5</span>
                                            <span>10</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Expiration & Visibility */}
                                <div className="rounded-xl border border-surface-700 bg-base-300/35 p-4 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <label className="flex items-center gap-2.5 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                className="toggle toggle-sm toggle-warning"
                                                checked={hasExpiration}
                                                onChange={(e) =>
                                                    setHasExpiration((e.currentTarget as HTMLInputElement).checked)
                                                }
                                            />
                                            <span className="text-xs font-bold text-white">
                                                Configurar tiempo de expiración
                                            </span>
                                        </label>

                                        <label className="flex items-center gap-2.5 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                className="toggle toggle-sm toggle-success"
                                                checked={isEnabled}
                                                onChange={(e) =>
                                                    setIsEnabled((e.currentTarget as HTMLInputElement).checked)
                                                }
                                            />
                                            <span className="text-xs font-bold text-white">
                                                Activa para reclamar ahora
                                            </span>
                                        </label>
                                    </div>

                                    {hasExpiration && (
                                        <div className="flex flex-wrap items-center gap-2 pt-1">
                                            <input
                                                type="datetime-local"
                                                value={expiresLocal}
                                                onInput={(e) =>
                                                    setExpiresLocal((e.currentTarget as HTMLInputElement).value)
                                                }
                                                className="input input-bordered input-sm bg-base-200"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => applyExpirationPreset(1)}
                                                className="btn btn-xs btn-outline"
                                            >
                                                +1h
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => applyExpirationPreset(3)}
                                                className="btn btn-xs btn-outline"
                                            >
                                                +3h
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => applyExpirationPreset(24)}
                                                className="btn btn-xs btn-outline"
                                            >
                                                +24h
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => applyExpirationPreset(24 * 7)}
                                                className="btn btn-xs btn-outline"
                                            >
                                                +7d
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <div className="flex justify-end gap-2 pt-2">
                                    <button
                                        type="submit"
                                        disabled={submitting || !hostGameSlug.trim()}
                                        className="btn btn-primary btn-sm rounded-xl font-bold gap-2"
                                    >
                                        <FontAwesomeIcon icon={faFloppyDisk} />
                                        <span>
                                            {submitting
                                                ? 'Guardando...'
                                                : editingDropId !== null
                                                    ? 'Guardar cambios'
                                                    : 'Guardar Key Oculta'}
                                        </span>
                                    </button>
                                </div>
                            </div>

                            {/* Right: Live Card Preview */}
                            <div className="xl:col-span-4 space-y-3">
                                <div className="text-xs font-black uppercase tracking-wider text-base-content/60">
                                    Vista Previa de Tarjeta Ganadora
                                </div>
                                <div
                                    className="rounded-2xl border bg-base-300/80 overflow-hidden shadow-xl transition-colors"
                                    style={{
                                        borderColor: /^#[0-9a-fA-F]{6}$/.test(cardColor)
                                            ? cardColor
                                            : '#FFD02B',
                                    }}
                                >
                                    <div
                                        className="h-2 w-full"
                                        style={{
                                            backgroundColor: /^#[0-9a-fA-F]{6}$/.test(cardColor)
                                                ? cardColor
                                                : '#FFD02B',
                                        }}
                                    />
                                    <div className="p-4 space-y-3">
                                        {prizeImageUrl ? (
                                            <img
                                                src={prizeImageUrl}
                                                alt={prizeTitle || 'Vista previa'}
                                                className="w-full h-36 object-cover rounded-xl border border-white/10"
                                            />
                                        ) : (
                                            <div className="w-full h-36 rounded-xl border border-dashed border-surface-700 flex items-center justify-center text-xs text-base-content/50">
                                                Sin imagen configurada (usará carátula 3D generada)
                                            </div>
                                        )}

                                        <div className="flex items-center justify-between gap-2">
                                            <span
                                                className="badge badge-sm font-black uppercase text-black"
                                                style={{
                                                    backgroundColor: /^#[0-9a-fA-F]{6}$/.test(cardColor)
                                                        ? cardColor
                                                        : '#FFD02B',
                                                }}
                                            >
                                                {getPlatformLabel(redeemPlatform)}
                                            </span>
                                            <span className="text-[11px] text-base-content/60">
                                                {clicksRequired} clicks 3D
                                            </span>
                                        </div>

                                        <div>
                                            <div className="text-base font-black text-white">
                                                {prizeTitle.trim() || 'Título del juego premio'}
                                            </div>
                                            <p className="text-xs text-base-content/75 mt-1">
                                                {claimMessage.trim() || DEFAULT_FORM_MESSAGE}
                                            </p>
                                        </div>

                                        <div className="rounded-xl bg-base-100/80 border border-surface-700 px-3 py-2 flex items-center justify-between">
                                            <code className="font-mono text-xs text-white truncate">
                                                {serialKey.trim()
                                                    ? showFormSerial
                                                        ? serialKey.trim()
                                                        : maskKeyDisplay(serialKey)
                                                    : 'XXXXX-XXXXX-XXXXX'}
                                            </code>
                                            <span className="text-[10px] font-bold uppercase text-accent-teal">
                                                Copiar
                                            </span>
                                        </div>

                                        <div className="text-[11px] text-base-content/60 flex items-center justify-between">
                                            <span>Caja: {teaserLabel || 'Carcasa Misteriosa'}</span>
                                            <span>
                                                {hasExpiration && expiresLocal
                                                    ? `Expira: ${formatDateTime(fromDatetimeLocalValue(expiresLocal))}`
                                                    : 'Sin expiración'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </form>
                    </section>
                )}

                {/* Tabs & Filters */}
                <section className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-700 pb-3">
                        <div className="join">
                            <button
                                type="button"
                                onClick={() => setActiveTab('drops')}
                                className={`join-item btn btn-sm font-bold ${
                                    activeTab === 'drops' ? 'btn-primary' : 'btn-ghost bg-base-300/60'
                                }`}
                            >
                                Keys y Cajas Ocultas ({data.lootDrops.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab('claims')}
                                className={`join-item btn btn-sm font-bold ${
                                    activeTab === 'claims' ? 'btn-primary' : 'btn-ghost bg-base-300/60'
                                }`}
                            >
                                Historial de Ganadores ({data.lootClaims.length})
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                type="text"
                                value={search}
                                onInput={(e) => setSearch((e.currentTarget as HTMLInputElement).value)}
                                placeholder="Buscar juego, premio, campaña o ganador..."
                                className="input input-bordered input-sm bg-base-300/60 w-64"
                            />
                            {activeTab === 'drops' && (
                                <>
                                    <select
                                        value={statusFilter}
                                        onChange={(e) =>
                                            setStatusFilter(
                                                (e.currentTarget as HTMLSelectElement).value as
                                                    | 'all'
                                                    | LootDropStatus
                                            )
                                        }
                                        className="select select-bordered select-sm bg-base-300/60"
                                    >
                                        <option value="all">Todos los estados</option>
                                        <option value="active">Activas</option>
                                        <option value="disabled">Pausadas</option>
                                        <option value="claimed">Reclamadas</option>
                                        <option value="expired">Expiradas</option>
                                    </select>
                                    {campaigns.length > 0 && (
                                        <select
                                            value={campaignFilter}
                                            onChange={(e) =>
                                                setCampaignFilter(
                                                    (e.currentTarget as HTMLSelectElement).value
                                                )
                                            }
                                            className="select select-bordered select-sm bg-base-300/60"
                                        >
                                            <option value="all">Todas las campañas</option>
                                            {campaigns.map((c) => (
                                                <option key={c.label} value={c.label}>
                                                    {c.label}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    {activeTab === 'drops' ? (
                        filteredDrops.length === 0 ? (
                            <div className="py-12 text-center text-sm text-base-content/60">
                                No hay keys ocultas que coincidan con el filtro actual.
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="table table-sm">
                                    <thead>
                                        <tr>
                                            <th>Juego Anfitrión</th>
                                            <th>Premio & Plataforma</th>
                                            <th>Serial KEY</th>
                                            <th>Expiración</th>
                                            <th>Estado</th>
                                            <th className="text-right">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredDrops.map((drop) => {
                                            const effStatus = getEffectiveDropStatus(drop, nowMs);
                                            const meta = STATUS_META[effStatus];
                                            const isRevealed = Boolean(revealedIds[drop.id]);
                                            const isBusy = busyId === drop.id;
                                            return (
                                                <tr key={drop.id}>
                                                    <td>
                                                        <div className="font-bold text-white">
                                                            {drop.hostGameTitle}
                                                        </div>
                                                        <div className="flex items-center gap-2 text-[11px] text-base-content/60">
                                                            <span className="font-mono">/game/{drop.hostGameSlug}</span>
                                                            <ExternalLink
                                                                href={`${MAIN_SITE_URL}/game/${drop.hostGameSlug}`}
                                                                className="text-accent-teal hover:underline inline-flex items-center gap-1"
                                                            >
                                                                <span>Abrir</span>
                                                                <FontAwesomeIcon icon={faArrowUpRightFromSquare} />
                                                            </ExternalLink>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <div className="flex items-center gap-2.5">
                                                            <span
                                                                className="w-3 h-8 rounded-full flex-shrink-0"
                                                                style={{ backgroundColor: drop.cardColor }}
                                                            />
                                                            {drop.prizeImageUrl && (
                                                                <img
                                                                    src={drop.prizeImageUrl}
                                                                    alt={drop.prizeTitle}
                                                                    className="w-10 h-10 rounded-lg object-cover border border-surface-700 flex-shrink-0"
                                                                />
                                                            )}
                                                            <div className="min-w-0">
                                                                <div className="font-bold text-white truncate max-w-[200px]">
                                                                    {drop.prizeTitle}
                                                                </div>
                                                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-base-content/65">
                                                                    <span className="badge badge-xs badge-ghost">
                                                                        {getPlatformLabel(drop.redeemPlatform)}
                                                                    </span>
                                                                    {drop.campaignLabel && (
                                                                        <span className="badge badge-xs badge-outline text-accent-teal">
                                                                            {drop.campaignLabel}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <div className="flex items-center gap-1.5">
                                                            <code className="font-mono text-xs text-white bg-base-300/70 px-2 py-1 rounded">
                                                                {isRevealed
                                                                    ? drop.serialKey
                                                                    : maskKeyDisplay(drop.serialKey)}
                                                            </code>
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleReveal(drop.id)}
                                                                className="btn btn-ghost btn-xs"
                                                                aria-label={isRevealed ? 'Ocultar key' : 'Revelar key'}
                                                            >
                                                                <FontAwesomeIcon
                                                                    icon={isRevealed ? faEyeSlash : faEye}
                                                                />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleCopySerial(drop.id, drop.serialKey)}
                                                                className="btn btn-ghost btn-xs text-accent-teal"
                                                                aria-label="Copiar key"
                                                            >
                                                                <FontAwesomeIcon
                                                                    icon={copiedId === drop.id ? faCheck : faCopy}
                                                                />
                                                            </button>
                                                        </div>
                                                    </td>
                                                    <td className="text-xs text-base-content/75">
                                                        {drop.expiresAtMs > 0 ? (
                                                            <span className="inline-flex items-center gap-1">
                                                                <FontAwesomeIcon icon={faClock} />
                                                                {formatDateTime(drop.expiresAtMs)}
                                                            </span>
                                                        ) : (
                                                            <span className="text-base-content/50">Sin límite</span>
                                                        )}
                                                    </td>
                                                    <td>
                                                        <div className="space-y-1">
                                                            <span className={`badge badge-xs font-bold ${meta.badgeClass}`}>
                                                                {meta.label}
                                                            </span>
                                                            {drop.status === 'claimed' && drop.claimedByName && (
                                                                <div className="text-[11px] text-base-content/70">
                                                                    Por: <strong className="text-white">{drop.claimedByName}</strong>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="text-right">
                                                        {canManage && (
                                                            <div className="inline-flex items-center gap-1">
                                                                {drop.status !== 'claimed' ? (
                                                                    <>
                                                                        {(() => {
                                                                            const magic = magicLinksByDropId.get(drop.id);
                                                                            const magicUrl = magic?.isActive
                                                                                ? buildMagicLinkUrl(magic.token)
                                                                                : '';
                                                                            const isMagicCopied = copiedId === `magic-${drop.id}`;
                                                                            return magicUrl ? (
                                                                                <>
                                                                                    <button
                                                                                        type="button"
                                                                                        disabled={isBusy}
                                                                                        onClick={() => handleCreateAndCopyMagicLink(drop)}
                                                                                        aria-label={`Copiar Magic Link de ${drop.prizeTitle}`}
                                                                                        title="Copiar Magic Link para enviar por WhatsApp o correo (funciona incluso pausada)"
                                                                                        className="btn btn-xs btn-outline border-accent-teal/50 text-accent-teal gap-1"
                                                                                    >
                                                                                        <FontAwesomeIcon
                                                                                            icon={isMagicCopied ? faCheck : faLink}
                                                                                        />
                                                                                        <span>{isMagicCopied ? 'Copiado' : 'Link'}</span>
                                                                                    </button>
                                                                                    <a
                                                                                        href={buildWhatsAppShareUrl(magicUrl)}
                                                                                        target="_blank"
                                                                                        rel="noopener noreferrer"
                                                                                        aria-label={`Enviar Magic Link de ${drop.prizeTitle} por WhatsApp`}
                                                                                        title="Compartir Magic Link por WhatsApp"
                                                                                        className="btn btn-xs btn-ghost text-success"
                                                                                    >
                                                                                        <FontAwesomeIcon icon={faShareNodes} />
                                                                                    </a>
                                                                                    <button
                                                                                        type="button"
                                                                                        disabled={isBusy}
                                                                                        onClick={() => handleRevokeMagicLink(drop)}
                                                                                        aria-label={`Revocar Magic Link de ${drop.prizeTitle}`}
                                                                                        title="Revocar Magic Link"
                                                                                        className="btn btn-xs btn-ghost text-warning"
                                                                                    >
                                                                                        <FontAwesomeIcon icon={faXmark} />
                                                                                    </button>
                                                                                </>
                                                                            ) : (
                                                                                <button
                                                                                    type="button"
                                                                                    disabled={isBusy}
                                                                                    onClick={() => handleCreateAndCopyMagicLink(drop)}
                                                                                    aria-label={`Generar Magic Link de ${drop.prizeTitle}`}
                                                                                    title="Generar y copiar Magic Link para enviar por WhatsApp o correo (funciona incluso pausada)"
                                                                                    className="btn btn-xs btn-ghost text-accent-teal gap-1"
                                                                                >
                                                                                    <FontAwesomeIcon icon={faLink} />
                                                                                    <span>Magic Link</span>
                                                                                </button>
                                                                            );
                                                                        })()}
                                                                        <button
                                                                            type="button"
                                                                            disabled={isBusy}
                                                                            onClick={() => handleToggleDropEnabled(drop)}
                                                                            className="btn btn-ghost btn-xs"
                                                                            title={drop.isEnabled ? 'Pausar' : 'Activar'}
                                                                        >
                                                                            <FontAwesomeIcon
                                                                                icon={drop.isEnabled ? faPause : faPlay}
                                                                            />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            disabled={isBusy}
                                                                            onClick={() => openEditForm(drop)}
                                                                            className="btn btn-ghost btn-xs"
                                                                            title="Editar"
                                                                        >
                                                                            <FontAwesomeIcon icon={faPen} />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            disabled={isBusy}
                                                                            onClick={() => handleDeleteDrop(drop)}
                                                                            className="btn btn-ghost btn-xs text-error"
                                                                            title="Eliminar"
                                                                        >
                                                                            <FontAwesomeIcon icon={faTrash} />
                                                                        </button>
                                                                    </>
                                                                ) : isSuperadmin ? (
                                                                    <button
                                                                        type="button"
                                                                        disabled={isBusy}
                                                                        onClick={() => handleDeleteDrop(drop)}
                                                                        aria-label={`Eliminar key reclamada ${drop.prizeTitle}`}
                                                                        className="btn btn-ghost btn-xs text-error"
                                                                        title="Solo Superadmin: eliminar key reclamada y su registro de ganador"
                                                                    >
                                                                        <FontAwesomeIcon icon={faTrash} />
                                                                    </button>
                                                                ) : (
                                                                    <span
                                                                        className="text-[11px] font-semibold text-base-content/50 px-1.5"
                                                                        title="Solo los superadministradores pueden eliminar una key ya reclamada"
                                                                    >
                                                                        Protegida
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )
                    ) : filteredClaims.length === 0 ? (
                        <div className="py-12 text-center text-sm text-base-content/60">
                            Aún nadie ha reclamado una caja misteriosa.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="table table-sm">
                                <thead>
                                    <tr>
                                        <th>Ganador</th>
                                        <th>Juego Anfitrión</th>
                                        <th>Premio Ganado</th>
                                        <th>KEY</th>
                                        <th>Reclamado</th>
                                        <th>Caja 3D</th>
                                        {isSuperadmin && <th className="text-right">Superadmin</th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredClaims.map((claim) => {
                                        const isRevealed = Boolean(revealedIds[`claim-${claim.id}`]);
                                        const isClaimBusy = busyId === `claim-${claim.id}`;
                                        return (
                                            <tr key={claim.id}>
                                                <td>
                                                    <div className="font-bold text-white">{claim.claimerName}</div>
                                                    <div className="font-mono text-[10px] text-base-content/50">
                                                        {claim.claimerId.slice(0, 14)}…
                                                    </div>
                                                </td>
                                                <td>
                                                    <div className="text-xs font-bold text-white">
                                                        {claim.hostGameTitle}
                                                    </div>
                                                    <div className="font-mono text-[11px] text-base-content/60">
                                                        /game/{claim.hostGameSlug}
                                                    </div>
                                                </td>
                                                <td>
                                                    <div className="font-bold text-white">{claim.prizeTitle}</div>
                                                    <span className="badge badge-xs badge-ghost">
                                                        {getPlatformLabel(claim.redeemPlatform)}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className="flex items-center gap-1.5">
                                                        <code className="font-mono text-xs text-white">
                                                            {isRevealed
                                                                ? claim.serialKey
                                                                : maskKeyDisplay(claim.serialKey)}
                                                        </code>
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleReveal(`claim-${claim.id}`)}
                                                            className="btn btn-ghost btn-xs"
                                                        >
                                                            <FontAwesomeIcon
                                                                icon={isRevealed ? faEyeSlash : faEye}
                                                            />
                                                        </button>
                                                    </div>
                                                </td>
                                                <td className="text-xs text-base-content/75">
                                                    {formatDateTime(claim.claimedAtMs)}
                                                </td>
                                                <td>
                                                    {claim.openedAtMs > 0 ? (
                                                        <span className="badge badge-xs badge-success text-black font-bold gap-1">
                                                            <FontAwesomeIcon icon={faBoxOpen} />
                                                            Abierta
                                                        </span>
                                                    ) : (
                                                        <span className="badge badge-xs badge-warning text-black font-bold">
                                                            Sin abrir
                                                        </span>
                                                    )}
                                                </td>
                                                {isSuperadmin && (
                                                    <td className="text-right">
                                                        <button
                                                            type="button"
                                                            disabled={isClaimBusy}
                                                            onClick={() => handleDeleteClaim(claim)}
                                                            aria-label={`Eliminar premio ganado ${claim.prizeTitle}`}
                                                            title="Solo Superadmin: eliminar premio de prueba de las métricas"
                                                            className="btn btn-ghost btn-xs text-error"
                                                        >
                                                            <FontAwesomeIcon icon={faTrash} />
                                                        </button>
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </div>
        </PermissionGate>
    );
};

export default LootDropsAdminPage;
