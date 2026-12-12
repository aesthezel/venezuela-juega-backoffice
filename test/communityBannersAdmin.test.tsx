// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor, within } from '@testing-library/preact';
import { PERMISSIONS } from '@/spacetimedb/permissions';

const mockUseBackoffice = vi.fn();

vi.mock('@/spacetimedb/BackofficeProvider', () => ({
    useBackoffice: () => mockUseBackoffice(),
}));

import CommunityBannersPage from '@/features/community-banners/CommunityBannersPage';

describe('CommunityBannersPage Backoffice UI', () => {
    const createCommunityBanner = vi.fn();
    const updateCommunityBanner = vi.fn();
    const setCommunityBannerEnabled = vi.fn();
    const reorderCommunityBanners = vi.fn();
    const deleteCommunityBanner = vi.fn();
    const updateCommunityBannersSettings = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        createCommunityBanner.mockResolvedValue(undefined);
        updateCommunityBanner.mockResolvedValue(undefined);
        setCommunityBannerEnabled.mockResolvedValue(undefined);
        reorderCommunityBanners.mockResolvedValue(undefined);
        deleteCommunityBanner.mockResolvedValue(undefined);
        updateCommunityBannersSettings.mockResolvedValue(undefined);

        mockUseBackoffice.mockReturnValue({
            can: (perm: string) => perm === PERMISSIONS.COMMUNITY_MANAGE_BANNERS,
            data: {
                siteConfigs: [
                    {
                        key: 'home_promo_banners',
                        category: 'frontend',
                        valueJson: JSON.stringify({
                            enabled: true,
                            autoRotateMs: 6500,
                            layoutMode: 'carousel',
                            seeded: true,
                        }),
                        description: '',
                        updatedBy: '0x1',
                        updatedAtMs: 0,
                    },
                ],
                communityBanners: [
                    {
                        id: '1',
                        idBigInt: 1n,
                        slug: 'community-discord',
                        eyebrow: 'COMUNIDAD · DISCORD',
                        title: 'Únete a nuestro servidor de Discord',
                        description: 'Comparte avances y conecta con devs.',
                        secondaryText: '',
                        ctaLabel: 'Unirme a Discord',
                        ctaUrl: 'https://discord.gg/venezuelajuega',
                        isExternal: true,
                        iconKey: 'discord',
                        accentColor: '#5865F2',
                        accentSecondary: '#22D3EE',
                        backgroundImage: '',
                        sortOrder: 1,
                        isEnabled: true,
                        updatedBy: '0x1',
                        createdAtMs: 0,
                        updatedAtMs: 0,
                    },
                    {
                        id: '2',
                        idBigInt: 2n,
                        slug: 'community-instagram',
                        eyebrow: 'COMUNIDAD · INSTAGRAM',
                        title: 'Síguenos en Instagram',
                        description: 'Trailers y estrenos semanales.',
                        secondaryText: '',
                        ctaLabel: 'Seguir en Instagram',
                        ctaUrl: 'https://www.instagram.com/venezuelajuega',
                        isExternal: true,
                        iconKey: 'instagram',
                        accentColor: '#F245C0',
                        accentSecondary: '#FFD02B',
                        backgroundImage: '',
                        sortOrder: 2,
                        isEnabled: true,
                        updatedBy: '0x1',
                        createdAtMs: 0,
                        updatedAtMs: 0,
                    },
                ],
            },
            createCommunityBanner,
            updateCommunityBanner,
            setCommunityBannerEnabled,
            reorderCommunityBanners,
            deleteCommunityBanner,
            updateCommunityBannersSettings,
        });
    });

    afterEach(() => {
        cleanup();
    });

    it('applies a TikTok preset, updates live preview, and submits createCommunityBanner', async () => {
        const { getByRole, getByTestId, getByPlaceholderText } = render(
            <CommunityBannersPage path="/community-banners" />
        );

        fireEvent.click(getByRole('button', { name: 'TikTok' }));

        const preview = getByTestId('community-banner-live-preview');
        expect(within(preview).getByText('COMUNIDAD · TIKTOK')).toBeTruthy();
        expect(within(preview).getByText('Descubre clips y gameplays en TikTok')).toBeTruthy();

        const secondaryInput = getByPlaceholderText(/\+500 desarrolladores activos/i);
        fireEvent.input(secondaryInput, { target: { value: 'Clips diarios de juegos criollos' } });
        expect(within(preview).getByText('Clips diarios de juegos criollos')).toBeTruthy();

        fireEvent.click(getByRole('button', { name: /Crear banner/i }));

        await waitFor(() => {
            expect(createCommunityBanner).toHaveBeenCalledWith(
                expect.objectContaining({
                    slug: 'community-tiktok',
                    eyebrow: 'COMUNIDAD · TIKTOK',
                    iconKey: 'tiktok',
                    accentColor: '#FE2C55',
                    secondaryText: 'Clips diarios de juegos criollos',
                    sortOrder: 3,
                    isEnabled: true,
                })
            );
        });
    });

    it('reorders banners and saves global section settings', async () => {
        const { getByLabelText, getByRole } = render(
            <CommunityBannersPage path="/community-banners" />
        );

        fireEvent.click(getByLabelText('Subir Síguenos en Instagram'));
        await waitFor(() => {
            expect(reorderCommunityBanners).toHaveBeenCalledWith([2n, 1n]);
        });

        fireEvent.click(getByRole('button', { name: /Guardar ajustes/i }));
        await waitFor(() => {
            expect(updateCommunityBannersSettings).toHaveBeenCalledWith({
                enabled: true,
                autoRotateMs: 6500,
                layoutMode: 'carousel',
            });
        });
    });
});
