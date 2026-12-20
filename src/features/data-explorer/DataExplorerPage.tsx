import { useState } from 'preact/hooks';
import { RoutableProps } from 'preact-router';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';
import { PERMISSIONS } from '@/spacetimedb/permissions';
import { PermissionGate } from '@/common/components/layout/PermissionGate';
import { useFeedbackToast } from '@/common/components/ui/Toast';

const DataExplorerPage = (_props: RoutableProps) => {
    const { data, adjustUserProfile, updateGameStats } = useBackoffice();

    const [gameSlug, setGameSlug] = useState('');
    const [hearts, setHearts] = useState('0');
    const [visits, setVisits] = useState('0');

    const [profileHex, setProfileHex] = useState('');
    const [xp, setXp] = useState('0');
    const [level, setLevel] = useState('1');

    const { feedback, error, setFeedback, setError } = useFeedbackToast({
        successTitle: 'Datos actualizados',
        errorTitle: 'Error en Datos',
    });

    const handleSaveStats = async (e: Event) => {
        e.preventDefault();
        setError(null);
        setFeedback(null);
        try {
            await updateGameStats(gameSlug, BigInt(hearts || '0'), BigInt(visits || '0'));
            setFeedback(`Estadísticas de "${gameSlug}" actualizadas.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    const handleSaveProfile = async (e: Event) => {
        e.preventDefault();
        setError(null);
        setFeedback(null);
        try {
            await adjustUserProfile(profileHex, BigInt(xp || '0'), Number(level || '1'));
            setFeedback(`Perfil actualizado.`);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    };

    return (
        <PermissionGate
            permission={PERMISSIONS.SYSTEM_MANAGE_DATA}
            fallback={
                <div className="rounded-2xl border border-surface-700 bg-base-200 p-8 text-center text-sm text-base-content/70">
                    Requiere permiso <code className="font-mono text-accent-teal">system_manage_data</code>.
                </div>
            }
        >
            <div className="space-y-6">
                <header>
                    <h1 className="text-2xl font-black text-white">Datos SpacetimeDB</h1>
                    <p className="text-sm text-base-content/70 mt-1">
                        Inspecciona y ajusta estadísticas de juegos, niveles/XP y luciérnagas activas.
                    </p>
                </header>

                {feedback && <div className="alert alert-success text-xs rounded-xl">{feedback}</div>}
                {error && <div className="alert alert-error text-xs rounded-xl">{error}</div>}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <form onSubmit={handleSaveStats} className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-3">
                        <h2 className="text-sm font-black uppercase tracking-wider text-white">
                            Ajustar `game_stats`
                        </h2>
                        <input
                            type="text"
                            required
                            value={gameSlug}
                            onInput={(e) => setGameSlug((e.target as HTMLInputElement).value)}
                            placeholder="slug-del-juego"
                            className="input input-bordered input-sm w-full bg-base-300/60 font-mono"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="number"
                                min="0"
                                value={hearts}
                                onInput={(e) => setHearts((e.target as HTMLInputElement).value)}
                                placeholder="Likes"
                                className="input input-bordered input-sm bg-base-300/60"
                            />
                            <input
                                type="number"
                                min="0"
                                value={visits}
                                onInput={(e) => setVisits((e.target as HTMLInputElement).value)}
                                placeholder="Visitas"
                                className="input input-bordered input-sm bg-base-300/60"
                            />
                        </div>
                        <button type="submit" className="btn btn-primary btn-sm rounded-xl font-bold">
                            Actualizar estadísticas
                        </button>
                    </form>

                    <form onSubmit={handleSaveProfile} className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-3">
                        <h2 className="text-sm font-black uppercase tracking-wider text-white">
                            Ajustar `profile` (XP / Nivel)
                        </h2>
                        <input
                            type="text"
                            required
                            value={profileHex}
                            onInput={(e) => setProfileHex((e.target as HTMLInputElement).value)}
                            placeholder="Identity hex del usuario"
                            className="input input-bordered input-sm w-full bg-base-300/60 font-mono"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="number"
                                min="0"
                                value={xp}
                                onInput={(e) => setXp((e.target as HTMLInputElement).value)}
                                placeholder="XP"
                                className="input input-bordered input-sm bg-base-300/60"
                            />
                            <input
                                type="number"
                                min="1"
                                value={level}
                                onInput={(e) => setLevel((e.target as HTMLInputElement).value)}
                                placeholder="Nivel"
                                className="input input-bordered input-sm bg-base-300/60"
                            />
                        </div>
                        <button type="submit" className="btn btn-primary btn-sm rounded-xl font-bold">
                            Actualizar perfil
                        </button>
                    </form>
                </div>

                <section className="rounded-2xl border border-surface-700 bg-base-200 p-5 space-y-3">
                    <h2 className="text-sm font-black uppercase tracking-wider text-white">
                        Top `game_stats` ({data.gameStats.length})
                    </h2>
                    <div className="overflow-x-auto max-h-80">
                        <table className="table table-xs">
                            <thead>
                                <tr>
                                    <th>Slug</th>
                                    <th>Visitas</th>
                                    <th>Likes</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.gameStats.slice(0, 40).map((g) => (
                                    <tr key={g.gameSlug}>
                                        <td className="font-mono text-accent-teal">{g.gameSlug}</td>
                                        <td>{g.totalVisits}</td>
                                        <td>{g.totalHearts}</td>
                                        <td className="text-right">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setGameSlug(g.gameSlug);
                                                    setHearts(String(g.totalHearts));
                                                    setVisits(String(g.totalVisits));
                                                }}
                                                className="btn btn-ghost btn-xs"
                                            >
                                                Cargar
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </PermissionGate>
    );
};

export default DataExplorerPage;
