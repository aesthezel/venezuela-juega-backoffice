// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import {
    isAllowedExternalUrl,
    isTauriRuntime,
    parseLoopbackRedirectUri,
} from '@/platform/desktop';
import { ExternalLink } from '@/common/components/ExternalLink';
import { getSpacetimeAuthRedirectUri } from '@/spacetimedb/config';

const openUrlMock = vi.fn().mockResolvedValue(undefined);

vi.mock('@tauri-apps/plugin-opener', () => ({
    openUrl: (...args: unknown[]) => openUrlMock(...args),
}));

describe('Desktop platform helpers', () => {
    afterEach(() => {
        cleanup();
        openUrlMock.mockClear();
        delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    });

    it('detects web vs Tauri runtime accurately', () => {
        expect(isTauriRuntime()).toBe(false);
        (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
        expect(isTauriRuntime()).toBe(true);
    });

    it('parses valid fixed-port loopback redirect URIs and rejects invalid ones', () => {
        expect(parseLoopbackRedirectUri('http://127.0.0.1:45174/auth/callback')).toEqual({
            port: 45174,
            callbackPath: '/auth/callback',
        });

        expect(() => parseLoopbackRedirectUri('vjbackoffice://auth/callback')).toThrow();
        expect(() => parseLoopbackRedirectUri('https://127.0.0.1:45174/auth/callback')).toThrow();
        expect(() => parseLoopbackRedirectUri('http://example.com:45174/auth/callback')).toThrow();
    });

    it('validates allowed external URL protocols', () => {
        expect(isAllowedExternalUrl('https://venezuelajuega.com')).toBe(true);
        expect(isAllowedExternalUrl('http://localhost:5173/blog/new')).toBe(true);
        expect(isAllowedExternalUrl('javascript:alert(1)')).toBe(false);
        expect(isAllowedExternalUrl('file:///etc/passwd')).toBe(false);
    });

    it('resolves desktop redirect URI to fixed port 45174 on Tauri', () => {
        expect(getSpacetimeAuthRedirectUri(true)).toBe('http://127.0.0.1:45174/auth/callback');
    });

    it('uses @tauri-apps/plugin-opener in Tauri mode and native anchor behavior on web', async () => {
        const { getByRole, rerender } = render(
            <ExternalLink href="https://venezuelajuega.com/blog/new">Abrir</ExternalLink>
        );

        const webLink = getByRole('link', { name: 'Abrir' });
        fireEvent.click(webLink);
        expect(openUrlMock).not.toHaveBeenCalled();

        (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
        rerender(<ExternalLink href="https://venezuelajuega.com/blog/new">Abrir</ExternalLink>);

        const desktopLink = getByRole('link', { name: 'Abrir' });
        fireEvent.click(desktopLink);
        await waitFor(() => {
            expect(openUrlMock).toHaveBeenCalledWith('https://venezuelajuega.com/blog/new');
        });
    });
});
