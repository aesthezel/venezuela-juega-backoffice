import { useEffect, useRef, useState } from 'preact/hooks';
import { RoutableProps } from 'preact-router';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';

interface AuthCallbackPageProps extends RoutableProps {
    onNavigate?: (target: string) => void;
}

const AuthCallbackPage = ({ onNavigate }: AuthCallbackPageProps) => {
    const { completeAuthCallback } = useBackoffice();
    const [error, setError] = useState<string | null>(null);
    const ranRef = useRef(false);

    const navigate = (target: string) => {
        const nextUrl = target || '/';
        if (onNavigate) {
            onNavigate(nextUrl);
        } else if (typeof window !== 'undefined') {
            window.location.replace(nextUrl);
        }
    };

    useEffect(() => {
        if (ranRef.current) return;
        ranRef.current = true;

        completeAuthCallback()
            .then((returnTo) => navigate(returnTo || '/'))
            .catch((err) =>
                setError(err instanceof Error ? err.message : 'No se pudo completar el inicio de sesión.')
            );
    }, [completeAuthCallback]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-base-100 p-6">
            <div className="w-full max-w-md rounded-3xl border border-surface-700 bg-base-200 p-8 text-center space-y-4 shadow-2xl">
                {error ? (
                    <>
                        <h1 className="text-xl font-black text-white">Error de autenticación</h1>
                        <p className="text-sm text-base-content/70">{error}</p>
                        <button
                            type="button"
                            onClick={() => navigate('/')}
                            className="btn btn-primary rounded-2xl w-full font-bold"
                        >
                            Volver
                        </button>
                    </>
                ) : (
                    <>
                        <span className="loading loading-spinner loading-lg text-accent-teal" />
                        <h1 className="text-lg font-black text-white">Iniciando sesión en Backoffice…</h1>
                        <p className="text-xs text-base-content/70">Validando token de SpacetimeAuth.</p>
                    </>
                )}
            </div>
        </div>
    );
};

export default AuthCallbackPage;
