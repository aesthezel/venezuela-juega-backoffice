export const GAME_UID_REGEX = /^vj_[0-9a-hjkmnp-tv-z]{16}$/;

export function isValidGameUid(value: unknown): value is string {
    return typeof value === 'string' && GAME_UID_REGEX.test(value.trim().toLowerCase());
}

export function normalizeGameUid(value: unknown): string {
    if (typeof value !== 'string') return '';
    const candidate = value.trim().toLowerCase();
    return GAME_UID_REGEX.test(candidate) ? candidate : '';
}

export type SheetKind = 'main' | 'jams';
export type SyncState = 'synced' | 'dirty_local' | 'syncing' | 'conflict' | 'sync_error';
export type SubmissionStatus = 'pending_review' | 'approved_syncing' | 'published' | 'rejected';

export type SyncSourceKey =
    | 'pull_sheets'
    | 'form'
    | 'repair'
    | 'steam'
    | 'itch'
    | 'playstore'
    | 'jams_itch'
    | 'jams_ggj'
    | 'push_dirty'
    | 'trigger_github_build';

export interface CatalogGameRecord {
    title: string;
    platforms: string;
    genres: string;
    developers: string;
    publishers: string;
    releaseDate: string;
    lastUpdateDate: string;
    status: string;
    storesLabel: string;
    links: string;
    presskit: string;
    pitch: string;
    funding: string;
    engine: string;
    origin: string;
    languages: string;
    featured: boolean;
    featuredReason: string;
    steamAppId: string;
    googleAppId: string;
    directLink: string;
    storeUrls: {
        steam: string;
        gog: string;
        itch: string;
        nintendo: string;
        playstation: string;
        microsoft: string;
        playStore: string;
        appStore: string;
        meta: string;
        external: string;
    };
    heroUrl: string;
    coverUrl: string;
    miniImageUrl: string;
    trailerUrl: string;
    screenshots: string;
    description: string;
    uid: string;
    logoUrl?: string;
    backgroundUrl?: string;
    libraryHeaderUrl?: string;
    hero2xUrl?: string;
    cover2xUrl?: string;
    clientIconUrl?: string;
    communityIconUrl?: string;
    jamOrgUid?: string;
    jamEdition?: string;
}

export interface DuplicateMatch {
    reason: 'exact_title' | 'link' | 'steam_appid' | 'google_appid' | 'fuzzy_title';
    matchedTitle: string;
    matchedCatalogId?: string;
    ratio: number;
}

export interface CatalogGameRow {
    id: string;
    idBigInt: bigint;
    sheetKind: SheetKind;
    sheetUid: string;
    sheetRowNumber: number;
    title: string;
    slug: string;
    syncState: SyncState;
    sheetRowHash: string;
    baseRecord: CatalogGameRecord;
    workingRecord: CatalogGameRecord;
    dirtyFields: string[];
    warnings: string[];
    lastError: string;
    updatedBy: string;
    lastPulledAtMs: number;
    updatedAtMs: number;
}

export interface GameSubmissionRow {
    id: string;
    idBigInt: bigint;
    source: string;
    sourceRef: string;
    targetSheet: SheetKind;
    status: SubmissionStatus;
    title: string;
    slug: string;
    payload: CatalogGameRecord;
    duplicateWarning: DuplicateMatch | null;
    reviewNotes: string;
    submittedBy: string;
    reviewedBy: string;
    publishedCatalogId: string;
    createdAtMs: number;
    updatedAtMs: number;
}

export interface SyncJobLogEntry {
    tsMs: number;
    msg: string;
}

export interface CatalogSyncJobRow {
    id: string;
    idBigInt: bigint;
    triggerKind: string;
    selectedSources: SyncSourceKey[];
    forceOverwrite: boolean;
    dryRun: boolean;
    targetGameId: string;
    status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
    currentSource: string;
    cursorStep: number;
    cursorOffset: number;
    totalItems: number;
    processedItems: number;
    updatedItems: number;
    failedItems: number;
    logs: SyncJobLogEntry[];
    triggeredBy: string;
    startedAtMs: number;
    finishedAtMs: number;
}

export interface JamCollectionRow {
    id: string;
    idBigInt: bigint;
    name: string;
    collectionUrl: string;
    jamOrgUid: string;
    jamEdition: string;
    isActive: boolean;
    lastSyncedAtMs: number;
    updatedAtMs: number;
}

export interface CatalogCronConfig {
    enabled: boolean;
    intervalHours: number;
    sources: SyncSourceKey[];
    autoTriggerStaticBuild: boolean;
    lastRunAtMs: number;
    nextRunAtMs: number;
}

export interface CatalogSyncMeta {
    envLabel: string;
    mainSheetUpdatedAtMs: number;
    jamsSheetUpdatedAtMs: number;
    lastStaticBuildTriggeredAtMs: number;
    mainCount: number;
    jamsCount: number;
}

export function createEmptyRecord(): CatalogGameRecord {
    return {
        title: '',
        platforms: '',
        genres: '',
        developers: '',
        publishers: '',
        releaseDate: '',
        lastUpdateDate: '',
        status: 'En desarrollo',
        storesLabel: '',
        links: '',
        presskit: '',
        pitch: '',
        funding: 'No aplica',
        engine: '',
        origin: '',
        languages: '',
        featured: false,
        featuredReason: '',
        steamAppId: '',
        googleAppId: '',
        directLink: '',
        storeUrls: {
            steam: '',
            gog: '',
            itch: '',
            nintendo: '',
            playstation: '',
            microsoft: '',
            playStore: '',
            appStore: '',
            meta: '',
            external: '',
        },
        heroUrl: '',
        coverUrl: '',
        miniImageUrl: '',
        trailerUrl: '',
        screenshots: '',
        description: '',
        uid: '',
        jamOrgUid: '',
        jamEdition: '',
    };
}

export function parseCatalogRecord(raw: string): CatalogGameRecord {
    const empty = createEmptyRecord();
    try {
        const parsed = JSON.parse(raw) as Partial<CatalogGameRecord>;
        if (!parsed || typeof parsed !== 'object') return empty;
        return {
            ...empty,
            ...parsed,
            uid: normalizeGameUid(parsed.uid),
            storeUrls: {
                ...empty.storeUrls,
                ...(parsed.storeUrls || {}),
            },
        };
    } catch {
        return empty;
    }
}

export function parseJsonSafe<T>(raw: string, fallback: T): T {
    if (!raw) return fallback;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}

export const SYNC_SOURCE_CATALOG: readonly {
    key: SyncSourceKey;
    label: string;
    description: string;
    category: 'sheets' | 'stores' | 'jams' | 'deploy';
}[] = [
    {
        key: 'pull_sheets',
        label: 'Pull Google Sheets',
        description: 'Actualiza el caché en SpacetimeDB desde las hojas Principal y Jams.',
        category: 'sheets',
    },
    {
        key: 'form',
        label: 'Google Form → Moderación',
        description: 'Lee respuestas nuevas del formulario público y las envía a la bandeja de moderación.',
        category: 'sheets',
    },
    {
        key: 'repair',
        label: 'Normalizar Enlaces y AppIDs',
        description: 'Clasifica URLs de tiendas, extrae steam_appid/google_appid y completa defaults.',
        category: 'sheets',
    },
    {
        key: 'steam',
        label: 'Steam + SteamCMD',
        description: 'Extrae artes CDN, tags, screenshots, tráiler y última fecha de build.',
        category: 'stores',
    },
    {
        key: 'playstore',
        label: 'Google Play Store',
        description: 'Extrae portadas, iconos, capturas y descripción de fichas Android.',
        category: 'stores',
    },
    {
        key: 'itch',
        label: 'Itch.io (Catálogo)',
        description: 'Scrapea portadas, capturas, tráiler y descripción de páginas de Itch.io.',
        category: 'stores',
    },
    {
        key: 'jams_itch',
        label: 'Itch.io Game Jams',
        description: 'Importa juegos nuevos de las colecciones de jams configuradas hacia moderación.',
        category: 'jams',
    },
    {
        key: 'jams_ggj',
        label: 'Global Game Jam',
        description: 'Extrae artes y metadatos de enlaces de globalgamejam.org (con fallback manual si Cloudflare bloquea).',
        category: 'jams',
    },
    {
        key: 'push_dirty',
        label: 'Push Cambios Locales al Excel',
        description: 'Replica al Google Sheet todas las fichas con ediciones pendientes (dirty_local).',
        category: 'deploy',
    },
    {
        key: 'trigger_github_build',
        label: 'Compilar Snapshot Estático (GitHub Action)',
        description: 'Dispara deploy.yml en GitHub Pages para regenerar games.json, SEO y sitemap.',
        category: 'deploy',
    },
];
