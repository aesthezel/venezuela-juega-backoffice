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

export interface RenewSessionResult {
    user: User | null;
    /** True only when the IdP definitively rejected the token/session (e.g. invalid_grant / login_required). */
    terminal: boolean;
    /**
     * True in Web mode when refresh_token is unavailable, expired, or terminally rejected,
     * so a loop-guarded top-level `prompt=none` SSO redirect to `/auth/callback` can recover
     * the session using first-party SameSite=Lax cookies without manual login clicks.
     */
    needsTopLevelSso?: boolean;
}

export interface AuthCallbackResult {
    user: User | null;
    returnTo: string;
    silentSsoFailed?: boolean;
}

export interface PendingSilentSso {
    returnTo: string;
    startedAt: number;
}

export const AUTH_SESSION_STARTED_AT_KEY = 'vj_backoffice_session_started_at';
export const AUTH_EXPLICIT_LOGOUT_KEY = 'vj_backoffice_explicit_logout';
export const AUTH_SILENT_SSO_ATTEMPTED_KEY = 'vj_backoffice_silent_sso_attempted';
export const AUTH_SILENT_SSO_PENDING_KEY = 'vj_backoffice_silent_sso_pending';
export const AUTH_SILENT_SSO_COOLDOWN_MS = 5 * 60 * 1000;
export const AUTH_RENEW_LEAD_TIME_SECONDS = 180;

const AUTH_RENEW_LOCK_NAME = 'vj_backoffice_oidc_silent_renew';

let userManagerSingleton: UserManager | null = null;
let userManagerMode: 'desktop' | 'web' | null = null;
let pendingSilentRenewPromise: Promise<RenewSessionResult> | null = null;
let pendingCallbackUrl: string | null = null;
let pendingCallbackPromise: Promise<AuthCallbackResult> | null = null;

function sanitizeReturnTo(raw: unknown): string {
    if (typeof raw !== 'string') return '/';
    const trimmed = raw.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
    if (trimmed.startsWith('/auth/callback') || trimmed.startsWith('/auth/silent-callback')) return '/';
    return trimmed;
}

export function getOidcUserStorageKey(): string {
    return `oidc.user:${SPACETIMEAUTH_AUTHORITY}:${SPACETIMEAUTH_CLIENT_ID}`;
}

export function hasExplicitlyLoggedOut(): boolean {
    if (typeof window === 'undefined') return false;
    try {
        return window.localStorage.getItem(AUTH_EXPLICIT_LOGOUT_KEY) === '1';
    } catch {
        return false;
    }
}

export function setExplicitLogoutFlag(): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(AUTH_EXPLICIT_LOGOUT_KEY, '1');
    } catch {
        /* ignore storage quota errors */
    }
}

export function clearExplicitLogoutFlag(): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.removeItem(AUTH_EXPLICIT_LOGOUT_KEY);
    } catch {
        /* ignore */
    }
}

export function recordInteractiveSessionStart(now = Date.now()): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(AUTH_SESSION_STARTED_AT_KEY, String(now));
        window.localStorage.removeItem(AUTH_EXPLICIT_LOGOUT_KEY);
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

export function hasRememberedSessionStart(): boolean {
    if (typeof window === 'undefined') return false;
    try {
        const raw = window.localStorage.getItem(AUTH_SESSION_STARTED_AT_KEY);
        if (!raw) return false;
        const startedAt = Number(raw);
        return Number.isFinite(startedAt) && startedAt > 0;
    } catch {
        return false;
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

export function hasRetainedSessionInCache(now = Date.now()): boolean {
    if (hasExplicitlyLoggedOut()) return false;
    if (!hasRememberedSessionStart()) return false;
    return isSessionWithinMaxAge(now);
}

/**
 * Decodes the `exp` claim (Unix epoch seconds) from a 3-part JWT without external dependencies.
 * Returns `null` for non-JWT / opaque strings or malformed payloads.
 */
export function getJwtExpirationSeconds(token: string | null | undefined): number | null {
    if (typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) return null;
    try {
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
        const decoded =
            typeof atob === 'function'
                ? atob(padded)
                : typeof Buffer !== 'undefined'
                  ? Buffer.from(padded, 'base64').toString('utf8')
                  : '';
        if (!decoded) return null;
        const payload = JSON.parse(decoded) as { exp?: unknown };
        return typeof payload.exp === 'number' && Number.isFinite(payload.exp) ? payload.exp : null;
    } catch {
        return null;
    }
}

export function getIdTokenRemainingSeconds(
    idToken: string | null | undefined,
    nowEpochSeconds = Math.floor(Date.now() / 1000)
): number | null {
    const exp = getJwtExpirationSeconds(idToken);
    if (exp === null) return null;
    return exp - nowEpochSeconds;
}

export function getEffectiveTokenRemainingSeconds(user: User | null): number | null {
    if (!user) return null;
    const accessRemaining =
        typeof user.expires_in === 'number' && Number.isFinite(user.expires_in)
            ? user.expires_in
            : null;
    const idTokenRemaining = getIdTokenRemainingSeconds(user.id_token);

    if (accessRemaining !== null && idTokenRemaining !== null) {
        return Math.min(accessRemaining, idTokenRemaining);
    }
    return idTokenRemaining ?? accessRemaining;
}

export function isUserFresh(user: User | null, minSecondsRemaining = 0): user is User {
    if (!user || user.expired || !user.id_token) return false;
    const effectiveRemaining = getEffectiveTokenRemainingSeconds(user);
    if (effectiveRemaining !== null) {
        return effectiveRemaining > minSecondsRemaining;
    }
    return true;
}

export function hasAttemptedSilentSso(now = Date.now()): boolean {
    if (typeof window === 'undefined') return true;
    try {
        const raw = window.sessionStorage.getItem(AUTH_SILENT_SSO_ATTEMPTED_KEY);
        if (!raw) return false;
        const attemptedAt = Number(raw);
        if (!Number.isFinite(attemptedAt) || attemptedAt <= 0) return false;
        return now - attemptedAt < AUTH_SILENT_SSO_COOLDOWN_MS;
    } catch {
        return true;
    }
}

export function markSilentSsoAttempted(now = Date.now()): void {
    if (typeof window === 'undefined') return;
    try {
        window.sessionStorage.setItem(AUTH_SILENT_SSO_ATTEMPTED_KEY, String(now));
    } catch {
        /* ignore */
    }
}

export function clearSilentSsoAttempted(): void {
    if (typeof window === 'undefined') return;
    try {
        window.sessionStorage.removeItem(AUTH_SILENT_SSO_ATTEMPTED_KEY);
    } catch {
        /* ignore */
    }
}

export function savePendingSilentSso(returnTo: string, now = Date.now()): void {
    if (typeof window === 'undefined') return;
    try {
        window.sessionStorage.setItem(
            AUTH_SILENT_SSO_PENDING_KEY,
            JSON.stringify({
                returnTo: sanitizeReturnTo(returnTo),
                startedAt: now,
            })
        );
    } catch {
        /* ignore */
    }
}

export function readPendingSilentSso(now = Date.now()): PendingSilentSso | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.sessionStorage.getItem(AUTH_SILENT_SSO_PENDING_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<PendingSilentSso>;
        const startedAt =
            typeof parsed.startedAt === 'number' && Number.isFinite(parsed.startedAt)
                ? parsed.startedAt
                : 0;
        if (startedAt <= 0 || now - startedAt > AUTH_SILENT_SSO_COOLDOWN_MS) {
            return null;
        }
        return {
            returnTo: sanitizeReturnTo(parsed.returnTo),
            startedAt,
        };
    } catch {
        return null;
    }
}

export function clearPendingSilentSso(): void {
    if (typeof window === 'undefined') return;
    try {
        window.sessionStorage.removeItem(AUTH_SILENT_SSO_PENDING_KEY);
    } catch {
        /* ignore */
    }
}

export function isTerminalAuthError(err: unknown): boolean {
    if (!err) return false;
    const record = err as { error?: unknown; message?: unknown };
    const code = typeof record.error === 'string' ? record.error.toLowerCase() : '';
    const message =
        typeof record.message === 'string' ? record.message.toLowerCase() : String(err).toLowerCase();

    const terminalCodes = [
        'invalid_grant',
        'login_required',
        'interaction_required',
        'consent_required',
        'account_selection_required',
        'unauthorized_client',
        'invalid_client',
    ];

    if (terminalCodes.includes(code)) return true;
    return terminalCodes.some((c) => message.includes(c));
}

async function withCrossTabRenewLock<T>(task: () => Promise<T>): Promise<T> {
    if (
        typeof navigator !== 'undefined' &&
        navigator.locks &&
        typeof navigator.locks.request === 'function'
    ) {
        return navigator.locks.request(AUTH_RENEW_LOCK_NAME, task);
    }
    return task();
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
        const storage = new WebStorageStateStore({ store: window.localStorage });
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
            // Keep automaticSilentRenew disabled: oidc-client-ts's internal SilentRenewService
            // calls manager.signinSilent() directly, bypassing renewAuthSession() and its
            // cross-tab Web Lock — causing single-use rotating refresh_token collisions.
            // Proactive renewal is wired via manager.events.addAccessTokenExpiring -> renewAuthSession().
            automaticSilentRenew: false,
            accessTokenExpiringNotificationTimeInSeconds: AUTH_RENEW_LEAD_TIME_SECONDS,
            silentRequestTimeoutInSeconds: 15,
            monitorSession: false,
            loadUserInfo: false,
            userStore: storage,
            stateStore: storage,
        };

        userManagerSingleton = desktop
            ? new UserManager(settings, undefined, createTauriLoopbackNavigator(redirectUri))
            : new UserManager(settings);
        userManagerMode = targetMode;
    }
    return userManagerSingleton;
}

export async function renewAuthSession(options?: {
    allowIframeFallback?: boolean;
    force?: boolean;
}): Promise<RenewSessionResult> {
    if (pendingSilentRenewPromise) {
        return pendingSilentRenewPromise;
    }

    const manager = getUserManager();
    if (!manager) return { user: null, terminal: false };
    if (hasExplicitlyLoggedOut()) return { user: null, terminal: true };

    const desktop = isTauriRuntime();
    const allowIframeFallback = !desktop && (options?.allowIframeFallback ?? false);
    const force = options?.force ?? false;

    pendingSilentRenewPromise = withCrossTabRenewLock<RenewSessionResult>(async () => {
        if (hasExplicitlyLoggedOut()) {
            return { user: null, terminal: true };
        }

        if (!isSessionWithinMaxAge()) {
            await clearLocalSession({ explicit: false });
            return { user: null, terminal: true, needsTopLevelSso: false };
        }

        let existing: User | null = null;
        try {
            existing = await manager.getUser();
        } catch {
            existing = null;
        }

        if (!force && isUserFresh(existing, AUTH_RENEW_LEAD_TIME_SECONDS)) {
            return { user: existing, terminal: false };
        }

        const hadRefreshToken =
            typeof existing?.refresh_token === 'string' &&
            existing.refresh_token.trim().length > 0;

        if (desktop && !canSilentlyRenewUser(existing, true)) {
            return { user: null, terminal: false, needsTopLevelSso: false };
        }

        if (!hadRefreshToken && !allowIframeFallback) {
            return { user: null, terminal: false, needsTopLevelSso: !desktop };
        }

        try {
            const renewed = await manager.signinSilent();
            if (isUserFresh(renewed)) {
                clearSilentSsoAttempted();
                return { user: renewed, terminal: false };
            }
            return { user: null, terminal: false, needsTopLevelSso: !desktop };
        } catch (primaryErr) {
            const primaryTerminal = isTerminalAuthError(primaryErr);

            if (primaryTerminal && hadRefreshToken && allowIframeFallback) {
                try {
                    const ssoUser = await manager.signinSilent({ forceIframeAuth: true });
                    if (isUserFresh(ssoUser)) {
                        clearSilentSsoAttempted();
                        return { user: ssoUser, terminal: false };
                    }
                } catch (iframeErr) {
                    if (!isTerminalAuthError(iframeErr)) {
                        return { user: null, terminal: false, needsTopLevelSso: true };
                    }
                }
            }

            if (primaryTerminal) {
                try {
                    await manager.removeUser();
                } catch {
                    /* ignore */
                }
                if (desktop) {
                    clearSessionStartTimestamp();
                }
                return { user: null, terminal: true, needsTopLevelSso: !desktop };
            }

            // Transient error (offline/network/5xx/timeout): keep refresh_token intact for retry.
            return { user: null, terminal: false, needsTopLevelSso: false };
        }
    }).finally(() => {
        pendingSilentRenewPromise = null;
    });

    return pendingSilentRenewPromise;
}

/**
 * Web-only loop-guarded top-level `prompt=none` OIDC redirect to `/auth/callback`.
 * Sends first-party `SameSite=Lax` SpacetimeAuth cookies so sessions within the 7-day
 * window auto-recover without clicking "Iniciar sesión". Never runs in Tauri Desktop.
 */
export async function startSilentSsoRedirect(returnTo?: string): Promise<boolean> {
    if (typeof window === 'undefined' || isTauriRuntime()) return false;
    const manager = getUserManager();
    if (!manager) return false;
    if (hasExplicitlyLoggedOut()) return false;
    if (!isSessionWithinMaxAge()) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    if (hasAttemptedSilentSso()) return false;

    const currentPath = window.location.pathname;
    if (currentPath.startsWith('/auth/callback') || currentPath.startsWith('/auth/silent-callback')) {
        return false;
    }

    const targetReturnTo = sanitizeReturnTo(
        returnTo ?? `${window.location.pathname}${window.location.search}`
    );

    markSilentSsoAttempted();
    savePendingSilentSso(targetReturnTo);

    try {
        await manager.signinRedirect({
            prompt: 'none',
            state: {
                returnTo: targetReturnTo,
                silentSso: true,
            },
        });
        return true;
    } catch {
        clearPendingSilentSso();
        return false;
    }
}

export interface GetStoredAuthUserOptions {
    allowIframeFallback?: boolean;
    allowTopLevelSso?: boolean;
}

export async function getStoredAuthUser(
    options?: GetStoredAuthUserOptions
): Promise<User | null> {
    const manager = getUserManager();
    if (!manager) return null;
    if (hasExplicitlyLoggedOut()) return null;

    const allowIframeFallback = options?.allowIframeFallback ?? false;
    const allowTopLevelSso = options?.allowTopLevelSso ?? false;

    try {
        const user = await manager.getUser();
        if (!user && !hasRetainedSessionInCache()) return null;

        if (!isSessionWithinMaxAge()) {
            await clearLocalSession({ explicit: false });
            return null;
        }

        if (user && isUserFresh(user)) {
            const remaining = getEffectiveTokenRemainingSeconds(user);
            if (remaining !== null && remaining <= AUTH_RENEW_LEAD_TIME_SECONDS) {
                void renewAuthSession({ allowIframeFallback });
            }
            return user;
        }

        const result = await renewAuthSession({ allowIframeFallback });
        if (result.user) {
            return result.user;
        }
        if (allowTopLevelSso && result.needsTopLevelSso) {
            await startSilentSsoRedirect();
        }
        return null;
    } catch {
        return null;
    }
}

export function extractAuthUserInfo(user: User | null): AuthUserInfo | null {
    if (!isUserFresh(user) || !user.profile) return null;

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

    clearExplicitLogoutFlag();
    clearSilentSsoAttempted();
    clearPendingSilentSso();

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

export async function completeLoginCallback(): Promise<AuthCallbackResult> {
    const manager = getUserManager();
    if (!manager) {
        throw new Error('SpacetimeAuth no está configurado.');
    }

    const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
    if (pendingCallbackPromise && pendingCallbackUrl === currentUrl) {
        return pendingCallbackPromise;
    }

    pendingCallbackUrl = currentUrl;
    pendingCallbackPromise = (async (): Promise<AuthCallbackResult> => {
        const pendingSilentSso = readPendingSilentSso();
        clearPendingSilentSso();
        try {
            const user = await manager.signinRedirectCallback();
            clearExplicitLogoutFlag();
            clearSilentSsoAttempted();
            if (!pendingSilentSso || !hasRememberedSessionStart()) {
                recordInteractiveSessionStart();
            }
            const state = user.state as { returnTo?: unknown } | null | undefined;
            return {
                user,
                returnTo: sanitizeReturnTo(state?.returnTo ?? pendingSilentSso?.returnTo ?? '/'),
            };
        } catch (err) {
            const errState = (
                err as { state?: { returnTo?: unknown; silentSso?: unknown } | null } | null
            )?.state;
            const isSilentSsoCallback =
                errState?.silentSso === true || Boolean(pendingSilentSso);

            if (isSilentSsoCallback && isTerminalAuthError(err)) {
                try {
                    await manager.removeUser();
                } catch {
                    /* ignore */
                }
                clearSessionStartTimestamp();
                return {
                    user: null,
                    returnTo: sanitizeReturnTo(errState?.returnTo ?? pendingSilentSso?.returnTo ?? '/'),
                    silentSsoFailed: true,
                };
            }

            // If the callback URL is reloaded or visited again after state was already consumed,
            // recover gracefully when a valid session already exists in storage.
            const existing = await getStoredAuthUser({ allowTopLevelSso: false });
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

export async function clearLocalSession(options?: { explicit?: boolean }): Promise<void> {
    const explicit = options?.explicit ?? true;
    clearSessionStartTimestamp();
    clearPendingSilentSso();
    clearSilentSsoAttempted();
    if (explicit) {
        setExplicitLogoutFlag();
    }
    const manager = getUserManager();
    if (!manager) return;
    await manager.removeUser();
}
