import { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faShieldHalved,
    faRightToBracket,
    faRightFromBracket,
    faCopy,
    faCheck,
} from '@fortawesome/free-solid-svg-icons';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import { isTauriRuntime } from '@/platform/desktop';
import { useToast } from '@/common/components/ui/Toast';

const TricolorBar = () => (
    <div className="w-full h-[3px] flex" aria-hidden="true">
        <div className="flex-1 bg-vj-yellow" />
        <div className="flex-1 bg-vj-blue" />
        <div className="flex-1 bg-vj-red" />
    </div>
);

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

    const toast = useToast();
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
        toast.info('SpacetimeAuth ID copiado al portapapeles.', {
            title: 'Copiado',
            duration: 2500,
        });
        setTimeout(() => setCopied(false), 1800);
    };

    if (isAuthLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-vj-bg p-6">
                <div className="flex flex-col items-center gap-4 text-center">
                    <span className="loading loading-spinner loading-lg text-vj-yellow" />
                    <p className="text-sm text-vj-text-soft font-medium">
                        Verificando sesión con SpacetimeAuth…
                    </p>
                </div>
            </div>
        );
    }

    if (!isAuthenticated) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-vj-bg p-6">
                <div className="w-full max-w-md rounded-vj border border-vj-border bg-vj-surface overflow-hidden shadow-2xl">
                    <TricolorBar />
                    <div className="p-8 space-y-6 text-center">
                        <div className="mx-auto w-14 h-14 rounded-vj bg-vj-yellow/15 border border-vj-yellow/40 flex items-center justify-center text-vj-yellow">
                            <FontAwesomeIcon icon={faShieldHalved} size="xl" />
                        </div>
                        <div className="space-y-2">
                            <span className="inline-block px-2.5 py-0.5 rounded-vj-sm bg-vj-surface-2 border border-vj-border text-[10px] font-black uppercase tracking-[0.18em] text-vj-cyan">
                                Venezuela Juega
                            </span>
                            <h1 className="text-2xl font-black text-vj-text tracking-tight">
                                Backoffice Administrativo
                            </h1>
                            <p className="text-sm text-vj-text-soft leading-relaxed">
                                Acceso restringido para administradores, moderadores y autores verificados mediante SpacetimeAuth.
                            </p>
                        </div>
                        {authError && (
                            <div role="alert" className="alert alert-error text-xs text-left">
                                {authError}
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={handleLogin}
                            disabled={!isAuthConfigured || busy}
                            className="w-full min-h-[44px] px-5 rounded-vj-sm bg-vj-yellow hover:brightness-105 text-vj-ink font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            <FontAwesomeIcon icon={faRightToBracket} />
                            <span>
                                {busy
                                    ? isDesktop
                                        ? 'Esperando confirmación en tu navegador…'
                                        : 'Redirigiendo a SpacetimeAuth…'
                                    : 'Iniciar sesión con SpacetimeAuth'}
                            </span>
                        </button>
                        {busy && isDesktop && (
                            <div className="space-y-2">
                                <p className="text-xs text-vj-muted">
                                    Completa el acceso en la pestaña que se abrió en tu navegador predeterminado.
                                </p>
                                <button
                                    type="button"
                                    onClick={handleCancelLogin}
                                    className="btn btn-ghost btn-xs text-vj-muted"
                                >
                                    Cancelar espera
                                </button>
                            </div>
                        )}
                        {!isAuthConfigured && (
                            <p className="text-xs text-vj-yellow">
                                Configura <code className="font-mono">VITE_SPACETIMEAUTH_CLIENT_ID</code> en{' '}
                                <code className="font-mono">.env</code>.
                            </p>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    // Stale-while-reconnecting: only block on initial boot.
    if (!hasSyncedOnce && (!isConnected || !isSynced)) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-vj-bg p-6">
                <div className="w-full max-w-md rounded-vj border border-vj-border bg-vj-surface overflow-hidden shadow-2xl">
                    <TricolorBar />
                    <div className="p-8 space-y-4 text-center">
                        <span className="loading loading-spinner loading-lg text-vj-cyan" />
                        <h2 className="text-lg font-black text-vj-text">
                            Sincronizando permisos con Maincloud…
                        </h2>
                        <p className="text-xs text-vj-muted">
                            Conectado como {authUser?.name || authUser?.email || authUser?.sub}
                        </p>
                        {authError && (
                            <div role="alert" className="alert alert-error text-xs text-left">
                                {authError}
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={logout}
                            className="btn btn-ghost btn-xs text-vj-muted"
                        >
                            Cancelar y cerrar sesión
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    if (!isAuthorized && (!hasSyncedOnce || (isConnected && isSynced))) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-vj-bg p-6">
                <div className="w-full max-w-lg rounded-vj border border-vj-border bg-vj-surface overflow-hidden shadow-2xl">
                    <TricolorBar />
                    <div className="p-8 space-y-5 text-center">
                        <div className="mx-auto w-14 h-14 rounded-vj bg-vj-red/15 border border-vj-red/45 flex items-center justify-center text-[#FF8A95]">
                            <FontAwesomeIcon icon={faShieldHalved} size="xl" />
                        </div>
                        <div className="space-y-2">
                            <h1 className="text-xl font-black text-vj-text">Acceso restringido</h1>
                            <p className="text-sm text-vj-text-soft leading-relaxed">
                                Tu cuenta autenticada no tiene permisos de backoffice asignados. Comparte tu ID de SpacetimeAuth con un administrador para habilitar tu acceso.
                            </p>
                        </div>
                        <div className="rounded-vj-sm border border-vj-border bg-vj-surface-2 p-4 text-left space-y-2 text-xs font-mono">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-vj-muted">SpacetimeAuth ID:</span>
                                <button
                                    type="button"
                                    onClick={handleCopySub}
                                    className="btn btn-ghost btn-xs gap-1 text-vj-cyan"
                                >
                                    <FontAwesomeIcon icon={copied ? faCheck : faCopy} />
                                    {copied ? 'Copiado' : 'Copiar'}
                                </button>
                            </div>
                            <div className="text-vj-cyan break-all">{authUser?.sub}</div>
                            {identity && (
                                <>
                                    <div className="text-vj-muted pt-2">Identity Hex:</div>
                                    <div className="text-vj-text-soft break-all">{identity}</div>
                                </>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={logout}
                            className="btn btn-outline border-vj-border hover:border-vj-text w-full font-bold gap-2"
                        >
                            <FontAwesomeIcon icon={faRightFromBracket} />
                            Cerrar sesión
                        </button>
                    </div>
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
                    className="fixed bottom-4 right-4 z-[120] flex items-center gap-2.5 rounded-vj border border-vj-yellow/50 bg-vj-surface/95 px-4 py-2.5 text-xs font-bold text-vj-yellow shadow-2xl backdrop-blur-xl"
                >
                    <span className="loading loading-spinner loading-xs" />
                    <span>Reconectando con Maincloud… Tus cambios locales se conservan.</span>
                </div>
            )}
        </>
    );
};
