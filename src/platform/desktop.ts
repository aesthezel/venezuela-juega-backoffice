const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

export interface ParsedLoopbackRedirect {
    port: number;
    callbackPath: string;
}

export function isTauriRuntime(): boolean {
    return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function isAllowedExternalUrl(rawUrl: string): boolean {
    try {
        const parsed = new URL(rawUrl);
        return ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol);
    } catch {
        return false;
    }
}

export function parseLoopbackRedirectUri(redirectUri: string): ParsedLoopbackRedirect {
    let parsed: URL;
    try {
        parsed = new URL(redirectUri);
    } catch {
        throw new Error(`URI de callback desktop inválida: "${redirectUri}".`);
    }

    if (parsed.protocol !== 'http:') {
        throw new Error('La URI de callback OAuth desktop debe usar http:// sobre 127.0.0.1.');
    }

    if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
        throw new Error('La URI de callback OAuth desktop debe apuntar a 127.0.0.1.');
    }

    const port = parsed.port ? Number(parsed.port) : 80;
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error(`Puerto inválido en la URI de callback desktop: "${parsed.port}".`);
    }

    return {
        port,
        callbackPath: parsed.pathname || '/auth/callback',
    };
}

export async function openExternalUrl(url: string): Promise<void> {
    if (!isAllowedExternalUrl(url)) {
        throw new Error(`URL externa no permitida: "${url}".`);
    }

    if (isTauriRuntime()) {
        const { openUrl } = await import('@tauri-apps/plugin-opener');
        await openUrl(url);
        return;
    }

    if (typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
    }
}

export async function startDesktopOAuthLoopback(
    authUrl: string,
    redirectUri: string
): Promise<string> {
    if (!isTauriRuntime()) {
        throw new Error('El flujo OAuth loopback solo está disponible en la app de escritorio.');
    }

    const { port, callbackPath } = parseLoopbackRedirectUri(redirectUri);
    const { invoke } = await import('@tauri-apps/api/core');

    return invoke<string>('start_oauth_loopback_login', {
        authUrl,
        port,
        callbackPath,
    });
}

export async function cancelDesktopOAuthLoopback(): Promise<void> {
    if (!isTauriRuntime()) return;
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('cancel_oauth_loopback_login');
}
