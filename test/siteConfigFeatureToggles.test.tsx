// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import type { ComponentChildren } from 'preact';

const mockUpsertSiteConfig = vi.fn().mockResolvedValue(undefined);
const mockDeleteSiteConfig = vi.fn().mockResolvedValue(undefined);
const mockUseBackoffice = vi.fn();

vi.mock('@/spacetimedb/BackofficeProvider', () => ({
    useBackoffice: () => mockUseBackoffice(),
}));

vi.mock('@/common/components/layout/PermissionGate', () => ({
    PermissionGate: ({ children }: { children: ComponentChildren }) => <>{children}</>,
}));

vi.mock('@/common/components/ui/Toast', () => ({
    useFeedbackToast: () => ({
        feedback: null,
        error: null,
        setFeedback: vi.fn(),
        setError: vi.fn(),
    }),
}));

import SiteConfigPage from '@/features/site-config/SiteConfigPage';

describe('SiteConfigPage feature toggles', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockUseBackoffice.mockReturnValue({
            data: {
                siteConfigs: [
                    {
                        key: 'feature_wrap_2026_enabled',
                        category: 'features',
                        valueJson: 'true',
                        description: 'La industria en 2026',
                    },
                ],
            },
            upsertSiteConfig: mockUpsertSiteConfig,
            deleteSiteConfig: mockDeleteSiteConfig,
        });
    });

    afterEach(() => {
        cleanup();
    });

    it('renders the La industria en 2026 toggle and saves false/true changes to site_config', async () => {
        const { getByText } = render(<SiteConfigPage path="/site-config" />);

        const labelText = getByText('La industria en 2026');
        expect(labelText).toBeTruthy();

        const labelEl = labelText.closest('label');
        expect(labelEl).toBeTruthy();
        const checkbox = labelEl!.querySelector('input[type="checkbox"]') as HTMLInputElement;
        expect(checkbox).toBeTruthy();
        expect(checkbox.checked).toBe(true);

        fireEvent.change(checkbox, { target: { checked: false } });
        await waitFor(() => {
            expect(mockUpsertSiteConfig).toHaveBeenCalledWith({
                key: 'feature_wrap_2026_enabled',
                category: 'features',
                valueJson: 'false',
                description:
                    'Muestra el banner y la presentación interactiva de La industria en 2026 en la portada del frontend.',
            });
        });

        fireEvent.change(checkbox, { target: { checked: true } });
        await waitFor(() => {
            expect(mockUpsertSiteConfig).toHaveBeenLastCalledWith({
                key: 'feature_wrap_2026_enabled',
                category: 'features',
                valueJson: 'true',
                description:
                    'Muestra el banner y la presentación interactiva de La industria en 2026 en la portada del frontend.',
            });
        });
    });
});
