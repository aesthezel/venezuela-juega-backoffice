export const PERMISSIONS = {
    BACKOFFICE_ACCESS_PANEL: 'backoffice_access_panel',
    SYSTEM_MANAGE_PERMISSIONS: 'system_manage_permissions',
    SYSTEM_MANAGE_ROLES: 'system_manage_roles',
    SYSTEM_MANAGE_CONFIG: 'system_manage_config',
    SYSTEM_MANAGE_DATA: 'system_manage_data',
    SYSTEM_VIEW_AUDIT: 'system_view_audit',
    FRONTEND_PREVIEW_DISABLED: 'frontend_preview_disabled',

    BLOG_WRITE_POST: 'blog_write_post',
    BLOG_EDIT_ANY_POST: 'blog_edit_any_post',
    BLOG_DELETE_ANY_POST: 'blog_delete_any_post',
    BLOG_MANAGE_EDITORS: 'blog_manage_editors',
    BLOG_DELETE_COMMENTS: 'blog_delete_comments',

    CATALOG_VIEW_ENTRIES: 'catalog_view_entries',
    CATALOG_MODERATE_SUBMISSIONS: 'catalog_moderate_submissions',
    CATALOG_EDIT_GAMES: 'catalog_edit_games',
    CATALOG_SYNC_SHEETS: 'catalog_sync_sheets',

    STREAMS_PUBLISH_CHANNEL: 'streams_publish_channel',
    STREAMS_MANAGE_ANY: 'streams_manage_any',
    STREAMS_HIGHLIGHT_SESSION: 'streams_highlight_session',
    STREAMS_MODERATE_INTERACTIONS: 'streams_moderate_interactions',

    PATCH_NOTES_VIEW_ENTRIES: 'patch_notes_view_entries',
    PATCH_NOTES_WRITE_ENTRY: 'patch_notes_write_entry',
    PATCH_NOTES_DELETE_ENTRY: 'patch_notes_delete_entry',

    COMMUNITY_MANAGE_BANNERS: 'community_manage_banners',

    NEWSLETTER_VIEW_SUBSCRIBERS: 'newsletter_view_subscribers',
    NEWSLETTER_MANAGE_SUBSCRIBERS: 'newsletter_manage_subscribers',

    LOOT_CLAIM_DROPS: 'loot_claim_drops',
    LOOT_VIEW_DROPS: 'loot_view_drops',
    LOOT_MANAGE_DROPS: 'loot_manage_drops',

    DEVELOPER_EDIT_ASSIGNED_GAMES: 'developer_edit_assigned_games',
    DEVELOPER_MANAGE_AUTHORSHIP: 'developer_manage_authorship',

    JAM_CREATE_PAGE: 'jam_create_page',
    JAM_EDIT_ANY_PAGE: 'jam_edit_any_page',
    JAM_MODERATE_PAGES: 'jam_moderate_pages',
    JAM_DELETE_ANY_PAGE: 'jam_delete_any_page',
    JAM_MANAGE_ORGANIZERS: 'jam_manage_organizers',
} as const;

export const DEFAULT_USER_ROLE_SLUG = 'user';

export interface PermissionDescriptor {
    key: string;
    label: string;
    description: string;
    group: 'Sistema & RBAC' | 'Blog & Moderación' | 'Frontend & Datos' | 'Catálogo & Google Sheets' | 'Streams & Esports' | 'Notas de Parches' | 'Newsletter & Audiencia' | 'Sorteos & Keys' | 'Desarrolladores & Autoría' | 'Game Jams';
}

export const PERMISSION_CATALOG: readonly PermissionDescriptor[] = [
    {
        key: PERMISSIONS.BACKOFFICE_ACCESS_PANEL,
        label: 'Acceso al Backoffice',
        description: 'Permite ingresar al panel administrativo.',
        group: 'Sistema & RBAC',
    },
    {
        key: PERMISSIONS.SYSTEM_MANAGE_PERMISSIONS,
        label: 'Gestionar permisos',
        description: 'Activar o desactivar permisos individuales por usuario.',
        group: 'Sistema & RBAC',
    },
    {
        key: PERMISSIONS.SYSTEM_MANAGE_ROLES,
        label: 'Gestionar roles',
        description: 'Crear/editar roles RBAC dinámicos y asignarlos a usuarios.',
        group: 'Sistema & RBAC',
    },
    {
        key: PERMISSIONS.SYSTEM_VIEW_AUDIT,
        label: 'Ver auditoría y usuarios',
        description: 'Consultar el historial de acciones administrativas y cuentas.',
        group: 'Sistema & RBAC',
    },
    {
        key: PERMISSIONS.SYSTEM_MANAGE_CONFIG,
        label: 'Configuración del Frontend',
        description: 'Modificar feature flags, banners y parámetros de site_config en vivo.',
        group: 'Frontend & Datos',
    },
    {
        key: PERMISSIONS.SYSTEM_MANAGE_DATA,
        label: 'Gestionar datos SpacetimeDB',
        description: 'Ajustar XP/niveles de perfiles y estadísticas de juegos.',
        group: 'Frontend & Datos',
    },
    {
        key: PERMISSIONS.FRONTEND_PREVIEW_DISABLED,
        label: 'Previsualizar secciones deshabilitadas',
        description: 'Ver secciones deshabilitadas o en mantenimiento en el frontend y alternar con Modo Visitante para pruebas/QA.',
        group: 'Frontend & Datos',
    },
    {
        key: PERMISSIONS.COMMUNITY_MANAGE_BANNERS,
        label: 'Gestionar banners de comunidad y redes',
        description: 'Crear, editar, reordenar y configurar los banners de redes sociales y comunidad del HomePage.',
        group: 'Frontend & Datos',
    },
    {
        key: PERMISSIONS.BLOG_WRITE_POST,
        label: 'Escribir artículos',
        description: 'Crear y publicar artículos propios en el blog.',
        group: 'Blog & Moderación',
    },
    {
        key: PERMISSIONS.BLOG_EDIT_ANY_POST,
        label: 'Editar cualquier artículo',
        description: 'Cambiar estado y editar artículos de otros autores.',
        group: 'Blog & Moderación',
    },
    {
        key: PERMISSIONS.BLOG_DELETE_ANY_POST,
        label: 'Eliminar cualquier artículo',
        description: 'Borrar artículos del blog junto con sus comentarios y estadísticas.',
        group: 'Blog & Moderación',
    },
    {
        key: PERMISSIONS.BLOG_MANAGE_EDITORS,
        label: 'Gestionar editores',
        description: 'Asignar o remover coautores y editores en artículos.',
        group: 'Blog & Moderación',
    },
    {
        key: PERMISSIONS.BLOG_DELETE_COMMENTS,
        label: 'Moderar comentarios',
        description: 'Eliminar comentarios e hilos inapropiados en el blog.',
        group: 'Blog & Moderación',
    },
    {
        key: PERMISSIONS.CATALOG_VIEW_ENTRIES,
        label: 'Ver catálogo cacheado',
        description: 'Consultar el espejo del Google Sheet, propuestas y estado de sincronización.',
        group: 'Catálogo & Google Sheets',
    },
    {
        key: PERMISSIONS.CATALOG_MODERATE_SUBMISSIONS,
        label: 'Moderar envíos de juegos',
        description: 'Revisar, enriquecer, aprobar o rechazar juegos enviados desde la web y Google Form.',
        group: 'Catálogo & Google Sheets',
    },
    {
        key: PERMISSIONS.CATALOG_EDIT_GAMES,
        label: 'Editar catálogo en caché',
        description: 'Modificar fichas cacheadas (estado Post-edición) antes de replicar al Excel.',
        group: 'Catálogo & Google Sheets',
    },
    {
        key: PERMISSIONS.CATALOG_SYNC_SHEETS,
        label: 'Sincronizar Sheets y Tiendas',
        description: 'Ejecutar Pull/Push con Google Sheets, scrapers de tiendas, cron 24h y GitHub Action.',
        group: 'Catálogo & Google Sheets',
    },
    {
        key: PERMISSIONS.STREAMS_PUBLISH_CHANNEL,
        label: 'Publicar canal de Stream',
        description: 'Registrar canales de YouTube, Twitch o Kick, activar sesiones en vivo y crear salas Co-Stream.',
        group: 'Streams & Esports',
    },
    {
        key: PERMISSIONS.STREAMS_HIGHLIGHT_SESSION,
        label: 'Destacar Streams (Highlighted)',
        description: 'Promover transmisiones y torneos al escenario principal de la sección Streams.',
        group: 'Streams & Esports',
    },
    {
        key: PERMISSIONS.STREAMS_MODERATE_INTERACTIONS,
        label: 'Moderar interacciones en vivo',
        description: 'Crear/cerrar encuestas y moderar preguntas Q&A durante las transmisiones.',
        group: 'Streams & Esports',
    },
    {
        key: PERMISSIONS.STREAMS_MANAGE_ANY,
        label: 'Gestionar cualquier Stream',
        description: 'Editar, cambiar estado o eliminar canales, sesiones y salas Co-Stream de cualquier usuario.',
        group: 'Streams & Esports',
    },
    {
        key: PERMISSIONS.PATCH_NOTES_VIEW_ENTRIES,
        label: 'Ver notas de parches',
        description: 'Acceder a la sección de Notas de Parches en el Backoffice (incluidos borradores y archivados).',
        group: 'Notas de Parches',
    },
    {
        key: PERMISSIONS.PATCH_NOTES_WRITE_ENTRY,
        label: 'Escribir y publicar parches',
        description: 'Crear, editar, publicar, fijar o archivar notas de parches en Markdown.',
        group: 'Notas de Parches',
    },
    {
        key: PERMISSIONS.PATCH_NOTES_DELETE_ENTRY,
        label: 'Eliminar notas de parches',
        description: 'Borrar permanentemente notas de parches del historial.',
        group: 'Notas de Parches',
    },
    {
        key: PERMISSIONS.NEWSLETTER_VIEW_SUBSCRIBERS,
        label: 'Ver suscriptores de Newsletter',
        description: 'Consultar el backlog paginado de correos registrados desde el sitio y exportar CSV.',
        group: 'Newsletter & Audiencia',
    },
    {
        key: PERMISSIONS.NEWSLETTER_MANAGE_SUBSCRIBERS,
        label: 'Gestionar suscriptores de Newsletter',
        description: 'Añadir, etiquetar, dar de baja o eliminar correos del backlog del newsletter.',
        group: 'Newsletter & Audiencia',
    },
    {
        key: PERMISSIONS.LOOT_CLAIM_DROPS,
        label: 'Ver y reclamar cajas misteriosas',
        description: 'Permite ver cajas misteriosas ocultas en fichas de videojuegos y reclamar keys (incluido en el rol por defecto Usuario).',
        group: 'Sorteos & Keys',
    },
    {
        key: PERMISSIONS.LOOT_VIEW_DROPS,
        label: 'Ver sorteos y cajas misteriosas',
        description: 'Consultar el listado de drops ocultos y el historial de ganadores.',
        group: 'Sorteos & Keys',
    },
    {
        key: PERMISSIONS.LOOT_MANAGE_DROPS,
        label: 'Gestionar keys y sorteos',
        description: 'Crear, editar, activar/pausar campañas, configurar expiraciones y eliminar keys ocultas.',
        group: 'Sorteos & Keys',
    },
    {
        key: PERMISSIONS.DEVELOPER_EDIT_ASSIGNED_GAMES,
        label: 'Editar juegos asignados',
        description: 'Permite a un desarrollador modificar sus juegos asignados en la web y enviar cambios a revisión (sin acceso al backoffice).',
        group: 'Desarrolladores & Autoría',
    },
    {
        key: PERMISSIONS.DEVELOPER_MANAGE_AUTHORSHIP,
        label: 'Gestionar autoría de desarrolladores',
        description: 'Analizar peticiones de autoría, asignar/revocar juegos a cuentas developer y aprobar revisiones hacia la caché del catálogo.',
        group: 'Desarrolladores & Autoría',
    },
    {
        key: PERMISSIONS.JAM_CREATE_PAGE,
        label: 'Crear y editar Game Jams propias',
        description: 'Permite al rol Organizador de Jam crear y editar sus propias jams en la web (/jams/studio), sin acceso al Backoffice.',
        group: 'Game Jams',
    },
    {
        key: PERMISSIONS.JAM_EDIT_ANY_PAGE,
        label: 'Editar cualquier Game Jam',
        description: 'Permite editar contenido y gobernanza de cualquier Game Jam registrada.',
        group: 'Game Jams',
    },
    {
        key: PERMISSIONS.JAM_MODERATE_PAGES,
        label: 'Moderar y publicar Game Jams',
        description: 'Revisar, aprobar o rechazar cambios, archivar jams y disparar reconstrucción SEO.',
        group: 'Game Jams',
    },
    {
        key: PERMISSIONS.JAM_DELETE_ANY_PAGE,
        label: 'Eliminar Game Jams',
        description: 'Eliminar definitivamente cualquier Game Jam del backend.',
        group: 'Game Jams',
    },
    {
        key: PERMISSIONS.JAM_MANAGE_ORGANIZERS,
        label: 'Gestionar organizadores de Jams',
        description: 'Reasignar propietarios y añadir o remover co-organizadores y editores en cualquier jam.',
        group: 'Game Jams',
    },
];

export const PERMISSION_FORMAT_RE = /^[a-z][a-z0-9]*_[a-z][a-z0-9]*_[a-z0-9_]+$/;

export function parsePermissionsJson(raw: string): string[] {
    try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            return parsed
                .filter((v): v is string => typeof v === 'string')
                .map((v) => v.trim().toLowerCase())
                .filter((v) => PERMISSION_FORMAT_RE.test(v));
        }
    } catch {
        /* ignore */
    }
    return [];
}

export interface RoleDefinitionLite {
    slug: string;
    permissions: string[];
}

export interface PermissionOverrideLite {
    permission: string;
    enabled: boolean;
}

/**
 * Resuelve permisos efectivos de un usuario:
 * 1) Hereda de sus roles asignados (`roleSlugs` -> `rolesBySlug`).
 * 2) Aplica overrides individuales (`enabled: true` añade, `enabled: false` revoca).
 */
export function resolveEffectivePermissions(
    roleSlugs: Iterable<string>,
    rolesBySlug: Record<string, RoleDefinitionLite>,
    overrides: Iterable<PermissionOverrideLite>
): Set<string> {
    const effective = new Set<string>();
    let hasExplicitRole = false;
    for (const slug of roleSlugs) {
        hasExplicitRole = true;
        const role = rolesBySlug[slug];
        if (!role) continue;
        for (const perm of role.permissions) {
            effective.add(perm);
        }
    }
    if (!hasExplicitRole) {
        const defaultRole = rolesBySlug[DEFAULT_USER_ROLE_SLUG];
        if (defaultRole) {
            for (const perm of defaultRole.permissions) {
                effective.add(perm);
            }
        }
    }
    for (const ov of overrides) {
        if (ov.enabled) {
            effective.add(ov.permission);
        } else {
            effective.delete(ov.permission);
        }
    }
    return effective;
}
