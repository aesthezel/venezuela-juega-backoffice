import { createContext, ComponentChildren } from 'preact';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Identity } from 'spacetimedb';
import type { User } from 'oidc-client-ts';
import { DbConnection, tables } from './module_bindings';
import { MODULE_NAME, SPACETIMEDB_URI, isSpacetimeAuthConfigured } from './config';
import {
    AuthUserInfo,
    clearLocalSession,
    completeLoginCallback,
    extractAuthUserInfo,
    getStoredAuthUser,
    getUserManager,
    startLogin,
} from './auth';
import {
    PERMISSIONS,
    parsePermissionsJson,
    resolveEffectivePermissions,
} from './permissions';

export interface RbacRoleRow {
    slug: string;
    label: string;
    description: string;
    permissions: string[];
    isSystem: boolean;
    updatedAtMs: number;
}

export interface AdminUserRow {
    id: string;
    subject: string;
    email: string;
    name: string;
    picture: string;
    lastLoginAtMs: number;
}

export interface UserRoleAssignmentRow {
    id: string;
    userId: string;
    roleSlug: string;
    assignedBy: string;
    createdAtMs: number;
}

export interface UserPermissionOverrideRow {
    id: string;
    userId: string;
    permission: string;
    enabled: boolean;
    grantedBy: string;
    updatedAtMs: number;
}

export interface SiteConfigRow {
    key: string;
    category: string;
    valueJson: string;
    description: string;
    updatedBy: string;
    updatedAtMs: number;
}

export interface BlogPostRow {
    id: string;
    idBigInt: bigint;
    slug: string;
    authorId: string;
    title: string;
    excerpt: string;
    category: string;
    status: string;
    createdAtMs: number;
    updatedAtMs: number;
    publishedAtMs: number;
}

export interface BlogCommentRow {
    id: string;
    idBigInt: bigint;
    postId: string;
    authorId: string;
    bodyMd: string;
    createdAtMs: number;
}

export interface GameStatsRow {
    gameSlug: string;
    totalHearts: number;
    totalVisits: number;
}

export interface PlayerProfileRow {
    id: string;
    xp: number;
    level: number;
}

export interface FireflyRow {
    playerId: string;
    location: string;
    x: number;
    y: number;
    lastSeenMs: number;
}

export interface AuditLogRow {
    id: string;
    actorId: string;
    action: string;
    target: string;
    detailsJson: string;
    createdAtMs: number;
}

export interface BackofficeDataSnapshot {
    roles: RbacRoleRow[];
    rolesBySlug: Record<string, RbacRoleRow>;
    myRoleSlugs: string[];
    myPermissionOverrides: UserPermissionOverrideRow[];
    adminUsers: AdminUserRow[];
    adminUserRoles: UserRoleAssignmentRow[];
    adminUserPermissions: UserPermissionOverrideRow[];
    siteConfigs: SiteConfigRow[];
    blogPosts: BlogPostRow[];
    blogComments: BlogCommentRow[];
    gameStats: GameStatsRow[];
    profiles: PlayerProfileRow[];
    fireflies: FireflyRow[];
    auditLogs: AuditLogRow[];
}

const EMPTY_SNAPSHOT: BackofficeDataSnapshot = {
    roles: [],
    rolesBySlug: {},
    myRoleSlugs: [],
    myPermissionOverrides: [],
    adminUsers: [],
    adminUserRoles: [],
    adminUserPermissions: [],
    siteConfigs: [],
    blogPosts: [],
    blogComments: [],
    gameStats: [],
    profiles: [],
    fireflies: [],
    auditLogs: [],
};

function idHex(id: unknown): string {
    if (!id) return '';
    if (typeof id === 'string') return id;
    if (typeof (id as { toHexString?: () => string }).toHexString === 'function') {
        return (id as { toHexString: () => string }).toHexString();
    }
    return String(id);
}

function microsToMs(val: unknown): number {
    if (typeof val === 'bigint') return Number(val / 1000n);
    if (typeof val === 'number') return Math.floor(val / 1000);
    return 0;
}

function readSnapshot(conn: DbConnection): BackofficeDataSnapshot {
    const roles: RbacRoleRow[] = [];
    const rolesBySlug: Record<string, RbacRoleRow> = {};
    for (const r of conn.db.rbacRole.iter()) {
        const mapped: RbacRoleRow = {
            slug: String(r.slug),
            label: String(r.label),
            description: String(r.description),
            permissions: parsePermissionsJson(String(r.permissionsJson)),
            isSystem: Boolean(r.isSystem),
            updatedAtMs: microsToMs(r.updatedAt),
        };
        roles.push(mapped);
        rolesBySlug[mapped.slug] = mapped;
    }
    roles.sort((a, b) => Number(b.isSystem) - Number(a.isSystem) || a.label.localeCompare(b.label));

    const myRoleSlugs = Array.from(conn.db.myRoles.iter()).map((r) => String(r.roleSlug));

    const myPermissionOverrides: UserPermissionOverrideRow[] = Array.from(
        conn.db.myPermissions.iter()
    ).map((r) => ({
        id: String(r.id),
        userId: idHex(r.userId),
        permission: String(r.permission),
        enabled: Boolean(r.enabled),
        grantedBy: idHex(r.grantedBy),
        updatedAtMs: microsToMs(r.updatedAt),
    }));

    const adminUsers: AdminUserRow[] = Array.from(conn.db.adminUsers.iter())
        .map((r) => ({
            id: idHex(r.id),
            subject: String(r.subject),
            email: String(r.email),
            name: String(r.name),
            picture: String(r.picture),
            lastLoginAtMs: microsToMs(r.lastLoginAt),
        }))
        .sort((a, b) => b.lastLoginAtMs - a.lastLoginAtMs);

    const adminUserRoles: UserRoleAssignmentRow[] = Array.from(conn.db.adminUserRoles.iter()).map(
        (r) => ({
            id: String(r.id),
            userId: idHex(r.userId),
            roleSlug: String(r.roleSlug),
            assignedBy: idHex(r.assignedBy),
            createdAtMs: microsToMs(r.createdAt),
        })
    );

    const adminUserPermissions: UserPermissionOverrideRow[] = Array.from(
        conn.db.adminUserPermissions.iter()
    ).map((r) => ({
        id: String(r.id),
        userId: idHex(r.userId),
        permission: String(r.permission),
        enabled: Boolean(r.enabled),
        grantedBy: idHex(r.grantedBy),
        updatedAtMs: microsToMs(r.updatedAt),
    }));

    const siteConfigs: SiteConfigRow[] = Array.from(conn.db.siteConfig.iter())
        .map((r) => ({
            key: String(r.key),
            category: String(r.category),
            valueJson: String(r.valueJson),
            description: String(r.description),
            updatedBy: idHex(r.updatedBy),
            updatedAtMs: microsToMs(r.updatedAt),
        }))
        .sort((a, b) => a.category.localeCompare(b.category) || a.key.localeCompare(b.key));

    const blogPosts: BlogPostRow[] = Array.from(conn.db.blogPost.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(r.id),
            slug: String(r.slug),
            authorId: idHex(r.authorId),
            title: String(r.title),
            excerpt: String(r.excerpt),
            category: String(r.category),
            status: String(r.status),
            createdAtMs: microsToMs(r.createdAt),
            updatedAtMs: microsToMs(r.updatedAt),
            publishedAtMs: microsToMs(r.publishedAt),
        }))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);

    const blogComments: BlogCommentRow[] = Array.from(conn.db.blogComment.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(r.id),
            postId: String(r.postId),
            authorId: idHex(r.authorId),
            bodyMd: String(r.bodyMd),
            createdAtMs: microsToMs(r.createdAt),
        }))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const gameStats: GameStatsRow[] = Array.from(conn.db.gameStats.iter())
        .map((r) => ({
            gameSlug: String(r.gameSlug),
            totalHearts: Number(r.totalHearts ?? 0n),
            totalVisits: Number(r.totalVisits ?? 0n),
        }))
        .sort((a, b) => b.totalVisits - a.totalVisits);

    const profiles: PlayerProfileRow[] = Array.from(conn.db.profile.iter())
        .map((r) => ({
            id: idHex(r.id),
            xp: Number(r.xp ?? 0n),
            level: Number(r.level ?? 1),
        }))
        .sort((a, b) => b.level - a.level || b.xp - a.xp);

    const fireflies: FireflyRow[] = Array.from(conn.db.firefly.iter()).map((r) => ({
        playerId: idHex(r.playerId),
        location: String(r.location),
        x: Number(r.x),
        y: Number(r.y),
        lastSeenMs: microsToMs(r.lastSeen),
    }));

    const auditLogs: AuditLogRow[] = Array.from(conn.db.adminAuditFeed.iter())
        .map((r) => ({
            id: String(r.id),
            actorId: idHex(r.actorId),
            action: String(r.action),
            target: String(r.target),
            detailsJson: String(r.detailsJson),
            createdAtMs: microsToMs(r.createdAt),
        }))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);

    return {
        roles,
        rolesBySlug,
        myRoleSlugs,
        myPermissionOverrides,
        adminUsers,
        adminUserRoles,
        adminUserPermissions,
        siteConfigs,
        blogPosts,
        blogComments,
        gameStats,
        profiles,
        fireflies,
        auditLogs,
    };
}

export interface BackofficeContextValue {
    connection: DbConnection | null;
    identity: string | null;
    isConnected: boolean;
    isSynced: boolean;
    isAuthenticated: boolean;
    isAuthLoading: boolean;
    isAuthConfigured: boolean;
    authUser: AuthUserInfo | null;
    authError: string | null;
    data: BackofficeDataSnapshot;
    effectivePermissions: Set<string>;
    isAuthorized: boolean;
    can: (permission: string) => boolean;
    login: () => Promise<void>;
    logout: () => Promise<void>;
    completeAuthCallback: () => Promise<string>;
    // RBAC & Admin Reducers
    setUserPermission: (targetHex: string, permission: string, enabled: boolean) => Promise<void>;
    setUserPermissionBySubject: (subject: string, permission: string, enabled: boolean) => Promise<void>;
    upsertRbacRole: (input: { slug: string; label: string; description: string; permissions: string[] }) => Promise<void>;
    deleteRbacRole: (slug: string) => Promise<void>;
    assignUserRole: (targetHex: string, roleSlug: string) => Promise<void>;
    removeUserRole: (targetHex: string, roleSlug: string) => Promise<void>;
    upsertSiteConfig: (input: { key: string; category: string; valueJson: string; description: string }) => Promise<void>;
    deleteSiteConfig: (key: string) => Promise<void>;
    updateBlogStatus: (postId: bigint, status: 'draft' | 'published' | 'archived') => Promise<void>;
    deleteBlogPost: (postId: bigint) => Promise<void>;
    deleteBlogComment: (commentId: bigint) => Promise<void>;
    adjustUserProfile: (targetHex: string, xp: bigint, level: number) => Promise<void>;
    updateGameStats: (gameSlug: string, totalHearts: bigint, totalVisits: bigint) => Promise<void>;
}

const EMPTY_SET = new Set<string>();

const BackofficeContext = createContext<BackofficeContextValue>({
    connection: null,
    identity: null,
    isConnected: false,
    isSynced: false,
    isAuthenticated: false,
    isAuthLoading: true,
    isAuthConfigured: false,
    authUser: null,
    authError: null,
    data: EMPTY_SNAPSHOT,
    effectivePermissions: EMPTY_SET,
    isAuthorized: false,
    can: () => false,
    login: async () => {},
    logout: async () => {},
    completeAuthCallback: async () => '/',
    setUserPermission: async () => {},
    setUserPermissionBySubject: async () => {},
    upsertRbacRole: async () => {},
    deleteRbacRole: async () => {},
    assignUserRole: async () => {},
    removeUserRole: async () => {},
    upsertSiteConfig: async () => {},
    deleteSiteConfig: async () => {},
    updateBlogStatus: async () => {},
    deleteBlogPost: async () => {},
    deleteBlogComment: async () => {},
    adjustUserProfile: async () => {},
    updateGameStats: async () => {},
});

export const BackofficeProvider = ({ children }: { children: ComponentChildren }) => {
    const [authUser, setAuthUser] = useState<AuthUserInfo | null>(null);
    const [authToken, setAuthToken] = useState<string | null>(null);
    const [isAuthLoading, setIsAuthLoading] = useState(isSpacetimeAuthConfigured);
    const [authError, setAuthError] = useState<string | null>(null);

    const [connection, setConnection] = useState<DbConnection | null>(null);
    const [identity, setIdentity] = useState<string | null>(null);
    const [isConnected, setIsConnected] = useState(false);
    const [isSynced, setIsSynced] = useState(false);
    const [data, setData] = useState<BackofficeDataSnapshot>(EMPTY_SNAPSHOT);

    const rafRef = useRef<number | null>(null);
    const syncedRef = useRef(false);

    const applyOidcUser = useCallback((user: User | null) => {
        const info = extractAuthUserInfo(user);
        if (info && user?.id_token) {
            setAuthUser(info);
            setAuthToken(user.id_token);
        } else {
            setAuthUser(null);
            setAuthToken(null);
        }
    }, []);

    // Load persisted OIDC session
    useEffect(() => {
        if (!isSpacetimeAuthConfigured) {
            setIsAuthLoading(false);
            return;
        }
        let mounted = true;
        const manager = getUserManager();

        getStoredAuthUser()
            .then((user) => {
                if (mounted) applyOidcUser(user);
            })
            .finally(() => {
                if (mounted) setIsAuthLoading(false);
            });

        if (!manager) return () => { mounted = false; };

        const onLoaded = (user: User) => {
            if (!mounted) return;
            applyOidcUser(user);
            setAuthError(null);
        };
        const onUnloaded = () => {
            if (mounted) applyOidcUser(null);
        };

        manager.events.addUserLoaded(onLoaded);
        manager.events.addUserUnloaded(onUnloaded);
        manager.events.addAccessTokenExpired(onUnloaded);

        return () => {
            mounted = false;
            manager.events.removeUserLoaded(onLoaded);
            manager.events.removeUserUnloaded(onUnloaded);
            manager.events.removeAccessTokenExpired(onUnloaded);
        };
    }, [applyOidcUser]);

    // Connect to SpacetimeDB ONLY when authenticated with a valid SpacetimeAuth JWT
    useEffect(() => {
        if (isAuthLoading) return;

        if (!authToken) {
            setConnection(null);
            setIdentity(null);
            setIsConnected(false);
            setIsSynced(false);
            setData(EMPTY_SNAPSHOT);
            return;
        }

        let disposed = false;
        syncedRef.current = false;
        setIsSynced(false);

        let conn: DbConnection | null = null;

        const scheduleRefresh = () => {
            if (disposed || !syncedRef.current || !conn) return;
            if (rafRef.current !== null) return;
            rafRef.current = window.requestAnimationFrame(() => {
                rafRef.current = null;
                if (!disposed && conn) {
                    setData(readSnapshot(conn));
                }
            });
        };

        try {
            conn = DbConnection.builder()
                .withUri(SPACETIMEDB_URI)
                .withDatabaseName(MODULE_NAME)
                .withToken(authToken)
                .onConnect((c, id) => {
                    if (disposed) {
                        c.disconnect();
                        return;
                    }
                    setConnection(c);
                    setIdentity(id.toHexString());
                    setIsConnected(true);

                    const db = c.db;
                    const watchedTables = [
                        db.rbacRole,
                        db.myRoles,
                        db.myPermissions,
                        db.adminUsers,
                        db.adminUserRoles,
                        db.adminUserPermissions,
                        db.siteConfig,
                        db.blogPost,
                        db.blogComment,
                        db.gameStats,
                        db.profile,
                        db.firefly,
                        db.adminAuditFeed,
                    ];

                    for (const tbl of watchedTables) {
                        tbl.onInsert(scheduleRefresh);
                        tbl.onUpdate(scheduleRefresh);
                        tbl.onDelete(scheduleRefresh);
                    }

                    c.subscriptionBuilder()
                        .onApplied(() => {
                            if (disposed) return;
                            syncedRef.current = true;
                            setData(readSnapshot(c));
                            setIsSynced(true);
                        })
                        .onError((ctx) => {
                            if (disposed) return;
                            const err = ctx.event;
                            setAuthError(err instanceof Error ? err.message : String(err));
                        })
                        .subscribe([
                            tables.rbacRole,
                            tables.myRoles,
                            tables.myPermissions,
                            tables.myAccount,
                            tables.adminUsers,
                            tables.adminUserRoles,
                            tables.adminUserPermissions,
                            tables.siteConfig,
                            tables.blogPost,
                            tables.blogComment,
                            tables.gameStats,
                            tables.profile,
                            tables.firefly,
                            tables.adminAuditFeed,
                        ]);
                })
                .onConnectError((_ctx, err) => {
                    if (disposed) return;
                    setIsConnected(false);
                    setIsSynced(false);
                    setAuthError(
                        err instanceof Error
                            ? `Error de conexión con SpacetimeDB: ${err.message}`
                            : 'No se pudo validar tu sesión con SpacetimeDB.'
                    );
                })
                .onDisconnect(() => {
                    if (disposed) return;
                    setIsConnected(false);
                })
                .build();
        } catch (err) {
            setAuthError(err instanceof Error ? err.message : String(err));
        }

        return () => {
            disposed = true;
            syncedRef.current = false;
            if (rafRef.current !== null) {
                window.cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
            }
            if (conn) {
                try {
                    conn.disconnect();
                } catch {
                    /* ignore */
                }
            }
        };
    }, [authToken, isAuthLoading]);

    const effectivePermissions = useMemo(
        () =>
            resolveEffectivePermissions(
                data.myRoleSlugs,
                data.rolesBySlug,
                data.myPermissionOverrides
            ),
        [data.myRoleSlugs, data.rolesBySlug, data.myPermissionOverrides]
    );

    const can = useCallback(
        (permission: string) => effectivePermissions.has(permission),
        [effectivePermissions]
    );

    const isAuthorized = useMemo(
        () =>
            effectivePermissions.has(PERMISSIONS.BACKOFFICE_ACCESS_PANEL) ||
            effectivePermissions.has(PERMISSIONS.SYSTEM_MANAGE_PERMISSIONS) ||
            effectivePermissions.has(PERMISSIONS.SYSTEM_MANAGE_ROLES) ||
            effectivePermissions.has(PERMISSIONS.SYSTEM_MANAGE_CONFIG) ||
            effectivePermissions.has(PERMISSIONS.SYSTEM_MANAGE_DATA) ||
            effectivePermissions.has(PERMISSIONS.BLOG_WRITE_POST) ||
            effectivePermissions.has(PERMISSIONS.BLOG_EDIT_ANY_POST) ||
            effectivePermissions.has(PERMISSIONS.BLOG_DELETE_COMMENTS),
        [effectivePermissions]
    );

    const login = useCallback(async () => {
        setAuthError(null);
        const returnTo =
            typeof window !== 'undefined'
                ? `${window.location.pathname}${window.location.search}`
                : '/';
        await startLogin(returnTo);
    }, []);

    const logout = useCallback(async () => {
        setAuthError(null);
        await clearLocalSession();
        setAuthUser(null);
        setAuthToken(null);
    }, []);

    const handleCompleteCallback = useCallback(async (): Promise<string> => {
        const { user, returnTo } = await completeLoginCallback();
        applyOidcUser(user);
        setAuthError(null);
        return returnTo;
    }, [applyOidcUser]);

    // --- Reducer wrappers (object syntax only) ---

    const setUserPermission = useCallback(
        async (targetHex: string, permission: string, enabled: boolean) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.setUserPermission({
                targetUserId: Identity.fromString(targetHex.trim()),
                permission,
                enabled,
            });
        },
        [connection]
    );

    const setUserPermissionBySubject = useCallback(
        async (subject: string, permission: string, enabled: boolean) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.setUserPermissionBySubject({
                subject: subject.trim(),
                permission,
                enabled,
            });
        },
        [connection]
    );

    const upsertRbacRole = useCallback(
        async (input: { slug: string; label: string; description: string; permissions: string[] }) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.upsertRbacRole({
                slug: input.slug,
                label: input.label,
                description: input.description,
                permissionsJson: JSON.stringify(input.permissions),
            });
        },
        [connection]
    );

    const deleteRbacRole = useCallback(
        async (slug: string) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.deleteRbacRole({ slug });
        },
        [connection]
    );

    const assignUserRole = useCallback(
        async (targetHex: string, roleSlug: string) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.assignUserRole({
                targetUserId: Identity.fromString(targetHex.trim()),
                roleSlug,
            });
        },
        [connection]
    );

    const removeUserRole = useCallback(
        async (targetHex: string, roleSlug: string) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.removeUserRole({
                targetUserId: Identity.fromString(targetHex.trim()),
                roleSlug,
            });
        },
        [connection]
    );

    const upsertSiteConfig = useCallback(
        async (input: { key: string; category: string; valueJson: string; description: string }) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.upsertSiteConfig({
                key: input.key,
                category: input.category,
                valueJson: input.valueJson,
                description: input.description,
            });
        },
        [connection]
    );

    const deleteSiteConfig = useCallback(
        async (key: string) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.deleteSiteConfig({ key });
        },
        [connection]
    );

    const updateBlogStatus = useCallback(
        async (postId: bigint, status: 'draft' | 'published' | 'archived') => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminUpdateBlogStatus({ postId, status });
        },
        [connection]
    );

    const deleteBlogPost = useCallback(
        async (postId: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.deleteBlogPost({ postId });
        },
        [connection]
    );

    const deleteBlogComment = useCallback(
        async (commentId: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.deleteBlogComment({ commentId });
        },
        [connection]
    );

    const adjustUserProfile = useCallback(
        async (targetHex: string, xp: bigint, level: number) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminAdjustUserProfile({
                targetUserId: Identity.fromString(targetHex.trim()),
                xp,
                level,
            });
        },
        [connection]
    );

    const updateGameStats = useCallback(
        async (gameSlug: string, totalHearts: bigint, totalVisits: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminUpdateGameStats({
                gameSlug,
                totalHearts,
                totalVisits,
            });
        },
        [connection]
    );

    const value = useMemo<BackofficeContextValue>(
        () => ({
            connection,
            identity,
            isConnected,
            isSynced,
            isAuthenticated: Boolean(authUser && authToken),
            isAuthLoading,
            isAuthConfigured: isSpacetimeAuthConfigured,
            authUser,
            authError,
            data,
            effectivePermissions,
            isAuthorized,
            can,
            login,
            logout,
            completeAuthCallback: handleCompleteCallback,
            setUserPermission,
            setUserPermissionBySubject,
            upsertRbacRole,
            deleteRbacRole,
            assignUserRole,
            removeUserRole,
            upsertSiteConfig,
            deleteSiteConfig,
            updateBlogStatus,
            deleteBlogPost,
            deleteBlogComment,
            adjustUserProfile,
            updateGameStats,
        }),
        [
            connection,
            identity,
            isConnected,
            isSynced,
            authUser,
            authToken,
            isAuthLoading,
            authError,
            data,
            effectivePermissions,
            isAuthorized,
            can,
            login,
            logout,
            handleCompleteCallback,
            setUserPermission,
            setUserPermissionBySubject,
            upsertRbacRole,
            deleteRbacRole,
            assignUserRole,
            removeUserRole,
            upsertSiteConfig,
            deleteSiteConfig,
            updateBlogStatus,
            deleteBlogPost,
            deleteBlogComment,
            adjustUserProfile,
            updateGameStats,
        ]
    );

    return <BackofficeContext.Provider value={value}>{children}</BackofficeContext.Provider>;
};

export const useBackoffice = () => useContext(BackofficeContext);
