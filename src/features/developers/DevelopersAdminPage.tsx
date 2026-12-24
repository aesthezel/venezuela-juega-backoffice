import { useEffect, useMemo, useState } from 'preact/hooks';
import { RoutableProps, route } from 'preact-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faBuilding,
    faCheck,
    faCircleCheck,
    faCodeBranch,
    faGamepad,
    faLink,
    faPlus,
    faRotate,
    faShieldHalved,
    faTrash,
    faUserAstronaut,
    faUsers,
    faXmark,
} from '@fortawesome/free-solid-svg-icons';
import {
    useBackoffice,
    type DeveloperAuthorshipClaimRow,
    type DeveloperGameEditRequestRow,
    type DeveloperStudioRow,
} from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { PermissionGate } from '@/common/components/layout/PermissionGate';
import { ExternalLink } from '@/common/components/ExternalLink';
import { useFeedbackToast } from '@/common/components/ui/Toast';
import { CatalogRecordEditor } from '@/features/catalog-admin/CatalogRecordEditor';
import {
    type CatalogGameRecord,
    type CatalogGameRow,
    type SheetKind,
    createEmptyRecord,
} from '@/spacetimedb/catalogTypes';

type TabKey = 'claims' | 'edits' | 'assignments' | 'studios';

const CLAIM_STATUS_BADGE: Record<DeveloperAuthorshipClaimRow['status'], { label: string; cls: string }> = {
    pending: { label: 'Pendiente', cls: 'border-vj-yellow/50 bg-vj-yellow/15 text-vj-yellow' },
    approved: { label: 'Aprobada', cls: 'border-vj-lime/50 bg-vj-lime/15 text-vj-lime' },
    rejected: { label: 'Rechazada', cls: 'border-vj-red/50 bg-vj-red/15 text-[#FF8A95]' },
    cancelled: { label: 'Cancelada', cls: 'border-vj-border bg-vj-surface-2 text-vj-muted' },
};

const EDIT_STATUS_BADGE: Record<DeveloperGameEditRequestRow['status'], { label: string; cls: string }> = {
    pending_review: { label: 'En revisión', cls: 'border-vj-yellow/50 bg-vj-yellow/15 text-vj-yellow' },
    approved_cached: { label: 'Aprobada · En caché', cls: 'border-vj-lime/50 bg-vj-lime/15 text-vj-lime' },
    rejected: { label: 'Rechazada', cls: 'border-vj-red/50 bg-vj-red/15 text-[#FF8A95]' },
    cancelled: { label: 'Cancelada', cls: 'border-vj-border bg-vj-surface-2 text-vj-muted' },
};

function findCatalogGame(
    catalogGames: readonly CatalogGameRow[],
    gameUid: string,
    sheetKind: SheetKind,
    gameSlug: string,
    catalogGameId?: string
): CatalogGameRow | null {
    if (catalogGameId && catalogGameId !== '0') {
        const byId = catalogGames.find((g) => g.id === catalogGameId);
        if (byId) return byId;
    }
    if (gameUid) {
        const byUid = catalogGames.find((g) => g.sheetUid === gameUid);
        if (byUid) return byUid;
    }
    return (
        catalogGames.find((g) => g.slug === gameSlug && g.sheetKind === sheetKind) ??
        catalogGames.find((g) => g.slug === gameSlug) ??
        null
    );
}

const CREATE_NEW_STUDIO_SENTINEL = '__create_new__';

const DevelopersAdminPage = (_props: RoutableProps) => {
    const {
        data,
        can,
        acquireDomain,
        adminReviewDeveloperClaim,
        adminAssignGameToDeveloper,
        adminRevokeDeveloperGameAssignment,
        adminUpdateDeveloperEditDraft,
        adminApproveDeveloperGameEdit,
        adminRejectDeveloperGameEdit,
        adminUpsertDeveloperStudio,
        adminLinkGameToStudio,
        adminUnlinkGameFromStudio,
        adminAssignStudioMember,
        adminRevokeStudioMember,
        adminSyncStudiosFromCatalog,
    } = useBackoffice();

    const canManageAuthorship = can(PERMISSIONS.DEVELOPER_MANAGE_AUTHORSHIP);

    useEffect(() => {
        if (!acquireDomain) return;
        const releaseCatalog = acquireDomain('catalogGames');
        const releaseStudios = acquireDomain('developerStudios');
        return () => {
            releaseCatalog();
            releaseStudios();
        };
    }, [acquireDomain]);
    const canModerateEdits =
        canManageAuthorship ||
        can(PERMISSIONS.CATALOG_MODERATE_SUBMISSIONS) ||
        can(PERMISSIONS.CATALOG_EDIT_GAMES);

    const [activeTab, setActiveTab] = useState<TabKey>('claims');
    const [busy, setBusy] = useState(false);
    const [lastApprovedCachedGame, setLastApprovedCachedGame] = useState<string | null>(null);
    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Desarrolladores actualizado',
        errorTitle: 'Error en Desarrolladores',
    });

    // ── Claims state ──
    const [claimStatusFilter, setClaimStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
    const [selectedClaimId, setSelectedClaimId] = useState<string | null>(null);
    const [claimRoleInGame, setClaimRoleInGame] = useState<'owner' | 'collaborator'>('owner');
    const [claimGrantRole, setClaimGrantRole] = useState(true);
    const [claimLinkStudio, setClaimLinkStudio] = useState(true);
    const [claimTargetStudioSelection, setClaimTargetStudioSelection] = useState<string>(CREATE_NEW_STUDIO_SENTINEL);
    const [claimNewStudioName, setClaimNewStudioName] = useState('');
    const [claimStudioMemberRole, setClaimStudioMemberRole] = useState<'owner' | 'member'>('owner');
    const [claimReviewNotes, setClaimReviewNotes] = useState('');

    // ── Edits state ──
    const [editStatusFilter, setEditStatusFilter] = useState<'pending_review' | 'approved_cached' | 'rejected' | 'all'>('pending_review');
    const [selectedEditId, setSelectedEditId] = useState<string | null>(null);
    const [editDraftRecord, setEditDraftRecord] = useState<CatalogGameRecord>(createEmptyRecord());
    const [editReviewNotes, setEditReviewNotes] = useState('');

    // ── Assignments state ──
    const [assignUserSearch, setAssignUserSearch] = useState('');
    const [assignUserId, setAssignUserId] = useState('');
    const [assignSheetFilter, setAssignSheetFilter] = useState<'all' | SheetKind>('all');
    const [assignGameSearch, setAssignGameSearch] = useState('');
    const [assignGameId, setAssignGameId] = useState('');
    const [assignRoleInGame, setAssignRoleInGame] = useState<'owner' | 'collaborator'>('owner');
    const [assignGrantRole, setAssignGrantRole] = useState(true);
    const [assignNotes, setAssignNotes] = useState('');
    const [assignmentsShowRevoked, setAssignmentsShowRevoked] = useState(false);
    const [assignmentsSearch, setAssignmentsSearch] = useState('');

    // ── Studios state ──
    const [studioSearch, setStudioSearch] = useState('');
    const [selectedStudioUid, setSelectedStudioUid] = useState<string | null>(null);
    const [creatingStudio, setCreatingStudio] = useState(false);
    const [newStudioName, setNewStudioName] = useState('');
    const [newStudioHandle, setNewStudioHandle] = useState('');
    const [newStudioKind, setNewStudioKind] = useState<DeveloperStudioRow['studioKind']>('studio');
    const [studioEditName, setStudioEditName] = useState('');
    const [studioEditHandle, setStudioEditHandle] = useState('');
    const [studioEditKind, setStudioEditKind] = useState<DeveloperStudioRow['studioKind']>('studio');
    const [studioEditCountry, setStudioEditCountry] = useState('Venezuela');
    const [studioEditWebsite, setStudioEditWebsite] = useState('');
    const [studioEditLogo, setStudioEditLogo] = useState('');
    const [studioEditBanner, setStudioEditBanner] = useState('');
    const [studioEditBio, setStudioEditBio] = useState('');
    const [studioEditVerified, setStudioEditVerified] = useState(false);
    const [studioLinkGameSearch, setStudioLinkGameSearch] = useState('');
    const [studioLinkGameId, setStudioLinkGameId] = useState('');
    const [studioLinkCreditRole, setStudioLinkCreditRole] = useState<'developer' | 'co_developer' | 'publisher'>('developer');
    const [studioAddMemberUserId, setStudioAddMemberUserId] = useState('');
    const [studioAddMemberRole, setStudioAddMemberRole] = useState<'owner' | 'member'>('owner');
    const [studioAddMemberGrantRole, setStudioAddMemberGrantRole] = useState(true);

    const pendingClaimsCount = useMemo(
        () => data.developerClaims.filter((c) => c.status === 'pending').length,
        [data.developerClaims]
    );
    const pendingEditsCount = useMemo(
        () => data.developerEditRequests.filter((e) => e.status === 'pending_review').length,
        [data.developerEditRequests]
    );
    const activeAssignmentsCount = useMemo(
        () => data.developerAssignments.filter((a) => a.isActive).length,
        [data.developerAssignments]
    );
    const studiosByUid = useMemo(() => {
        const map = new Map<string, DeveloperStudioRow>();
        for (const s of data.developerStudios) map.set(s.uid, s);
        return map;
    }, [data.developerStudios]);

    const usersById = useMemo(() => {
        const map = new Map<string, (typeof data.adminUsers)[number]>();
        for (const u of data.adminUsers) map.set(u.id, u);
        return map;
    }, [data.adminUsers]);

    const rolesByUserId = useMemo(() => {
        const map = new Map<string, string[]>();
        for (const r of data.adminUserRoles) {
            const list = map.get(r.userId) ?? [];
            list.push(r.roleSlug);
            map.set(r.userId, list);
        }
        return map;
    }, [data.adminUserRoles]);

    // ── Claims filtering & selection ──
    const filteredClaims = useMemo(
        () =>
            data.developerClaims.filter(
                (c) => claimStatusFilter === 'all' || c.status === claimStatusFilter
            ),
        [data.developerClaims, claimStatusFilter]
    );

    const selectedClaim = useMemo(
        () =>
            data.developerClaims.find((c) => c.id === selectedClaimId) ??
            filteredClaims[0] ??
            null,
        [data.developerClaims, filteredClaims, selectedClaimId]
    );

    const selectedClaimCatalogGame = useMemo(
        () =>
            selectedClaim
                ? findCatalogGame(
                      data.catalogGames,
                      selectedClaim.gameUid,
                      selectedClaim.sheetKind,
                      selectedClaim.gameSlug
                  )
                : null,
        [data.catalogGames, selectedClaim]
    );

    const selectedClaimLinkedStudios = useMemo(() => {
        if (!selectedClaim) return [];
        const uids = new Set<string>();
        for (const link of data.developerStudioGames) {
            if (
                (selectedClaim.gameUid && link.gameUid === selectedClaim.gameUid) ||
                (link.gameSlug === selectedClaim.gameSlug && link.sheetKind === selectedClaim.sheetKind)
            ) {
                uids.add(link.studioUid);
            }
        }
        return Array.from(uids)
            .map((uid) => studiosByUid.get(uid))
            .filter((s): s is DeveloperStudioRow => Boolean(s));
    }, [data.developerStudioGames, selectedClaim, studiosByUid]);

    useEffect(() => {
        if (!selectedClaim) return;
        setClaimRoleInGame(selectedClaim.claimRole);
        setClaimGrantRole(true);
        setClaimLinkStudio(true);
        setClaimStudioMemberRole(selectedClaim.claimRole === 'collaborator' ? 'member' : 'owner');
        setClaimReviewNotes(selectedClaim.reviewNotes);

        const defaultName =
            selectedClaim.claimedStudioName ||
            selectedClaimCatalogGame?.workingRecord.developers.split(/[,;]+/)[0]?.trim() ||
            selectedClaim.gameTitle;
        setClaimNewStudioName(defaultName);

        if (selectedClaim.claimedStudioUid && studiosByUid.has(selectedClaim.claimedStudioUid)) {
            setClaimTargetStudioSelection(selectedClaim.claimedStudioUid);
        } else if (selectedClaimLinkedStudios.length === 1) {
            setClaimTargetStudioSelection(selectedClaimLinkedStudios[0].uid);
        } else {
            const norm = defaultName.trim().toLowerCase();
            const matching = data.developerStudios.filter((s) => s.name.trim().toLowerCase() === norm);
            setClaimTargetStudioSelection(
                matching.length === 1 ? matching[0].uid : CREATE_NEW_STUDIO_SENTINEL
            );
        }
    }, [selectedClaim?.id, selectedClaim?.updatedAtMs]);

    const selectedClaimExistingAssignees = useMemo(() => {
        if (!selectedClaim) return [];
        return data.developerAssignments.filter(
            (a) =>
                a.isActive &&
                ((selectedClaim.gameUid && a.gameUid === selectedClaim.gameUid) ||
                    (a.gameSlug === selectedClaim.gameSlug && a.sheetKind === selectedClaim.sheetKind))
        );
    }, [data.developerAssignments, selectedClaim]);

    // ── Edits filtering & selection ──
    const filteredEdits = useMemo(
        () =>
            data.developerEditRequests.filter(
                (e) => editStatusFilter === 'all' || e.status === editStatusFilter
            ),
        [data.developerEditRequests, editStatusFilter]
    );

    const selectedEdit = useMemo(
        () =>
            data.developerEditRequests.find((e) => e.id === selectedEditId) ??
            filteredEdits[0] ??
            null,
        [data.developerEditRequests, filteredEdits, selectedEditId]
    );

    const selectedEditCatalogGame = useMemo(
        () =>
            selectedEdit
                ? findCatalogGame(
                      data.catalogGames,
                      selectedEdit.gameUid,
                      selectedEdit.sheetKind,
                      selectedEdit.gameSlug,
                      selectedEdit.catalogGameId
                  )
                : null,
        [data.catalogGames, selectedEdit]
    );

    useEffect(() => {
        if (selectedEdit) {
            setEditDraftRecord(selectedEdit.proposedRecord);
            setEditReviewNotes(selectedEdit.reviewNotes);
        }
    }, [selectedEdit?.id, selectedEdit?.updatedAtMs]);

    // ── Assignments filters ──
    const candidateUsers = useMemo(() => {
        const q = assignUserSearch.trim().toLowerCase();
        if (!q) return data.adminUsers.slice(0, 40);
        return data.adminUsers
            .filter(
                (u) =>
                    u.name.toLowerCase().includes(q) ||
                    u.email.toLowerCase().includes(q) ||
                    u.subject.toLowerCase().includes(q)
            )
            .slice(0, 40);
    }, [data.adminUsers, assignUserSearch]);

    const candidateGames = useMemo(() => {
        const q = assignGameSearch.trim().toLowerCase();
        return data.catalogGames
            .filter((g) => {
                if (assignSheetFilter !== 'all' && g.sheetKind !== assignSheetFilter) return false;
                if (!q) return true;
                return (
                    g.title.toLowerCase().includes(q) ||
                    g.slug.includes(q) ||
                    g.sheetUid.toLowerCase().includes(q) ||
                    g.workingRecord.developers.toLowerCase().includes(q)
                );
            })
            .slice(0, 60);
    }, [data.catalogGames, assignSheetFilter, assignGameSearch]);

    const filteredAssignments = useMemo(() => {
        const q = assignmentsSearch.trim().toLowerCase();
        return data.developerAssignments.filter((a) => {
            if (!assignmentsShowRevoked && !a.isActive) return false;
            if (!q) return true;
            const user = usersById.get(a.userId);
            return (
                a.gameTitle.toLowerCase().includes(q) ||
                a.gameSlug.includes(q) ||
                a.gameUid.toLowerCase().includes(q) ||
                (user?.name || '').toLowerCase().includes(q) ||
                (user?.email || '').toLowerCase().includes(q) ||
                (user?.subject || '').toLowerCase().includes(q)
            );
        });
    }, [data.developerAssignments, assignmentsShowRevoked, assignmentsSearch, usersById]);

    // ── Studios filtering & selection ──
    const filteredStudios = useMemo(() => {
        const q = studioSearch.trim().toLowerCase();
        if (!q) return data.developerStudios;
        return data.developerStudios.filter(
            (s) =>
                s.name.toLowerCase().includes(q) ||
                s.handle.toLowerCase().includes(q) ||
                s.uid.toLowerCase().includes(q)
        );
    }, [data.developerStudios, studioSearch]);

    const selectedStudio = useMemo(
        () =>
            data.developerStudios.find((s) => s.uid === selectedStudioUid) ??
            filteredStudios[0] ??
            null,
        [data.developerStudios, filteredStudios, selectedStudioUid]
    );

    useEffect(() => {
        if (!selectedStudio) return;
        setStudioEditName(selectedStudio.name);
        setStudioEditHandle(selectedStudio.handle);
        setStudioEditKind(selectedStudio.studioKind);
        setStudioEditCountry(selectedStudio.country || 'Venezuela');
        setStudioEditWebsite(selectedStudio.websiteUrl);
        setStudioEditLogo(selectedStudio.logoUrl);
        setStudioEditBanner(selectedStudio.bannerUrl);
        setStudioEditBio(selectedStudio.bio);
        setStudioEditVerified(selectedStudio.isVerified);
    }, [selectedStudio?.uid, selectedStudio?.updatedAtMs]);

    const selectedStudioGames = useMemo(
        () =>
            selectedStudio
                ? data.developerStudioGames.filter((g) => g.studioUid === selectedStudio.uid)
                : [],
        [data.developerStudioGames, selectedStudio]
    );

    const selectedStudioMembers = useMemo(
        () =>
            selectedStudio
                ? data.developerStudioMembers.filter(
                      (m) => m.studioUid === selectedStudio.uid && m.isActive
                  )
                : [],
        [data.developerStudioMembers, selectedStudio]
    );

    const studioCandidateGames = useMemo(() => {
        const q = studioLinkGameSearch.trim().toLowerCase();
        return data.catalogGames
            .filter(
                (g) =>
                    !q ||
                    g.title.toLowerCase().includes(q) ||
                    g.sheetUid.toLowerCase().includes(q) ||
                    g.workingRecord.developers.toLowerCase().includes(q)
            )
            .slice(0, 50);
    }, [data.catalogGames, studioLinkGameSearch]);

    // ── Handlers ──
    const handleReviewClaim = async (decision: 'approve' | 'reject') => {
        if (!selectedClaim || busy) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        const createNewStudio = claimTargetStudioSelection === CREATE_NEW_STUDIO_SENTINEL;
        try {
            await adminReviewDeveloperClaim({
                claimId: selectedClaim.idBigInt,
                decision,
                grantDeveloperRole: decision === 'approve' && claimGrantRole,
                roleInGame: claimRoleInGame,
                linkStudio: decision === 'approve' && claimLinkStudio,
                targetStudioUid: createNewStudio ? '' : claimTargetStudioSelection,
                targetStudioName: createNewStudio ? claimNewStudioName.trim() : '',
                createNewStudio: decision === 'approve' && claimLinkStudio && createNewStudio,
                studioMemberRole: claimStudioMemberRole,
                reviewNotes: claimReviewNotes,
            });
            setFeedback(
                decision === 'approve'
                    ? `Autoría aprobada para "${selectedClaim.gameTitle}"${claimGrantRole ? ' (rol developer)' : ''}${claimLinkStudio ? ' y enlazada al estudio' : ''}.`
                    : `Petición de autoría rechazada para "${selectedClaim.gameTitle}".`
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleSaveEditDraft = async () => {
        if (!selectedEdit || busy) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await adminUpdateDeveloperEditDraft(
                selectedEdit.idBigInt,
                editDraftRecord,
                editReviewNotes
            );
            setFeedback(`Borrador actualizado para "${selectedEdit.gameTitle}".`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleApproveEdit = async () => {
        if (!selectedEdit || busy) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        setLastApprovedCachedGame(null);
        try {
            await adminApproveDeveloperGameEdit(
                selectedEdit.idBigInt,
                editDraftRecord,
                editReviewNotes
            );
            setLastApprovedCachedGame(selectedEdit.gameTitle);
            setFeedback(
                `Cambios de "${selectedEdit.gameTitle}" guardados en caché local (Post-edición). Publica al Excel desde Catálogo Cacheado o Sync.`
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleRejectEdit = async () => {
        if (!selectedEdit || busy) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await adminRejectDeveloperGameEdit(
                selectedEdit.idBigInt,
                editReviewNotes || 'Cambios rechazados por moderación.'
            );
            setFeedback(`Revisión rechazada para "${selectedEdit.gameTitle}".`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleDirectAssign = async (e: Event) => {
        e.preventDefault();
        if (busy) return;
        const user = usersById.get(assignUserId);
        const game = data.catalogGames.find((g) => g.id === assignGameId);
        if (!user || !game) {
            setError('Selecciona una cuenta de usuario y un juego del catálogo.');
            return;
        }
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await adminAssignGameToDeveloper({
                targetUserHex: user.id,
                gameUid: game.sheetUid,
                sheetKind: game.sheetKind,
                gameSlug: game.slug,
                gameTitle: game.title,
                roleInGame: assignRoleInGame,
                grantDeveloperRole: assignGrantRole,
                notes: assignNotes,
            });
            setFeedback(
                `Juego "${game.title}" asignado a ${user.name || user.email || user.subject}${assignGrantRole ? ' (con rol developer)' : ''}.`
            );
            setAssignNotes('');
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleRevokeAssignment = async (assignmentId: bigint, gameTitle: string) => {
        if (busy) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await adminRevokeDeveloperGameAssignment(assignmentId, 'Revocada desde el panel de Desarrolladores.');
            setFeedback(`Acceso revocado para "${gameTitle}".`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleCreateStudio = async (e: Event) => {
        e.preventDefault();
        if (busy || !newStudioName.trim()) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await adminUpsertDeveloperStudio({
                studioUid: '',
                name: newStudioName.trim(),
                handle: newStudioHandle.trim(),
                studioKind: newStudioKind,
                bio: '',
                logoUrl: '',
                bannerUrl: '',
                websiteUrl: '',
                country: 'Venezuela',
                socials: [],
                isVerified: false,
            });
            setFeedback(`Estudio "${newStudioName.trim()}" creado con UID único.`);
            setNewStudioName('');
            setNewStudioHandle('');
            setCreatingStudio(false);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleSaveStudio = async (e: Event) => {
        e.preventDefault();
        if (!selectedStudio || busy) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await adminUpsertDeveloperStudio({
                studioUid: selectedStudio.uid,
                name: studioEditName.trim(),
                handle: studioEditHandle.trim(),
                studioKind: studioEditKind,
                bio: studioEditBio.trim(),
                logoUrl: studioEditLogo.trim(),
                bannerUrl: studioEditBanner.trim(),
                websiteUrl: studioEditWebsite.trim(),
                country: studioEditCountry.trim(),
                socials: selectedStudio.socials,
                isVerified: studioEditVerified,
            });
            setFeedback(`Estudio "${studioEditName.trim()}" actualizado.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleSyncStudios = async () => {
        if (busy) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await adminSyncStudiosFromCatalog();
            setFeedback('Sincronización de estudios desde el catálogo completada.');
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleLinkGameToStudio = async () => {
        if (!selectedStudio || !studioLinkGameId || busy) return;
        const game = data.catalogGames.find((g) => g.id === studioLinkGameId);
        if (!game) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await adminLinkGameToStudio({
                studioUid: selectedStudio.uid,
                gameUid: game.sheetUid,
                sheetKind: game.sheetKind,
                gameSlug: game.slug,
                gameTitle: game.title,
                creditRole: studioLinkCreditRole,
            });
            setFeedback(`Juego "${game.title}" vinculado a ${selectedStudio.name}.`);
            setStudioLinkGameId('');
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    const handleAddStudioMember = async () => {
        if (!selectedStudio || !studioAddMemberUserId || busy) return;
        setBusy(true);
        setError(null);
        setFeedback(null);
        try {
            await adminAssignStudioMember({
                studioUid: selectedStudio.uid,
                targetUserHex: studioAddMemberUserId,
                memberRole: studioAddMemberRole,
                grantDeveloperRole: studioAddMemberGrantRole,
                notes: 'Agregado desde pestaña Estudios.',
            });
            setFeedback(`Miembro agregado a ${selectedStudio.name}.`);
            setStudioAddMemberUserId('');
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <PermissionGate
            anyOf={[
                PERMISSIONS.DEVELOPER_MANAGE_AUTHORSHIP,
                PERMISSIONS.CATALOG_MODERATE_SUBMISSIONS,
                PERMISSIONS.CATALOG_VIEW_ENTRIES,
            ]}
            fallback={
                <div className="rounded-vj border border-vj-border bg-vj-surface p-8 text-center text-sm text-vj-text-soft">
                    Requiere permiso <code className="font-mono text-vj-cyan">developer_manage_authorship</code> o <code className="font-mono text-vj-cyan">catalog_view_entries</code>.
                </div>
            }
        >
            <div className="space-y-6">
                <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-vj-hairline">
                    <div>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.16em] text-vj-cyan mb-1">
                            <FontAwesomeIcon icon={faUserAstronaut} aria-hidden="true" />
                            <span>Autoría &amp; Edición Web</span>
                        </span>
                        <h1 className="text-2xl sm:text-3xl font-black text-vj-text tracking-tight">
                            Desarrolladores y Estudios
                        </h1>
                        <p className="text-sm text-vj-text-soft mt-1">
                            Analiza peticiones de autoría, enlaza cuentas a estudios con UID único (<code className="font-mono text-vj-cyan">dev_...</code>) y aprueba revisiones hacia la caché local.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <span className="px-3 py-1.5 rounded-vj-sm border border-vj-yellow/40 bg-vj-yellow/10 text-vj-yellow text-xs font-black tabular-nums">
                            {pendingClaimsCount} autoría pend.
                        </span>
                        <span className="px-3 py-1.5 rounded-vj-sm border border-vj-cyan/40 bg-vj-cyan/10 text-vj-cyan text-xs font-black tabular-nums">
                            {pendingEditsCount} ediciones pend.
                        </span>
                        <span className="px-3 py-1.5 rounded-vj-sm border border-vj-lime/40 bg-vj-lime/10 text-vj-lime text-xs font-black tabular-nums">
                            {data.developerStudios.length} estudios
                        </span>
                    </div>
                </header>

                {feedback && (
                    <div className="alert alert-success text-xs rounded-vj flex items-center justify-between gap-3">
                        <span>{feedback}</span>
                        {lastApprovedCachedGame && (
                            <button
                                type="button"
                                onClick={() => route('/catalog')}
                                className="btn btn-xs btn-neutral rounded-vj-sm font-bold shrink-0"
                            >
                                Ir a Catálogo Cacheado →
                            </button>
                        )}
                    </div>
                )}
                {error && <div className="alert alert-error text-xs rounded-vj">{error}</div>}

                {/* Tabs */}
                <div className="flex flex-wrap gap-2 border-b border-vj-border/70 pb-3" role="tablist">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'claims'}
                        onClick={() => setActiveTab('claims')}
                        className={`btn btn-sm rounded-vj-sm font-bold gap-2 ${
                            activeTab === 'claims' ? 'btn-primary' : 'btn-ghost border border-vj-border'
                        }`}
                    >
                        <FontAwesomeIcon icon={faShieldHalved} aria-hidden="true" />
                        Peticiones de Autoría ({pendingClaimsCount})
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'edits'}
                        onClick={() => setActiveTab('edits')}
                        className={`btn btn-sm rounded-vj-sm font-bold gap-2 ${
                            activeTab === 'edits' ? 'btn-primary' : 'btn-ghost border border-vj-border'
                        }`}
                    >
                        <FontAwesomeIcon icon={faCodeBranch} aria-hidden="true" />
                        Revisiones de Cambios ({pendingEditsCount})
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'assignments'}
                        onClick={() => setActiveTab('assignments')}
                        className={`btn btn-sm rounded-vj-sm font-bold gap-2 ${
                            activeTab === 'assignments' ? 'btn-primary' : 'btn-ghost border border-vj-border'
                        }`}
                    >
                        <FontAwesomeIcon icon={faGamepad} aria-hidden="true" />
                        Asignaciones ({activeAssignmentsCount})
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'studios'}
                        onClick={() => setActiveTab('studios')}
                        className={`btn btn-sm rounded-vj-sm font-bold gap-2 ${
                            activeTab === 'studios' ? 'btn-primary' : 'btn-ghost border border-vj-border'
                        }`}
                    >
                        <FontAwesomeIcon icon={faBuilding} aria-hidden="true" />
                        Estudios ({data.developerStudios.length})
                    </button>
                </div>

                {/* TAB 1: Peticiones de Autoría */}
                {activeTab === 'claims' && (
                    <div className="space-y-4">
                        <div className="flex flex-wrap gap-1.5">
                            {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
                                <button
                                    key={st}
                                    type="button"
                                    onClick={() => setClaimStatusFilter(st)}
                                    className={`btn btn-xs rounded-vj-sm ${
                                        claimStatusFilter === st ? 'btn-primary' : 'btn-outline border-vj-border'
                                    }`}
                                >
                                    {st === 'pending'
                                        ? `Pendientes (${pendingClaimsCount})`
                                        : st === 'approved'
                                          ? 'Aprobadas'
                                          : st === 'rejected'
                                            ? 'Rechazadas'
                                            : 'Todas'}
                                </button>
                            ))}
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                            <section className="lg:col-span-4 rounded-vj border border-vj-border bg-vj-surface p-3 space-y-2 max-h-[70vh] overflow-y-auto">
                                {filteredClaims.length === 0 ? (
                                    <p className="text-xs text-vj-muted text-center py-10">
                                        No hay peticiones de autoría en este filtro.
                                    </p>
                                ) : (
                                    filteredClaims.map((claim) => {
                                        const active = selectedClaim?.id === claim.id;
                                        const badge = CLAIM_STATUS_BADGE[claim.status];
                                        return (
                                            <button
                                                key={claim.id}
                                                type="button"
                                                onClick={() => setSelectedClaimId(claim.id)}
                                                className={`w-full text-left p-3 rounded-vj-sm border transition-all cursor-pointer space-y-1.5 ${
                                                    active
                                                        ? 'border-vj-cyan bg-vj-cyan/10'
                                                        : 'border-vj-border/60 bg-vj-surface-2/40 hover:bg-vj-surface-2'
                                                }`}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <span className="font-bold text-sm text-vj-text truncate">
                                                        {claim.gameTitle}
                                                    </span>
                                                    <span className={`px-1.5 py-0.5 rounded-vj-sm border text-[10px] font-black shrink-0 ${badge.cls}`}>
                                                        {badge.label}
                                                    </span>
                                                </div>
                                                <div className="text-xs text-vj-text-soft truncate">
                                                    {claim.requesterName || claim.requesterEmail || claim.requesterId.slice(0, 12)}
                                                </div>
                                                {claim.claimedStudioName && (
                                                    <div className="text-[11px] font-bold text-vj-cyan truncate">
                                                        Estudio: {claim.claimedStudioName}
                                                    </div>
                                                )}
                                            </button>
                                        );
                                    })
                                )}
                            </section>

                            <section className="lg:col-span-8 rounded-vj border border-vj-border bg-vj-surface p-5 space-y-5">
                                {!selectedClaim ? (
                                    <p className="text-sm text-vj-muted text-center py-14">
                                        Selecciona una petición de autoría para analizar las pruebas y aprobar o rechazar la asignación.
                                    </p>
                                ) : (
                                    <>
                                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-vj-hairline pb-4">
                                            <div>
                                                <h2 className="text-xl font-black text-vj-text">
                                                    {selectedClaim.gameTitle}
                                                </h2>
                                                <p className="text-xs font-mono text-vj-muted mt-0.5">
                                                    {selectedClaim.gameUid || `${selectedClaim.sheetKind}:${selectedClaim.gameSlug}`} · Solicitud #{selectedClaim.id}
                                                </p>
                                            </div>
                                            <span className={`px-2.5 py-1 rounded-vj-sm border text-xs font-black ${CLAIM_STATUS_BADGE[selectedClaim.status].cls}`}>
                                                {CLAIM_STATUS_BADGE[selectedClaim.status].label}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="rounded-vj-sm border border-vj-border/70 bg-vj-surface-2/60 p-4 space-y-2 text-xs">
                                                <div className="text-[11px] font-black uppercase tracking-wider text-vj-cyan">
                                                    Solicitante
                                                </div>
                                                <div className="font-bold text-sm text-vj-text">
                                                    {selectedClaim.requesterName || 'Sin nombre'}
                                                </div>
                                                {selectedClaim.requesterEmail && (
                                                    <div className="text-vj-text-soft">{selectedClaim.requesterEmail}</div>
                                                )}
                                                <div className="font-mono text-vj-muted break-all">
                                                    {usersById.get(selectedClaim.requesterId)?.subject || selectedClaim.requesterId}
                                                </div>
                                                {selectedClaim.claimedStudioName && (
                                                    <div className="pt-1 text-vj-cyan font-bold">
                                                        Estudio indicado: {selectedClaim.claimedStudioName}
                                                    </div>
                                                )}
                                                <div className="flex flex-wrap gap-1 pt-1">
                                                    {(rolesByUserId.get(selectedClaim.requesterId) ?? []).map((r) => (
                                                        <span key={r} className="badge badge-xs badge-outline font-mono">
                                                            {r}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>

                                            <div className="rounded-vj-sm border border-vj-border/70 bg-vj-surface-2/60 p-4 space-y-2 text-xs">
                                                <div className="text-[11px] font-black uppercase tracking-wider text-vj-yellow">
                                                    Referencia en Catálogo
                                                </div>
                                                <div className="flex gap-3">
                                                    {selectedClaimCatalogGame?.workingRecord.coverUrl && (
                                                        <img
                                                            src={selectedClaimCatalogGame.workingRecord.coverUrl}
                                                            alt={selectedClaim.gameTitle}
                                                            className="w-16 h-16 rounded-vj-sm object-cover border border-vj-border shrink-0"
                                                        />
                                                    )}
                                                    <div className="space-y-1 min-w-0">
                                                        <div className="text-vj-text-soft">
                                                            <strong className="text-vj-text">Devs en Excel:</strong>{' '}
                                                            {selectedClaimCatalogGame?.workingRecord.developers || 'No especificado'}
                                                        </div>
                                                        <div className="text-vj-text-soft">
                                                            <strong className="text-vj-text">Estudios vinculados:</strong>{' '}
                                                            {selectedClaimLinkedStudios.length > 0
                                                                ? selectedClaimLinkedStudios.map((s) => `${s.name} (@${s.handle})`).join(', ')
                                                                : 'Ninguno aún'}
                                                        </div>
                                                        <div className="text-vj-text-soft">
                                                            <strong className="text-vj-text">Asignados directos:</strong>{' '}
                                                            {selectedClaimExistingAssignees.length}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="space-y-3">
                                            <div className="rounded-vj-sm border border-vj-border/70 bg-vj-bg-deep/50 p-4 space-y-1.5">
                                                <div className="text-[11px] font-black uppercase tracking-wider text-vj-muted">
                                                    Mensaje del solicitante
                                                </div>
                                                <p className="text-sm text-vj-text-soft whitespace-pre-wrap leading-relaxed">
                                                    {selectedClaim.message}
                                                </p>
                                            </div>

                                            <div className="space-y-2">
                                                <div className="text-[11px] font-black uppercase tracking-wider text-vj-muted flex items-center gap-1.5">
                                                    <FontAwesomeIcon icon={faLink} aria-hidden="true" />
                                                    Enlaces de prueba ({selectedClaim.proofLinks.length})
                                                </div>
                                                {selectedClaim.proofLinks.length === 0 ? (
                                                    <p className="text-xs text-vj-muted italic">
                                                        No se adjuntaron enlaces de prueba.
                                                    </p>
                                                ) : (
                                                    <ul className="space-y-1.5">
                                                        {selectedClaim.proofLinks.map((lnk, idx) => (
                                                            <li
                                                                key={`${lnk.url}-${idx}`}
                                                                className="flex items-center gap-2 text-xs bg-vj-surface-2/60 border border-vj-border/50 rounded-vj-sm px-3 py-2"
                                                            >
                                                                <span className="font-bold text-vj-cyan shrink-0">
                                                                    {lnk.label}:
                                                                </span>
                                                                <ExternalLink
                                                                    href={lnk.url}
                                                                    className="font-mono text-vj-text hover:text-vj-yellow truncate"
                                                                >
                                                                    {lnk.url}
                                                                </ExternalLink>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                )}
                                            </div>
                                        </div>

                                        {canManageAuthorship && selectedClaim.status === 'pending' && (
                                            <div className="rounded-vj-sm border border-vj-cyan/35 bg-vj-cyan/5 p-4 space-y-4">
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                    <label className="form-control">
                                                        <span className="label-text text-xs font-bold">Rol dentro del juego</span>
                                                        <select
                                                            value={claimRoleInGame}
                                                            onChange={(e) =>
                                                                setClaimRoleInGame(
                                                                    (e.target as HTMLSelectElement).value as 'owner' | 'collaborator'
                                                                )
                                                            }
                                                            className="select select-bordered select-sm bg-vj-bg-deep"
                                                        >
                                                            <option value="owner">Desarrollador / Estudio principal</option>
                                                            <option value="collaborator">Co-desarrollador / Colaborador</option>
                                                        </select>
                                                    </label>

                                                    <label className="flex items-center gap-2.5 text-xs font-bold text-vj-text cursor-pointer pt-5">
                                                        <input
                                                            type="checkbox"
                                                            checked={claimGrantRole}
                                                            onChange={(e) =>
                                                                setClaimGrantRole((e.target as HTMLInputElement).checked)
                                                            }
                                                            className="checkbox checkbox-sm checkbox-primary"
                                                        />
                                                        <span>Asignar automáticamente el rol <code className="font-mono text-vj-cyan">developer</code></span>
                                                    </label>
                                                </div>

                                                {/* Bloque de enlace al estudio desarrollador */}
                                                <div className="rounded-vj-sm border border-vj-yellow/35 bg-vj-bg-deep/50 p-3.5 space-y-3">
                                                    <label className="flex items-center gap-2.5 text-xs font-bold text-vj-text cursor-pointer">
                                                        <input
                                                            type="checkbox"
                                                            checked={claimLinkStudio}
                                                            onChange={(e) =>
                                                                setClaimLinkStudio((e.target as HTMLInputElement).checked)
                                                            }
                                                            className="checkbox checkbox-sm checkbox-warning"
                                                        />
                                                        <span>Enlazar también al estudio desarrollador del juego (hereda edición de sus juegos)</span>
                                                    </label>

                                                    {claimLinkStudio && (
                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                            <label className="form-control">
                                                                <span className="label-text text-xs font-bold">Estudio destino</span>
                                                                <select
                                                                    aria-label="Estudio destino"
                                                                    value={claimTargetStudioSelection}
                                                                    onChange={(e) =>
                                                                        setClaimTargetStudioSelection((e.target as HTMLSelectElement).value)
                                                                    }
                                                                    className="select select-bordered select-sm bg-vj-bg-deep"
                                                                >
                                                                    <option value={CREATE_NEW_STUDIO_SENTINEL}>
                                                                        + Crear nuevo estudio (UID único dev_...)
                                                                    </option>
                                                                    {data.developerStudios.map((st) => (
                                                                        <option key={st.uid} value={st.uid}>
                                                                            {`${st.name} (@${st.handle} · ${st.uid})`}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            </label>

                                                            <label className="form-control">
                                                                <span className="label-text text-xs font-bold">Rol en el estudio</span>
                                                                <select
                                                                    value={claimStudioMemberRole}
                                                                    onChange={(e) =>
                                                                        setClaimStudioMemberRole(
                                                                            (e.target as HTMLSelectElement).value as 'owner' | 'member'
                                                                        )
                                                                    }
                                                                    className="select select-bordered select-sm bg-vj-bg-deep"
                                                                >
                                                                    <option value="owner">Propietario (edita perfil y juegos)</option>
                                                                    <option value="member">Miembro (edita juegos)</option>
                                                                </select>
                                                            </label>

                                                            {claimTargetStudioSelection === CREATE_NEW_STUDIO_SENTINEL && (
                                                                <label className="form-control md:col-span-2">
                                                                    <span className="label-text text-xs font-bold">Nombre del nuevo estudio</span>
                                                                    <input
                                                                        type="text"
                                                                        value={claimNewStudioName}
                                                                        onInput={(e) =>
                                                                            setClaimNewStudioName((e.target as HTMLInputElement).value)
                                                                        }
                                                                        placeholder="Se generará un UID dev_... y un handle único automáticamente"
                                                                        className="input input-bordered input-sm bg-vj-bg-deep"
                                                                    />
                                                                </label>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>

                                                <label className="form-control">
                                                    <span className="label-text text-xs font-bold">Notas de revisión</span>
                                                    <textarea
                                                        rows={2}
                                                        value={claimReviewNotes}
                                                        onInput={(e) =>
                                                            setClaimReviewNotes((e.target as HTMLTextAreaElement).value)
                                                        }
                                                        placeholder="Explica el motivo o deja un mensaje para el desarrollador..."
                                                        className="textarea textarea-bordered textarea-sm bg-vj-bg-deep"
                                                    />
                                                </label>

                                                <div className="flex flex-wrap gap-2">
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={() => handleReviewClaim('approve')}
                                                        className="btn btn-sm btn-success rounded-vj-sm font-bold gap-2"
                                                    >
                                                        <FontAwesomeIcon icon={faCheck} aria-hidden="true" />
                                                        Aprobar y asignar juego
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={() => handleReviewClaim('reject')}
                                                        className="btn btn-sm btn-error btn-outline rounded-vj-sm font-bold gap-2"
                                                    >
                                                        <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
                                                        Rechazar petición
                                                    </button>
                                                </div>
                                            </div>
                                        )}

                                        {selectedClaim.status === 'approved' && selectedClaim.linkedStudioUid && (
                                            <div className="rounded-vj-sm border border-vj-lime/40 bg-vj-lime/10 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                                                <span className="text-vj-lime font-semibold">
                                                    Estudio enlazado:{' '}
                                                    <strong>
                                                        {studiosByUid.get(selectedClaim.linkedStudioUid)?.name || selectedClaim.linkedStudioUid}
                                                    </strong>{' '}
                                                    <code className="font-mono">({selectedClaim.linkedStudioUid})</code>
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedStudioUid(selectedClaim.linkedStudioUid);
                                                        setActiveTab('studios');
                                                    }}
                                                    className="btn btn-xs btn-neutral rounded-vj-sm font-bold"
                                                >
                                                    Ver estudio →
                                                </button>
                                            </div>
                                        )}

                                        {selectedClaim.status !== 'pending' && selectedClaim.reviewNotes && (
                                            <div className="rounded-vj-sm border border-vj-border/70 bg-vj-surface-2/50 p-3 text-xs">
                                                <span className="font-bold text-vj-text">Notas de revisión: </span>
                                                <span className="text-vj-text-soft">{selectedClaim.reviewNotes}</span>
                                            </div>
                                        )}
                                    </>
                                )}
                            </section>
                        </div>
                    </div>
                )}

                {/* TAB 2: Revisiones de Cambios */}
                {activeTab === 'edits' && (
                    <div className="space-y-4">
                        <div className="rounded-vj-sm border border-vj-cyan/35 bg-vj-cyan/10 p-3 text-xs text-vj-text-soft">
                            <strong className="text-vj-cyan">Flujo caché-primero:</strong> Al aprobar una revisión, los cambios se aplican primero en <code className="font-mono text-vj-text">catalog_game_v2</code> (estado <strong className="text-vj-yellow">Post-edición</strong>). Luego puedes publicarlos al Google Sheet desde <strong>Catálogo Cacheado</strong> o <strong>Sync &amp; Tiendas</strong>.
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                            {(['pending_review', 'approved_cached', 'rejected', 'all'] as const).map((st) => (
                                <button
                                    key={st}
                                    type="button"
                                    onClick={() => setEditStatusFilter(st)}
                                    className={`btn btn-xs rounded-vj-sm ${
                                        editStatusFilter === st ? 'btn-primary' : 'btn-outline border-vj-border'
                                    }`}
                                >
                                    {st === 'pending_review'
                                        ? `En revisión (${pendingEditsCount})`
                                        : st === 'approved_cached'
                                          ? 'Aprobadas (caché)'
                                          : st === 'rejected'
                                            ? 'Rechazadas'
                                            : 'Todas'}
                                </button>
                            ))}
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                            <section className="lg:col-span-4 rounded-vj border border-vj-border bg-vj-surface p-3 space-y-2 max-h-[70vh] overflow-y-auto">
                                {filteredEdits.length === 0 ? (
                                    <p className="text-xs text-vj-muted text-center py-10">
                                        No hay revisiones en este filtro.
                                    </p>
                                ) : (
                                    filteredEdits.map((edit) => {
                                        const active = selectedEdit?.id === edit.id;
                                        const badge = EDIT_STATUS_BADGE[edit.status];
                                        return (
                                            <button
                                                key={edit.id}
                                                type="button"
                                                onClick={() => setSelectedEditId(edit.id)}
                                                className={`w-full text-left p-3 rounded-vj-sm border transition-all cursor-pointer space-y-1.5 ${
                                                    active
                                                        ? 'border-vj-yellow bg-vj-yellow/10'
                                                        : 'border-vj-border/60 bg-vj-surface-2/40 hover:bg-vj-surface-2'
                                                }`}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <span className="font-bold text-sm text-vj-text truncate">
                                                        {edit.gameTitle}
                                                    </span>
                                                    <span className={`px-1.5 py-0.5 rounded-vj-sm border text-[10px] font-black shrink-0 ${badge.cls}`}>
                                                        {badge.label}
                                                    </span>
                                                </div>
                                                <div className="text-xs text-vj-text-soft truncate">
                                                    Por: {edit.developerName || edit.developerId.slice(0, 12)}
                                                </div>
                                                <div className="text-[10px] text-vj-muted">
                                                    {edit.changedFields.length} campo(s) · {edit.sheetKind === 'jams' ? 'Game Jam' : 'Catálogo'}
                                                </div>
                                            </button>
                                        );
                                    })
                                )}
                            </section>

                            <section className="lg:col-span-8 rounded-vj border border-vj-border bg-vj-surface p-5 space-y-4">
                                {!selectedEdit ? (
                                    <p className="text-sm text-vj-muted text-center py-14">
                                        Selecciona una revisión de cambios para comparar el diff y aprobarla hacia la caché local.
                                    </p>
                                ) : (
                                    <>
                                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-vj-hairline pb-3">
                                            <div>
                                                <h2 className="text-xl font-black text-vj-text">{selectedEdit.gameTitle}</h2>
                                                <p className="text-xs text-vj-text-soft">
                                                    Enviado por <strong className="text-vj-text">{selectedEdit.developerName}</strong> · Revisión #{selectedEdit.id}
                                                </p>
                                            </div>
                                            <span className={`px-2.5 py-1 rounded-vj-sm border text-xs font-black ${EDIT_STATUS_BADGE[selectedEdit.status].cls}`}>
                                                {EDIT_STATUS_BADGE[selectedEdit.status].label}
                                            </span>
                                        </div>

                                        {selectedEdit.changeSummary && (
                                            <div className="rounded-vj-sm border border-vj-border/70 bg-vj-bg-deep/50 p-3 text-xs">
                                                <span className="font-black uppercase tracking-wider text-vj-cyan block mb-1">
                                                    Resumen del desarrollador
                                                </span>
                                                <p className="text-vj-text-soft whitespace-pre-wrap">{selectedEdit.changeSummary}</p>
                                            </div>
                                        )}

                                        <div className="flex flex-wrap gap-1.5">
                                            {selectedEdit.changedFields.map((f) => (
                                                <span key={f} className="badge badge-xs badge-warning font-bold">
                                                    {f}
                                                </span>
                                            ))}
                                        </div>

                                        <CatalogRecordEditor
                                            record={editDraftRecord}
                                            baseRecord={selectedEditCatalogGame?.workingRecord ?? selectedEdit.baseRecord}
                                            sheetKind={selectedEdit.sheetKind}
                                            onChange={setEditDraftRecord}
                                            readOnly={!canModerateEdits || selectedEdit.status !== 'pending_review'}
                                        />

                                        {canModerateEdits && selectedEdit.status === 'pending_review' && (
                                            <div className="space-y-3 pt-2 border-t border-vj-hairline">
                                                <label className="form-control">
                                                    <span className="label-text text-xs font-bold">Notas de revisión para el desarrollador</span>
                                                    <textarea
                                                        rows={2}
                                                        value={editReviewNotes}
                                                        onInput={(e) =>
                                                            setEditReviewNotes((e.target as HTMLTextAreaElement).value)
                                                        }
                                                        placeholder="Comentarios o ajustes aplicados antes de aprobar..."
                                                        className="textarea textarea-bordered textarea-sm bg-vj-bg-deep"
                                                    />
                                                </label>

                                                <div className="flex flex-wrap gap-2">
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={handleSaveEditDraft}
                                                        className="btn btn-sm btn-outline border-vj-border rounded-vj-sm font-bold"
                                                    >
                                                        Guardar borrador
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={handleApproveEdit}
                                                        className="btn btn-sm btn-success rounded-vj-sm font-bold gap-2"
                                                    >
                                                        <FontAwesomeIcon icon={faCheck} aria-hidden="true" />
                                                        Aprobar y guardar en caché (Post-edición)
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={handleRejectEdit}
                                                        className="btn btn-sm btn-error btn-outline rounded-vj-sm font-bold gap-2"
                                                    >
                                                        <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
                                                        Rechazar cambios
                                                    </button>
                                                </div>
                                            </div>
                                        )}

                                        {selectedEdit.status === 'approved_cached' && (
                                            <div className="rounded-vj-sm border border-vj-lime/40 bg-vj-lime/10 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                                                <span className="text-vj-lime font-semibold">
                                                    Aprobado y aplicado en caché local (`catalog_game_v2`).
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => route('/catalog')}
                                                    className="btn btn-xs btn-neutral rounded-vj-sm font-bold"
                                                >
                                                    Ir a Catálogo Cacheado →
                                                </button>
                                            </div>
                                        )}
                                    </>
                                )}
                            </section>
                        </div>
                    </div>
                )}

                {/* TAB 3: Asignaciones Directas */}
                {activeTab === 'assignments' && (
                    <div className="space-y-6">
                        {canManageAuthorship && (
                            <form
                                onSubmit={handleDirectAssign}
                                className="rounded-vj border border-vj-cyan/35 bg-vj-surface p-5 space-y-4"
                            >
                                <h2 className="text-sm font-black uppercase tracking-wider text-vj-cyan flex items-center gap-2">
                                    <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
                                    Asignar juego directamente a un usuario
                                </h2>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="form-control">
                                            <span className="label-text text-xs font-bold">Buscar usuario</span>
                                            <input
                                                type="search"
                                                value={assignUserSearch}
                                                onInput={(e) =>
                                                    setAssignUserSearch((e.target as HTMLInputElement).value)
                                                }
                                                placeholder="Nombre, correo o user_..."
                                                className="input input-bordered input-sm bg-vj-bg-deep"
                                            />
                                        </label>
                                        <label className="form-control">
                                            <span className="label-text text-xs font-bold">Cuenta seleccionada *</span>
                                            <select
                                                value={assignUserId}
                                                onChange={(e) =>
                                                    setAssignUserId((e.target as HTMLSelectElement).value)
                                                }
                                                className="select select-bordered select-sm bg-vj-bg-deep"
                                            >
                                                <option value="">Selecciona una cuenta...</option>
                                                {candidateUsers.map((u) => (
                                                    <option key={u.id} value={u.id}>
                                                        {(u.name || u.email || u.subject) + (u.email && u.name ? ` (${u.email})` : '')}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                    </div>

                                    <div className="space-y-2">
                                        <div className="grid grid-cols-3 gap-2">
                                            <label className="form-control col-span-2">
                                                <span className="label-text text-xs font-bold">Buscar juego en caché</span>
                                                <input
                                                    type="search"
                                                    value={assignGameSearch}
                                                    onInput={(e) =>
                                                        setAssignGameSearch((e.target as HTMLInputElement).value)
                                                    }
                                                    placeholder="Título, UID o desarrollador..."
                                                    className="input input-bordered input-sm bg-vj-bg-deep"
                                                />
                                            </label>
                                            <label className="form-control">
                                                <span className="label-text text-xs font-bold">Hoja</span>
                                                <select
                                                    value={assignSheetFilter}
                                                    onChange={(e) =>
                                                        setAssignSheetFilter(
                                                            (e.target as HTMLSelectElement).value as 'all' | SheetKind
                                                        )
                                                    }
                                                    className="select select-bordered select-sm bg-vj-bg-deep"
                                                >
                                                    <option value="all">Todas</option>
                                                    <option value="main">Principal</option>
                                                    <option value="jams">Jams</option>
                                                </select>
                                            </label>
                                        </div>
                                        <label className="form-control">
                                            <span className="label-text text-xs font-bold">Juego seleccionado *</span>
                                            <select
                                                value={assignGameId}
                                                onChange={(e) =>
                                                    setAssignGameId((e.target as HTMLSelectElement).value)
                                                }
                                                className="select select-bordered select-sm bg-vj-bg-deep"
                                            >
                                                <option value="">Selecciona un juego...</option>
                                                {candidateGames.map((g) => (
                                                    <option key={g.id} value={g.id}>
                                                        {`[${g.sheetKind === 'jams' ? 'JAM' : 'CAT'}] ${g.title}`}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                                    <label className="form-control">
                                        <span className="label-text text-xs font-bold">Rol en el juego</span>
                                        <select
                                            value={assignRoleInGame}
                                            onChange={(e) =>
                                                setAssignRoleInGame(
                                                    (e.target as HTMLSelectElement).value as 'owner' | 'collaborator'
                                                )
                                            }
                                            className="select select-bordered select-sm bg-vj-bg-deep"
                                        >
                                            <option value="owner">Desarrollador / Principal</option>
                                            <option value="collaborator">Colaborador</option>
                                        </select>
                                    </label>
                                    <label className="form-control">
                                        <span className="label-text text-xs font-bold">Notas internas</span>
                                        <input
                                            type="text"
                                            value={assignNotes}
                                            onInput={(e) => setAssignNotes((e.target as HTMLInputElement).value)}
                                            placeholder="Ej. Verificado por Discord"
                                            className="input input-bordered input-sm bg-vj-bg-deep"
                                        />
                                    </label>
                                    <label className="flex items-center gap-2 text-xs font-bold text-vj-text cursor-pointer pb-2">
                                        <input
                                            type="checkbox"
                                            checked={assignGrantRole}
                                            onChange={(e) =>
                                                setAssignGrantRole((e.target as HTMLInputElement).checked)
                                            }
                                            className="checkbox checkbox-sm checkbox-primary"
                                        />
                                        <span>Asegurar rol <code className="font-mono text-vj-cyan">developer</code></span>
                                    </label>
                                </div>

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={busy || !assignUserId || !assignGameId}
                                        className="btn btn-sm btn-primary rounded-vj-sm font-bold gap-2"
                                    >
                                        <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
                                        Asignar juego
                                    </button>
                                </div>
                            </form>
                        )}

                        <section className="rounded-vj border border-vj-border bg-vj-surface p-5 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <input
                                    type="search"
                                    value={assignmentsSearch}
                                    onInput={(e) => setAssignmentsSearch((e.target as HTMLInputElement).value)}
                                    placeholder="Filtrar por juego, UID o desarrollador..."
                                    className="input input-bordered input-sm bg-vj-bg-deep w-full sm:w-80"
                                />
                                <label className="flex items-center gap-2 text-xs cursor-pointer text-vj-text-soft">
                                    <input
                                        type="checkbox"
                                        checked={assignmentsShowRevoked}
                                        onChange={(e) =>
                                            setAssignmentsShowRevoked((e.target as HTMLInputElement).checked)
                                        }
                                        className="checkbox checkbox-xs"
                                    />
                                    Mostrar revocadas
                                </label>
                            </div>

                            {filteredAssignments.length === 0 ? (
                                <p className="text-xs text-vj-muted text-center py-10">
                                    No hay asignaciones que coincidan con el filtro.
                                </p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="table table-sm w-full">
                                        <thead>
                                            <tr className="text-xs uppercase text-vj-muted border-vj-hairline">
                                                <th>Juego</th>
                                                <th>Desarrollador</th>
                                                <th>Rol</th>
                                                <th>Estado</th>
                                                <th className="text-right">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredAssignments.map((a) => {
                                                const user = usersById.get(a.userId);
                                                return (
                                                    <tr key={a.id} className="border-vj-hairline">
                                                        <td>
                                                            <div className="font-bold text-vj-text">{a.gameTitle}</div>
                                                            <div className="text-[11px] font-mono text-vj-muted">
                                                                {a.sheetKind === 'jams' ? 'JAM' : 'CAT'} · {a.gameUid || a.gameSlug}
                                                            </div>
                                                        </td>
                                                        <td>
                                                            <div className="text-xs font-bold text-vj-text">
                                                                {user?.name || user?.email || a.userId.slice(0, 12)}
                                                            </div>
                                                            {user?.email && (
                                                                <div className="text-[11px] text-vj-muted">{user.email}</div>
                                                            )}
                                                        </td>
                                                        <td>
                                                            <span className="badge badge-xs badge-outline">
                                                                {a.roleInGame === 'collaborator' ? 'Colaborador' : 'Principal'}
                                                            </span>
                                                        </td>
                                                        <td>
                                                            <span
                                                                className={`px-2 py-0.5 rounded-vj-sm border text-[10px] font-black ${
                                                                    a.isActive
                                                                        ? 'border-vj-lime/50 bg-vj-lime/15 text-vj-lime'
                                                                        : 'border-vj-border bg-vj-surface-2 text-vj-muted'
                                                                }`}
                                                            >
                                                                {a.isActive ? 'Activa' : 'Revocada'}
                                                            </span>
                                                        </td>
                                                        <td className="text-right">
                                                            {canManageAuthorship && a.isActive && (
                                                                <button
                                                                    type="button"
                                                                    disabled={busy}
                                                                    onClick={() => handleRevokeAssignment(a.idBigInt, a.gameTitle)}
                                                                    className="btn btn-xs btn-ghost text-[#FF8A95] hover:bg-vj-red/15 gap-1"
                                                                >
                                                                    <FontAwesomeIcon icon={faTrash} aria-hidden="true" />
                                                                    Revocar
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>
                    </div>
                )}

                {/* TAB 4: Estudios Desarrolladores */}
                {activeTab === 'studios' && (
                    <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <input
                                type="search"
                                value={studioSearch}
                                onInput={(e) => setStudioSearch((e.target as HTMLInputElement).value)}
                                placeholder="Buscar por nombre, @handle o dev_..."
                                className="input input-bordered input-sm bg-vj-bg-deep w-full sm:w-80"
                            />
                            {canManageAuthorship && (
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        disabled={busy}
                                        onClick={handleSyncStudios}
                                        className="btn btn-sm btn-outline border-vj-cyan text-vj-cyan rounded-vj-sm font-bold gap-2"
                                    >
                                        <FontAwesomeIcon icon={faRotate} aria-hidden="true" />
                                        Sincronizar estudios desde Catálogo
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setCreatingStudio((v) => !v)}
                                        className="btn btn-sm btn-primary rounded-vj-sm font-bold gap-2"
                                    >
                                        <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
                                        {creatingStudio ? 'Cerrar' : 'Nuevo estudio'}
                                    </button>
                                </div>
                            )}
                        </div>

                        {creatingStudio && canManageAuthorship && (
                            <form
                                onSubmit={handleCreateStudio}
                                className="rounded-vj border border-vj-cyan/40 bg-vj-surface p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
                            >
                                <label className="form-control">
                                    <span className="label-text text-xs font-bold">Nombre del estudio *</span>
                                    <input
                                        type="text"
                                        required
                                        value={newStudioName}
                                        onInput={(e) => setNewStudioName((e.target as HTMLInputElement).value)}
                                        placeholder="Ej. Estudio Ávila"
                                        className="input input-bordered input-sm bg-vj-bg-deep"
                                    />
                                </label>
                                <label className="form-control">
                                    <span className="label-text text-xs font-bold">Handle (opcional, auto-único)</span>
                                    <input
                                        type="text"
                                        value={newStudioHandle}
                                        onInput={(e) => setNewStudioHandle((e.target as HTMLInputElement).value)}
                                        placeholder="estudio-avila"
                                        className="input input-bordered input-sm bg-vj-bg-deep font-mono"
                                    />
                                </label>
                                <label className="form-control">
                                    <span className="label-text text-xs font-bold">Tipo</span>
                                    <select
                                        value={newStudioKind}
                                        onChange={(e) =>
                                            setNewStudioKind(
                                                (e.target as HTMLSelectElement).value as DeveloperStudioRow['studioKind']
                                            )
                                        }
                                        className="select select-bordered select-sm bg-vj-bg-deep"
                                    >
                                        <option value="studio">Estudio</option>
                                        <option value="indie">Indie</option>
                                        <option value="team">Equipo</option>
                                        <option value="collective">Colectivo</option>
                                    </select>
                                </label>
                                <button type="submit" disabled={busy} className="btn btn-sm btn-primary rounded-vj-sm font-bold">
                                    Crear estudio
                                </button>
                            </form>
                        )}

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                            <section className="lg:col-span-4 rounded-vj border border-vj-border bg-vj-surface p-3 space-y-2 max-h-[70vh] overflow-y-auto">
                                {filteredStudios.length === 0 ? (
                                    <p className="text-xs text-vj-muted text-center py-10">
                                        Sin estudios registrados. Crea uno o sincroniza desde el catálogo.
                                    </p>
                                ) : (
                                    filteredStudios.map((st) => {
                                        const active = selectedStudio?.uid === st.uid;
                                        const gCount = data.developerStudioGames.filter((g) => g.studioUid === st.uid).length;
                                        const mCount = data.developerStudioMembers.filter((m) => m.studioUid === st.uid && m.isActive).length;
                                        return (
                                            <button
                                                key={st.uid}
                                                type="button"
                                                onClick={() => setSelectedStudioUid(st.uid)}
                                                className={`w-full text-left p-3 rounded-vj-sm border transition-all cursor-pointer space-y-1 ${
                                                    active
                                                        ? 'border-vj-cyan bg-vj-cyan/10'
                                                        : 'border-vj-border/60 bg-vj-surface-2/40 hover:bg-vj-surface-2'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-bold text-sm text-vj-text truncate flex items-center gap-1.5">
                                                        {st.name}
                                                        {st.isVerified && (
                                                            <FontAwesomeIcon icon={faCircleCheck} className="text-vj-lime text-xs" aria-hidden="true" />
                                                        )}
                                                    </span>
                                                </div>
                                                <div className="text-[11px] font-mono text-vj-cyan truncate">@{st.handle}</div>
                                                <div className="text-[10px] font-mono text-vj-muted truncate">{st.uid}</div>
                                                <div className="text-[10px] text-vj-muted">
                                                    {gCount} juegos · {mCount} miembros
                                                </div>
                                            </button>
                                        );
                                    })
                                )}
                            </section>

                            <section className="lg:col-span-8 rounded-vj border border-vj-border bg-vj-surface p-5 space-y-6">
                                {!selectedStudio ? (
                                    <p className="text-sm text-vj-muted text-center py-14">
                                        Selecciona un estudio para editar sus datos, juegos vinculados y miembros.
                                    </p>
                                ) : (
                                    <>
                                        <form onSubmit={handleSaveStudio} className="space-y-4">
                                            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-vj-hairline pb-3">
                                                <div>
                                                    <h2 className="text-xl font-black text-vj-text flex items-center gap-2">
                                                        {selectedStudio.name}
                                                        {selectedStudio.isVerified && (
                                                            <span className="badge badge-xs badge-success">Verificado</span>
                                                        )}
                                                    </h2>
                                                    <p className="text-xs font-mono text-vj-muted mt-0.5">
                                                        UID: {selectedStudio.uid} · /developer/{selectedStudio.handle}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                <label className="form-control">
                                                    <span className="label-text text-xs font-bold">Nombre</span>
                                                    <input
                                                        type="text"
                                                        disabled={!canManageAuthorship}
                                                        value={studioEditName}
                                                        onInput={(e) => setStudioEditName((e.target as HTMLInputElement).value)}
                                                        className="input input-bordered input-sm bg-vj-bg-deep"
                                                    />
                                                </label>
                                                <label className="form-control">
                                                    <span className="label-text text-xs font-bold">Handle único</span>
                                                    <input
                                                        type="text"
                                                        disabled={!canManageAuthorship}
                                                        value={studioEditHandle}
                                                        onInput={(e) => setStudioEditHandle((e.target as HTMLInputElement).value)}
                                                        className="input input-bordered input-sm bg-vj-bg-deep font-mono"
                                                    />
                                                </label>
                                                <label className="form-control">
                                                    <span className="label-text text-xs font-bold">Tipo</span>
                                                    <select
                                                        disabled={!canManageAuthorship}
                                                        value={studioEditKind}
                                                        onChange={(e) =>
                                                            setStudioEditKind(
                                                                (e.target as HTMLSelectElement).value as DeveloperStudioRow['studioKind']
                                                            )
                                                        }
                                                        className="select select-bordered select-sm bg-vj-bg-deep"
                                                    >
                                                        <option value="studio">Estudio</option>
                                                        <option value="indie">Indie</option>
                                                        <option value="team">Equipo</option>
                                                        <option value="collective">Colectivo</option>
                                                    </select>
                                                </label>
                                                <label className="form-control">
                                                    <span className="label-text text-xs font-bold">País</span>
                                                    <input
                                                        type="text"
                                                        disabled={!canManageAuthorship}
                                                        value={studioEditCountry}
                                                        onInput={(e) => setStudioEditCountry((e.target as HTMLInputElement).value)}
                                                        className="input input-bordered input-sm bg-vj-bg-deep"
                                                    />
                                                </label>
                                                <label className="form-control">
                                                    <span className="label-text text-xs font-bold">Sitio web</span>
                                                    <input
                                                        type="url"
                                                        disabled={!canManageAuthorship}
                                                        value={studioEditWebsite}
                                                        onInput={(e) => setStudioEditWebsite((e.target as HTMLInputElement).value)}
                                                        className="input input-bordered input-sm bg-vj-bg-deep font-mono"
                                                    />
                                                </label>
                                                <label className="form-control">
                                                    <span className="label-text text-xs font-bold">Logo URL</span>
                                                    <input
                                                        type="url"
                                                        disabled={!canManageAuthorship}
                                                        value={studioEditLogo}
                                                        onInput={(e) => setStudioEditLogo((e.target as HTMLInputElement).value)}
                                                        className="input input-bordered input-sm bg-vj-bg-deep font-mono"
                                                    />
                                                </label>
                                                <label className="form-control md:col-span-2">
                                                    <span className="label-text text-xs font-bold">Banner URL</span>
                                                    <input
                                                        type="url"
                                                        disabled={!canManageAuthorship}
                                                        value={studioEditBanner}
                                                        onInput={(e) => setStudioEditBanner((e.target as HTMLInputElement).value)}
                                                        className="input input-bordered input-sm bg-vj-bg-deep font-mono"
                                                    />
                                                </label>
                                            </div>

                                            <label className="form-control">
                                                <span className="label-text text-xs font-bold">Biografía</span>
                                                <textarea
                                                    rows={3}
                                                    disabled={!canManageAuthorship}
                                                    value={studioEditBio}
                                                    onInput={(e) => setStudioEditBio((e.target as HTMLTextAreaElement).value)}
                                                    className="textarea textarea-bordered textarea-sm bg-vj-bg-deep"
                                                />
                                            </label>

                                            <div className="flex flex-wrap items-center justify-between gap-3">
                                                <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        disabled={!canManageAuthorship}
                                                        checked={studioEditVerified}
                                                        onChange={(e) => setStudioEditVerified((e.target as HTMLInputElement).checked)}
                                                        className="checkbox checkbox-sm checkbox-success"
                                                    />
                                                    <span>Estudio verificado</span>
                                                </label>
                                                {canManageAuthorship && (
                                                    <button type="submit" disabled={busy} className="btn btn-sm btn-primary rounded-vj-sm font-bold">
                                                        Guardar estudio
                                                    </button>
                                                )}
                                            </div>
                                        </form>

                                        {/* Juegos vinculados */}
                                        <div className="space-y-3 pt-4 border-t border-vj-hairline">
                                            <h3 className="text-xs font-black uppercase tracking-wider text-vj-yellow flex items-center gap-2">
                                                <FontAwesomeIcon icon={faGamepad} aria-hidden="true" />
                                                Juegos vinculados ({selectedStudioGames.length})
                                            </h3>
                                            {selectedStudioGames.length === 0 ? (
                                                <p className="text-xs text-vj-muted">Sin juegos vinculados aún.</p>
                                            ) : (
                                                <ul className="space-y-1.5">
                                                    {selectedStudioGames.map((g) => (
                                                        <li
                                                            key={g.id}
                                                            className="flex items-center justify-between gap-2 rounded-vj-sm border border-vj-border/60 bg-vj-surface-2/60 px-3 py-2 text-xs"
                                                        >
                                                            <span>
                                                                <strong className="text-vj-text">{g.gameTitle}</strong>{' '}
                                                                <span className="text-vj-muted font-mono">
                                                                    ({g.sheetKind} · {g.creditRole})
                                                                </span>
                                                            </span>
                                                            {canManageAuthorship && (
                                                                <button
                                                                    type="button"
                                                                    disabled={busy}
                                                                    onClick={() => adminUnlinkGameFromStudio(g.idBigInt)}
                                                                    className="btn btn-xs btn-ghost text-[#FF8A95]"
                                                                >
                                                                    Desvincular
                                                                </button>
                                                            )}
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}

                                            {canManageAuthorship && (
                                                <div className="grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
                                                    <input
                                                        type="search"
                                                        value={studioLinkGameSearch}
                                                        onInput={(e) => setStudioLinkGameSearch((e.target as HTMLInputElement).value)}
                                                        placeholder="Filtrar juego..."
                                                        className="input input-bordered input-xs bg-vj-bg-deep"
                                                    />
                                                    <select
                                                        aria-label="Juego para vincular al estudio"
                                                        value={studioLinkGameId}
                                                        onChange={(e) => setStudioLinkGameId((e.target as HTMLSelectElement).value)}
                                                        className="select select-bordered select-xs bg-vj-bg-deep"
                                                    >
                                                        <option value="">Selecciona juego...</option>
                                                        {studioCandidateGames.map((g) => (
                                                            <option key={g.id} value={g.id}>
                                                                {`[${g.sheetKind === 'jams' ? 'JAM' : 'CAT'}] ${g.title}`}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <select
                                                        value={studioLinkCreditRole}
                                                        onChange={(e) =>
                                                            setStudioLinkCreditRole(
                                                                (e.target as HTMLSelectElement).value as 'developer' | 'co_developer' | 'publisher'
                                                            )
                                                        }
                                                        className="select select-bordered select-xs bg-vj-bg-deep"
                                                    >
                                                        <option value="developer">Developer</option>
                                                        <option value="co_developer">Co-Developer</option>
                                                        <option value="publisher">Publisher</option>
                                                    </select>
                                                    <button
                                                        type="button"
                                                        disabled={busy || !studioLinkGameId}
                                                        onClick={handleLinkGameToStudio}
                                                        className="btn btn-xs btn-info rounded-vj-sm font-bold"
                                                    >
                                                        Vincular juego
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        {/* Miembros del estudio */}
                                        <div className="space-y-3 pt-4 border-t border-vj-hairline">
                                            <h3 className="text-xs font-black uppercase tracking-wider text-vj-cyan flex items-center gap-2">
                                                <FontAwesomeIcon icon={faUsers} aria-hidden="true" />
                                                Miembros activos ({selectedStudioMembers.length})
                                            </h3>
                                            {selectedStudioMembers.length === 0 ? (
                                                <p className="text-xs text-vj-muted">Sin cuentas vinculadas a este estudio.</p>
                                            ) : (
                                                <ul className="space-y-1.5">
                                                    {selectedStudioMembers.map((m) => {
                                                        const u = usersById.get(m.userId);
                                                        return (
                                                            <li
                                                                key={m.id}
                                                                className="flex items-center justify-between gap-2 rounded-vj-sm border border-vj-border/60 bg-vj-surface-2/60 px-3 py-2 text-xs"
                                                            >
                                                                <span>
                                                                    <strong className="text-vj-text">
                                                                        {u?.name || u?.email || m.userId.slice(0, 12)}
                                                                    </strong>{' '}
                                                                    <span className="badge badge-xs badge-outline ml-1">
                                                                        {m.memberRole}
                                                                    </span>
                                                                </span>
                                                                {canManageAuthorship && (
                                                                    <button
                                                                        type="button"
                                                                        disabled={busy}
                                                                        onClick={() =>
                                                                            adminRevokeStudioMember(m.idBigInt, 'Revocada desde pestaña Estudios')
                                                                        }
                                                                        className="btn btn-xs btn-ghost text-[#FF8A95]"
                                                                    >
                                                                        Revocar
                                                                    </button>
                                                                )}
                                                            </li>
                                                        );
                                                    })}
                                                </ul>
                                            )}

                                            {canManageAuthorship && (
                                                <div className="grid grid-cols-1 md:grid-cols-4 gap-2 items-center">
                                                    <select
                                                        aria-label="Usuario para agregar al estudio"
                                                        value={studioAddMemberUserId}
                                                        onChange={(e) => setStudioAddMemberUserId((e.target as HTMLSelectElement).value)}
                                                        className="select select-bordered select-xs bg-vj-bg-deep"
                                                    >
                                                        <option value="">Selecciona usuario...</option>
                                                        {data.adminUsers.map((u) => (
                                                            <option key={u.id} value={u.id}>
                                                                {u.name || u.email || u.subject}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <select
                                                        value={studioAddMemberRole}
                                                        onChange={(e) =>
                                                            setStudioAddMemberRole(
                                                                (e.target as HTMLSelectElement).value as 'owner' | 'member'
                                                            )
                                                        }
                                                        className="select select-bordered select-xs bg-vj-bg-deep"
                                                    >
                                                        <option value="owner">Owner (edita perfil)</option>
                                                        <option value="member">Member (edita juegos)</option>
                                                    </select>
                                                    <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                                                        <input
                                                            type="checkbox"
                                                            checked={studioAddMemberGrantRole}
                                                            onChange={(e) =>
                                                                setStudioAddMemberGrantRole((e.target as HTMLInputElement).checked)
                                                            }
                                                            className="checkbox checkbox-xs checkbox-primary"
                                                        />
                                                        <span>Rol developer</span>
                                                    </label>
                                                    <button
                                                        type="button"
                                                        disabled={busy || !studioAddMemberUserId}
                                                        onClick={handleAddStudioMember}
                                                        className="btn btn-xs btn-success rounded-vj-sm font-bold"
                                                    >
                                                        Agregar miembro
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </>
                                )}
                            </section>
                        </div>
                    </div>
                )}
            </div>
        </PermissionGate>
    );
};

export default DevelopersAdminPage;
