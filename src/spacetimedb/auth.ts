import { User, UserManager, WebStorageStateStore } from 'oidc-client-ts';
import {
    SPACETIMEAUTH_AUTHORITY,
    SPACETIMEAUTH_CLIENT_ID,
    SPACETIMEAUTH_POST_LOGOUT_REDIRECT_URI,
    SPACETIMEAUTH_REDIRECT_URI,
    isSpacetimeAuthConfigured,
} from './config';

export interface AuthUserInfo {
    sub: string;
    name: string;
    email: string;
    picture: string;
    roles: string[];
}

let userManagerSingleton: UserManager | null = null;

function sanitizeReturnTo(raw: unknown): string {
    if (typeof raw !== 'string') return '/';
    const trimmed = raw.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
    if (trimmed.startsWith('/auth/callback')) return '/';
    return trimmed;
}

export function getUserManager(): UserManager | null {
    if (typeof window === 'undefined' || !isSpacetimeAuthConfigured) {
        return null;
    }
    if (!userManagerSingleton) {
        userManagerSingleton = new UserManager({
            authority: SPACETIMEAUTH_AUTHORITY,
            client_id: SPACETIMEAUTH_CLIENT_ID,
            redirect_uri: SPACETIMEAUTH_REDIRECT_URI,
            post_logout_redirect_uri: SPACETIMEAUTH_POST_LOGOUT_REDIRECT_URI,
            response_type: 'code',
            scope: 'openid profile email',
            automaticSilentRenew: true,
            userStore: new WebStorageStateStore({ store: window.localStorage }),
        });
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

export async function startLogin(returnTo?: string): Promise<void> {
    const manager = getUserManager();
    if (!manager) {
        throw new Error('SpacetimeAuth no está configurado (falta VITE_SPACETIMEAUTH_CLIENT_ID).');
    }
    await manager.signinRedirect({
        state: {
            returnTo: sanitizeReturnTo(returnTo),
        },
    });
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
