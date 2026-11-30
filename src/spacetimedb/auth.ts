import {
    INavigator,
    IWindow,
    NavigateParams,
    NavigateResponse,
    User,
    UserManager,
    WebStorageStateStore,
} from 'oidc-client-ts';
import {
    AUTH_SESSION_MAX_AGE_MS,
    SPACETIMEAUTH_AUTHORITY,
    SPACETIMEAUTH_CLIENT_ID,
    SPACETIMEAUTH_POST_LOGOUT_REDIRECT_URI,
    SPACETIMEAUTH_SILENT_REDIRECT_URI,
    getSpacetimeAuthRedirectUri,
    isSpacetimeAuthConfigured,
} from './config';
import {
    cancelDesktopOAuthLoopback,
    isTauriRuntime,
    startDesktopOAuthLoopback,
} from '@/platform/desktop';

export interface AuthUserInfo {
    sub: string;
    name: string;
    email: string;
    picture: string;
    roles: string[];
}

export const AUTH_SESSION_STARTED_AT_KEY = 'vj_backoffice_session_started_at';

let userManagerSingleton: UserManager | null = null;
let userManagerMode: 'desktop' | 'web' | null = null;
let pendingSilentRenewPromise: Promise<User | null> | null = null;

function sanitizeReturnTo(raw: unknown): string {
    if (typeof raw !== 'string') return '/';
    const trimmed = raw.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
    if (trimmed.startsWith('/auth/callback') || trimmed.startsWith('/auth/silent-callback')) return '/';
    return trimmed;
}

export function recordInteractiveSessionStart(now = Date.now()): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(AUTH_SESSION_STARTED_AT_KEY, String(now));
    } catch {
        /* ignore storage quota errors */
    }
}

export function clearSessionStartTimestamp(): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.removeItem(AUTH_SESSION_STARTED_AT_KEY);
    } catch {
        /* ignore */
    }
}

export function isSessionWithinMaxAge(now = Date.now()): boolean {
    if (typeof window === 'undefined') return true;
    try {
        const raw = window.localStorage.getItem(AUTH_SESSION_STARTED_AT_KEY);
        if (!raw) {
            // Backfill existing persisted sessions on upgrade without forcing an immediate logout
            window.localStorage.setItem(AUTH_SESSION_STARTED_AT_KEY, String(now));
            return true;
        }
        const startedAt = Number(raw);
        if (!Number.isFinite(startedAt) || startedAt <= 0) {
            window.localStorage.setItem(AUTH_SESSION_STARTED_AT_KEY, String(now));
            return true;
        }
        return now - startedAt <= AUTH_SESSION_MAX_AGE_MS;
    } catch {
        return true;
    }
}

export function canSilentlyRenewUser(user: User | null, desktop: boolean): boolean {
    if (!user) return false;
    // Tauri WebViews do not share session cookies with the external system browser used
    // during loopback login, so desktop silent renew must only use refresh_token grant.
    if (desktop) {
        return typeof user.refresh_token === 'string' && user.refresh_token.trim().length > 0;
    }
    return true;
}

function createTauriLoopbackNavigator(redirectUri: string): INavigator {
    return {
        prepare: async (): Promise<IWindow> => ({
            navigate: async (params: NavigateParams): Promise<NavigateResponse> => {
                const callbackUrl = await startDesktopOAuthLoopback(params.url, redirectUri);
                return { url: callbackUrl };
            },
            close: () => {
                void cancelDesktopOAuthLoopback();
            },
        }),
        callback: async () => {},
    };
}

export function getUserManager(): UserManager | null {
    if (typeof window === 'undefined' || !isSpacetimeAuthConfigured) {
        return null;
    }

    const desktop = isTauriRuntime();
    const targetMode = desktop ? 'desktop' : 'web';

    if (!userManagerSingleton || userManagerMode !== targetMode) {
        const redirectUri = getSpacetimeAuthRedirectUri(desktop);
        const settings = {
            authority: SPACETIMEAUTH_AUTHORITY,
            client_id: SPACETIMEAUTH_CLIENT_ID,
            redirect_uri: redirectUri,
            ...(desktop ? {} : { silent_redirect_uri: SPACETIMEAUTH_SILENT_REDIRECT_URI }),
            post_logout_redirect_uri: desktop
                ? redirectUri
                : SPACETIMEAUTH_POST_LOGOUT_REDIRECT_URI,
            response_type: 'code',
            scope: 'openid profile email offline_access',
            // Uses refresh_token grant (no iframe needed) in both Web and Tauri when offline_access
            // is granted, falling back to /auth/silent-callback iframe only on Web.
            automaticSilentRenew: true,
            userStore: new WebStorageStateStore({ store: window.localStorage }),
        };

        userManagerSingleton = desktop
            ? new UserManager(settings, undefined, createTauriLoopbackNavigator(redirectUri))
            : new UserManager(settings);
        userManagerMode = targetMode;
    }
    return userManagerSingleton;
}

export async function renewAuthSession(): Promise<User | null> {
    if (pendingSilentRenewPromise) {
        return pendingSilentRenewPromise;
    }

    const manager = getUserManager();
    if (!manager) return null;

    pendingSilentRenewPromise = (async () => {
        try {
            if (!isSessionWithinMaxAge()) {
                await clearLocalSession();
                return null;
            }

            const existing = await manager.getUser();
            if (!canSilentlyRenewUser(existing, isTauriRuntime())) {
                return null;
            }

            const renewed = await manager.signinSilent();
            return renewed && !renewed.expired && renewed.id_token ? renewed : null;
        } catch {
            return null;
        } finally {
            pendingSilentRenewPromise = null;
        }
    })();

    return pendingSilentRenewPromise;
}

export async function getStoredAuthUser(): Promise<User | null> {
    const manager = getUserManager();
    if (!manager) return null;
    try {
        const user = await manager.getUser();
        if (!user) return null;

        if (!isSessionWithinMaxAge()) {
            await clearLocalSession();
            return null;
        }

        if (user.expired || !user.id_token) {
            return await renewAuthSession();
        }
        return user;
    } catch {
        return null;
    }
}

export function extractAuthUserInfo(user: User | null): AuthUserInfo | null {
    if (!user || user.expired || !user.profile) return null;

    const profile = user.profile as Record<string, unknown>;
    const sub = typeof profile.sub === 'string' ? profile.sub.trim() : '';
    if (!sub) return null;

    const nameCandidates = [profile.name, profile.preferred_username, profile.nickname];
    const name =
        nameCandidates.find((v): v is string => typeof v === 'string' && v.trim().length > 0)?.trim() ?? '';
    const email = typeof profile.email === 'string' ? profile.email.trim() : '';
    const picture = typeof profile.picture === 'string' ? profile.picture.trim() : '';

    let roles: string[] = [];
    if (Array.isArray(profile.roles)) {
        roles = profile.roles
            .filter((r): r is string => typeof r === 'string')
            .map((r) => r.trim())
            .filter(Boolean);
    } else if (typeof profile.role === 'string' && profile.role.trim()) {
        roles = [profile.role.trim()];
    }

    return { sub, name, email, picture, roles };
}

export async function startLogin(returnTo?: string): Promise<User | null> {
    const manager = getUserManager();
    if (!manager) {
        throw new Error('SpacetimeAuth no está configurado (falta VITE_SPACETIMEAUTH_CLIENT_ID).');
    }

    const state = {
        returnTo: sanitizeReturnTo(returnTo),
    };

    if (isTauriRuntime()) {
        const user = await manager.signinPopup({ state });
        if (user) {
            recordInteractiveSessionStart();
        }
        return user;
    }

    await manager.signinRedirect({ state });
    return null;
}

export async function cancelPendingLogin(): Promise<void> {
    await cancelDesktopOAuthLoopback();
}

let pendingCallbackUrl: string | null = null;
let pendingCallbackPromise: Promise<{ user: User; returnTo: string }> | null = null;

export async function completeLoginCallback(): Promise<{ user: User; returnTo: string }> {
    const manager = getUserManager();
    if (!manager) {
        throw new Error('SpacetimeAuth no está configurado.');
    }

    const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
    if (pendingCallbackPromise && pendingCallbackUrl === currentUrl) {
        return pendingCallbackPromise;
    }

    pendingCallbackUrl = currentUrl;
    pendingCallbackPromise = (async () => {
        try {
            const user = await manager.signinRedirectCallback();
            recordInteractiveSessionStart();
            const state = user.state as { returnTo?: unknown } | null | undefined;
            return {
                user,
                returnTo: sanitizeReturnTo(state?.returnTo ?? '/'),
            };
        } catch (err) {
            // If the callback URL is reloaded or visited again after state was already consumed,
            // recover gracefully when a valid session already exists in storage.
            const existing = await getStoredAuthUser();
            if (existing) {
                return { user: existing, returnTo: '/' };
            }
            throw err;
        } finally {
            pendingCallbackPromise = null;
            pendingCallbackUrl = null;
        }
    })();

    return pendingCallbackPromise;
}

export async function clearLocalSession(): Promise<void> {
    clearSessionStartTimestamp();
    const manager = getUserManager();
    if (!manager) return;
    await manager.removeUser();
}
