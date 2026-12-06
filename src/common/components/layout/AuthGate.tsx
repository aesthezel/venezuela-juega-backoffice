import { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faShieldHalved, faRightToBracket, faRightFromBracket, faCopy, faCheck } from '@fortawesome/free-solid-svg-icons';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import { isTauriRuntime } from '@/platform/desktop';

export const AuthGate = ({ children }: { children: ComponentChildren }) => {
    const {
        isAuthenticated,
        isAuthLoading,
        isAuthConfigured,
        isConnected,
        isSynced,
        hasSyncedOnce,
        isAuthorized,
        authUser,
        identity,
        authError,
        login,
        cancelLogin,
        logout,
    } = useBackoffice();

    const [busy, setBusy] = useState(false);
    const [copied, setCopied] = useState(false);
    const isDesktop = isTauriRuntime();

    const handleLogin = async () => {
        if (busy) return;
        setBusy(true);
        try {
            await login();
        } finally {
            setBusy(false);
        }
    };

    const handleCancelLogin = async () => {
        await cancelLogin();
        setBusy(false);
    };

    const handleCopySub = () => {
        if (!authUser?.sub) return;
        navigator.clipboard?.writeText(authUser.sub);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
    };

    if (isAuthLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-base-100 p-6">
                <div className="flex flex-col items-center gap-4 text-center">
                    <span className="loading loading-spinner loading-lg text-accent-teal" />
                    <p className="text-sm text-base-content/70">Verificando sesión con SpacetimeAuth…</p>
                </div>
            </div>
        );
    }

    if (!isAuthenticated) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-base-100 p-6">
                <div className="w-full max-w-md rounded-3xl border border-surface-700 bg-base-200 p-8 shadow-2xl space-y-6 text-center">
                    <div className="mx-auto w-14 h-14 rounded-2xl bg-accent-teal-dark/25 border border-accent-teal-dark/50 flex items-center justify-center text-accent-teal">
                        <FontAwesomeIcon icon={faShieldHalved} size="xl" />
                    </div>
                    <div className="space-y-2">
                        <h1 className="text-2xl font-black text-white">Venezuela Juega Backoffice</h1>
                        <p className="text-sm text-base-content/70 leading-relaxed">
                            Acceso restringido para administradores, moderadores y autores verificados mediante SpacetimeAuth.
                        </p>
                    </div>
                    {authError && (
                        <div className="alert alert-error text-xs text-left rounded-xl">{authError}</div>
                    )}
                    <button
                        type="button"
                        onClick={handleLogin}
                        disabled={!isAuthConfigured || busy}
                        className="btn btn-primary w-full rounded-2xl font-bold gap-2"
                    >
                        <FontAwesomeIcon icon={faRightToBracket} />
                        {busy
                            ? isDesktop
                                ? 'Esperando confirmación en tu navegador…'
                                : 'Redirigiendo a SpacetimeAuth…'
                            : 'Iniciar sesión con SpacetimeAuth'}
                    </button>
                    {busy && isDesktop && (
                        <div className="space-y-2">
                            <p className="text-xs text-base-content/70">
                                Completa el acceso en la pestaña que se abrió en tu navegador predeterminado.
                            </p>
                            <button
                                type="button"
                                onClick={handleCancelLogin}
                                className="btn btn-ghost btn-xs text-base-content/60"
                            >
                                Cancelar espera
                            </button>
                        </div>
                    )}
                    {!isAuthConfigured && (
                        <p className="text-xs text-warning">
                            Configura <code className="font-mono">VITE_SPACETIMEAUTH_CLIENT_ID</code> en <code className="font-mono">.env</code>.
                        </p>
                    )}
                </div>
            </div>
        );
    }

    // Only show the blocking sync screen on initial boot. Once the session has synced
    // at least once, keep children mounted during transient WebSocket reconnects so
    // in-progress forms and editors never lose state (stale-while-reconnecting).
    if (!hasSyncedOnce && (!isConnected || !isSynced)) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-base-100 p-6">
                <div className="w-full max-w-md rounded-3xl border border-surface-700 bg-base-200 p-8 shadow-2xl space-y-4 text-center">
                    <span className="loading loading-spinner loading-lg text-accent-teal" />
                    <h2 className="text-lg font-black text-white">Sincronizando permisos con Maincloud…</h2>
                    <p className="text-xs text-base-content/70">
                        Conectado como {authUser?.name || authUser?.email || authUser?.sub}
                    </p>
                    {authError && (
                        <div className="alert alert-error text-xs text-left rounded-xl">{authError}</div>
                    )}
                    <button type="button" onClick={logout} className="btn btn-ghost btn-xs text-base-content/60">
                        Cancelar y cerrar sesión
                    </button>
                </div>
            </div>
        );
    }

    if (!isAuthorized && (!hasSyncedOnce || (isConnected && isSynced))) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-base-100 p-6">
                <div className="w-full max-w-lg rounded-3xl border border-surface-700 bg-base-200 p-8 shadow-2xl space-y-5 text-center">
                    <div className="mx-auto w-14 h-14 rounded-2xl bg-error/15 border border-error/40 flex items-center justify-center text-error">
                        <FontAwesomeIcon icon={faShieldHalved} size="xl" />
                    </div>
                    <div className="space-y-2">
                        <h1 className="text-xl font-black text-white">Acceso restringido</h1>
                        <p className="text-sm text-base-content/70 leading-relaxed">
                            Tu cuenta autenticada no tiene permisos de backoffice asignados. Comparte tu ID de SpacetimeAuth con un administrador para habilitar tu acceso.
                        </p>
                    </div>
                    <div className="rounded-2xl border border-surface-700 bg-base-300/50 p-4 text-left space-y-2 text-xs font-mono">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-base-content/60">SpacetimeAuth ID:</span>
                            <button type="button" onClick={handleCopySub} className="btn btn-ghost btn-xs gap-1">
                                <FontAwesomeIcon icon={copied ? faCheck : faCopy} />
                                {copied ? 'Copiado' : 'Copiar'}
                            </button>
                        </div>
                        <div className="text-accent-teal break-all">{authUser?.sub}</div>
                        {identity && (
                            <>
                                <div className="text-base-content/60 pt-2">Identity Hex:</div>
                                <div className="text-base-content/80 break-all">{identity}</div>
                            </>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={logout}
                        className="btn btn-outline border-surface-700 rounded-2xl w-full font-bold gap-2"
                    >
                        <FontAwesomeIcon icon={faRightFromBracket} />
                        Cerrar sesión
                    </button>
                </div>
            </div>
        );
    }

    const isReconnecting = hasSyncedOnce && (!isConnected || !isSynced);

    return (
        <>
            {children}
            {isReconnecting && (
                <div
                    role="status"
                    data-testid="backoffice-reconnecting-toast"
                    className="fixed bottom-4 right-4 z-[120] flex items-center gap-2.5 rounded-2xl border border-warning/40 bg-base-200/95 px-4 py-2.5 text-xs font-semibold text-warning shadow-2xl backdrop-blur-md"
                >
                    <span className="loading loading-spinner loading-xs" />
                    <span>Reconectando con Maincloud… Tus cambios locales se conservan.</span>
                </div>
            )}
        </>
    );
};
