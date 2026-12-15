// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import type { LootKeyClaimRow, LootKeyDropRow } from '@/spacetimedb/BackofficeProvider';

const mockUseBackoffice = vi.fn();

vi.mock('@/spacetimedb/BackofficeProvider', () => ({
    useBackoffice: () => mockUseBackoffice(),
}));

import LootDropsAdminPage, {
    computeLootDropStats,
    maskKeyDisplay,
} from '@/features/loot-drops/LootDropsAdminPage';

function makeDrops(): LootKeyDropRow[] {
    const now = Date.now();
    return [
        {
            id: '1',
            idBigInt: 1n,
            hostGameSlug: 'araya-demo',
            hostGameTitle: 'Araya Demo',
            prizeTitle: 'Hollow Knight',
            prizeImageUrl: 'https://example.com/hk.jpg',
            prizeLogoUrl: 'https://example.com/hk-logo.png',
            serialKey: 'STEAM-1234-ABCD',
            redeemPlatform: 'steam',
            redeemUrl: '',
            claimMessage: '¡Gracias por asistir a la charla!',
            cardColor: '#FFD02B',
            teaserLabel: 'Carcasa Dorada',
            campaignLabel: 'Charla Caracas',
            clicksRequired: 5,
            isEnabled: true,
            status: 'active',
            expiresAtMs: now + 3600_000,
            claimedByHex: '',
            claimedByName: '',
            claimedAtMs: 0,
            createdAtMs: now,
            updatedAtMs: now,
        },
        {
            id: '2',
            idBigInt: 2n,
            hostGameSlug: 'orinoquia',
            hostGameTitle: 'Orinoquia',
            prizeTitle: 'Celeste',
            prizeImageUrl: '',
            prizeLogoUrl: '',
            serialKey: 'ITCH-9999-ZYXW',
            redeemPlatform: 'itch',
            redeemUrl: '',
            claimMessage: 'Disfrútalo',
            cardColor: '#22D3EE',
            teaserLabel: 'Carcasa Misteriosa',
            campaignLabel: 'Charla Caracas',
            clicksRequired: 5,
            isEnabled: false,
            status: 'disabled',
            expiresAtMs: 0,
            claimedByHex: '',
            claimedByName: '',
            claimedAtMs: 0,
            createdAtMs: now,
            updatedAtMs: now,
        },
        {
            id: '3',
            idBigInt: 3n,
            hostGameSlug: 'old-game',
            hostGameTitle: 'Old Game',
            prizeTitle: 'Expired Prize',
            prizeImageUrl: '',
            prizeLogoUrl: '',
            serialKey: 'GOG-0000-EEEE',
            redeemPlatform: 'gog',
            redeemUrl: '',
            claimMessage: 'Expirado',
            cardColor: '#FF3B4E',
            teaserLabel: 'Caja',
            campaignLabel: '',
            clicksRequired: 4,
            isEnabled: true,
            status: 'active',
            expiresAtMs: now - 10_000,
            claimedByHex: '',
            claimedByName: '',
            claimedAtMs: 0,
            createdAtMs: now,
            updatedAtMs: now,
        },
    ];
}

function makeClaims(): LootKeyClaimRow[] {
    const now = Date.now();
    return [
        {
            id: '10',
            idBigInt: 10n,
            dropId: '9',
            hostGameSlug: 'vaquero',
            hostGameTitle: 'Vaquero',
            claimerId: '0xabc123',
            claimerName: 'María',
            prizeTitle: 'Hades',
            prizeImageUrl: '',
            prizeLogoUrl: '',
            serialKey: 'HADES-7777-WIN1',
            redeemPlatform: 'steam',
            redeemUrl: '',
            claimMessage: '¡Ganaste!',
            cardColor: '#FFD02B',
            clicksRequired: 5,
            expiresAtMs: 0,
            claimedAtMs: now - 60_000,
            openedAtMs: now - 30_000,
        },
    ];
}

describe('LootDropsAdminPage', () => {
    const adminCreateLootDrop = vi.fn();
    const adminUpdateLootDrop = vi.fn();
    const adminSetLootDropEnabled = vi.fn();
    const adminSetLootCampaignEnabled = vi.fn();
    const adminCreateLootCampaign = vi.fn();
    const adminUpdateLootCampaign = vi.fn();
    const adminDeleteLootCampaign = vi.fn();
    const adminDeleteLootDrop = vi.fn();
    const adminDeleteLootClaim = vi.fn();
    const adminUpsertLootMagicLink = vi.fn();
    const adminRevokeLootMagicLink = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        adminCreateLootDrop.mockResolvedValue(undefined);
        adminUpdateLootDrop.mockResolvedValue(undefined);
        adminSetLootDropEnabled.mockResolvedValue(undefined);
        adminSetLootCampaignEnabled.mockResolvedValue(undefined);
        adminCreateLootCampaign.mockResolvedValue(undefined);
        adminUpdateLootCampaign.mockResolvedValue(undefined);
        adminDeleteLootCampaign.mockResolvedValue(undefined);
        adminDeleteLootDrop.mockResolvedValue(undefined);
        adminDeleteLootClaim.mockResolvedValue(undefined);
        adminUpsertLootMagicLink.mockResolvedValue(undefined);
        adminRevokeLootMagicLink.mockResolvedValue(undefined);

        mockUseBackoffice.mockReturnValue({
            can: (perm: string) =>
                perm === PERMISSIONS.LOOT_VIEW_DROPS ||
                perm === PERMISSIONS.LOOT_MANAGE_DROPS,
            data: {
                myRoleSlugs: [],
                catalogGames: [
                    {
                        id: '1',
                        idBigInt: 1n,
                        sheetKind: 'main',
                        sheetUid: 'vj_test',
                        sheetRowNumber: 1,
                        title: 'Araya Demo',
                        slug: 'araya-demo',
                        syncState: 'synced',
                        sheetRowHash: '',
                        baseRecord: { coverUrl: 'https://example.com/araya.jpg' },
                        workingRecord: { coverUrl: 'https://example.com/araya.jpg' },
                        dirtyFields: [],
                        warnings: [],
                        lastError: '',
                        updatedBy: '',
                        lastPulledAtMs: 0,
                        updatedAtMs: 0,
                    },
                ],
                lootDrops: makeDrops(),
                lootClaims: makeClaims(),
                lootCampaigns: [
                    {
                        id: '1',
                        idBigInt: 1n,
                        slug: 'charla-caracas',
                        name: 'Charla Caracas',
                        description: 'Evento presencial',
                        isActive: true,
                        createdAtMs: Date.now(),
                        updatedAtMs: Date.now(),
                    },
                ],
                lootMagicLinks: [],
            },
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
        });
    });

    afterEach(() => {
        cleanup();
    });

    it('computes stats including client-side expired detection and masks keys cleanly', () => {
        const now = Date.now();
        const stats = computeLootDropStats(makeDrops(), now);
        expect(stats).toEqual({
            total: 3,
            active: 1,
            disabled: 1,
            claimed: 0,
            expired: 1,
        });
        expect(maskKeyDisplay('STEAM-1234-ABCD')).toBe('••••-ABCD');
        expect(maskKeyDisplay('123')).toBe('••••');
    });

    it('masks keys by default, toggles key visibility, and triggers campaign toggle', async () => {
        const { getByText, queryByText, getAllByRole, getByRole } = render(
            <LootDropsAdminPage path="/loot-drops" />
        );

        expect(queryByText('STEAM-1234-ABCD')).toBeNull();
        expect(getByText('••••-ABCD')).toBeTruthy();

        const revealBtns = getAllByRole('button', { name: 'Revelar key' });
        fireEvent.click(revealBtns[0]);
        expect(getByText('STEAM-1234-ABCD')).toBeTruthy();

        const activateBtn = getByRole('button', { name: 'Activar campaña Charla Caracas' });
        fireEvent.click(activateBtn);
        await waitFor(() => {
            expect(adminSetLootCampaignEnabled).toHaveBeenCalledWith('Charla Caracas', true);
        });
    });

    it('creates a new loot drop via the form', async () => {
        const { getByRole, getByPlaceholderText } = render(
            <LootDropsAdminPage path="/loot-drops" />
        );

        fireEvent.click(getByRole('button', { name: /Nueva Key Oculta/i }));

        const selectEl = document.querySelector('select') as HTMLSelectElement;
        fireEvent.change(selectEl, { target: { value: 'araya-demo' } });

        fireEvent.input(getByPlaceholderText(/Hades II/i), {
            target: { value: 'Balatro' },
        });
        fireEvent.input(getByPlaceholderText('XXXXX-XXXXX-XXXXX'), {
            target: { value: 'BALA-9988-7766' },
        });

        fireEvent.click(getByRole('button', { name: /Guardar Key Oculta/i }));

        await waitFor(() => {
            expect(adminCreateLootDrop).toHaveBeenCalledWith(
                expect.objectContaining({
                    hostGameSlug: 'araya-demo',
                    hostGameTitle: 'Araya Demo',
                    prizeTitle: 'Balatro',
                    serialKey: 'BALA-9988-7766',
                    redeemPlatform: 'steam',
                    isEnabled: true,
                    expiresAtMs: 0,
                })
            );
        });
    });

    it('creates a managed campaign independently and allows selecting it in the drop dropdown', async () => {
        const { getByRole, getByPlaceholderText, getByLabelText } = render(
            <LootDropsAdminPage path="/loot-drops" />
        );

        fireEvent.click(getByRole('button', { name: /Nueva Campaña/i }));
        fireEvent.input(getByPlaceholderText(/Charla Unimet 2026/i), {
            target: { value: 'Game Jam Caracas' },
        });
        fireEvent.click(getByRole('button', { name: /^Crear$/i }));

        await waitFor(() => {
            expect(adminCreateLootCampaign).toHaveBeenCalledWith({
                name: 'Game Jam Caracas',
                description: '',
                isActive: true,
            });
        });

        fireEvent.click(getByRole('button', { name: /Nueva Key Oculta/i }));
        const campaignSelect = getByLabelText('Campaña o charla') as HTMLSelectElement;
        expect(campaignSelect.tagName).toBe('SELECT');
        expect(Array.from(campaignSelect.options).some((o) => o.value === 'Charla Caracas')).toBe(
            true
        );
    });

    it('restricts campaign and claimed-reward deletion buttons strictly to superadmin role', async () => {
        // Non-superadmin: cannot see delete button on campaign or on claims tab
        const nonSuper = render(<LootDropsAdminPage path="/loot-drops" />);
        expect(nonSuper.queryByRole('button', { name: /Eliminar campaña Charla Caracas/i })).toBeNull();
        fireEvent.click(nonSuper.getByRole('button', { name: /Historial de Ganadores/i }));
        expect(nonSuper.queryByRole('button', { name: /Eliminar premio ganado Hades/i })).toBeNull();
        cleanup();

        // Superadmin: sees delete buttons on campaigns and claimed rewards
        const prev = mockUseBackoffice.mock.results[0]?.value ?? mockUseBackoffice();
        mockUseBackoffice.mockReturnValue({
            ...prev,
            data: {
                ...prev.data,
                myRoleSlugs: ['superadmin'],
            },
        });
        const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
        try {
            const superView = render(<LootDropsAdminPage path="/loot-drops" />);
            fireEvent.click(superView.getByRole('button', { name: /Eliminar campaña Charla Caracas/i }));
            await waitFor(() => {
                expect(adminDeleteLootCampaign).toHaveBeenCalledWith(1n);
            });

            fireEvent.click(superView.getByRole('button', { name: /Historial de Ganadores/i }));
            fireEvent.click(superView.getByRole('button', { name: /Eliminar premio ganado Hades/i }));
            await waitFor(() => {
                expect(adminDeleteLootClaim).toHaveBeenCalledWith(10n);
            });
        } finally {
            confirmSpy.mockRestore();
        }
    });
});
