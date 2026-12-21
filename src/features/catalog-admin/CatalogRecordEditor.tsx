import { CatalogGameRecord, SheetKind } from '@/spacetimedb/catalogTypes';

interface CatalogRecordEditorProps {
    record: CatalogGameRecord;
    baseRecord?: CatalogGameRecord;
    dirtyFields?: string[];
    sheetKind: SheetKind;
    onChange: (next: CatalogGameRecord) => void;
    readOnly?: boolean;
}

interface DiffFieldDef {
    id: string;
    sheetCol: string;
    label: string;
    read: (rec: CatalogGameRecord) => string;
}

const DIFF_FIELDS: DiffFieldDef[] = [
    { id: 'title', sheetCol: 'Título del videojuego', label: 'Título', read: (r) => r.title || '' },
    { id: 'status', sheetCol: 'Estado actual', label: 'Estado', read: (r) => r.status || '' },
    { id: 'platforms', sheetCol: 'Plataforma(s)', label: 'Plataformas', read: (r) => r.platforms || '' },
    { id: 'genres', sheetCol: 'Género(s)', label: 'Géneros', read: (r) => r.genres || '' },
    { id: 'developers', sheetCol: 'Desarrollador(es)', label: 'Desarrolladores', read: (r) => r.developers || '' },
    { id: 'publishers', sheetCol: 'Distribuidor', label: 'Distribuidor', read: (r) => r.publishers || '' },
    { id: 'releaseDate', sheetCol: 'Fecha de lanzamiento', label: 'Lanzamiento', read: (r) => r.releaseDate || '' },
    { id: 'lastUpdateDate', sheetCol: 'Última actualización', label: 'Última actualización', read: (r) => r.lastUpdateDate || '' },
    { id: 'storesLabel', sheetCol: 'Tiendas', label: 'Tiendas', read: (r) => r.storesLabel || '' },
    { id: 'links', sheetCol: 'Enlace(s)', label: 'Enlace(s)', read: (r) => r.links || '' },
    { id: 'presskit', sheetCol: 'Presskit', label: 'Presskit', read: (r) => r.presskit || '' },
    { id: 'pitch', sheetCol: 'Pitch', label: 'Pitch', read: (r) => r.pitch || '' },
    { id: 'funding', sheetCol: 'Financiamiento', label: 'Financiamiento', read: (r) => r.funding || '' },
    { id: 'engine', sheetCol: 'Motor', label: 'Motor', read: (r) => r.engine || '' },
    { id: 'origin', sheetCol: 'Origen inicial', label: 'Origen inicial', read: (r) => r.origin || '' },
    { id: 'languages', sheetCol: 'Idioma(s) disponible(s)', label: 'Idiomas', read: (r) => r.languages || '' },
    { id: 'featured', sheetCol: 'Destacado', label: 'Destacado', read: (r) => (r.featured ? 'TRUE' : 'FALSE') },
    { id: 'featuredReason', sheetCol: 'Descripción del Destacado', label: 'Descripción Destacado', read: (r) => r.featuredReason || '' },
    { id: 'steamAppId', sheetCol: 'steam_appid', label: 'steam_appid', read: (r) => r.steamAppId || '' },
    { id: 'googleAppId', sheetCol: 'google_appid', label: 'google_appid', read: (r) => r.googleAppId || '' },
    { id: 'directLink', sheetCol: 'Enlace directo', label: 'Enlace directo', read: (r) => r.directLink || '' },
    { id: 'store.steam', sheetCol: 'Steam', label: 'Steam URL', read: (r) => r.storeUrls?.steam || '' },
    { id: 'store.gog', sheetCol: 'GOG', label: 'GOG URL', read: (r) => r.storeUrls?.gog || '' },
    { id: 'store.itch', sheetCol: 'Itch', label: 'Itch.io URL', read: (r) => r.storeUrls?.itch || '' },
    { id: 'store.nintendo', sheetCol: 'Nintendo Shop', label: 'Nintendo Shop', read: (r) => r.storeUrls?.nintendo || '' },
    { id: 'store.playstation', sheetCol: 'PlayStation Store', label: 'PlayStation Store', read: (r) => r.storeUrls?.playstation || '' },
    { id: 'store.microsoft', sheetCol: 'Microsoft Store', label: 'Microsoft Store', read: (r) => r.storeUrls?.microsoft || '' },
    { id: 'store.playStore', sheetCol: 'Play Store', label: 'Play Store URL', read: (r) => r.storeUrls?.playStore || '' },
    { id: 'store.appStore', sheetCol: 'App Store', label: 'App Store URL', read: (r) => r.storeUrls?.appStore || '' },
    { id: 'store.meta', sheetCol: 'Meta', label: 'Meta URL', read: (r) => r.storeUrls?.meta || '' },
    { id: 'store.external', sheetCol: 'Tienda externa', label: 'Tienda externa', read: (r) => r.storeUrls?.external || '' },
    { id: 'heroUrl', sheetCol: 'Hero', label: 'Hero', read: (r) => r.heroUrl || '' },
    { id: 'coverUrl', sheetCol: 'Portada', label: 'Portada', read: (r) => r.coverUrl || '' },
    { id: 'miniImageUrl', sheetCol: 'Mini Image', label: 'Mini Image', read: (r) => r.miniImageUrl || '' },
    { id: 'trailerUrl', sheetCol: 'Trailer', label: 'Trailer', read: (r) => r.trailerUrl || '' },
    { id: 'screenshots', sheetCol: 'Screenshots', label: 'Screenshots', read: (r) => r.screenshots || '' },
    { id: 'description', sheetCol: 'Descripción', label: 'Descripción', read: (r) => r.description || '' },
    { id: 'uid', sheetCol: 'UID', label: 'UID', read: (r) => r.uid || '' },
    { id: 'jamOrgUid', sheetCol: 'Jam_Org_UID', label: 'Jam_Org_UID', read: (r) => r.jamOrgUid || '' },
    { id: 'jamEdition', sheetCol: 'Jam_Edition', label: 'Jam_Edition', read: (r) => r.jamEdition || '' },
    { id: 'logoUrl', sheetCol: 'Logo', label: 'Logo (Steam)', read: (r) => r.logoUrl || '' },
    { id: 'backgroundUrl', sheetCol: 'Fondo', label: 'Fondo (Steam)', read: (r) => r.backgroundUrl || '' },
    { id: 'libraryHeaderUrl', sheetCol: 'Library Header', label: 'Library Header (Steam)', read: (r) => r.libraryHeaderUrl || '' },
    { id: 'hero2xUrl', sheetCol: 'Hero 2x', label: 'Hero 2x (Steam)', read: (r) => r.hero2xUrl || '' },
    { id: 'cover2xUrl', sheetCol: 'Portada 2x', label: 'Portada 2x (Steam)', read: (r) => r.cover2xUrl || '' },
    { id: 'clientIconUrl', sheetCol: 'Icono', label: 'Icono (Steam)', read: (r) => r.clientIconUrl || '' },
    { id: 'communityIconUrl', sheetCol: 'Icono comunidad', label: 'Icono comunidad (Steam)', read: (r) => r.communityIconUrl || '' },
];

export const CatalogRecordEditor = ({
    record,
    baseRecord,
    dirtyFields = [],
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
        ? DIFF_FIELDS.filter(
              (field) => field.read(baseRecord).trim() !== field.read(record).trim()
          )
        : [];
    const shownSheetCols = new Set(changedRows.map((row) => row.sheetCol));
    const extraDirtyCols = dirtyFields.filter((col) => !shownSheetCols.has(col));
    const totalDiffCount = changedRows.length + extraDirtyCols.length;

    return (
        <div className="space-y-4">
            {/* Comparador visual Pre-edición (Sheets) vs Post-edición (SpacetimeDB) */}
            {baseRecord && totalDiffCount > 0 && (
                <div className="rounded-vj border border-vj-yellow/45 bg-vj-yellow/10 p-3.5 space-y-2">
                    <div className="text-[11px] font-black uppercase tracking-wider text-vj-yellow">
                        Diff Pre-edición (Google Sheet) → Post-edición (SpacetimeDB) · {totalDiffCount} campo(s)
                    </div>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {changedRows.map((field) => {
                            const beforeVal = field.read(baseRecord);
                            const afterVal = field.read(record);
                            return (
                                <div key={field.id} className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] bg-vj-bg-deep/60 p-2 rounded-vj-sm border border-vj-border/50">
                                    <span className="font-bold text-vj-text">{field.label}</span>
                                    <span className="text-[#FF8A95] line-through truncate" title={beforeVal}>
                                        {beforeVal || '(vacío)'}
                                    </span>
                                    <span className="text-vj-lime truncate" title={afterVal}>
                                        {afterVal || '(vacío)'}
                                    </span>
                                </div>
                            );
                        })}
                        {extraDirtyCols.map((col) => (
                            <div key={`extra:${col}`} className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] bg-vj-bg-deep/60 p-2 rounded-vj-sm border border-vj-border/50">
                                <span className="font-bold text-vj-text">{col}</span>
                                <span className="text-[#FF8A95] md:col-span-2">
                                    Columna marcada pendiente en servidor (ejecuta Pull desde Sheets para reconciliar)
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
