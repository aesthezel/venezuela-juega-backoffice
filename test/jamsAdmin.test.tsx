// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import { ToastProvider } from '@/common/components/ui/Toast';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import type {
    JamEventAdminRow,
    JamPublishedSnapshotRow,
} from '@/spacetimedb/BackofficeProvider';
import JamsAdminPage from '@/features/jams-admin/JamsAdminPage';

const mockUseBackoffice = vi.fn();

vi.mock('@/spacetimedb/BackofficeProvider', () => ({
    useBackoffice: () => mockUseBackoffice(),
}));

const OWNER_HEX = 'c200000000000000000000000000000000000000000000000000000000000001';
const COORG_HEX = 'c200000000000000000000000000000000000000000000000000000000000002';
const NEW_COLLAB_HEX = 'c200000000000000000000000000000000000000000000000000000000000003';

function makeDraftJam(overrides: Partial<JamEventAdminRow> = {}): JamEventAdminRow {
    return {
        id: '15',
        idBigInt: 15n,
        slugEditionKey: 'ggj-caracas::2027',
        slug: 'ggj-caracas',
        edition: '2027',
        ownerId: OWNER_HEX,
        publicationStatus: 'pending_review',
        isPublished: true,
        eventStatus: 'upcoming',
        isFeatured: false,
        sortPriority: 10,
        name: 'GGJ Caracas 2027 — Sede UCAB',
        shortName: 'GGJ CCS',
        tagline: '48 horas creando juegos en Caracas',
        organizerName: 'Global Game Jam Caracas',
        platform: 'globalgamejam.org',
        startDateIso: '2027-01-29T18:00:00-04:00',
        endDateIso: '2027-01-31T18:00:00-04:00',
        registrationOpenIso: '',
        registrationCloseIso: '',
        registrationUrl: 'https://globalgamejam.org',
        registrationLabel: 'Inscríbete',
        submissionUrl: '',
        onlineUrl: 'https://discord.gg/ggjccs',
        heroImage: '',
        heroGradient: '',
        logoUrl: '',
        accentColor: '#FFD02B',
        accentTextColor: '#111216',
        isCharity: false,
        donationUrl: '',
        donationGoal: '',
        attendanceMode: 'hybrid',
        locationVenue: 'UCAB Montalbán',
        locationAddress: 'Av. Teherán',
        locationCity: 'Caracas',
        locationState: 'Distrito Capital',
        locationCountry: 'VE',
        jamOrgUid: '6',
        gamesTitle: '',
        gamesSubtitle: '',
        statsJson: '{}',
        sectionsJson: JSON.stringify({
            version: 1,
            sections: [
                { id: 'hero', type: 'hero', enabled: true },
                { id: 'venue', type: 'venue', enabled: true, title: 'Sede UCAB' },
                { id: 'sponsors', type: 'sponsors', enabled: false, title: 'Sponsors' },
            ],
        }),
        changeSummary: 'Se actualizó el nombre de la sede y se añadió el bloque de ubicación.',
        reviewNotes: '',
        reviewedBy: '',
        reviewedAtMs: 0,
        updatedBy: OWNER_HEX,
        createdAtMs: 1000,
        updatedAtMs: 2000,
        publishedAtMs: 1500,
        ...overrides,
    };
}

function makeLiveSnapshot(overrides: Partial<JamPublishedSnapshotRow> = {}): JamPublishedSnapshotRow {
    return {
        jamId: '15',
        jamIdBigInt: 15n,
        slugEditionKey: 'ggj-caracas::2027',
        slug: 'ggj-caracas',
        edition: '2027',
        ownerId: OWNER_HEX,
        eventStatus: 'upcoming',
        isFeatured: false,
        sortPriority: 10,
        name: 'GGJ Caracas 2027',
        shortName: 'GGJ CCS',
        tagline: '48 horas creando juegos en Caracas',
        organizerName: 'Global Game Jam Caracas',
        platform: 'globalgamejam.org',
        startDateIso: '2027-01-29T18:00:00-04:00',
        endDateIso: '2027-01-31T18:00:00-04:00',
        registrationOpenIso: '',
        registrationCloseIso: '',
        registrationUrl: 'https://globalgamejam.org',
        registrationLabel: 'Inscríbete',
        submissionUrl: '',
        onlineUrl: 'https://discord.gg/ggjccs',
        heroImage: '',
        heroGradient: '',
        logoUrl: '',
        accentColor: '#FFD02B',
        accentTextColor: '#111216',
        isCharity: false,
        donationUrl: '',
        donationGoal: '',
        attendanceMode: 'hybrid',
        locationVenue: 'Por confirmar',
        locationAddress: 'Av. Teherán',
        locationCity: 'Caracas',
        locationState: 'Distrito Capital',
        locationCountry: 'VE',
        jamOrgUid: '6',
        gamesTitle: '',
        gamesSubtitle: '',
        statsJson: '{}',
        sectionsJson: JSON.stringify({
            version: 1,
            sections: [{ id: 'hero', type: 'hero', enabled: true }],
        }),
        publishedAtMs: 1500,
        updatedAtMs: 1500,
        ...overrides,
    };
}

function buildMockBackoffice(overrides: Record<string, unknown> = {}) {
    return {
        can: (perm: string) =>
            [
                PERMISSIONS.JAM_MODERATE_PAGES,
                PERMISSIONS.JAM_EDIT_ANY_PAGE,
                PERMISSIONS.JAM_MANAGE_ORGANIZERS,
                PERMISSIONS.JAM_DELETE_ANY_PAGE,
                PERMISSIONS.SYSTEM_MANAGE_ROLES,
                PERMISSIONS.CATALOG_SYNC_SHEETS,
            ].includes(perm as never),
        acquireDomain: vi.fn(() => () => {}),
        data: {
            adminUsers: [
                {
                    id: OWNER_HEX,
                    subject: 'sub-owner',
                    email: 'owner@ggj.ve',
                    name: 'Ana Organizadora',
                    picture: '',
                    lastLoginAtMs: 1000,
                },
                {
                    id: COORG_HEX,
                    subject: 'sub-coorg',
                    email: 'luis@ggj.ve',
                    name: 'Luis Co-organizador',
                    picture: '',
                    lastLoginAtMs: 1000,
                },
                {
                    id: NEW_COLLAB_HEX,
                    subject: 'sub-new',
                    email: 'maria@ggj.ve',
                    name: 'María Editora',
                    picture: '',
                    lastLoginAtMs: 1000,
                },
            ],
            adminUserRoles: [
                {
                    id: '1',
                    userId: OWNER_HEX,
                    roleSlug: 'jam_organizer',
                    assignedBy: 'admin',
                    createdAtMs: 1000,
                },
            ],
            jamCollections: [
                {
                    id: '1',
                    idBigInt: 1n,
                    name: 'GGJ 2026',
                    collectionUrl: 'https://itch.io',
                    jamOrgUid: '6',
                    jamEdition: '2026',
                    isActive: true,
                    lastSyncedAtMs: 0,
                    updatedAtMs: 0,
                },
            ],
            jamEvents: [makeDraftJam()],
            jamOrganizers: [
                {
                    id: '7',
                    idBigInt: 7n,
                    assignmentKey: `15:${COORG_HEX}`,
                    jamId: '15',
                    jamIdBigInt: 15n,
                    userId: COORG_HEX,
                    role: 'co_organizer' as const,
                    addedBy: OWNER_HEX,
                    createdAtMs: 1200,
                },
            ],
            jamPublishedSnapshots: [makeLiveSnapshot()],
        },
        adminReviewJamEvent: vi.fn().mockResolvedValue(undefined),
        adminSetJamPublicationStatus: vi.fn().mockResolvedValue(undefined),
        adminUpdateJamGovernance: vi.fn().mockResolvedValue(undefined),
        adminReassignJamOwner: vi.fn().mockResolvedValue(undefined),
        adminDeleteJamEvent: vi.fn().mockResolvedValue(undefined),
        adminEnsureLegacyJamsSeeded: vi.fn().mockResolvedValue(undefined),
        addJamOrganizer: vi.fn().mockResolvedValue(undefined),
        removeJamOrganizer: vi.fn().mockResolvedValue(undefined),
        assignUserRole: vi.fn().mockResolvedValue(undefined),
        removeUserRole: vi.fn().mockResolvedValue(undefined),
        triggerStaticBuildDispatch: vi.fn().mockResolvedValue('{}'),
        ...overrides,
    };
}

describe('JamsAdminPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        cleanup();
    });

    it('renders live vs draft diff, changeSummary, sections audit, restricted direct statuses, and acquires jamPublishedSnapshots domain', () => {
        const mock = buildMockBackoffice();
        mockUseBackoffice.mockReturnValue(mock);

        const { getByText, getByLabelText } = render(
            <ToastProvider>
                <JamsAdminPage path="/jams" />
            </ToastProvider>
        );

        expect(mock.acquireDomain).toHaveBeenCalledWith('jamPublishedSnapshots');
        expect(
            getByText('Se actualizó el nombre de la sede y se añadió el bloque de ubicación.')
        ).toBeTruthy();
        expect(getByText('GGJ Caracas 2027')).toBeTruthy();
        expect(getByText('UCAB Montalbán')).toBeTruthy();
        expect(getByText('Por confirmar')).toBeTruthy();
        expect(getByText('Oculto')).toBeTruthy();

        const directSelect = getByLabelText(/Estado editorial directo/i) as HTMLSelectElement;
        const values = Array.from(directSelect.options).map((o) => o.value);
        expect(values).toEqual(['published', 'draft', 'archived']);
        expect(directSelect.value).toBe('published');
    });

    it('approves a pending jam and dispatches SEO build from header button', async () => {
        const mock = buildMockBackoffice();
        mockUseBackoffice.mockReturnValue(mock);

        const { getByRole, getByLabelText } = render(
            <ToastProvider>
                <JamsAdminPage path="/jams" />
            </ToastProvider>
        );

        fireEvent.input(getByLabelText(/Notas de revisión/i), {
            target: { value: 'Todo verificado.' },
        });
        fireEvent.click(getByRole('button', { name: /Aprobar y publicar/i }));

        await waitFor(() => {
            expect(mock.adminReviewJamEvent).toHaveBeenCalledWith({
                jamId: 15n,
                decision: 'approve',
                reviewNotes: 'Todo verificado.',
            });
        });

        fireEvent.click(getByRole('button', { name: /Reconstruir SEO \/ Sitemap/i }));
        await waitFor(() => {
            expect(mock.triggerStaticBuildDispatch).toHaveBeenCalledWith('jam_moderation_update');
        });
    });

    it('blocks rejection without reviewNotes and sends reject decision once notes are entered', async () => {
        const mock = buildMockBackoffice();
        mockUseBackoffice.mockReturnValue(mock);

        const { getByRole, getByLabelText } = render(
            <ToastProvider>
                <JamsAdminPage path="/jams" />
            </ToastProvider>
        );

        fireEvent.click(getByRole('button', { name: /Rechazar cambios/i }));
        expect(mock.adminReviewJamEvent).not.toHaveBeenCalled();

        fireEvent.input(getByLabelText(/Notas de revisión/i), {
            target: { value: 'Falta dirección exacta del auditorio.' },
        });
        fireEvent.click(getByRole('button', { name: /Rechazar cambios/i }));

        await waitFor(() => {
            expect(mock.adminReviewJamEvent).toHaveBeenCalledWith({
                jamId: 15n,
                decision: 'reject',
                reviewNotes: 'Falta dirección exacta del auditorio.',
            });
        });
    });

    it('navigates from Moderation to Collaborators tab to manage owner, inline roles, additions with jam_organizer role, and removals', async () => {
        const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
        const mock = buildMockBackoffice();
        mockUseBackoffice.mockReturnValue(mock);

        const { getByRole, getByLabelText } = render(
            <ToastProvider>
                <JamsAdminPage path="/jams" />
            </ToastProvider>
        );

        // Quick shortcut from Moderation inspector
        fireEvent.click(getByRole('button', { name: /Gestionar dueño y colaboradores/i }));
        expect(getByRole('tab', { name: /Colaboradores y Dueños/i }).getAttribute('aria-selected')).toBe('true');

        // Reassign owner
        fireEvent.change(getByLabelText(/Seleccionar nuevo propietario/i), {
            target: { value: COORG_HEX },
        });
        fireEvent.click(getByRole('button', { name: /Reasignar propietario/i }));
        await waitFor(() => {
            expect(mock.adminReassignJamOwner).toHaveBeenCalledWith(15n, COORG_HEX);
        });

        // Inline role change (co_organizer -> editor)
        fireEvent.change(getByLabelText(/Rol de Luis Co-organizador/i), {
            target: { value: 'editor' },
        });
        await waitFor(() => {
            expect(mock.addJamOrganizer).toHaveBeenCalledWith(15n, COORG_HEX, 'editor');
        });

        // Remove existing collaborator
        fireEvent.click(getByRole('button', { name: /^Remover$/i }));
        await waitFor(() => {
            expect(mock.removeJamOrganizer).toHaveBeenCalledWith(15n, COORG_HEX);
        });

        // Add new collaborator with jam_organizer global role checkbox
        fireEvent.change(getByLabelText(/Usuario para agregar al equipo/i), {
            target: { value: NEW_COLLAB_HEX },
        });
        fireEvent.change(getByLabelText(/Rol del integrante/i), {
            target: { value: 'editor' },
        });
        fireEvent.click(getByLabelText(/Asignar también rol Organizador de Jam/i));
        fireEvent.click(getByRole('button', { name: /Agregar colaborador/i }));

        await waitFor(() => {
            expect(mock.addJamOrganizer).toHaveBeenCalledWith(15n, NEW_COLLAB_HEX, 'editor');
            expect(mock.assignUserRole).toHaveBeenCalledWith(NEW_COLLAB_HEX, 'jam_organizer');
        });

        // Governance & Venues tab
        fireEvent.click(getByRole('tab', { name: /Gobernanza y Sedes/i }));
        fireEvent.input(getByLabelText(/Prioridad de orden/i), { target: { value: '25' } });
        fireEvent.input(getByLabelText(/Sede histórica vinculada/i), { target: { value: '9' } });
        fireEvent.click(getByRole('button', { name: /Guardar gobernanza/i }));

        await waitFor(() => {
            expect(mock.adminUpdateJamGovernance).toHaveBeenCalledWith({
                jamId: 15n,
                isFeatured: false,
                sortPriority: 25,
                jamOrgUid: '9',
            });
        });

        // Organizers RBAC tab
        fireEvent.click(getByRole('tab', { name: /Organizadores \(RBAC\)/i }));
        fireEvent.change(getByLabelText(/Usuario para rol Organizador de Jam/i), {
            target: { value: COORG_HEX },
        });
        fireEvent.click(getByRole('button', { name: /^Asignar rol$/i }));

        await waitFor(() => {
            expect(mock.assignUserRole).toHaveBeenCalledWith(COORG_HEX, 'jam_organizer');
        });

        confirmSpy.mockRestore();
    });
});
