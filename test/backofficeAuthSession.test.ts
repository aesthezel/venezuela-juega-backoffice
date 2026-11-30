// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from 'oidc-client-ts';

const { manager, UserManager, WebStorageStateStore } = vi.hoisted(() => {
    const manager = {
        getUser: vi.fn(),
        signinSilent: vi.fn(),
        signinRedirect: vi.fn(),
        signinPopup: vi.fn(),
        signinSilentCallback: vi.fn(),
        removeUser: vi.fn(),
    };

    return {
        manager,
        UserManager: vi.fn(function (..._args: unknown[]) {
            return manager;
        }),
        WebStorageStateStore: vi.fn(),
    };
});

vi.mock('oidc-client-ts', () => ({ UserManager, WebStorageStateStore }));
vi.mock('@/spacetimedb/config', () => ({
    AUTH_SESSION_MAX_AGE_DAYS: 7,
    AUTH_SESSION_MAX_AGE_MS: 7 * 24 * 60 * 60 * 1000,
    SPACETIMEAUTH_AUTHORITY: 'https://auth.example.com/oidc',
    SPACETIMEAUTH_CLIENT_ID: 'backoffice-client',
    SPACETIMEAUTH_POST_LOGOUT_REDIRECT_URI: 'https://admin.example.com/',
    SPACETIMEAUTH_REDIRECT_URI: 'https://admin.example.com/auth/callback',
    SPACETIMEAUTH_SILENT_REDIRECT_URI: 'https://admin.example.com/auth/silent-callback',
    SPACETIMEAUTH_DESKTOP_REDIRECT_URI: 'http://127.0.0.1:45174/auth/callback',
    getSpacetimeAuthRedirectUri: (isDesktop: boolean) =>
        isDesktop ? 'http://127.0.0.1:45174/auth/callback' : 'https://admin.example.com/auth/callback',
    isSpacetimeAuthConfigured: true,
}));

import {
    AUTH_SESSION_STARTED_AT_KEY,
    getStoredAuthUser,
    getUserManager,
    recordInteractiveSessionStart,
    renewAuthSession,
} from '@/spacetimedb/auth';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

describe('Backoffice SpacetimeAuth persistent sessions (Web + Tauri)', () => {
    beforeEach(() => {
        manager.getUser.mockReset();
        manager.signinSilent.mockReset();
        manager.removeUser.mockReset();
        UserManager.mockClear();
        WebStorageStateStore.mockClear();
        window.localStorage.clear();
        delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    });

    afterEach(() => {
        delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    });

    it('requests offline_access and configures silent_redirect_uri in Web mode', () => {
        getUserManager();

        const settings = UserManager.mock.calls.at(-1)?.[0] as Record<string, unknown>;
        expect(settings.scope).toBe('openid profile email offline_access');
        expect(settings.automaticSilentRenew).toBe(true);
        expect(settings.silent_redirect_uri).toBe('https://admin.example.com/auth/silent-callback');
    });

    it('requests offline_access with automaticSilentRenew and omits iframe silent_redirect_uri in Tauri Desktop mode', () => {
        (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
        getUserManager();

        const lastCall = UserManager.mock.calls.at(-1);
        const settings = lastCall?.[0] as Record<string, unknown>;
        expect(settings.scope).toBe('openid profile email offline_access');
        expect(settings.automaticSilentRenew).toBe(true);
        expect(settings.redirect_uri).toBe('http://127.0.0.1:45174/auth/callback');
        expect(settings.silent_redirect_uri).toBeUndefined();
        // 3rd constructor arg is the custom Tauri loopback popupNavigator
        expect(lastCall?.[2]).toBeDefined();
    });

    it('silently renews an expired stored session within the 7-day window in Web mode', async () => {
        recordInteractiveSessionStart(Date.now() - 2 * 24 * 60 * 60 * 1000);
        const expiredUser = { expired: true, id_token: 'expired-token' } as User;
        const renewedUser = {
            expired: false,
            id_token: 'renewed-token',
            profile: { sub: 'admin-123' },
        } as User;
        manager.getUser.mockResolvedValue(expiredUser);
        manager.signinSilent.mockResolvedValue(renewedUser);

        await expect(getStoredAuthUser()).resolves.toBe(renewedUser);
        expect(manager.signinSilent).toHaveBeenCalledOnce();
    });

    it('silently renews an expired session in Tauri Desktop mode when refresh_token is present', async () => {
        (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
        recordInteractiveSessionStart(Date.now() - 3 * 24 * 60 * 60 * 1000);
        const expiredDesktopUser = {
            expired: true,
            id_token: 'expired-token',
            refresh_token: 'rt_valid_7d',
        } as User;
        const renewedUser = {
            expired: false,
            id_token: 'fresh-desktop-token',
            refresh_token: 'rt_rotated_7d',
            profile: { sub: 'admin-123' },
        } as User;
        manager.getUser.mockResolvedValue(expiredDesktopUser);
        manager.signinSilent.mockResolvedValue(renewedUser);

        await expect(getStoredAuthUser()).resolves.toBe(renewedUser);
        expect(manager.signinSilent).toHaveBeenCalledOnce();
    });

    it('skips iframe silent renew in Tauri Desktop mode when no refresh_token exists', async () => {
        (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
        recordInteractiveSessionStart(Date.now());
        const expiredWithoutRefresh = {
            expired: true,
            id_token: 'expired-token',
        } as User;
        manager.getUser.mockResolvedValue(expiredWithoutRefresh);

        await expect(renewAuthSession()).resolves.toBeNull();
        expect(manager.signinSilent).not.toHaveBeenCalled();
    });

    it('clears the local session once the 7-day maximum session age is exceeded', async () => {
        window.localStorage.setItem(
            AUTH_SESSION_STARTED_AT_KEY,
            String(Date.now() - SEVEN_DAYS_MS - 60_000)
        );
        const storedUser = {
            expired: false,
            id_token: 'still-unexpired-token',
            refresh_token: 'rt_old',
            profile: { sub: 'admin-123' },
        } as User;
        manager.getUser.mockResolvedValue(storedUser);
        manager.removeUser.mockResolvedValue(undefined);

        await expect(getStoredAuthUser()).resolves.toBeNull();
        expect(manager.removeUser).toHaveBeenCalledOnce();
        expect(manager.signinSilent).not.toHaveBeenCalled();
        expect(window.localStorage.getItem(AUTH_SESSION_STARTED_AT_KEY)).toBeNull();
    });
});
