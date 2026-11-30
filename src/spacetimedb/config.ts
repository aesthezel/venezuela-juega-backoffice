const rawUri = import.meta.env.VITE_SPACETIMEDB_URI || 'wss://maincloud.spacetimedb.com';

export const SPACETIMEDB_URI = (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    rawUri.startsWith('ws://') &&
    !rawUri.includes('localhost')
) ? rawUri.replace('ws://', 'wss://') : rawUri;

export const MODULE_NAME = (import.meta.env.VITE_SPACETIMEDB_MODULE_NAME || 'venezuela-juega').trim();

export const SPACETIMEAUTH_AUTHORITY = (
    import.meta.env.VITE_SPACETIMEAUTH_AUTHORITY || 'https://auth.spacetimedb.com/oidc'
).trim();

export const SPACETIMEAUTH_CLIENT_ID = (
    import.meta.env.VITE_SPACETIMEAUTH_CLIENT_ID || ''
).trim();

export const SPACETIMEAUTH_REDIRECT_URI = (
    import.meta.env.VITE_SPACETIMEAUTH_REDIRECT_URI ||
    (typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '')
).trim();

export const SPACETIMEAUTH_SILENT_REDIRECT_URI = (
    import.meta.env.VITE_SPACETIMEAUTH_SILENT_REDIRECT_URI ||
    (typeof window !== 'undefined' ? `${window.location.origin}/auth/silent-callback` : '')
).trim();

export const SPACETIMEAUTH_DESKTOP_REDIRECT_URI = (
    import.meta.env.VITE_SPACETIMEAUTH_DESKTOP_REDIRECT_URI ||
    'http://127.0.0.1:45174/auth/callback'
).trim();

export function getSpacetimeAuthRedirectUri(isDesktop: boolean): string {
    return isDesktop ? SPACETIMEAUTH_DESKTOP_REDIRECT_URI : SPACETIMEAUTH_REDIRECT_URI;
}

export const SPACETIMEAUTH_POST_LOGOUT_REDIRECT_URI = (
    import.meta.env.VITE_SPACETIMEAUTH_POST_LOGOUT_REDIRECT_URI ||
    (typeof window !== 'undefined' ? `${window.location.origin}/` : '')
).trim();

export const AUTH_SESSION_MAX_AGE_DAYS = 7;
export const AUTH_SESSION_MAX_AGE_MS = AUTH_SESSION_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;

export const MAIN_SITE_URL = (import.meta.env.VITE_MAIN_SITE_URL || 'http://localhost:5173').trim();

export const isSpacetimeAuthConfigured = Boolean(SPACETIMEAUTH_CLIENT_ID);
