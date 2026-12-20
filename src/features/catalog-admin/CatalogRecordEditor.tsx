import { CatalogGameRecord, SheetKind } from '@/spacetimedb/catalogTypes';

interface CatalogRecordEditorProps {
    record: CatalogGameRecord;
    baseRecord?: CatalogGameRecord;
    sheetKind: SheetKind;
    onChange: (next: CatalogGameRecord) => void;
    readOnly?: boolean;
}

const DIFF_LABELS: Array<{ key: keyof CatalogGameRecord; label: string }> = [
    { key: 'title', label: 'Título' },
    { key: 'status', label: 'Estado' },
    { key: 'platforms', label: 'Plataformas' },
    { key: 'genres', label: 'Géneros' },
    { key: 'developers', label: 'Desarrolladores' },
    { key: 'publishers', label: 'Distribuidor' },
    { key: 'releaseDate', label: 'Lanzamiento' },
    { key: 'lastUpdateDate', label: 'Última actualización' },
    { key: 'engine', label: 'Motor' },
    { key: 'languages', label: 'Idiomas' },
    { key: 'steamAppId', label: 'steam_appid' },
    { key: 'googleAppId', label: 'google_appid' },
    { key: 'heroUrl', label: 'Hero' },
    { key: 'coverUrl', label: 'Portada' },
    { key: 'miniImageUrl', label: 'Mini Image' },
    { key: 'trailerUrl', label: 'Trailer' },
    { key: 'description', label: 'Descripción' },
    { key: 'pitch', label: 'Pitch' },
];

export const CatalogRecordEditor = ({
    record,
    baseRecord,
    sheetKind,
    onChange,
    readOnly = false,
}: CatalogRecordEditorProps) => {
    const update = <K extends keyof CatalogGameRecord>(key: K, value: CatalogGameRecord[K]) => {
        onChange({ ...record, [key]: value });
    };

    const updateStore = (storeKey: keyof CatalogGameRecord['storeUrls'], value: string) => {
        onChange({
            ...record,
            storeUrls: {
                ...record.storeUrls,
                [storeKey]: value,
            },
        });
    };

    const changedRows = baseRecord
        ? DIFF_LABELS.filter(
              ({ key }) =>
                  String(baseRecord[key] ?? '').trim() !== String(record[key] ?? '').trim()
          )
        : [];

    return (
        <div className="space-y-4">
            {/* Comparador visual Pre-edición (Sheets) vs Post-edición (SpacetimeDB) */}
            {baseRecord && changedRows.length > 0 && (
                <div className="rounded-vj border border-vj-yellow/45 bg-vj-yellow/10 p-3.5 space-y-2">
                    <div className="text-[11px] font-black uppercase tracking-wider text-vj-yellow">
                        Diff Pre-edición (Google Sheet) → Post-edición (SpacetimeDB) · {changedRows.length} campo(s)
                    </div>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {changedRows.map(({ key, label }) => (
                            <div key={String(key)} className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] bg-vj-bg-deep/60 p-2 rounded-vj-sm border border-vj-border/50">
                                <span className="font-bold text-vj-text">{label}</span>
                                <span className="text-[#FF8A95] line-through truncate" title={String(baseRecord[key] ?? '')}>
                                    {String(baseRecord[key] ?? '') || '(vacío)'}
                                </span>
                                <span className="text-vj-lime truncate" title={String(record[key] ?? '')}>
                                    {String(record[key] ?? '') || '(vacío)'}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Previsualización rápida de artes */}
            {(record.heroUrl || record.coverUrl || record.miniImageUrl) && (
                <div className="grid grid-cols-3 gap-2.5">
                    {[
                        { label: 'Hero', url: record.heroUrl },
                        { label: 'Portada', url: record.coverUrl },
                        { label: 'Mini Image', url: record.miniImageUrl },
                    ].map((img) => (
                        <div key={img.label} className="rounded-vj border border-vj-border/70 bg-vj-surface-2/60 p-2.5">
                            <div className="text-[10px] uppercase tracking-wider font-black text-vj-muted mb-1.5">{img.label}</div>
                            {img.url ? (
                                <img
                                    src={img.url}
                                    alt={img.label}
                                    className="w-full h-20 object-cover rounded-vj-sm bg-vj-bg-deep border border-vj-border/50"
                                    loading="lazy"
                                />
                            ) : (
                                <div className="w-full h-20 rounded-vj-sm bg-vj-bg-deep/60 border border-dashed border-vj-border/50 flex items-center justify-center text-[10px] text-vj-muted">
                                    Sin imagen
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {/* Datos principales */}
            <div className="rounded-vj border border-vj-border/70 bg-vj-surface/70 p-4 space-y-3.5">
                <div className="text-[11px] font-black uppercase tracking-wider text-vj-yellow border-l-2 border-vj-yellow pl-2.5">
                    Información principal del juego
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <label className="form-control">
                    <span className="label-text text-[11px] font-bold">
                        Título del videojuego <span className="text-vj-yellow">*</span>
                    </span>
                    <input
                        type="text"
                        disabled={readOnly}
                        value={record.title}
                        onInput={(e) => update('title', (e.target as HTMLInputElement).value)}
                        aria-invalid={record.title.trim().length < 2 ? 'true' : undefined}
                        placeholder="Ej. El Salto del Ángel"
                        className={`input input-bordered input-sm ${
                            record.title.trim().length < 2 ? 'border-vj-red' : ''
                        }`}
                    />
                    {record.title.trim().length < 2 && (
                        <span className="text-[11px] font-bold text-[#FF8A95]">
                            El título es obligatorio (mín. 2 caracteres).
                        </span>
                    )}
                </label>

                <label className="form-control">
                    <span className="label-text text-[11px] font-bold">Estado actual</span>
                    <select
                        disabled={readOnly}
                        value={record.status}
                        onChange={(e) => update('status', (e.target as HTMLSelectElement).value)}
                        className="select select-bordered select-sm bg-base-300/60"
                    >
                        <option value="En desarrollo">En desarrollo</option>
                        <option value="Publicado">Publicado</option>
                        <option value="Acceso anticipado">Acceso anticipado</option>
                        <option value="Demo">Demo</option>
                        <option value="Prototipo">Prototipo</option>
                        <option value="Pausado">Pausado</option>
                        <option value="Cancelado">Cancelado</option>
                    </select>
                </label>

                <label className="form-control">
                    <span className="label-text text-[11px] font-bold">Plataforma(s)</span>
                    <input
                        type="text"
                        disabled={readOnly}
                        value={record.platforms}
                        onInput={(e) => update('platforms', (e.target as HTMLInputElement).value)}
                        placeholder="Windows, Linux, Android, Web"
                        className="input input-bordered input-sm bg-base-300/60"
                    />
                </label>

                <label className="form-control">
                    <span className="label-text text-[11px] font-bold">Género(s)</span>
                    <input
                        type="text"
                        disabled={readOnly}
                        value={record.genres}
                        onInput={(e) => update('genres', (e.target as HTMLInputElement).value)}
                        placeholder="Action, Adventure, Platform"
                        className="input input-bordered input-sm bg-base-300/60"
                    />
                </label>

                <label className="form-control">
                    <span className="label-text text-[11px] font-bold">Desarrollador(es)</span>
                    <input
                        type="text"
                        disabled={readOnly}
                        value={record.developers}
                        onInput={(e) => update('developers', (e.target as HTMLInputElement).value)}
                        className="input input-bordered input-sm bg-base-300/60"
                    />
                </label>

                <label className="form-control">
                    <span className="label-text text-[11px] font-bold">Distribuidor</span>
                    <input
                        type="text"
                        disabled={readOnly}
                        value={record.publishers}
                        onInput={(e) => update('publishers', (e.target as HTMLInputElement).value)}
                        className="input input-bordered input-sm bg-base-300/60"
                    />
                </label>

                <label className="form-control">
                    <span className="label-text text-[11px] font-bold">Fecha de lanzamiento (MM/DD/YYYY)</span>
                    <input
                        type="text"
                        disabled={readOnly}
                        value={record.releaseDate}
                        onInput={(e) => update('releaseDate', (e.target as HTMLInputElement).value)}
                        placeholder="10/18/2026"
                        className="input input-bordered input-sm bg-base-300/60 font-mono"
                    />
                </label>

                <label className="form-control">
                    <span className="label-text text-[11px] font-bold">Última actualización (MM/DD/YYYY)</span>
                    <input
                        type="text"
                        disabled={readOnly}
                        value={record.lastUpdateDate}
                        onInput={(e) => update('lastUpdateDate', (e.target as HTMLInputElement).value)}
                        placeholder="11/28/2026"
                        className="input input-bordered input-sm bg-base-300/60 font-mono"
                    />
                </label>

                <label className="form-control">
                    <span className="label-text text-[11px] font-bold">Motor</span>
                    <input
                        type="text"
                        disabled={readOnly}
                        value={record.engine}
                        onInput={(e) => update('engine', (e.target as HTMLInputElement).value)}
                        placeholder="Godot, Unity, Unreal"
                        className="input input-bordered input-sm bg-base-300/60"
                    />
                </label>

                <label className="form-control">
                    <span className="label-text text-[11px] font-bold">Idioma(s)</span>
                    <input
                        type="text"
                        disabled={readOnly}
                        value={record.languages}
                        onInput={(e) => update('languages', (e.target as HTMLInputElement).value)}
                        placeholder="Español, Inglés"
                        className="input input-bordered input-sm bg-base-300/60"
                    />
                </label>

                <label className="form-control">
                    <span className="label-text text-[11px] font-bold">Origen inicial</span>
                    <input
                        type="text"
                        disabled={readOnly}
                        value={record.origin}
                        onInput={(e) => update('origin', (e.target as HTMLInputElement).value)}
                        className="input input-bordered input-sm bg-base-300/60"
                    />
                </label>

                <label className="form-control">
                    <span className="label-text text-[11px] font-bold">Financiamiento</span>
                    <input
                        type="text"
                        disabled={readOnly}
                        value={record.funding}
                        onInput={(e) => update('funding', (e.target as HTMLInputElement).value)}
                        className="input input-bordered input-sm bg-base-300/60"
                    />
                </label>

                {sheetKind === 'jams' && (
                    <>
                        <label className="form-control">
                            <span className="label-text text-[11px] font-bold">Jam_Org_UID</span>
                            <input
                                type="text"
                                disabled={readOnly}
                                value={record.jamOrgUid || ''}
                                onInput={(e) => update('jamOrgUid', (e.target as HTMLInputElement).value)}
                                className="input input-bordered input-sm bg-base-300/60 font-mono"
                            />
                        </label>
                        <label className="form-control">
                            <span className="label-text text-[11px] font-bold">Jam_Edition</span>
                            <input
                                type="text"
                                disabled={readOnly}
                                value={record.jamEdition || ''}
                                onInput={(e) => update('jamEdition', (e.target as HTMLInputElement).value)}
                                className="input input-bordered input-sm bg-base-300/60 font-mono"
                            />
                        </label>
                    </>
                )}
                </div>
            </div>

            {/* Tiendas y AppIDs */}
            <div className="rounded-vj border border-vj-border/70 bg-vj-surface/70 p-4 space-y-3">
                <div className="text-[11px] font-black uppercase tracking-wider text-vj-cyan border-l-2 border-vj-cyan pl-2.5">
                    Tiendas, AppIDs y Enlaces
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <label className="form-control">
                        <span className="label-text text-[11px]">Steam URL</span>
                        <input
                            type="url"
                            disabled={readOnly}
                            value={record.storeUrls.steam}
                            onInput={(e) => updateStore('steam', (e.target as HTMLInputElement).value)}
                            placeholder="https://store.steampowered.com/app/..."
                            className="input input-bordered input-xs bg-base-300/60 font-mono"
                        />
                    </label>
                    <label className="form-control">
                        <span className="label-text text-[11px]">steam_appid</span>
                        <input
                            type="text"
                            disabled={readOnly}
                            value={record.steamAppId}
                            onInput={(e) => update('steamAppId', (e.target as HTMLInputElement).value)}
                            className="input input-bordered input-xs bg-base-300/60 font-mono"
                        />
                    </label>
                    <label className="form-control">
                        <span className="label-text text-[11px]">Itch.io URL</span>
                        <input
                            type="url"
                            disabled={readOnly}
                            value={record.storeUrls.itch}
                            onInput={(e) => updateStore('itch', (e.target as HTMLInputElement).value)}
                            className="input input-bordered input-xs bg-base-300/60 font-mono"
                        />
                    </label>
                    <label className="form-control">
                        <span className="label-text text-[11px]">Play Store URL</span>
                        <input
                            type="url"
                            disabled={readOnly}
                            value={record.storeUrls.playStore}
                            onInput={(e) => updateStore('playStore', (e.target as HTMLInputElement).value)}
                            className="input input-bordered input-xs bg-base-300/60 font-mono"
                        />
                    </label>
                    <label className="form-control">
                        <span className="label-text text-[11px]">google_appid</span>
                        <input
                            type="text"
                            disabled={readOnly}
                            value={record.googleAppId}
                            onInput={(e) => update('googleAppId', (e.target as HTMLInputElement).value)}
                            className="input input-bordered input-xs bg-base-300/60 font-mono"
                        />
                    </label>
                    <label className="form-control">
                        <span className="label-text text-[11px]">Enlace directo (GGJ / Descarga)</span>
                        <input
                            type="url"
                            disabled={readOnly}
                            value={record.directLink}
                            onInput={(e) => update('directLink', (e.target as HTMLInputElement).value)}
                            className="input input-bordered input-xs bg-base-300/60 font-mono"
                        />
                    </label>
                    <label className="form-control">
                        <span className="label-text text-[11px]">Otros enlaces / Website</span>
                        <input
                            type="text"
                            disabled={readOnly}
                            value={record.links}
                            onInput={(e) => update('links', (e.target as HTMLInputElement).value)}
                            className="input input-bordered input-xs bg-base-300/60 font-mono"
                        />
                    </label>
                    <label className="form-control">
                        <span className="label-text text-[11px]">Presskit</span>
                        <input
                            type="url"
                            disabled={readOnly}
                            value={record.presskit}
                            onInput={(e) => update('presskit', (e.target as HTMLInputElement).value)}
                            className="input input-bordered input-xs bg-base-300/60 font-mono"
                        />
                    </label>
                </div>
            </div>

            {/* Artes y Multimedia */}
            <div className="rounded-xl border border-surface-700 bg-base-300/30 p-3 space-y-2.5">
                <div className="text-[11px] font-black uppercase tracking-wider text-accent-teal">
                    Artes, Tráiler y Descripción
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <label className="form-control">
                        <span className="label-text text-[11px]">Hero URL</span>
                        <input
                            type="url"
                            disabled={readOnly}
                            value={record.heroUrl}
                            onInput={(e) => update('heroUrl', (e.target as HTMLInputElement).value)}
                            className="input input-bordered input-xs bg-base-300/60 font-mono"
                        />
                    </label>
                    <label className="form-control">
                        <span className="label-text text-[11px]">Portada URL</span>
                        <input
                            type="url"
                            disabled={readOnly}
                            value={record.coverUrl}
                            onInput={(e) => update('coverUrl', (e.target as HTMLInputElement).value)}
                            className="input input-bordered input-xs bg-base-300/60 font-mono"
                        />
                    </label>
                    <label className="form-control">
                        <span className="label-text text-[11px]">Mini Image URL</span>
                        <input
                            type="url"
                            disabled={readOnly}
                            value={record.miniImageUrl}
                            onInput={(e) => update('miniImageUrl', (e.target as HTMLInputElement).value)}
                            className="input input-bordered input-xs bg-base-300/60 font-mono"
                        />
                    </label>
                    <label className="form-control">
                        <span className="label-text text-[11px]">Trailer URL</span>
                        <input
                            type="url"
                            disabled={readOnly}
                            value={record.trailerUrl}
                            onInput={(e) => update('trailerUrl', (e.target as HTMLInputElement).value)}
                            className="input input-bordered input-xs bg-base-300/60 font-mono"
                        />
                    </label>
                </div>

                <label className="form-control">
                    <span className="label-text text-[11px]">Screenshots (coma o JSON array)</span>
                    <textarea
                        disabled={readOnly}
                        value={record.screenshots}
                        onInput={(e) => update('screenshots', (e.target as HTMLTextAreaElement).value)}
                        rows={2}
                        className="textarea textarea-bordered textarea-xs bg-base-300/60 font-mono"
                    />
                </label>

                <label className="form-control">
                    <span className="label-text text-[11px]">Descripción</span>
                    <textarea
                        disabled={readOnly}
                        value={record.description}
                        onInput={(e) => update('description', (e.target as HTMLTextAreaElement).value)}
                        rows={3}
                        className="textarea textarea-bordered textarea-xs bg-base-300/60"
                    />
                </label>

                <label className="form-control">
                    <span className="label-text text-[11px]">Pitch</span>
                    <input
                        type="text"
                        disabled={readOnly}
                        value={record.pitch}
                        onInput={(e) => update('pitch', (e.target as HTMLInputElement).value)}
                        className="input input-bordered input-xs bg-base-300/60"
                    />
                </label>

                <label className="flex items-center gap-2 cursor-pointer pt-1">
                    <input
                        type="checkbox"
                        disabled={readOnly}
                        checked={record.featured}
                        onChange={(e) => update('featured', (e.target as HTMLInputElement).checked)}
                        className="checkbox checkbox-xs checkbox-primary"
                    />
                    <span className="text-xs font-bold">Juego Destacado</span>
                </label>
            </div>
        </div>
    );
};
