export type SectionStatus = 'enabled' | 'maintenance' | 'disabled';

export interface SectionState {
    status: SectionStatus;
    message: string;
}

export interface SiteSectionDefinition {
    id: string;
    key: string;
    label: string;
    description: string;
    paths: readonly string[];
}

export interface FeatureToggleDefinition {
    key: string;
    label: string;
    subtitle: string;
    description: string;
}

export const FEATURE_TOGGLES: readonly FeatureToggleDefinition[] = [
    {
        key: 'feature_fireflies_enabled',
        label: 'Luciérnagas en vivo',
        subtitle: 'Overlay de cursores en tiempo real',
        description: 'Muestra las luciérnagas en tiempo real de otros visitantes en el frontend.',
    },
    {
        key: 'feature_xp_enabled',
        label: 'Sistema de XP',
        subtitle: 'Puntos de experiencia y niveles',
        description: 'Habilita el sistema de puntos de experiencia y niveles por descubrimiento.',
    },
    {
        key: 'feature_patch_notes_enabled',
        label: 'Notas de Parches',
        subtitle: 'Megáfono de novedades y changelog en la cabecera',
        description: 'Habilita el megáfono de notas de parches y novedades en la cabecera del frontend.',
    },
    {
        key: 'feature_loot_keys_enabled',
        label: 'Cajas Misteriosas y Sorteos de Keys',
        subtitle: 'Reclamo de keys ocultas en fichas de videojuegos',
        description: 'Habilita las cajas misteriosas y sorteos de keys ocultas en fichas de videojuegos.',
    },
    {
        key: 'feature_wrap_2026_enabled',
        label: 'La industria en 2026',
        subtitle: 'Banner y resumen interactivo del año 2026 en la portada',
        description: 'Muestra el banner y la presentación interactiva de La industria en 2026 en la portada del frontend.',
    },
] as const;

export const SITE_SECTION_DEFINITIONS: readonly SiteSectionDefinition[] = [
    {
        id: 'catalog',
        key: 'feature_catalog_enabled',
        label: 'Catálogo',
        description: 'Habilita o pone en mantenimiento el catálogo principal de juegos.',
        paths: ['/', '/game', '/games'],
    },
    {
        id: 'game_detail',
        key: 'feature_game_detail_enabled',
        label: 'Detalle de Juego',
        description: 'Habilita las fichas individuales de videojuegos en el frontend.',
        paths: ['/game/:gameSlug', '/games/:gameSlug'],
    },
    {
        id: 'jams',
        key: 'feature_jams_enabled',
        label: 'Game Jams',
        description: 'Habilita la sección de Game Jams, sus ediciones y el banner de jams activas.',
        paths: [
            '/jams',
            '/jams/studio',
            '/jams/new',
            '/jam/:jamName/edit',
            '/jam/:jamName/:edition/edit',
            '/jam/:jamName',
            '/jam/:jamName/:edition',
        ],
    },
    {
        id: 'streams',
        key: 'feature_streams_enabled',
        label: 'Streams',
        description: 'Habilita la sección de Streams, Torneos Esports y Co-Streams en el frontend.',
        paths: ['/streams', '/streams/:streamSlug'],
    },
    {
        id: 'blog',
        key: 'feature_blog_enabled',
        label: 'Blog',
        description: 'Habilita la sección de Blog de la Comunidad en la navegación principal.',
        paths: ['/blog', '/blog/new', '/blog/edit/:blogSlug', '/blog/:blogSlug'],
    },
    {
        id: 'docs',
        key: 'feature_docs_enabled',
        label: 'Recursos',
        description: 'Habilita la sección de Recursos y documentación comunitaria.',
        paths: ['/docs', '/docs/:docSlug'],
    },
    {
        id: 'calendar',
        key: 'feature_calendar_enabled',
        label: 'Calendario',
        description: 'Habilita el calendario de lanzamientos y eventos de la comunidad.',
        paths: ['/calendar'],
    },
    {
        id: 'charts',
        key: 'feature_charts_enabled',
        label: 'Métricas',
        description: 'Habilita la sección de estadísticas y métricas de la industria.',
        paths: ['/charts'],
    },
    {
        id: 'about',
        key: 'feature_about_enabled',
        label: 'Créditos',
        description: 'Habilita la página de información y créditos del proyecto.',
        paths: ['/about', '/credits'],
    },
    {
        id: 'add_game',
        key: 'feature_add_game_enabled',
        label: 'Enviar Juego',
        description: 'Habilita el formulario público para enviar nuevos videojuegos al catálogo.',
        paths: ['/add-game'],
    },
    {
        id: 'developer',
        key: 'feature_developer_enabled',
        label: 'Desarrolladores',
        description: 'Habilita las páginas de perfil de desarrolladores y estudios.',
        paths: ['/developer/:devSlug'],
    },
    {
        id: 'profile',
        key: 'feature_profile_enabled',
        label: 'Perfil',
        description: 'Habilita la página de perfil personal del usuario.',
        paths: ['/profile'],
    },
] as const;

const VALID_STATUSES: ReadonlySet<string> = new Set(['enabled', 'maintenance', 'disabled']);

export const DEFAULT_SECTION_STATE: SectionState = {
    status: 'enabled',
    message: '',
};

export function parseSectionState(raw: string | undefined): SectionState {
    if (raw === undefined || raw === '') return DEFAULT_SECTION_STATE;
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return DEFAULT_SECTION_STATE;
    }

    if (typeof parsed === 'boolean') {
        return { status: parsed ? 'enabled' : 'disabled', message: '' };
    }

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        const status =
            typeof record.status === 'string' && VALID_STATUSES.has(record.status)
                ? (record.status as SectionStatus)
                : 'enabled';
        const message = typeof record.message === 'string' ? record.message : '';
        return { status, message };
    }

    return DEFAULT_SECTION_STATE;
}
