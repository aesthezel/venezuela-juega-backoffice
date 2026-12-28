// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from 'oidc-client-ts';

const { manager, UserManager, WebStorageStateStore } = vi.hoisted(() => {
    const manager = {
        getUser: vi.fn(),
        signinSilent: vi.fn(),
        signinRedirect: vi.fn(),
        signinRedirectCallback: vi.fn(),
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
    clearLocalSession,
    completeLoginCallback,
    getEffectiveTokenRemainingSeconds,
    getStoredAuthUser,
    getUserManager,
    hasAttemptedSilentSso,
    hasExplicitlyLoggedOut,
    isUserFresh,
    recordInteractiveSessionStart,
    renewAuthSession,
    startSilentSsoRedirect,
} from '@/spacetimedb/auth';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function createFakeJwt(expEpochSeconds: number): string {
    const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');
    const payload = btoa(JSON.stringify({ sub: 'admin-123', exp: expEpochSeconds }))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');
    return `${header}.${payload}.signature`;
}

describe('Backoffice SpacetimeAuth persistent sessions (Web + Tauri)', () => {
    beforeEach(() => {
        manager.getUser.mockReset();
        manager.signinSilent.mockReset();
        manager.signinRedirect.mockReset();
        manager.signinRedirectCallback.mockReset();
        manager.removeUser.mockReset();
        UserManager.mockClear();
        WebStorageStateStore.mockClear();
        window.localStorage.clear();
        window.sessionStorage.clear();
        window.history.replaceState(null, '', '/');
        delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    });

    afterEach(() => {
        delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    });

    it('requests offline_access, disables SilentRenewService bypass, and persists stateStore in Web mode', () => {
        getUserManager();

        const settings = UserManager.mock.calls.at(-1)?.[0] as Record<string, unknown>;
        expect(settings.scope).toBe('openid profile email offline_access');
        expect(settings.automaticSilentRenew).toBe(false);
        expect(settings.monitorSession).toBe(false);
        expect(settings.loadUserInfo).toBe(false);
        expect(settings.silent_redirect_uri).toBe('https://admin.example.com/auth/silent-callback');
        expect(settings.userStore).toBeDefined();
        expect(settings.stateStore).toBeDefined();
    });

    it('requests offline_access with automaticSilentRenew=false and omits iframe silent_redirect_uri in Tauri Desktop mode', () => {
        (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
        getUserManager();

        const lastCall = UserManager.mock.calls.at(-1);
        const settings = lastCall?.[0] as Record<string, unknown>;
        expect(settings.scope).toBe('openid profile email offline_access');
        expect(settings.automaticSilentRenew).toBe(false);
        expect(settings.monitorSession).toBe(false);
        expect(settings.redirect_uri).toBe('http://127.0.0.1:45174/auth/callback');
        expect(settings.silent_redirect_uri).toBeUndefined();
        // 3rd constructor arg is the custom Tauri loopback popupNavigator
        expect(lastCall?.[2]).toBeDefined();
    });

    it('silently renews an expired stored session with refresh_token within the 7-day window in Web mode', async () => {
        recordInteractiveSessionStart(Date.now() - 2 * 24 * 60 * 60 * 1000);
        const expiredUser = {
            expired: true,
            id_token: 'expired-token',
            refresh_token: 'rt_web_1',
        } as User;
        const renewedUser = {
            expired: false,
            id_token: 'renewed-token',
            refresh_token: 'rt_web_2',
            profile: { sub: 'admin-123' },
        } as User;
        manager.getUser.mockResolvedValue(expiredUser);
        manager.signinSilent.mockResolvedValue(renewedUser);

        await expect(getStoredAuthUser()).resolves.toBe(renewedUser);
        expect(manager.signinSilent).toHaveBeenCalledOnce();
    });

    it('detects expired id_token JWT even when access_token user.expired is false', () => {
        const nowSec = Math.floor(Date.now() / 1000);
        const staleIdTokenUser = {
            expired: false,
            expires_in: 3600,
            id_token: createFakeJwt(nowSec - 60),
            profile: { sub: 'admin-123' },
        } as User;
        const freshIdTokenUser = {
            expired: false,
            expires_in: 3600,
            id_token: createFakeJwt(nowSec + 1800),
            profile: { sub: 'admin-123' },
        } as User;

        expect(isUserFresh(staleIdTokenUser)).toBe(false);
        expect(getEffectiveTokenRemainingSeconds(staleIdTokenUser)).toBeLessThan(0);
        expect(isUserFresh(freshIdTokenUser)).toBe(true);
    });

    it('preserves stored refresh_token on transient network errors instead of clearing the session', async () => {
        recordInteractiveSessionStart(Date.now() - 3600_000);
        const expiredUser = {
            expired: true,
            id_token: 'expired-token',
            refresh_token: 'rt_keep_me',
            profile: { sub: 'admin-123' },
        } as User;
        manager.getUser.mockResolvedValue(expiredUser);
        manager.signinSilent.mockRejectedValue(new Error('Failed to fetch'));

        await expect(renewAuthSession()).resolves.toEqual({
            user: null,
            terminal: false,
            needsTopLevelSso: false,
        });
        expect(manager.removeUser).not.toHaveBeenCalled();
    });

    it('auto-recovers Web session within 7 days via loop-guarded top-level prompt=none SSO when refresh_token is absent', async () => {
        recordInteractiveSessionStart(Date.now() - 2 * 24 * 60 * 60 * 1000);
        window.history.replaceState(null, '', '/rbac');
        const expiredWithoutRefresh = {
            expired: true,
            id_token: 'expired-token',
        } as User;
        manager.getUser.mockResolvedValue(expiredWithoutRefresh);
        manager.signinRedirect.mockResolvedValue(undefined);

        await expect(getStoredAuthUser({ allowTopLevelSso: true })).resolves.toBeNull();
        expect(manager.signinSilent).not.toHaveBeenCalled();
        expect(manager.signinRedirect).toHaveBeenCalledWith({
            prompt: 'none',
            state: { returnTo: '/rbac', silentSso: true },
        });
        expect(hasAttemptedSilentSso()).toBe(true);

        // Must never loop on a second call within cooldown
        manager.signinRedirect.mockClear();
        await expect(startSilentSsoRedirect('/rbac')).resolves.toBe(false);
        expect(manager.signinRedirect).not.toHaveBeenCalled();

        // Explicit logout disables auto-login completely
        await clearLocalSession({ explicit: true });
        expect(hasExplicitlyLoggedOut()).toBe(true);
        await expect(getStoredAuthUser({ allowTopLevelSso: true })).resolves.toBeNull();
        expect(manager.signinRedirect).not.toHaveBeenCalled();
    });

    it('handles silent SSO login_required callback cleanly without throwing', async () => {
        recordInteractiveSessionStart(Date.now() - 3600_000);
        manager.signinRedirect.mockResolvedValue(undefined);
        await startSilentSsoRedirect('/catalog');

        manager.signinRedirectCallback.mockRejectedValue({
            error: 'login_required',
            message: 'End-User authentication is required',
            state: { returnTo: '/catalog', silentSso: true },
        });

        await expect(completeLoginCallback()).resolves.toEqual({
            user: null,
            returnTo: '/catalog',
            silentSsoFailed: true,
        });
        expect(manager.removeUser).toHaveBeenCalledOnce();
        expect(window.localStorage.getItem(AUTH_SESSION_STARTED_AT_KEY)).toBeNull();
        expect(hasAttemptedSilentSso()).toBe(true);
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

    it('skips iframe and top-level silent SSO in Tauri Desktop mode when no refresh_token exists', async () => {
        (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
        recordInteractiveSessionStart(Date.now());
        const expiredWithoutRefresh = {
            expired: true,
            id_token: 'expired-token',
        } as User;
        manager.getUser.mockResolvedValue(expiredWithoutRefresh);

        await expect(renewAuthSession()).resolves.toEqual({
            user: null,
            terminal: false,
            needsTopLevelSso: false,
        });
        expect(manager.signinSilent).not.toHaveBeenCalled();
        expect(manager.signinRedirect).not.toHaveBeenCalled();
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
