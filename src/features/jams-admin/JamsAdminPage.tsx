import { useEffect, useMemo, useState } from 'preact/hooks';
import { RoutableProps } from 'preact-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faArrowUpRightFromSquare,
    faCheck,
    faCodeCompare,
    faDatabase,
    faEye,
    faLayerGroup,
    faMagnifyingGlass,
    faPen,
    faPlus,
    faRotate,
    faShieldHalved,
    faStar,
    faTrash,
    faTrophy,
    faUserGroup,
    faUserPlus,
    faUsers,
    faXmark,
} from '@fortawesome/free-solid-svg-icons';
import {
    useBackoffice,
    type AdminUserRow,
    type JamEventAdminRow,
    type JamPublicationStatus,
} from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { MAIN_SITE_URL } from '@/spacetimedb/config';
import { PermissionGate } from '@/common/components/layout/PermissionGate';
import { ExternalLink } from '@/common/components/ExternalLink';
import { useFeedbackToast } from '@/common/components/ui/Toast';
import {
    HEX_IDENTITY_RE,
    computeJamDiff,
    formatShortIdentity,
    parseJamSections,
} from './jamDiff';

type TabKey = 'moderation' | 'collaborators' | 'governance' | 'organizers';
type StatusFilter = 'pending_review' | 'all' | JamPublicationStatus;
type DirectPublicationStatus = 'published' | 'draft' | 'archived';

const PUB_STATUS_BADGE: Record<JamPublicationStatus, { label: string; cls: string }> = {
    draft: { label: 'Borrador', cls: 'border-vj-border bg-vj-surface-2 text-vj-text-soft' },
    pending_review: { label: 'En revisión', cls: 'border-vj-yellow/50 bg-vj-yellow/15 text-vj-yellow' },
    published: { label: 'Publicada', cls: 'border-vj-lime/50 bg-vj-lime/15 text-vj-lime' },
    rejected: { label: 'Rechazada', cls: 'border-vj-red/50 bg-vj-red/15 text-[#FF8A95]' },
    archived: { label: 'Archivada', cls: 'border-vj-border bg-vj-bg-deep text-vj-muted' },
};

const EVENT_STATUS_LABELS: Record<string, string> = {
    upcoming: 'Próximamente',
    open: 'Inscripciones abiertas',
    active: 'En curso',
    voting: 'En votación',
    ended: 'Finalizada',
};

function toDirectStatus(status: JamPublicationStatus): DirectPublicationStatus {
    if (status === 'draft' || status === 'archived') return status;
    return 'published';
}

const JamsAdminPage = (_props: RoutableProps) => {
    const {
        data,
        can,
        acquireDomain,
        adminReviewJamEvent,
        adminSetJamPublicationStatus,
        adminUpdateJamGovernance,
        adminReassignJamOwner,
        adminDeleteJamEvent,
        adminEnsureLegacyJamsSeeded,
        addJamOrganizer,
        removeJamOrganizer,
        assignUserRole,
        removeUserRole,
        triggerStaticBuildDispatch,
    } = useBackoffice();

    useEffect(() => {
        if (!acquireDomain) return;
        return acquireDomain('jamPublishedSnapshots');
    }, [acquireDomain]);

    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Game Jams actualizado',
        errorTitle: 'Error en Game Jams',
    });

    const canModerate = can(PERMISSIONS.JAM_MODERATE_PAGES);
    const canEditAny = can(PERMISSIONS.JAM_EDIT_ANY_PAGE);
    const canDeleteAny = can(PERMISSIONS.JAM_DELETE_ANY_PAGE);
    const canManageOrganizers = can(PERMISSIONS.JAM_MANAGE_ORGANIZERS);
    const canManageRoles = can(PERMISSIONS.SYSTEM_MANAGE_ROLES);
    const canSyncSheets = can(PERMISSIONS.CATALOG_SYNC_SHEETS);

    const jamEvents = data.jamEvents ?? [];
    const jamOrganizers = data.jamOrganizers ?? [];
    const jamPublishedSnapshots = data.jamPublishedSnapshots ?? [];
    const adminUsers = data.adminUsers ?? [];
    const adminUserRoles = data.adminUserRoles ?? [];
    const jamCollections = data.jamCollections ?? [];

    const pendingCount = useMemo(
        () => jamEvents.filter((j) => j.publicationStatus === 'pending_review').length,
        [jamEvents]
    );

    const [activeTab, setActiveTab] = useState<TabKey>('moderation');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>(() =>
        pendingCount > 0 ? 'pending_review' : 'all'
    );
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedJamId, setSelectedJamId] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    // Moderation form state
    const [reviewNotes, setReviewNotes] = useState('');
    const [triggerBuildOnApprove, setTriggerBuildOnApprove] = useState(false);
    const [directStatus, setDirectStatus] = useState<DirectPublicationStatus>('published');

    // Governance form state
    const [govFeatured, setGovFeatured] = useState(false);
    const [govSortPriority, setGovSortPriority] = useState('0');
    const [govJamOrgUid, setGovJamOrgUid] = useState('');

    // Owner & Collaborators tab state
    const [ownerSearch, setOwnerSearch] = useState('');
    const [newOwnerSelect, setNewOwnerSelect] = useState('');
    const [newOwnerHex, setNewOwnerHex] = useState('');
    const [memberSearch, setMemberSearch] = useState('');
    const [newMemberSelect, setNewMemberSelect] = useState('');
    const [newMemberHex, setNewMemberHex] = useState('');
    const [newMemberRole, setNewMemberRole] = useState<'co_organizer' | 'editor'>('co_organizer');
    const [grantJamRoleOnAdd, setGrantJamRoleOnAdd] = useState(false);

    // Organizers RBAC tab state
    const [rbacUserSearch, setRbacUserSearch] = useState('');
    const [rbacUserSelect, setRbacUserSelect] = useState('');

    const usersById = useMemo(() => {
        const map = new Map<string, AdminUserRow>();
        for (const u of adminUsers) {
            map.set(u.id.toLowerCase(), u);
        }
        return map;
    }, [adminUsers]);

    const publishedByJamId = useMemo(() => {
        const map = new Map<string, (typeof jamPublishedSnapshots)[number]>();
        for (const snap of jamPublishedSnapshots) {
            map.set(snap.jamId, snap);
        }
        return map;
    }, [jamPublishedSnapshots]);

    const jamOrganizerRoleUserIds = useMemo(
        () =>
            new Set(
                adminUserRoles
                    .filter((r) => r.roleSlug === 'jam_organizer')
                    .map((r) => r.userId.toLowerCase())
            ),
        [adminUserRoles]
    );

    const resolveUserLabel = (hex: string): string => {
        const user = usersById.get(hex.toLowerCase());
        if (user) return user.name || user.email || formatShortIdentity(hex);
        return formatShortIdentity(hex);
    };

    const resolveUserSecondary = (hex: string): string => {
        const user = usersById.get(hex.toLowerCase());
        if (user?.name && user.email) return user.email;
        return formatShortIdentity(hex);
    };

    const filteredJams = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return jamEvents.filter((jam) => {
            if (statusFilter !== 'all' && jam.publicationStatus !== statusFilter) {
                return false;
            }
            if (!q) return true;
            return (
                jam.name.toLowerCase().includes(q) ||
                jam.slug.toLowerCase().includes(q) ||
                jam.edition.toLowerCase().includes(q) ||
                jam.locationCity.toLowerCase().includes(q)
            );
        });
    }, [jamEvents, statusFilter, searchQuery]);

    const selectedJam: JamEventAdminRow | null = useMemo(() => {
        if (selectedJamId) {
            const match = jamEvents.find((j) => j.id === selectedJamId);
            if (match) return match;
        }
        return filteredJams[0] ?? jamEvents[0] ?? null;
    }, [selectedJamId, jamEvents, filteredJams]);

    // Sync inspector inputs when selected jam changes
    useEffect(() => {
        if (!selectedJam) return;
        setReviewNotes(selectedJam.reviewNotes || '');
        setDirectStatus(toDirectStatus(selectedJam.publicationStatus));
        setGovFeatured(selectedJam.isFeatured);
        setGovSortPriority(String(selectedJam.sortPriority ?? 0));
        setGovJamOrgUid(selectedJam.jamOrgUid || '');
        setNewOwnerSelect('');
        setNewOwnerHex('');
        setNewMemberSelect('');
        setNewMemberHex('');
    }, [selectedJam?.id, selectedJam?.updatedAtMs]);

    const selectedLiveSnapshot = selectedJam
        ? publishedByJamId.get(selectedJam.id) ?? null
        : null;

    const selectedDiffs = useMemo(() => {
        if (!selectedJam || !selectedLiveSnapshot) return [];
        return computeJamDiff(selectedJam, selectedLiveSnapshot);
    }, [selectedJam, selectedLiveSnapshot]);

    const selectedSections = useMemo(
        () => (selectedJam ? parseJamSections(selectedJam.sectionsJson) : []),
        [selectedJam?.sectionsJson]
    );

    const selectedOrganizers = useMemo(
        () =>
            selectedJam
                ? jamOrganizers.filter((o) => o.jamId === selectedJam.id)
                : [],
        [jamOrganizers, selectedJam?.id]
    );

    const ownerCandidates = useMemo(() => {
        const q = ownerSearch.trim().toLowerCase();
        return adminUsers.filter((u) => {
            if (!q) return true;
            return (
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                u.id.toLowerCase().includes(q)
            );
        });
    }, [adminUsers, ownerSearch]);

    const collaboratorCandidates = useMemo(() => {
        const currentOwner = selectedJam?.ownerId.toLowerCase() ?? '';
        const existingMemberIds = new Set(selectedOrganizers.map((o) => o.userId.toLowerCase()));
        const q = memberSearch.trim().toLowerCase();
        return adminUsers.filter((u) => {
            const lower = u.id.toLowerCase();
            if (lower === currentOwner || existingMemberIds.has(lower)) return false;
            if (!q) return true;
            return (
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                lower.includes(q)
            );
        });
    }, [adminUsers, selectedJam?.ownerId, selectedOrganizers, memberSearch]);

    const knownJamOrgUids = useMemo(() => {
        const set = new Set<string>();
        for (const c of jamCollections) {
            if (c.jamOrgUid?.trim()) set.add(c.jamOrgUid.trim());
        }
        return Array.from(set).sort();
    }, [jamCollections]);

    const jamOrganizerRoleUsers = useMemo(() => {
        return Array.from(jamOrganizerRoleUserIds).map((hex) => {
            const user = usersById.get(hex);
            const ownedCount = jamEvents.filter((j) => j.ownerId.toLowerCase() === hex).length;
            const coOrgCount = jamOrganizers.filter((o) => o.userId.toLowerCase() === hex).length;
            return {
                userId: user?.id ?? hex,
                name: user?.name || user?.email || formatShortIdentity(hex),
                email: user?.name && user.email ? user.email : '',
                ownedCount,
                coOrgCount,
            };
        });
    }, [jamOrganizerRoleUserIds, usersById, jamEvents, jamOrganizers]);

    const assignableUsersForRbac = useMemo(() => {
        const q = rbacUserSearch.trim().toLowerCase();
        return adminUsers.filter((u) => {
            if (jamOrganizerRoleUserIds.has(u.id.toLowerCase())) return false;
            if (!q) return true;
            return (
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                u.id.toLowerCase().includes(q)
            );
        });
    }, [adminUsers, jamOrganizerRoleUserIds, rbacUserSearch]);

    const runAction = async (fn: () => Promise<void>, successMessage: string) => {
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await fn();
            setFeedback(successMessage);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleOpenCollaboratorsForJam = (jamId: string) => {
        setSelectedJamId(jamId);
        setActiveTab('collaborators');
    };

    const handleTriggerSeoBuild = async () => {
        await runAction(async () => {
            await triggerStaticBuildDispatch('jam_moderation_update');
        }, 'Reconstrucción SEO / Sitemap disparada correctamente.');
    };

    const handleEnsureLegacySeed = async () => {
        await runAction(async () => {
            await adminEnsureLegacyJamsSeeded();
        }, 'Verificación de seed histórico ejecutada.');
    };

    const handleApprove = async () => {
        if (!selectedJam) return;
        await runAction(async () => {
            await adminReviewJamEvent({
                jamId: selectedJam.idBigInt,
                decision: 'approve',
                reviewNotes: reviewNotes.trim(),
            });
            if (triggerBuildOnApprove) {
                await triggerStaticBuildDispatch(`jam_approved:${selectedJam.slug}:${selectedJam.edition}`);
            }
        }, triggerBuildOnApprove
            ? `"${selectedJam.name}" aprobada, publicada y reconstrucción SEO iniciada.`
            : `"${selectedJam.name}" aprobada y publicada en vivo.`);
    };

    const handleReject = async () => {
        if (!selectedJam) return;
        const trimmed = reviewNotes.trim();
        if (!trimmed) {
            setError('Indica en las notas de revisión el motivo del rechazo para el organizador.');
            return;
        }
        await runAction(async () => {
            await adminReviewJamEvent({
                jamId: selectedJam.idBigInt,
                decision: 'reject',
                reviewNotes: trimmed,
            });
        }, `Cambios de "${selectedJam.name}" rechazados con observaciones.`);
    };

    const handleApplyDirectStatus = async () => {
        if (!selectedJam) return;
        await runAction(async () => {
            await adminSetJamPublicationStatus({
                jamId: selectedJam.idBigInt,
                publicationStatus: directStatus,
                reviewNotes: reviewNotes.trim(),
            });
        }, `Estado editorial actualizado a "${PUB_STATUS_BADGE[directStatus].label}".`);
    };

    const handleDeleteJam = async () => {
        if (!selectedJam) return;
        const ok =
            typeof window === 'undefined' ||
            window.confirm(
                `¿Eliminar definitivamente "${selectedJam.name}" (${selectedJam.slug}/${selectedJam.edition}) y su versión publicada? Esta acción no se puede deshacer.`
            );
        if (!ok) return;
        await runAction(async () => {
            await adminDeleteJamEvent(selectedJam.idBigInt);
            setSelectedJamId(null);
        }, `Game Jam "${selectedJam.name}" eliminada definitivamente.`);
    };

    const handleSaveGovernance = async (e: Event) => {
        e.preventDefault();
        if (!selectedJam) return;
        const parsedPriority = Number.parseInt(govSortPriority, 10);
        const sortPriority = Number.isFinite(parsedPriority) ? parsedPriority : 0;
        await runAction(async () => {
            await adminUpdateJamGovernance({
                jamId: selectedJam.idBigInt,
                isFeatured: govFeatured,
                sortPriority,
                jamOrgUid: govJamOrgUid.trim(),
            });
        }, `Gobernanza de "${selectedJam.name}" actualizada.`);
    };

    const handleReassignOwner = async (e: Event) => {
        e.preventDefault();
        if (!selectedJam) return;
        const targetHex = (newOwnerHex.trim() || newOwnerSelect.trim()).toLowerCase();
        if (!HEX_IDENTITY_RE.test(targetHex)) {
            setError('Selecciona un usuario válido o ingresa un Identity hex de 64 caracteres.');
            return;
        }
        const ok =
            typeof window === 'undefined' ||
            window.confirm(
                `¿Reasignar la propiedad de "${selectedJam.name}" a ${resolveUserLabel(targetHex)}?`
            );
        if (!ok) return;
        await runAction(async () => {
            await adminReassignJamOwner(selectedJam.idBigInt, targetHex);
            setNewOwnerHex('');
            setNewOwnerSelect('');
        }, 'Propietario reasignado correctamente.');
    };

    const handleAddCollaborator = async (e: Event) => {
        e.preventDefault();
        if (!selectedJam) return;
        const targetHex = (newMemberHex.trim() || newMemberSelect.trim()).toLowerCase();
        if (!HEX_IDENTITY_RE.test(targetHex)) {
            setError('Selecciona un usuario válido o ingresa un Identity hex de 64 caracteres.');
            return;
        }
        const shouldGrantGlobalRole =
            canManageRoles && grantJamRoleOnAdd && !jamOrganizerRoleUserIds.has(targetHex);
        await runAction(async () => {
            await addJamOrganizer(selectedJam.idBigInt, targetHex, newMemberRole);
            if (shouldGrantGlobalRole) {
                await assignUserRole(targetHex, 'jam_organizer');
            }
            setNewMemberHex('');
            setNewMemberSelect('');
            setGrantJamRoleOnAdd(false);
        }, shouldGrantGlobalRole
            ? 'Colaborador agregado y rol Organizador de Jam asignado.'
            : 'Colaborador agregado al equipo de la página.');
    };

    const handleChangeCollaboratorRole = async (
        userIdHex: string,
        nextRole: 'co_organizer' | 'editor'
    ) => {
        if (!selectedJam) return;
        await runAction(async () => {
            await addJamOrganizer(selectedJam.idBigInt, userIdHex, nextRole);
        }, `Rol del colaborador actualizado a "${nextRole === 'editor' ? 'Editor' : 'Co-organizador'}".`);
    };

    const handleRemoveOrganizer = async (userIdHex: string) => {
        if (!selectedJam) return;
        await runAction(async () => {
            await removeJamOrganizer(selectedJam.idBigInt, userIdHex);
        }, 'Colaborador removido del equipo de la página.');
    };

    const handleAssignOrganizerRole = async (e: Event) => {
        e.preventDefault();
        const target = rbacUserSelect.trim();
        if (!HEX_IDENTITY_RE.test(target)) {
            setError('Selecciona un usuario de la lista para asignarle el rol Organizador de Jam.');
            return;
        }
        await runAction(async () => {
            await assignUserRole(target, 'jam_organizer');
            setRbacUserSelect('');
        }, 'Rol "Organizador de Jam" asignado correctamente.');
    };

    const handleRevokeOrganizerRole = async (userIdHex: string) => {
        await runAction(async () => {
            await removeUserRole(userIdHex, 'jam_organizer');
        }, 'Rol "Organizador de Jam" revocado.');
    };

    return (
        <PermissionGate
            anyOf={[
                PERMISSIONS.JAM_MODERATE_PAGES,
                PERMISSIONS.JAM_EDIT_ANY_PAGE,
                PERMISSIONS.JAM_MANAGE_ORGANIZERS,
                PERMISSIONS.JAM_DELETE_ANY_PAGE,
            ]}
            fallback={
                <div className="rounded-vj border border-vj-border bg-vj-surface p-8 text-center text-sm text-vj-text-soft">
                    No tienes permisos para moderar o administrar Game Jams.
                </div>
            }
        >
            <div className="space-y-6">
                {/* Cabecera */}
                <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-vj-hairline">
                    <div>
                        <span className="inline-block text-xs font-black uppercase tracking-[0.14em] text-vj-yellow mb-1">
                            Contenido y Comunidad
                        </span>
                        <h1 className="text-2xl sm:text-3xl font-black text-vj-text tracking-tight flex items-center gap-3">
                            <FontAwesomeIcon icon={faTrophy} className="text-vj-yellow text-2xl" aria-hidden="true" />
                            <span>Moderación de Game Jams</span>
                        </h1>
                        <p className="text-sm text-vj-text-soft mt-1">
                            Revisa cambios enviados desde el Studio web, administra dueños/colaboradores y gobierna el rol Organizador de Jam.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <ExternalLink
                            href={`${MAIN_SITE_URL}/jams/studio`}
                            className="btn btn-outline border-vj-border hover:border-vj-cyan btn-sm gap-2 text-xs text-vj-text"
                        >
                            <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="text-xs" aria-hidden="true" />
                            <span>Abrir Studio en la Web</span>
                        </ExternalLink>

                        {(canModerate || canSyncSheets) && (
                            <button
                                type="button"
                                disabled={busy}
                                onClick={handleTriggerSeoBuild}
                                className="btn btn-sm border border-vj-cyan/50 bg-vj-cyan/15 hover:bg-vj-cyan hover:text-vj-ink text-vj-cyan gap-2 text-xs font-bold"
                            >
                                <FontAwesomeIcon icon={faRotate} className="text-xs" aria-hidden="true" />
                                <span>Reconstruir SEO / Sitemap</span>
                            </button>
                        )}

                        {canModerate && jamEvents.length < 3 && (
                            <button
                                type="button"
                                disabled={busy}
                                onClick={handleEnsureLegacySeed}
                                className="btn btn-sm border border-vj-yellow/50 bg-vj-yellow/15 hover:bg-vj-yellow hover:text-vj-ink text-vj-yellow gap-2 text-xs font-bold"
                            >
                                <FontAwesomeIcon icon={faDatabase} className="text-xs" aria-hidden="true" />
                                <span>Verificar seed histórico</span>
                            </button>
                        )}
                    </div>
                </header>

                {feedback && <div role="status" className="alert alert-success text-xs">{feedback}</div>}
                {error && <div role="alert" className="alert alert-error text-xs">{error}</div>}

                {/* Tabs */}
                <div
                    role="tablist"
                    aria-label="Secciones de gestión de Game Jams"
                    className="flex flex-wrap items-center gap-2 border-b border-vj-border pb-3"
                >
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'moderation'}
                        onClick={() => setActiveTab('moderation')}
                        className={`min-h-[40px] px-4 rounded-vj-sm border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                            activeTab === 'moderation'
                                ? 'bg-vj-yellow text-vj-ink border-vj-yellow'
                                : 'bg-vj-surface text-vj-text-soft border-vj-border hover:text-vj-text'
                        }`}
                    >
                        <FontAwesomeIcon icon={faCodeCompare} aria-hidden="true" />
                        <span>Moderación</span>
                        {pendingCount > 0 && (
                            <span
                                className={`px-1.5 py-0.5 rounded-vj-sm text-xs font-black tabular-nums ${
                                    activeTab === 'moderation'
                                        ? 'bg-vj-ink/20 text-vj-ink'
                                        : 'bg-vj-yellow/20 text-vj-yellow border border-vj-yellow/50'
                                }`}
                            >
                                {pendingCount}
                            </span>
                        )}
                    </button>

                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'collaborators'}
                        onClick={() => setActiveTab('collaborators')}
                        className={`min-h-[40px] px-4 rounded-vj-sm border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                            activeTab === 'collaborators'
                                ? 'bg-vj-yellow text-vj-ink border-vj-yellow'
                                : 'bg-vj-surface text-vj-text-soft border-vj-border hover:text-vj-text'
                        }`}
                    >
                        <FontAwesomeIcon icon={faUserGroup} aria-hidden="true" />
                        <span>Colaboradores y Dueños</span>
                        <span className="font-mono text-xs opacity-80">
                            ({jamOrganizers.length})
                        </span>
                    </button>

                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'governance'}
                        onClick={() => setActiveTab('governance')}
                        className={`min-h-[40px] px-4 rounded-vj-sm border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                            activeTab === 'governance'
                                ? 'bg-vj-yellow text-vj-ink border-vj-yellow'
                                : 'bg-vj-surface text-vj-text-soft border-vj-border hover:text-vj-text'
                        }`}
                    >
                        <FontAwesomeIcon icon={faShieldHalved} aria-hidden="true" />
                        <span>Gobernanza y Sedes</span>
                    </button>

                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'organizers'}
                        onClick={() => setActiveTab('organizers')}
                        className={`min-h-[40px] px-4 rounded-vj-sm border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                            activeTab === 'organizers'
                                ? 'bg-vj-yellow text-vj-ink border-vj-yellow'
                                : 'bg-vj-surface text-vj-text-soft border-vj-border hover:text-vj-text'
                        }`}
                    >
                        <FontAwesomeIcon icon={faUsers} aria-hidden="true" />
                        <span>Organizadores (RBAC)</span>
                        <span className="font-mono text-xs opacity-80">
                            ({jamOrganizerRoleUsers.length})
                        </span>
                    </button>
                </div>

                {/* ── Tab 1: Moderación ── */}
                {activeTab === 'moderation' && (
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                        {/* Lista lateral */}
                        <section className="xl:col-span-4 rounded-vj border border-vj-border bg-vj-surface p-4 space-y-4">
                            <div className="space-y-3">
                                <label className="relative block">
                                    <FontAwesomeIcon
                                        icon={faMagnifyingGlass}
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-vj-muted"
                                        aria-hidden="true"
                                    />
                                    <input
                                        type="search"
                                        value={searchQuery}
                                        onInput={(e) => setSearchQuery((e.target as HTMLInputElement).value)}
                                        placeholder="Buscar por nombre, slug, ciudad…"
                                        className="input input-bordered input-sm w-full pl-9 text-xs"
                                    />
                                </label>

                                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar jams por estado editorial">
                                    {(
                                        [
                                            ['pending_review', 'En revisión'],
                                            ['all', 'Todas'],
                                            ['published', 'Publicadas'],
                                            ['draft', 'Borradores'],
                                            ['rejected', 'Rechazadas'],
                                            ['archived', 'Archivadas'],
                                        ] as const
                                    ).map(([st, label]) => (
                                        <button
                                            key={st}
                                            type="button"
                                            onClick={() => setStatusFilter(st)}
                                            aria-pressed={statusFilter === st}
                                            className={`px-2.5 py-1 rounded-vj-sm border text-xs font-bold cursor-pointer transition-colors ${
                                                statusFilter === st
                                                    ? 'bg-vj-cyan text-vj-ink border-vj-cyan'
                                                    : 'bg-vj-bg-deep border-vj-border text-vj-text-soft hover:text-vj-text'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-2 max-h-[68vh] overflow-y-auto pr-1">
                                {filteredJams.length === 0 ? (
                                    <p className="text-xs text-vj-muted text-center py-8">
                                        No hay Game Jams en este filtro.
                                    </p>
                                ) : (
                                    filteredJams.map((jam) => {
                                        const isSelected = selectedJam?.id === jam.id;
                                        const badge = PUB_STATUS_BADGE[jam.publicationStatus];
                                        const segCount = parseJamSections(jam.sectionsJson).length;
                                        return (
                                            <button
                                                key={jam.id}
                                                type="button"
                                                onClick={() => setSelectedJamId(jam.id)}
                                                className={`w-full text-left rounded-vj-sm border p-3 space-y-1.5 cursor-pointer transition-colors ${
                                                    isSelected
                                                        ? 'border-vj-yellow bg-vj-surface-2'
                                                        : 'border-vj-hairline bg-vj-bg-deep hover:border-vj-border'
                                                }`}
                                            >
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className={`px-2 py-0.5 rounded-vj-sm border text-xs font-bold ${badge.cls}`}>
                                                        {badge.label}
                                                    </span>
                                                    {jam.isPublished && (
                                                        <span className="px-2 py-0.5 rounded-vj-sm border border-vj-lime/40 bg-vj-lime/15 text-xs font-bold text-vj-lime">
                                                            En vivo
                                                        </span>
                                                    )}
                                                    {jam.isFeatured && (
                                                        <span className="px-1.5 py-0.5 rounded-vj-sm border border-vj-yellow/40 bg-vj-yellow/10 text-xs font-bold text-vj-yellow inline-flex items-center gap-1">
                                                            <FontAwesomeIcon icon={faStar} aria-hidden="true" />
                                                            <span>Destacada</span>
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-sm font-bold text-vj-text truncate">{jam.name}</div>
                                                <div className="text-xs font-mono text-vj-muted truncate">
                                                    /{jam.slug}/{jam.edition}
                                                </div>
                                                <div className="flex items-center justify-between gap-2 text-xs text-vj-text-soft">
                                                    <span className="truncate">{resolveUserLabel(jam.ownerId)}</span>
                                                    <span className="font-mono shrink-0">{segCount} seg.</span>
                                                </div>
                                            </button>
                                        );
                                    })
                                )}
                            </div>
                        </section>

                        {/* Inspector */}
                        <section className="xl:col-span-8 space-y-4">
                            {!selectedJam ? (
                                <div className="rounded-vj border border-vj-border bg-vj-surface p-10 text-center text-sm text-vj-muted">
                                    Selecciona una Game Jam para revisar su contenido y moderar sus cambios.
                                </div>
                            ) : (
                                <>
                                    {/* Ficha principal */}
                                    <div className="rounded-vj border border-vj-border bg-vj-surface p-5 space-y-4">
                                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                                            <div className="space-y-1 min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span
                                                        className={`px-2 py-0.5 rounded-vj-sm border text-xs font-bold ${PUB_STATUS_BADGE[selectedJam.publicationStatus].cls}`}
                                                    >
                                                        {PUB_STATUS_BADGE[selectedJam.publicationStatus].label}
                                                    </span>
                                                    {selectedJam.isPublished && (
                                                        <span className="px-2 py-0.5 rounded-vj-sm border border-vj-lime/45 bg-vj-lime/15 text-xs font-bold text-vj-lime">
                                                            En vivo
                                                        </span>
                                                    )}
                                                    <span className="text-xs text-vj-muted">
                                                        {EVENT_STATUS_LABELS[selectedJam.eventStatus] ?? selectedJam.eventStatus}
                                                    </span>
                                                </div>
                                                <h2 className="text-xl font-black text-vj-text break-words">
                                                    {selectedJam.name}
                                                </h2>
                                                <p className="text-xs font-mono text-vj-muted">
                                                    /jam/{selectedJam.slug}/{selectedJam.edition}
                                                </p>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                <ExternalLink
                                                    href={`${MAIN_SITE_URL}/jam/${selectedJam.slug}/${selectedJam.edition}?preview=draft`}
                                                    className="btn btn-xs btn-outline border-vj-border hover:border-vj-yellow gap-1.5 text-xs"
                                                >
                                                    <FontAwesomeIcon icon={faEye} aria-hidden="true" />
                                                    <span>Vista previa borrador</span>
                                                </ExternalLink>
                                                {selectedJam.isPublished && (
                                                    <ExternalLink
                                                        href={`${MAIN_SITE_URL}/jam/${selectedJam.slug}/${selectedJam.edition}`}
                                                        className="btn btn-xs btn-outline border-vj-lime/50 text-vj-lime gap-1.5 text-xs"
                                                    >
                                                        <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" />
                                                        <span>Ver en vivo</span>
                                                    </ExternalLink>
                                                )}
                                                <ExternalLink
                                                    href={`${MAIN_SITE_URL}/jam/${selectedJam.slug}/${selectedJam.edition}/edit`}
                                                    className="btn btn-xs btn-outline border-vj-cyan/50 text-vj-cyan gap-1.5 text-xs"
                                                >
                                                    <FontAwesomeIcon icon={faPen} aria-hidden="true" />
                                                    <span>Editar en la Web</span>
                                                </ExternalLink>
                                            </div>
                                        </div>

                                        {/* Metadatos */}
                                        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-3 border-t border-vj-hairline text-xs">
                                            <div>
                                                <dt className="text-vj-muted font-semibold">Propietario</dt>
                                                <dd className="text-vj-text font-medium truncate">
                                                    {resolveUserLabel(selectedJam.ownerId)}
                                                </dd>
                                            </div>
                                            <div>
                                                <dt className="text-vj-muted font-semibold">Fechas</dt>
                                                <dd className="text-vj-text font-mono">
                                                    {selectedJam.startDateIso || '—'} → {selectedJam.endDateIso || '—'}
                                                </dd>
                                            </div>
                                            <div>
                                                <dt className="text-vj-muted font-semibold">Modalidad / Sede</dt>
                                                <dd className="text-vj-text">
                                                    {selectedJam.attendanceMode}
                                                    {selectedJam.locationCity ? ` · ${selectedJam.locationCity}` : ''}
                                                    {selectedJam.locationVenue ? ` (${selectedJam.locationVenue})` : ''}
                                                </dd>
                                            </div>
                                            <div>
                                                <dt className="text-vj-muted font-semibold">Sede histórica (jam_org_uid)</dt>
                                                <dd className="text-vj-cyan font-mono">
                                                    {selectedJam.jamOrgUid || '—'}
                                                </dd>
                                            </div>
                                            <div>
                                                <dt className="text-vj-muted font-semibold">Prioridad / Destacada</dt>
                                                <dd className="text-vj-text font-mono">
                                                    {selectedJam.sortPriority} · {selectedJam.isFeatured ? 'Destacada' : 'Normal'}
                                                </dd>
                                            </div>
                                            <div>
                                                <dt className="text-vj-muted font-semibold">Plataforma</dt>
                                                <dd className="text-vj-text">{selectedJam.platform || '—'}</dd>
                                            </div>
                                        </dl>

                                        {/* Resumen de colaboradores + acceso directo */}
                                        <div className="pt-3 border-t border-vj-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <div className="space-y-1.5 min-w-0">
                                                <div className="text-xs font-semibold text-vj-muted">
                                                    Colaboradores actuales ({selectedOrganizers.length})
                                                </div>
                                                {selectedOrganizers.length === 0 ? (
                                                    <p className="text-xs text-vj-text-soft">
                                                        Solo el propietario puede editar esta página.
                                                    </p>
                                                ) : (
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {selectedOrganizers.map((org) => (
                                                            <span
                                                                key={org.id}
                                                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-vj-sm border border-vj-border bg-vj-bg-deep text-xs text-vj-text"
                                                            >
                                                                <span>{resolveUserLabel(org.userId)}</span>
                                                                <span className="text-vj-cyan font-bold">
                                                                    · {org.role === 'editor' ? 'Editor' : 'Co-org.'}
                                                                </span>
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            {(canManageOrganizers || canModerate) && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenCollaboratorsForJam(selectedJam.id)}
                                                    className="btn btn-sm border border-vj-cyan/50 bg-vj-cyan/15 text-vj-cyan hover:bg-vj-cyan hover:text-vj-ink gap-2 text-xs font-bold shrink-0"
                                                >
                                                    <FontAwesomeIcon icon={faUserGroup} aria-hidden="true" />
                                                    <span>Gestionar dueño y colaboradores</span>
                                                </button>
                                            )}
                                        </div>

                                        {selectedJam.changeSummary && (
                                            <div className="rounded-vj-sm border border-vj-cyan/40 bg-vj-cyan/10 p-3 space-y-1">
                                                <p className="text-xs font-bold text-vj-cyan">
                                                    Resumen de cambios del organizador
                                                </p>
                                                <p className="text-xs text-vj-text">{selectedJam.changeSummary}</p>
                                            </div>
                                        )}
                                    </div>

                                    {/* Comparativa Borrador vs Versión en Vivo */}
                                    <div className="rounded-vj border border-vj-border bg-vj-surface p-5 space-y-3">
                                        <h3 className="text-sm font-bold text-vj-text flex items-center gap-2">
                                            <FontAwesomeIcon icon={faCodeCompare} className="text-vj-cyan" aria-hidden="true" />
                                            <span>Comparativa Borrador vs Versión en Vivo</span>
                                        </h3>

                                        {!selectedJam.isPublished ? (
                                            <div className="rounded-vj-sm border border-vj-yellow/40 bg-vj-yellow/10 p-3 text-xs text-vj-yellow">
                                                Primera publicación (aún sin versión en vivo).
                                            </div>
                                        ) : !selectedLiveSnapshot ? (
                                            <p className="text-xs text-vj-muted">
                                                Sincronizando versión publicada para calcular el diff…
                                            </p>
                                        ) : selectedDiffs.length === 0 ? (
                                            <p className="text-xs text-vj-lime">
                                                Sin diferencias detectadas respecto a la versión publicada en vivo.
                                            </p>
                                        ) : (
                                            <div className="overflow-x-auto">
                                                <table className="table table-xs w-full">
                                                    <thead>
                                                        <tr className="text-vj-muted border-vj-hairline">
                                                            <th>Campo</th>
                                                            <th>En vivo</th>
                                                            <th>Propuesto</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {selectedDiffs.map((diff) => (
                                                            <tr key={diff.key} className="border-vj-hairline align-top">
                                                                <td className="font-bold text-vj-text whitespace-nowrap">
                                                                    {diff.label}
                                                                </td>
                                                                <td className="text-vj-muted break-words max-w-[260px]">
                                                                    {diff.liveValue}
                                                                </td>
                                                                <td className="text-vj-yellow break-words max-w-[260px]">
                                                                    {diff.draftValue}
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>

                                    {/* Auditoría de segmentos */}
                                    <div className="rounded-vj border border-vj-border bg-vj-surface p-5 space-y-3">
                                        <h3 className="text-sm font-bold text-vj-text flex items-center gap-2">
                                            <FontAwesomeIcon icon={faLayerGroup} className="text-vj-yellow" aria-hidden="true" />
                                            <span>Auditoría de segmentos ({selectedSections.length})</span>
                                        </h3>

                                        {selectedSections.length === 0 ? (
                                            <p className="text-xs text-vj-muted">
                                                Esta jam aún no tiene segmentos configurados en sectionsJson.
                                            </p>
                                        ) : (
                                            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                {selectedSections.map((seg, idx) => (
                                                    <li
                                                        key={seg.id}
                                                        className="rounded-vj-sm border border-vj-hairline bg-vj-bg-deep px-3 py-2 flex items-center justify-between gap-2 text-xs"
                                                    >
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                <span className="font-mono text-vj-muted">{idx + 1}.</span>
                                                                <span className="font-bold text-vj-text">{seg.type}</span>
                                                                <code className="font-mono text-vj-cyan">#{seg.id}</code>
                                                            </div>
                                                            {seg.title && (
                                                                <div className="text-vj-text-soft truncate">{seg.title}</div>
                                                            )}
                                                        </div>
                                                        {!seg.enabled && (
                                                            <span className="px-2 py-0.5 rounded-vj-sm border border-vj-border bg-vj-surface-2 text-vj-muted font-bold shrink-0">
                                                                Oculto
                                                            </span>
                                                        )}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>

                                    {/* Acciones de moderación (Opción B) */}
                                    {(canModerate || canDeleteAny) && (
                                        <div className="rounded-vj border border-vj-border bg-vj-surface p-5 space-y-4">
                                            <h3 className="text-sm font-bold text-vj-text">
                                                Acciones de moderación
                                            </h3>

                                            {canModerate && (
                                                <>
                                                    <div className="form-control">
                                                        <label htmlFor="jam-review-notes" className="label-text text-xs font-bold">
                                                            Notas de revisión
                                                        </label>
                                                        <textarea
                                                            id="jam-review-notes"
                                                            rows={3}
                                                            value={reviewNotes}
                                                            onInput={(e) =>
                                                                setReviewNotes((e.target as HTMLTextAreaElement).value)
                                                            }
                                                            placeholder="Observaciones para el organizador (obligatorio si rechazas cambios)."
                                                            className="textarea textarea-bordered text-xs w-full"
                                                        />
                                                    </div>

                                                    {selectedJam.publicationStatus === 'pending_review' && (
                                                        <div className="space-y-3 pt-1">
                                                            <label className="inline-flex items-center gap-2 text-xs text-vj-text-soft cursor-pointer">
                                                                <input
                                                                    type="checkbox"
                                                                    className="checkbox checkbox-xs checkbox-warning"
                                                                    checked={triggerBuildOnApprove}
                                                                    onChange={(e) =>
                                                                        setTriggerBuildOnApprove(
                                                                            (e.target as HTMLInputElement).checked
                                                                        )
                                                                    }
                                                                />
                                                                <span>Disparar reconstrucción SEO al aprobar</span>
                                                            </label>

                                                            <div className="flex flex-wrap gap-2">
                                                                <button
                                                                    type="button"
                                                                    disabled={busy}
                                                                    onClick={handleApprove}
                                                                    className="btn btn-sm bg-vj-lime text-vj-ink hover:opacity-90 border-none gap-2 text-xs font-black"
                                                                >
                                                                    <FontAwesomeIcon icon={faCheck} aria-hidden="true" />
                                                                    <span>Aprobar y publicar</span>
                                                                </button>

                                                                <button
                                                                    type="button"
                                                                    disabled={busy}
                                                                    onClick={handleReject}
                                                                    className="btn btn-sm bg-vj-red/15 border border-vj-red/50 text-[#FF8A95] hover:bg-vj-red hover:text-vj-ink gap-2 text-xs font-bold"
                                                                >
                                                                    <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
                                                                    <span>Rechazar cambios</span>
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}

                                                    <div className="pt-3 border-t border-vj-hairline flex flex-wrap items-end gap-2">
                                                        <div className="form-control">
                                                            <label htmlFor="jam-direct-status" className="label-text text-xs font-bold">
                                                                Estado editorial directo
                                                            </label>
                                                            <select
                                                                id="jam-direct-status"
                                                                value={directStatus}
                                                                onChange={(e) =>
                                                                    setDirectStatus(
                                                                        (e.target as HTMLSelectElement).value as DirectPublicationStatus
                                                                    )
                                                                }
                                                                className="select select-bordered select-sm text-xs"
                                                            >
                                                                <option value="published">Publicada</option>
                                                                <option value="draft">Borrador</option>
                                                                <option value="archived">Archivada</option>
                                                            </select>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            disabled={busy}
                                                            onClick={handleApplyDirectStatus}
                                                            className="btn btn-sm btn-outline border-vj-border hover:border-vj-cyan text-xs font-bold"
                                                        >
                                                            Aplicar estado
                                                        </button>
                                                    </div>
                                                </>
                                            )}

                                            {canDeleteAny && (
                                                <div className="pt-3 border-t border-vj-red/30 flex flex-wrap items-center justify-between gap-3">
                                                    <p className="text-xs text-[#FF8A95]">
                                                        Zona peligrosa: elimina la jam y su snapshot publicado.
                                                    </p>
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={handleDeleteJam}
                                                        className="btn btn-sm border border-vj-red/50 bg-vj-red/10 text-[#FF8A95] hover:bg-vj-red hover:text-vj-ink gap-2 text-xs font-bold"
                                                    >
                                                        <FontAwesomeIcon icon={faTrash} aria-hidden="true" />
                                                        <span>Eliminar Jam definitivamente</span>
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </>
                            )}
                        </section>
                    </div>
                )}

                {/* ── Tab 2: Colaboradores y Dueños ── */}
                {activeTab === 'collaborators' && (
                    !(canManageOrganizers || canModerate) ? (
                        <div className="rounded-vj border border-vj-border bg-vj-surface p-8 text-center text-sm text-vj-text-soft">
                            Requiere permiso <code className="font-mono text-vj-cyan">jam_manage_organizers</code> o <code className="font-mono text-vj-cyan">jam_moderate_pages</code> para gestionar dueños y colaboradores.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                            {/* Selector lateral de páginas de Jam */}
                            <section className="xl:col-span-4 rounded-vj border border-vj-border bg-vj-surface p-4 space-y-3">
                                <div>
                                    <h2 className="text-sm font-bold text-vj-text">
                                        Páginas de Game Jam ({jamEvents.length})
                                    </h2>
                                    <p className="text-xs text-vj-muted">
                                        Elige una página para cambiar su dueño o editar sus colaboradores.
                                    </p>
                                </div>
                                <div className="space-y-2 max-h-[68vh] overflow-y-auto pr-1">
                                    {jamEvents.length === 0 ? (
                                        <p className="text-xs text-vj-muted text-center py-8">
                                            No hay Game Jams registradas.
                                        </p>
                                    ) : (
                                        jamEvents.map((jam) => {
                                            const active = selectedJam?.id === jam.id;
                                            const coCount = jamOrganizers.filter((o) => o.jamId === jam.id).length;
                                            return (
                                                <button
                                                    key={jam.id}
                                                    type="button"
                                                    onClick={() => setSelectedJamId(jam.id)}
                                                    className={`w-full text-left rounded-vj-sm border p-3 space-y-1 cursor-pointer transition-colors ${
                                                        active
                                                            ? 'border-vj-yellow bg-vj-surface-2'
                                                            : 'border-vj-hairline bg-vj-bg-deep hover:border-vj-border'
                                                    }`}
                                                >
                                                    <div className="text-sm font-bold text-vj-text truncate">
                                                        {jam.name}
                                                    </div>
                                                    <div className="text-xs font-mono text-vj-muted truncate">
                                                        /{jam.slug}/{jam.edition}
                                                    </div>
                                                    <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                                                        <span className="text-vj-cyan truncate">
                                                            Dueño: {resolveUserLabel(jam.ownerId)}
                                                        </span>
                                                        <span className="font-mono text-vj-text-soft shrink-0">
                                                            {coCount} colab.
                                                        </span>
                                                    </div>
                                                </button>
                                            );
                                        })
                                    )}
                                </div>
                            </section>

                            {/* Panel de gestión de dueño y colaboradores */}
                            <section className="xl:col-span-8 space-y-6">
                                {!selectedJam ? (
                                    <div className="rounded-vj border border-vj-border bg-vj-surface p-10 text-center text-sm text-vj-muted">
                                        Selecciona una página de Game Jam para gestionar su equipo.
                                    </div>
                                ) : (
                                    <>
                                        {/* Tarjeta 1: Dueño */}
                                        <form
                                            onSubmit={handleReassignOwner}
                                            className="rounded-vj border border-vj-border bg-vj-surface p-5 space-y-4"
                                        >
                                            <div className="flex flex-wrap items-start justify-between gap-3">
                                                <div>
                                                    <h3 className="text-sm font-bold text-vj-text">
                                                        Dueño (Propietario principal) — {selectedJam.name}
                                                    </h3>
                                                    <p className="text-xs text-vj-muted">
                                                        El propietario tiene control total para editar, enviar a revisión y administrar el equipo de la página.
                                                    </p>
                                                </div>
                                                <span className="px-2.5 py-1 rounded-vj-sm border border-vj-cyan/40 bg-vj-cyan/10 text-xs font-bold text-vj-cyan">
                                                    /{selectedJam.slug}/{selectedJam.edition}
                                                </span>
                                            </div>

                                            <div className="rounded-vj-sm border border-vj-hairline bg-vj-bg-deep p-3.5 space-y-0.5">
                                                <div className="text-xs font-semibold text-vj-muted">Propietario actual</div>
                                                <div className="text-sm font-bold text-vj-text">
                                                    {resolveUserLabel(selectedJam.ownerId)}
                                                </div>
                                                <div className="text-xs font-mono text-vj-cyan break-all">
                                                    {selectedJam.ownerId}
                                                </div>
                                            </div>

                                            <div className="space-y-2.5">
                                                <input
                                                    type="search"
                                                    aria-label="Filtrar usuarios para propietario"
                                                    value={ownerSearch}
                                                    onInput={(e) =>
                                                        setOwnerSearch((e.target as HTMLInputElement).value)
                                                    }
                                                    placeholder="Filtrar por correo, nombre o Identity…"
                                                    className="input input-bordered input-sm w-full text-xs"
                                                />
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                    <select
                                                        aria-label="Seleccionar nuevo propietario"
                                                        value={newOwnerSelect}
                                                        onChange={(e) =>
                                                            setNewOwnerSelect((e.target as HTMLSelectElement).value)
                                                        }
                                                        className="select select-bordered select-sm text-xs"
                                                    >
                                                        <option value="">Elegir usuario ({ownerCandidates.length})…</option>
                                                        {ownerCandidates.map((u) => (
                                                            <option key={u.id} value={u.id}>
                                                                {u.name || u.email} — {u.email || formatShortIdentity(u.id)}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <input
                                                        type="text"
                                                        aria-label="Identity hex del nuevo propietario"
                                                        value={newOwnerHex}
                                                        onInput={(e) =>
                                                            setNewOwnerHex((e.target as HTMLInputElement).value)
                                                        }
                                                        placeholder="O pega Identity hex (64 chars)"
                                                        className="input input-bordered input-sm font-mono text-xs"
                                                    />
                                                </div>
                                            </div>

                                            <button
                                                type="submit"
                                                disabled={busy}
                                                className="btn btn-sm btn-outline border-vj-yellow/50 text-vj-yellow hover:bg-vj-yellow hover:text-vj-ink text-xs font-bold"
                                            >
                                                Reasignar propietario
                                            </button>
                                        </form>

                                        {/* Tarjeta 2: Colaboradores */}
                                        <div className="rounded-vj border border-vj-border bg-vj-surface p-5 space-y-5">
                                            <div>
                                                <h3 className="text-sm font-bold text-vj-text">
                                                    Colaboradores de la página ({selectedOrganizers.length})
                                                </h3>
                                                <p className="text-xs text-vj-muted">
                                                    Asigna co-organizadores o editores específicos a esta Game Jam y ajusta su rol en línea.
                                                </p>
                                            </div>

                                            {selectedOrganizers.length === 0 ? (
                                                <div className="rounded-vj-sm border border-dashed border-vj-border bg-vj-bg-deep p-5 text-center text-xs text-vj-muted">
                                                    Aún no hay colaboradores asignados a esta página.
                                                </div>
                                            ) : (
                                                <ul className="space-y-2.5">
                                                    {selectedOrganizers.map((org) => (
                                                        <li
                                                            key={org.id}
                                                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-vj-sm border border-vj-hairline bg-vj-bg-deep px-3.5 py-3 text-xs"
                                                        >
                                                            <div className="min-w-0 space-y-0.5">
                                                                <div className="font-bold text-vj-text truncate">
                                                                    {resolveUserLabel(org.userId)}
                                                                </div>
                                                                <div className="font-mono text-vj-muted truncate">
                                                                    {resolveUserSecondary(org.userId)} · {formatShortIdentity(org.userId)}
                                                                </div>
                                                            </div>
                                                            <div className="flex items-center gap-2 shrink-0">
                                                                <select
                                                                    aria-label={`Rol de ${resolveUserLabel(org.userId)}`}
                                                                    value={org.role}
                                                                    disabled={busy}
                                                                    onChange={(e) =>
                                                                        handleChangeCollaboratorRole(
                                                                            org.userId,
                                                                            (e.target as HTMLSelectElement).value as 'co_organizer' | 'editor'
                                                                        )
                                                                    }
                                                                    className="select select-bordered select-xs text-xs"
                                                                >
                                                                    <option value="co_organizer">Co-organizador</option>
                                                                    <option value="editor">Editor</option>
                                                                </select>
                                                                <button
                                                                    type="button"
                                                                    disabled={busy}
                                                                    onClick={() => handleRemoveOrganizer(org.userId)}
                                                                    className="btn btn-xs btn-ghost text-[#FF8A95]"
                                                                >
                                                                    Remover
                                                                </button>
                                                            </div>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}

                                            {/* Agregar colaborador */}
                                            <form
                                                onSubmit={handleAddCollaborator}
                                                className="border-t border-vj-hairline pt-4 space-y-3"
                                            >
                                                <h4 className="text-xs font-bold text-vj-text-soft">
                                                    Agregar colaborador
                                                </h4>
                                                <input
                                                    type="search"
                                                    aria-label="Filtrar usuarios para colaborador"
                                                    value={memberSearch}
                                                    onInput={(e) =>
                                                        setMemberSearch((e.target as HTMLInputElement).value)
                                                    }
                                                    placeholder="Filtrar por correo, nombre o Identity…"
                                                    className="input input-bordered input-sm w-full text-xs"
                                                />
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                    <select
                                                        aria-label="Usuario para agregar al equipo"
                                                        value={newMemberSelect}
                                                        onChange={(e) =>
                                                            setNewMemberSelect((e.target as HTMLSelectElement).value)
                                                        }
                                                        className="select select-bordered select-sm text-xs"
                                                    >
                                                        <option value="">Elegir usuario ({collaboratorCandidates.length})…</option>
                                                        {collaboratorCandidates.map((u) => (
                                                            <option key={u.id} value={u.id}>
                                                                {u.name || u.email} — {u.email || formatShortIdentity(u.id)}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <input
                                                        type="text"
                                                        aria-label="Identity hex del integrante"
                                                        value={newMemberHex}
                                                        onInput={(e) =>
                                                            setNewMemberHex((e.target as HTMLInputElement).value)
                                                        }
                                                        placeholder="O Identity hex (64 chars)"
                                                        className="input input-bordered input-sm font-mono text-xs"
                                                    />
                                                </div>

                                                <div className="flex flex-wrap items-center justify-between gap-3">
                                                    <div className="flex flex-wrap items-center gap-3">
                                                        <select
                                                            aria-label="Rol del integrante"
                                                            value={newMemberRole}
                                                            onChange={(e) =>
                                                                setNewMemberRole(
                                                                    (e.target as HTMLSelectElement).value as 'co_organizer' | 'editor'
                                                                )
                                                            }
                                                            className="select select-bordered select-sm text-xs"
                                                        >
                                                            <option value="co_organizer">Co-organizador</option>
                                                            <option value="editor">Editor</option>
                                                        </select>

                                                        {canManageRoles && (
                                                            <label className="inline-flex items-center gap-2 text-xs text-vj-text-soft cursor-pointer">
                                                                <input
                                                                    type="checkbox"
                                                                    className="checkbox checkbox-xs checkbox-info"
                                                                    checked={grantJamRoleOnAdd}
                                                                    onChange={(e) =>
                                                                        setGrantJamRoleOnAdd(
                                                                            (e.target as HTMLInputElement).checked
                                                                        )
                                                                    }
                                                                />
                                                                <span>Asignar también rol Organizador de Jam si no lo tiene</span>
                                                            </label>
                                                        )}
                                                    </div>

                                                    <button
                                                        type="submit"
                                                        disabled={busy}
                                                        className="btn btn-sm bg-vj-cyan text-vj-ink hover:opacity-90 border-none gap-1.5 text-xs font-black"
                                                    >
                                                        <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
                                                        <span>Agregar colaborador</span>
                                                    </button>
                                                </div>
                                            </form>
                                        </div>
                                    </>
                                )}
                            </section>
                        </div>
                    )
                )}

                {/* ── Tab 3: Gobernanza y Sedes ── */}
                {activeTab === 'governance' && (
                    <div className="space-y-6">
                        <section className="rounded-vj border border-vj-border bg-vj-surface p-5 space-y-3">
                            <h2 className="text-sm font-bold text-vj-text">Resumen de gobernanza</h2>
                            <div className="overflow-x-auto">
                                <table className="table table-sm w-full">
                                    <thead>
                                        <tr className="text-vj-muted border-vj-hairline">
                                            <th>Jam (slug/edición)</th>
                                            <th>Destacada</th>
                                            <th>Prioridad</th>
                                            <th>jam_org_uid</th>
                                            <th>Propietario</th>
                                            <th className="text-right">Colab.</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {jamEvents.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} className="text-center text-xs text-vj-muted py-6">
                                                    No hay Game Jams registradas.
                                                </td>
                                            </tr>
                                        ) : (
                                            jamEvents.map((jam) => {
                                                const active = selectedJam?.id === jam.id;
                                                const coCount = jamOrganizers.filter((o) => o.jamId === jam.id).length;
                                                return (
                                                    <tr
                                                        key={jam.id}
                                                        onClick={() => setSelectedJamId(jam.id)}
                                                        className={`border-vj-hairline cursor-pointer transition-colors ${
                                                            active ? 'bg-vj-surface-2' : 'hover:bg-vj-bg-deep'
                                                        }`}
                                                    >
                                                        <td>
                                                            <div className="font-bold text-vj-text text-xs">{jam.name}</div>
                                                            <div className="font-mono text-xs text-vj-muted">
                                                                {jam.slug}/{jam.edition}
                                                            </div>
                                                        </td>
                                                        <td className="text-xs">
                                                            {jam.isFeatured ? (
                                                                <span className="text-vj-yellow font-bold">Sí</span>
                                                            ) : (
                                                                <span className="text-vj-muted">No</span>
                                                            )}
                                                        </td>
                                                        <td className="font-mono text-xs text-vj-text">{jam.sortPriority}</td>
                                                        <td className="font-mono text-xs text-vj-cyan">{jam.jamOrgUid || '—'}</td>
                                                        <td className="text-xs text-vj-text-soft">{resolveUserLabel(jam.ownerId)}</td>
                                                        <td className="text-right font-mono text-xs text-vj-text">{coCount}</td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </section>

                        {selectedJam && (canModerate || canEditAny) && (
                            <form
                                onSubmit={handleSaveGovernance}
                                className="rounded-vj border border-vj-border bg-vj-surface p-5 space-y-4 max-w-2xl"
                            >
                                <div>
                                    <h3 className="text-sm font-bold text-vj-text">
                                        Gobernanza: {selectedJam.name}
                                    </h3>
                                    <p className="text-xs text-vj-muted">
                                        Controla visibilidad destacada, orden y enlace al catálogo histórico de juegos.
                                    </p>
                                </div>

                                <label className="inline-flex items-center gap-2 text-xs font-bold text-vj-text cursor-pointer">
                                    <input
                                        type="checkbox"
                                        className="checkbox checkbox-sm checkbox-warning"
                                        checked={govFeatured}
                                        onChange={(e) =>
                                            setGovFeatured((e.target as HTMLInputElement).checked)
                                        }
                                    />
                                    <span>Destacada</span>
                                </label>

                                <div className="form-control">
                                    <label htmlFor="gov-sort-priority" className="label-text text-xs font-bold">
                                        Prioridad de orden
                                    </label>
                                    <input
                                        id="gov-sort-priority"
                                        type="number"
                                        value={govSortPriority}
                                        onInput={(e) =>
                                            setGovSortPriority((e.target as HTMLInputElement).value)
                                        }
                                        className="input input-bordered input-sm font-mono text-xs"
                                    />
                                </div>

                                <div className="form-control">
                                    <label htmlFor="gov-jam-org-uid" className="label-text text-xs font-bold">
                                        Sede histórica vinculada (jam_org_uid)
                                    </label>
                                    <input
                                        id="gov-jam-org-uid"
                                        type="text"
                                        value={govJamOrgUid}
                                        onInput={(e) =>
                                            setGovJamOrgUid((e.target as HTMLInputElement).value)
                                        }
                                        placeholder="Ej: 6, 8, 9"
                                        className="input input-bordered input-sm font-mono text-xs"
                                    />
                                    {knownJamOrgUids.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 pt-2">
                                            {knownJamOrgUids.map((uid) => (
                                                <button
                                                    key={uid}
                                                    type="button"
                                                    onClick={() => setGovJamOrgUid(uid)}
                                                    className="px-2 py-0.5 rounded-vj-sm border border-vj-border bg-vj-bg-deep hover:border-vj-cyan text-xs font-mono text-vj-cyan cursor-pointer"
                                                >
                                                    {uid}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <button
                                    type="submit"
                                    disabled={busy}
                                    className="btn btn-sm bg-vj-yellow text-vj-ink hover:opacity-90 border-none text-xs font-black"
                                >
                                    Guardar gobernanza
                                </button>
                            </form>
                        )}
                    </div>
                )}

                {/* ── Tab 4: Organizadores (RBAC) ── */}
                {activeTab === 'organizers' && (
                    <div className="space-y-6">
                        {canManageRoles && (
                            <form
                                onSubmit={handleAssignOrganizerRole}
                                className="rounded-vj border border-vj-border bg-vj-surface p-5 space-y-4"
                            >
                                <div>
                                    <h2 className="text-sm font-bold text-vj-text flex items-center gap-2">
                                        <FontAwesomeIcon icon={faUserPlus} className="text-vj-cyan" aria-hidden="true" />
                                        <span>Asignar rol Organizador de Jam (jam_organizer)</span>
                                    </h2>
                                    <p className="text-xs text-vj-muted">
                                        Habilita a un usuario para crear nuevas páginas de sedes en la web (/jams/studio), sin darle acceso al Backoffice.
                                    </p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                                    <input
                                        type="search"
                                        value={rbacUserSearch}
                                        onInput={(e) => setRbacUserSearch((e.target as HTMLInputElement).value)}
                                        placeholder="Filtrar usuarios por nombre o correo…"
                                        className="input input-bordered input-sm text-xs"
                                    />
                                    <select
                                        aria-label="Usuario para rol Organizador de Jam"
                                        value={rbacUserSelect}
                                        onChange={(e) =>
                                            setRbacUserSelect((e.target as HTMLSelectElement).value)
                                        }
                                        className="select select-bordered select-sm text-xs"
                                    >
                                        <option value="">Selecciona un usuario…</option>
                                        {assignableUsersForRbac.map((u) => (
                                            <option key={u.id} value={u.id}>
                                                {u.name || u.email} — {u.email || formatShortIdentity(u.id)}
                                            </option>
                                        ))}
                                    </select>
                                    <button
                                        type="submit"
                                        disabled={busy || !rbacUserSelect}
                                        className="btn btn-sm bg-vj-yellow text-vj-ink hover:opacity-90 border-none text-xs font-black"
                                    >
                                        Asignar rol
                                    </button>
                                </div>
                            </form>
                        )}

                        <section className="rounded-vj border border-vj-border bg-vj-surface p-5 space-y-3">
                            <h2 className="text-sm font-bold text-vj-text">
                                Usuarios con rol Organizador de Jam ({jamOrganizerRoleUsers.length})
                            </h2>
                            <div className="overflow-x-auto">
                                <table className="table table-sm w-full">
                                    <thead>
                                        <tr className="text-vj-muted border-vj-hairline">
                                            <th>Usuario</th>
                                            <th>Identity</th>
                                            <th className="text-right">Jams propias</th>
                                            <th className="text-right">Co-organizadas</th>
                                            {canManageRoles && <th className="text-right">Acciones</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {jamOrganizerRoleUsers.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={canManageRoles ? 5 : 4}
                                                    className="text-center text-xs text-vj-muted py-6"
                                                >
                                                    Aún no hay usuarios con el rol jam_organizer asignado.
                                                </td>
                                            </tr>
                                        ) : (
                                            jamOrganizerRoleUsers.map((entry) => (
                                                <tr key={entry.userId} className="border-vj-hairline">
                                                    <td>
                                                        <div className="font-bold text-xs text-vj-text">{entry.name}</div>
                                                        {entry.email && (
                                                            <div className="text-xs text-vj-muted">{entry.email}</div>
                                                        )}
                                                    </td>
                                                    <td className="font-mono text-xs text-vj-cyan">
                                                        {formatShortIdentity(entry.userId)}
                                                    </td>
                                                    <td className="text-right font-mono text-xs text-vj-text">
                                                        {entry.ownedCount}
                                                    </td>
                                                    <td className="text-right font-mono text-xs text-vj-text">
                                                        {entry.coOrgCount}
                                                    </td>
                                                    {canManageRoles && (
                                                        <td className="text-right">
                                                            <button
                                                                type="button"
                                                                disabled={busy}
                                                                onClick={() => handleRevokeOrganizerRole(entry.userId)}
                                                                className="btn btn-xs btn-ghost text-[#FF8A95]"
                                                            >
                                                                Revocar rol
                                                            </button>
                                                        </td>
                                                    )}
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    </div>
                )}
            </div>
        </PermissionGate>
    );
};

export default JamsAdminPage;
