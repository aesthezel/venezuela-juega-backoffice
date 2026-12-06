// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/preact';
import { useState } from 'preact/hooks';

const mockUseBackoffice = vi.fn();

vi.mock('@/spacetimedb/BackofficeProvider', () => ({
    useBackoffice: () => mockUseBackoffice(),
}));

vi.mock('@/platform/desktop', () => ({
    isTauriRuntime: () => false,
}));

import { AuthGate } from '@/common/components/layout/AuthGate';

const DraftForm = () => {
    const [text, setText] = useState('');
    return (
        <input
            data-testid="draft-input"
            value={text}
            onInput={(e) => setText((e.currentTarget as HTMLInputElement).value)}
        />
    );
};

describe('AuthGate reconnect stability (stale-while-reconnecting)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        cleanup();
    });

    it('keeps children and local form state mounted during transient disconnects after initial sync', () => {
        const baseCtx = {
            isAuthenticated: true,
            isAuthLoading: false,
            isAuthConfigured: true,
            isConnected: true,
            isSynced: true,
            hasSyncedOnce: true,
            isAuthorized: true,
            authUser: { sub: 'user-1', name: 'Admin', email: 'admin@vj.dev', picture: '', roles: ['superadmin'] },
            identity: 'abc123',
            authError: null,
            login: vi.fn(),
            cancelLogin: vi.fn(),
            logout: vi.fn(),
        };

        mockUseBackoffice.mockReturnValue(baseCtx);

        const { getByTestId, queryByTestId, rerender } = render(
            <AuthGate>
                <DraftForm />
            </AuthGate>
        );

        const input = getByTestId('draft-input') as HTMLInputElement;
        fireEvent.input(input, { target: { value: 'Borrador importante sin guardar' } });
        expect(input.value).toBe('Borrador importante sin guardar');
        expect(queryByTestId('backoffice-reconnecting-toast')).toBeNull();

        // Simulate transient WebSocket disconnect
        mockUseBackoffice.mockReturnValue({
            ...baseCtx,
            isConnected: false,
            isSynced: false,
        });

        rerender(
            <AuthGate>
                <DraftForm />
            </AuthGate>
        );

        // Form must remain mounted with its exact unsaved value
        expect((getByTestId('draft-input') as HTMLInputElement).value).toBe(
            'Borrador importante sin guardar'
        );
        expect(getByTestId('backoffice-reconnecting-toast')).toBeTruthy();

        // Reconnected
        mockUseBackoffice.mockReturnValue(baseCtx);
        rerender(
            <AuthGate>
                <DraftForm />
            </AuthGate>
        );

        expect((getByTestId('draft-input') as HTMLInputElement).value).toBe(
            'Borrador importante sin guardar'
        );
        expect(queryByTestId('backoffice-reconnecting-toast')).toBeNull();
    });
});
