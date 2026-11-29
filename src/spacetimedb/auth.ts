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
    SPACETIMEAUTH_AUTHORITY,
    SPACETIMEAUTH_CLIENT_ID,
    SPACETIMEAUTH_POST_LOGOUT_REDIRECT_URI,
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

let userManagerSingleton: UserManager | null = null;
let userManagerMode: 'desktop' | 'web' | null = null;

function sanitizeReturnTo(raw: unknown): string {
    if (typeof raw !== 'string') return '/';
    const trimmed = raw.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
    if (trimmed.startsWith('/auth/callback')) return '/';
    return trimmed;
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
            post_logout_redirect_uri: desktop
                ? redirectUri
                : SPACETIMEAUTH_POST_LOGOUT_REDIRECT_URI,
            response_type: 'code',
            scope: 'openid profile email',
            // Hidden-iframe silent renew relies on third-party cookies and fails in Tauri WebViews.
            automaticSilentRenew: !desktop,
            userStore: new WebStorageStateStore({ store: window.localStorage }),
        };

        userManagerSingleton = desktop
            ? new UserManager(settings, undefined, createTauriLoopbackNavigator(redirectUri))
            : new UserManager(settings);
        userManagerMode = targetMode;
    }
    return userManagerSingleton;
}

export async function getStoredAuthUser(): Promise<User | null> {
    const manager = getUserManager();
    if (!manager) return null;
    try {
        const user = await manager.getUser();
        if (!user || user.expired || !user.id_token) {
            return null;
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
        return manager.signinPopup({ state });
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
    const manager = getUserManager();
    if (!manager) return;
    await manager.removeUser();
}
