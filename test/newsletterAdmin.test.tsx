// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor, within } from '@testing-library/preact';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import type { NewsletterSubscriberRow } from '@/spacetimedb/BackofficeProvider';

const mockUseBackoffice = vi.fn();

vi.mock('@/spacetimedb/BackofficeProvider', () => ({
    useBackoffice: () => mockUseBackoffice(),
}));

import NewsletterSubscribersPage from '@/features/newsletter/NewsletterSubscribersPage';

function makeSubscribers(count: number): NewsletterSubscriberRow[] {
    const baseMs = Date.now() - 1000 * 60 * 60;
    return Array.from({ length: count }, (_, idx) => {
        const n = idx + 1;
        return {
            id: String(n),
            idBigInt: BigInt(n),
            email: `dev${String(n).padStart(2, '0')}@venezuelajuega.com`,
            status: n % 10 === 0 ? 'unsubscribed' : 'active',
            source: n % 5 === 0 ? 'backoffice_manual' : 'footer',
            locale: 'es',
            tags: ['launches'],
            notes: n === 1 ? 'Estudio indie' : '',
            externalProvider: '',
            externalContactId: '',
            lastSyncedAtMs: 0,
            subscribedBy: '0x1',
            createdAtMs: baseMs - idx * 60_000,
            updatedAtMs: baseMs - idx * 60_000,
            unsubscribedAtMs: 0,
        };
    });
}

describe('NewsletterSubscribersPage paginated backlog', () => {
    const adminAddNewsletterSubscriber = vi.fn();
    const adminUpdateNewsletterSubscriber = vi.fn();
    const adminDeleteNewsletterSubscriber = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        adminAddNewsletterSubscriber.mockResolvedValue(undefined);
        adminUpdateNewsletterSubscriber.mockResolvedValue(undefined);
        adminDeleteNewsletterSubscriber.mockResolvedValue(undefined);

        mockUseBackoffice.mockReturnValue({
            can: (perm: string) =>
                perm === PERMISSIONS.NEWSLETTER_VIEW_SUBSCRIBERS ||
                perm === PERMISSIONS.NEWSLETTER_MANAGE_SUBSCRIBERS,
            data: {
                newsletterSubscribers: makeSubscribers(30),
            },
            adminAddNewsletterSubscriber,
            adminUpdateNewsletterSubscriber,
            adminDeleteNewsletterSubscriber,
        });
    });

    afterEach(() => {
        cleanup();
    });

    it('paginates 30 subscribers at 25 per page, navigates to page 2, and changes page size to 10', () => {
        const { getByTestId, getByLabelText, getByText, queryByText } = render(
            <NewsletterSubscribersPage path="/newsletter" />
        );

        const pagination = getByTestId('newsletter-pagination');
        expect(pagination.textContent).toContain('Mostrando 1–25 de 30 suscriptores');
        expect(pagination.textContent).toContain('Página 1 de 2');
        expect(getByText('dev01@venezuelajuega.com')).toBeTruthy();
        expect(queryByText('dev26@venezuelajuega.com')).toBeNull();

        fireEvent.click(getByLabelText('Página siguiente'));
        expect(pagination.textContent).toContain('Mostrando 26–30 de 30 suscriptores');
        expect(pagination.textContent).toContain('Página 2 de 2');
        expect(getByText('dev26@venezuelajuega.com')).toBeTruthy();

        fireEvent.change(getByLabelText('Filas por página'), { target: { value: '10' } });
        expect(pagination.textContent).toContain('Mostrando 1–10 de 30 suscriptores');
        expect(pagination.textContent).toContain('Página 1 de 3');
    });

    it('filters by search query and resets pagination, and supports manual add & edit', async () => {
        const { getByPlaceholderText, getByRole, getByLabelText, getByTestId } = render(
            <NewsletterSubscribersPage path="/newsletter" />
        );

        const searchInput = getByPlaceholderText(/Buscar por correo/i);
        fireEvent.input(searchInput, { target: { value: 'dev01@' } });
        expect(getByTestId('newsletter-pagination').textContent).toContain(
            'Mostrando 1–1 de 1 suscriptores'
        );

        // Edit row
        fireEvent.click(getByLabelText('Editar dev01@venezuelajuega.com'));
        fireEvent.change(getByLabelText('Estado de dev01@venezuelajuega.com'), {
            target: { value: 'unsubscribed' },
        });
        fireEvent.click(getByRole('button', { name: /Guardar/i }));

        await waitFor(() => {
            expect(adminUpdateNewsletterSubscriber).toHaveBeenCalledWith(1n, {
                status: 'unsubscribed',
                tags: ['launches'],
                notes: 'Estudio indie',
            });
        });

        // Manual add
        fireEvent.click(getByRole('button', { name: /Añadir correo/i }));
        const emailInput = getByPlaceholderText('persona@estudio.com');
        fireEvent.input(emailInput, { target: { value: 'prensa@estudio.ve' } });
        const form = emailInput.closest('form')!;
        fireEvent.click(within(form).getByRole('button', { name: /Guardar/i }));

        await waitFor(() => {
            expect(adminAddNewsletterSubscriber).toHaveBeenCalledWith({
                email: 'prensa@estudio.ve',
                tags: ['launches'],
                notes: '',
            });
        });
    });
});
