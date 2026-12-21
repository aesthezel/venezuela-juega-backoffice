// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import { ToastProvider } from '@/common/components/ui/Toast';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { createEmptyRecord } from '@/spacetimedb/catalogTypes';
import DevelopersAdminPage from '@/features/developers/DevelopersAdminPage';

const mockUseBackoffice = vi.fn();

vi.mock('@/spacetimedb/BackofficeProvider', () => ({
    useBackoffice: () => mockUseBackoffice(),
}));

function buildMockBackoffice(overrides: Record<string, unknown> = {}) {
    const baseRec = {
        ...createEmptyRecord(),
        title: 'Aventura Criolla',
        status: 'En desarrollo',
        developers: 'Estudio Ávila',
        uid: 'vj_0123456789abcdef',
    };
    const proposedRec = { ...baseRec, status: 'Publicado' };
    return {
        can: (perm: string) =>
            [
                PERMISSIONS.DEVELOPER_MANAGE_AUTHORSHIP,
                PERMISSIONS.CATALOG_MODERATE_SUBMISSIONS,
                PERMISSIONS.CATALOG_VIEW_ENTRIES,
            ].includes(perm as never),
        data: {
            adminUsers: [
                {
                    id: 'c200000000000000000000000000000000000000000000000000000000000001',
                    subject: 'user_dev_1',
                    email: 'dev@estudio.ve',
                    name: 'Dev Criollo',
                    picture: '',
                    lastLoginAtMs: 1000,
                },
            ],
            adminUserRoles: [],
            catalogGames: [
                {
                    id: '10',
                    idBigInt: 10n,
                    sheetKind: 'main',
                    sheetUid: 'vj_0123456789abcdef',
                    sheetRowNumber: 7,
                    title: 'Aventura Criolla',
                    slug: 'aventura-criolla',
                    syncState: 'synced',
                    sheetRowHash: 'hash1',
                    baseRecord: baseRec,
                    workingRecord: baseRec,
                    dirtyFields: [],
                    warnings: [],
                    lastError: '',
                    updatedBy: 'admin',
                    lastPulledAtMs: 1000,
                    updatedAtMs: 1000,
                },
            ],
            developerClaims: [
                {
                    id: '1',
                    idBigInt: 1n,
                    requesterId: 'c200000000000000000000000000000000000000000000000000000000000001',
                    requesterName: 'Dev Criollo',
                    requesterEmail: 'dev@estudio.ve',
                    gameUid: 'vj_0123456789abcdef',
                    sheetKind: 'main',
                    gameSlug: 'aventura-criolla',
                    gameTitle: 'Aventura Criolla',
                    claimedStudioName: 'Estudio Ávila',
                    claimedStudioUid: '',
                    linkedStudioUid: '',
                    claimRole: 'owner',
                    proofLinks: [{ label: 'Itch.io', url: 'https://estudio.itch.io/aventura' }],
                    message: 'Soy el programador principal del juego.',
                    status: 'pending',
                    reviewNotes: '',
                    reviewedBy: '',
                    assignedRoleGranted: false,
                    createdAtMs: 1000,
                    updatedAtMs: 1000,
                },
            ],
            developerEditRequests: [
                {
                    id: '2',
                    idBigInt: 2n,
                    developerId: 'c200000000000000000000000000000000000000000000000000000000000001',
                    developerName: 'Dev Criollo',
                    catalogGameId: '10',
                    catalogGameIdBigInt: 10n,
                    gameUid: 'vj_0123456789abcdef',
                    sheetKind: 'main',
                    gameSlug: 'aventura-criolla',
                    gameTitle: 'Aventura Criolla',
                    baseRecord: baseRec,
                    proposedRecord: proposedRec,
                    changedFields: ['Estado actual'],
                    changeSummary: 'El juego ya salió en Steam.',
                    status: 'pending_review',
                    reviewNotes: '',
                    reviewedBy: '',
                    createdAtMs: 1000,
                    updatedAtMs: 1000,
                },
            ],
            developerAssignments: [],
            developerStudios: [
                {
                    uid: 'dev_0123456789abcdef',
                    handle: 'estudio-avila',
                    name: 'Estudio Ávila',
                    normalizedName: 'estudio-avila',
                    studioKind: 'studio',
                    bio: 'Estudio indie de Caracas.',
                    logoUrl: '',
                    bannerUrl: '',
                    websiteUrl: 'https://avila.ve',
                    country: 'Venezuela',
                    socials: [],
                    isVerified: true,
                    createdAtMs: 1000,
                    updatedAtMs: 1000,
                },
            ],
            developerStudioGames: [],
            developerStudioMembers: [],
        },
        adminReviewDeveloperClaim: vi.fn().mockResolvedValue(undefined),
        adminAssignGameToDeveloper: vi.fn().mockResolvedValue(undefined),
        adminRevokeDeveloperGameAssignment: vi.fn().mockResolvedValue(undefined),
        adminUpdateDeveloperEditDraft: vi.fn().mockResolvedValue(undefined),
        adminApproveDeveloperGameEdit: vi.fn().mockResolvedValue(undefined),
        adminRejectDeveloperGameEdit: vi.fn().mockResolvedValue(undefined),
        adminUpsertDeveloperStudio: vi.fn().mockResolvedValue(undefined),
        adminLinkGameToStudio: vi.fn().mockResolvedValue(undefined),
        adminUnlinkGameFromStudio: vi.fn().mockResolvedValue(undefined),
        adminAssignStudioMember: vi.fn().mockResolvedValue(undefined),
        adminRevokeStudioMember: vi.fn().mockResolvedValue(undefined),
        adminSyncStudiosFromCatalog: vi.fn().mockResolvedValue(undefined),
        ...overrides,
    };
}

describe('DevelopersAdminPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        cleanup();
    });

    it('approves an authorship claim with grantDeveloperRole and linkStudio enabled', async () => {
        const mock = buildMockBackoffice();
        mockUseBackoffice.mockReturnValue(mock);

        const { getByRole } = render(
            <ToastProvider>
                <DevelopersAdminPage />
            </ToastProvider>
        );

        fireEvent.click(getByRole('button', { name: /Aprobar y asignar juego/i }));

        await waitFor(() => {
            expect(mock.adminReviewDeveloperClaim).toHaveBeenCalledWith(
                expect.objectContaining({
                    claimId: 1n,
                    decision: 'approve',
                    grantDeveloperRole: true,
                    roleInGame: 'owner',
                    linkStudio: true,
                    studioMemberRole: 'owner',
                })
            );
        });
    });

    it('approves a developer edit request into local cache (Post-edición)', async () => {
        const mock = buildMockBackoffice();
        mockUseBackoffice.mockReturnValue(mock);

        const { getByRole } = render(
            <ToastProvider>
                <DevelopersAdminPage />
            </ToastProvider>
        );

        fireEvent.click(getByRole('tab', { name: /Revisiones de Cambios/i }));
        fireEvent.click(getByRole('button', { name: /Aprobar y guardar en caché/i }));

        await waitFor(() => {
            expect(mock.adminApproveDeveloperGameEdit).toHaveBeenCalledWith(
                2n,
                expect.objectContaining({ title: 'Aventura Criolla', status: 'Publicado' }),
                ''
            );
        });
    });

    it('allows manually assigning a catalog game to a user', async () => {
        const mock = buildMockBackoffice();
        mockUseBackoffice.mockReturnValue(mock);

        const { getByRole, getByLabelText } = render(
            <ToastProvider>
                <DevelopersAdminPage />
            </ToastProvider>
        );

        fireEvent.click(getByRole('tab', { name: /Asignaciones/i }));
        fireEvent.change(getByLabelText(/Cuenta seleccionada/i), {
            target: { value: 'c200000000000000000000000000000000000000000000000000000000000001' },
        });
        fireEvent.change(getByLabelText(/Juego seleccionado/i), {
            target: { value: '10' },
        });
        fireEvent.click(getByRole('button', { name: /^Asignar juego$/i }));

        await waitFor(() => {
            expect(mock.adminAssignGameToDeveloper).toHaveBeenCalledWith(
                expect.objectContaining({
                    targetUserHex: 'c200000000000000000000000000000000000000000000000000000000000001',
                    gameUid: 'vj_0123456789abcdef',
                    sheetKind: 'main',
                    gameSlug: 'aventura-criolla',
                    grantDeveloperRole: true,
                })
            );
        });
    });

    it('supports syncing studios from catalog, linking games, and adding members in Estudios tab', async () => {
        const mock = buildMockBackoffice();
        mockUseBackoffice.mockReturnValue(mock);

        const { getByRole, getByLabelText } = render(
            <ToastProvider>
                <DevelopersAdminPage />
            </ToastProvider>
        );

        fireEvent.click(getByRole('tab', { name: /Estudios/i }));
        fireEvent.click(getByRole('button', { name: /Sincronizar estudios desde Catálogo/i }));
        await waitFor(() => {
            expect(mock.adminSyncStudiosFromCatalog).toHaveBeenCalledTimes(1);
        });

        fireEvent.change(getByLabelText(/Juego para vincular al estudio/i), {
            target: { value: '10' },
        });
        fireEvent.click(getByRole('button', { name: /Vincular juego/i }));
        await waitFor(() => {
            expect(mock.adminLinkGameToStudio).toHaveBeenCalledWith(
                expect.objectContaining({
                    studioUid: 'dev_0123456789abcdef',
                    gameUid: 'vj_0123456789abcdef',
                    sheetKind: 'main',
                })
            );
        });

        fireEvent.change(getByLabelText(/Usuario para agregar al estudio/i), {
            target: { value: 'c200000000000000000000000000000000000000000000000000000000000001' },
        });
        fireEvent.click(getByRole('button', { name: /Agregar miembro/i }));
        await waitFor(() => {
            expect(mock.adminAssignStudioMember).toHaveBeenCalledWith(
                expect.objectContaining({
                    studioUid: 'dev_0123456789abcdef',
                    memberRole: 'owner',
                    grantDeveloperRole: true,
                })
            );
        });
    });
});
