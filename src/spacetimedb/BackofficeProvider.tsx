import { createContext, ComponentChildren } from 'preact';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Identity } from 'spacetimedb';
import type { User } from 'oidc-client-ts';
import { DbConnection, tables, type SubscriptionHandle } from './module_bindings';
import { MODULE_NAME, SPACETIMEDB_URI, isSpacetimeAuthConfigured } from './config';
import {
    AUTH_EXPLICIT_LOGOUT_KEY,
    AUTH_RENEW_LEAD_TIME_SECONDS,
    AuthUserInfo,
    cancelPendingLogin,
    clearLocalSession,
    completeLoginCallback,
    extractAuthUserInfo,
    getEffectiveTokenRemainingSeconds,
    getOidcUserStorageKey,
    getStoredAuthUser,
    getUserManager,
    hasExplicitlyLoggedOut,
    isUserFresh,
    readPendingSilentSso,
    renewAuthSession,
    startLogin,
    startSilentSsoRedirect,
} from './auth';
import { getSpacetimeDBRetryDelay, isSpacetimeDBTokenAuthError } from './connectionRetry';
import {
    PERMISSIONS,
    parsePermissionsJson,
    resolveEffectivePermissions,
} from './permissions';
import {
    CatalogGameRecord,
    CatalogGameRow,
    CatalogSyncJobRow,
    DuplicateMatch,
    GameSubmissionRow,
    JamCollectionRow,
    SheetKind,
    SubmissionStatus,
    SyncJobLogEntry,
    SyncSourceKey,
    SyncState,
    parseCatalogRecord,
    parseJsonSafe,
} from './catalogTypes';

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

export type PatchNoteCategory = 'major' | 'feature' | 'improvement' | 'fix' | 'announcement';
export type PatchNoteStatus = 'draft' | 'published' | 'archived';

export interface PatchNoteRow {
    id: string;
    idBigInt: bigint;
    slug: string;
    version: string;
    title: string;
    summary: string;
    category: PatchNoteCategory;
    coverImage: string;
    contentMd: string;
    status: PatchNoteStatus;
    isPinned: boolean;
    authorId: string;
    createdAtMs: number;
    updatedAtMs: number;
    publishedAtMs: number;
}

export interface PatchNoteMutationInput {
    slug: string;
    version: string;
    title: string;
    summary: string;
    category: PatchNoteCategory;
    coverImage: string;
    contentMd: string;
    status: PatchNoteStatus;
    isPinned: boolean;
}

export type CommunityBannerLayoutMode = 'carousel' | 'grid';

export interface CommunityBannerRow {
    id: string;
    idBigInt: bigint;
    slug: string;
    eyebrow: string;
    title: string;
    description: string;
    secondaryText: string;
    ctaLabel: string;
    ctaUrl: string;
    isExternal: boolean;
    iconKey: string;
    accentColor: string;
    accentSecondary: string;
    backgroundImage: string;
    sortOrder: number;
    isEnabled: boolean;
    updatedBy: string;
    createdAtMs: number;
    updatedAtMs: number;
}

export interface CommunityBannerMutationInput {
    slug: string;
    eyebrow: string;
    title: string;
    description: string;
    secondaryText: string;
    ctaLabel: string;
    ctaUrl: string;
    isExternal: boolean;
    iconKey: string;
    accentColor: string;
    accentSecondary: string;
    backgroundImage: string;
    sortOrder: number;
    isEnabled: boolean;
}

export interface CommunityBannersSettingsInput {
    enabled: boolean;
    autoRotateMs: number;
    layoutMode: CommunityBannerLayoutMode;
}

export type NewsletterSubscriberStatus = 'active' | 'unsubscribed' | 'bounced';

export interface NewsletterSubscriberRow {
    id: string;
    idBigInt: bigint;
    email: string;
    status: NewsletterSubscriberStatus;
    source: string;
    locale: string;
    tags: string[];
    notes: string;
    externalProvider: string;
    externalContactId: string;
    lastSyncedAtMs: number;
    subscribedBy: string;
    createdAtMs: number;
    updatedAtMs: number;
    unsubscribedAtMs: number;
}

export type LootRedeemPlatform =
    | 'steam'
    | 'epic'
    | 'gog'
    | 'itch'
    | 'playstation'
    | 'xbox'
    | 'nintendo'
    | 'other';

export type LootDropStatus = 'active' | 'claimed' | 'disabled' | 'expired';

export interface LootKeyDropRow {
    id: string;
    idBigInt: bigint;
    hostGameSlug: string;
    hostGameTitle: string;
    prizeTitle: string;
    prizeImageUrl: string;
    prizeLogoUrl: string;
    serialKey: string;
    redeemPlatform: LootRedeemPlatform;
    redeemUrl: string;
    claimMessage: string;
    cardColor: string;
    teaserLabel: string;
    campaignLabel: string;
    clicksRequired: number;
    isEnabled: boolean;
    status: LootDropStatus;
    expiresAtMs: number;
    claimedByHex: string;
    claimedByName: string;
    claimedAtMs: number;
    createdAtMs: number;
    updatedAtMs: number;
}

export interface LootKeyClaimRow {
    id: string;
    idBigInt: bigint;
    dropId: string;
    hostGameSlug: string;
    hostGameTitle: string;
    claimerId: string;
    claimerName: string;
    prizeTitle: string;
    prizeImageUrl: string;
    prizeLogoUrl: string;
    serialKey: string;
    redeemPlatform: LootRedeemPlatform;
    redeemUrl: string;
    claimMessage: string;
    cardColor: string;
    clicksRequired: number;
    expiresAtMs: number;
    claimedAtMs: number;
    openedAtMs: number;
}

export interface LootDropMutationInput {
    hostGameSlug: string;
    hostGameTitle: string;
    prizeTitle: string;
    prizeImageUrl: string;
    prizeLogoUrl: string;
    serialKey: string;
    redeemPlatform: LootRedeemPlatform;
    redeemUrl: string;
    claimMessage: string;
    cardColor: string;
    teaserLabel: string;
    campaignLabel: string;
    clicksRequired: number;
    isEnabled: boolean;
    expiresAtMs: number;
}

export interface LootCampaignRow {
    id: string;
    idBigInt: bigint;
    slug: string;
    name: string;
    description: string;
    isActive: boolean;
    createdAtMs: number;
    updatedAtMs: number;
}

export interface LootCampaignMutationInput {
    name: string;
    description: string;
    isActive: boolean;
}

export interface LootMagicLinkRow {
    dropId: string;
    dropIdBigInt: bigint;
    token: string;
    recipientHint: string;
    isActive: boolean;
    createdAtMs: number;
    updatedAtMs: number;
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

export interface DeveloperProofLink {
    label: string;
    url: string;
}

export interface DeveloperGameAssignmentRow {
    id: string;
    idBigInt: bigint;
    assignmentKey: string;
    userId: string;
    gameUid: string;
    sheetKind: SheetKind;
    gameSlug: string;
    gameTitle: string;
    roleInGame: 'owner' | 'collaborator';
    isActive: boolean;
    sourceClaimId: string;
    assignedBy: string;
    notes: string;
    createdAtMs: number;
    updatedAtMs: number;
}

export interface DeveloperAuthorshipClaimRow {
    id: string;
    idBigInt: bigint;
    requesterId: string;
    requesterName: string;
    requesterEmail: string;
    gameUid: string;
    sheetKind: SheetKind;
    gameSlug: string;
    gameTitle: string;
    claimedStudioName: string;
    claimedStudioUid: string;
    linkedStudioUid: string;
    claimRole: 'owner' | 'collaborator';
    proofLinks: DeveloperProofLink[];
    message: string;
    status: 'pending' | 'approved' | 'rejected' | 'cancelled';
    reviewNotes: string;
    reviewedBy: string;
    assignedRoleGranted: boolean;
    createdAtMs: number;
    updatedAtMs: number;
}

export interface DeveloperStudioSocialLink {
    platform: string;
    url: string;
}

export interface DeveloperStudioRow {
    uid: string;
    handle: string;
    name: string;
    normalizedName: string;
    studioKind: 'studio' | 'indie' | 'team' | 'collective';
    bio: string;
    logoUrl: string;
    bannerUrl: string;
    websiteUrl: string;
    country: string;
    socials: DeveloperStudioSocialLink[];
    isVerified: boolean;
    updatedAtMs: number;
    createdAtMs: number;
}

export interface DeveloperStudioGameRow {
    id: string;
    idBigInt: bigint;
    linkKey: string;
    studioUid: string;
    gameUid: string;
    sheetKind: SheetKind;
    gameSlug: string;
    gameTitle: string;
    creditRole: 'developer' | 'co_developer' | 'publisher';
    updatedAtMs: number;
}

export interface DeveloperStudioMemberRow {
    id: string;
    idBigInt: bigint;
    membershipKey: string;
    studioUid: string;
    userId: string;
    memberRole: 'owner' | 'member';
    isActive: boolean;
    sourceClaimId: string;
    notes: string;
    createdAtMs: number;
    updatedAtMs: number;
}

export interface DeveloperGameEditRequestRow {
    id: string;
    idBigInt: bigint;
    developerId: string;
    developerName: string;
    catalogGameId: string;
    catalogGameIdBigInt: bigint;
    gameUid: string;
    sheetKind: SheetKind;
    gameSlug: string;
    gameTitle: string;
    baseRecord: CatalogGameRecord;
    proposedRecord: CatalogGameRecord;
    changedFields: string[];
    changeSummary: string;
    status: 'pending_review' | 'approved_cached' | 'rejected' | 'cancelled';
    reviewNotes: string;
    reviewedBy: string;
    createdAtMs: number;
    updatedAtMs: number;
}

export interface CatalogSummarySnapshot {
    dirtyCount: number;
    conflictCount: number;
    activeSyncCount: number;
}

export type JamPublicationStatus =
    | 'draft'
    | 'pending_review'
    | 'published'
    | 'rejected'
    | 'archived';

export type JamEventLifecycleStatus =
    | 'upcoming'
    | 'open'
    | 'active'
    | 'voting'
    | 'ended';

export interface JamEventAdminRow {
    id: string;
    idBigInt: bigint;
    slugEditionKey: string;
    slug: string;
    edition: string;
    ownerId: string;
    publicationStatus: JamPublicationStatus;
    isPublished: boolean;
    eventStatus: JamEventLifecycleStatus;
    isFeatured: boolean;
    sortPriority: number;
    name: string;
    shortName: string;
    tagline: string;
    organizerName: string;
    platform: string;
    startDateIso: string;
    endDateIso: string;
    registrationOpenIso: string;
    registrationCloseIso: string;
    registrationUrl: string;
    registrationLabel: string;
    submissionUrl: string;
    onlineUrl: string;
    heroImage: string;
    heroGradient: string;
    logoUrl: string;
    accentColor: string;
    accentTextColor: string;
    isCharity: boolean;
    donationUrl: string;
    donationGoal: string;
    attendanceMode: string;
    locationVenue: string;
    locationAddress: string;
    locationCity: string;
    locationState: string;
    locationCountry: string;
    jamOrgUid: string;
    gamesTitle: string;
    gamesSubtitle: string;
    statsJson: string;
    sectionsJson: string;
    changeSummary: string;
    reviewNotes: string;
    reviewedBy: string;
    reviewedAtMs: number;
    updatedBy: string;
    createdAtMs: number;
    updatedAtMs: number;
    publishedAtMs: number;
}

export interface JamOrganizerAdminRow {
    id: string;
    idBigInt: bigint;
    assignmentKey: string;
    jamId: string;
    jamIdBigInt: bigint;
    userId: string;
    role: 'co_organizer' | 'editor';
    addedBy: string;
    createdAtMs: number;
}

export interface JamPublishedSnapshotRow {
    jamId: string;
    jamIdBigInt: bigint;
    slugEditionKey: string;
    slug: string;
    edition: string;
    ownerId: string;
    eventStatus: JamEventLifecycleStatus;
    isFeatured: boolean;
    sortPriority: number;
    name: string;
    shortName: string;
    tagline: string;
    organizerName: string;
    platform: string;
    startDateIso: string;
    endDateIso: string;
    registrationOpenIso: string;
    registrationCloseIso: string;
    registrationUrl: string;
    registrationLabel: string;
    submissionUrl: string;
    onlineUrl: string;
    heroImage: string;
    heroGradient: string;
    logoUrl: string;
    accentColor: string;
    accentTextColor: string;
    isCharity: boolean;
    donationUrl: string;
    donationGoal: string;
    attendanceMode: string;
    locationVenue: string;
    locationAddress: string;
    locationCity: string;
    locationState: string;
    locationCountry: string;
    jamOrgUid: string;
    gamesTitle: string;
    gamesSubtitle: string;
    statsJson: string;
    sectionsJson: string;
    publishedAtMs: number;
    updatedAtMs: number;
}

export type BackofficeSubscriptionDomain =
    | 'catalogGames'
    | 'syncJobs'
    | 'developerStudios'
    | 'blogComments'
    | 'jamPublishedSnapshots';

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
    patchNotes: PatchNoteRow[];
    communityBanners: CommunityBannerRow[];
    newsletterSubscribers: NewsletterSubscriberRow[];
    lootDrops: LootKeyDropRow[];
    lootClaims: LootKeyClaimRow[];
    lootCampaigns: LootCampaignRow[];
    lootMagicLinks: LootMagicLinkRow[];
    gameStats: GameStatsRow[];
    profiles: PlayerProfileRow[];
    fireflies: FireflyRow[];
    auditLogs: AuditLogRow[];
    catalogSummary: CatalogSummarySnapshot;
    catalogGames: CatalogGameRow[];
    gameSubmissions: GameSubmissionRow[];
    syncJobs: CatalogSyncJobRow[];
    jamCollections: JamCollectionRow[];
    developerAssignments: DeveloperGameAssignmentRow[];
    developerClaims: DeveloperAuthorshipClaimRow[];
    developerEditRequests: DeveloperGameEditRequestRow[];
    developerStudios: DeveloperStudioRow[];
    developerStudioGames: DeveloperStudioGameRow[];
    developerStudioMembers: DeveloperStudioMemberRow[];
    jamEvents: JamEventAdminRow[];
    jamOrganizers: JamOrganizerAdminRow[];
    jamPublishedSnapshots: JamPublishedSnapshotRow[];
}

const EMPTY_CATALOG_SUMMARY: CatalogSummarySnapshot = {
    dirtyCount: 0,
    conflictCount: 0,
    activeSyncCount: 0,
};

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
    patchNotes: [],
    communityBanners: [],
    newsletterSubscribers: [],
    lootDrops: [],
    lootClaims: [],
    lootCampaigns: [],
    lootMagicLinks: [],
    gameStats: [],
    profiles: [],
    fireflies: [],
    auditLogs: [],
    catalogSummary: EMPTY_CATALOG_SUMMARY,
    catalogGames: [],
    gameSubmissions: [],
    syncJobs: [],
    jamCollections: [],
    developerAssignments: [],
    developerClaims: [],
    developerEditRequests: [],
    developerStudios: [],
    developerStudioGames: [],
    developerStudioMembers: [],
    jamEvents: [],
    jamOrganizers: [],
    jamPublishedSnapshots: [],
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

type SnapshotTableKey =
    | 'rbacRole'
    | 'myRoles'
    | 'myPermissions'
    | 'adminUsers'
    | 'adminUserRoles'
    | 'adminUserPermissions'
    | 'siteConfig'
    | 'blogPost'
    | 'blogComment'
    | 'patchNote'
    | 'communityBanner'
    | 'adminNewsletterSubscribers'
    | 'adminLootKeyDrops'
    | 'adminLootClaims'
    | 'adminLootMedia'
    | 'adminLootCampaigns'
    | 'adminLootMagicLinks'
    | 'gameStats'
    | 'adminAuditFeed'
    | 'adminCatalogSummary'
    | 'adminCatalogGames'
    | 'adminGameSubmissions'
    | 'adminSyncJobs'
    | 'adminJamCollections'
    | 'adminDeveloperAssignments'
    | 'adminDeveloperClaims'
    | 'adminDeveloperEditRequests'
    | 'developerStudio'
    | 'developerStudioGame'
    | 'adminDeveloperStudioMembers'
    | 'adminJamEvents'
    | 'adminJamOrganizers'
    | 'jamEventPublished';

function readRoles(conn: DbConnection): {
    roles: RbacRoleRow[];
    rolesBySlug: Record<string, RbacRoleRow>;
} {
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
    return { roles, rolesBySlug };
}

function readMyRoleSlugs(conn: DbConnection): string[] {
    return Array.from(conn.db.myRoles.iter()).map((r) => String(r.roleSlug));
}

function readMyPermissionOverrides(conn: DbConnection): UserPermissionOverrideRow[] {
    return Array.from(conn.db.myPermissions.iter()).map((r) => ({
        id: String(r.id),
        userId: idHex(r.userId),
        permission: String(r.permission),
        enabled: Boolean(r.enabled),
        grantedBy: idHex(r.grantedBy),
        updatedAtMs: microsToMs(r.updatedAt),
    }));
}

function readAdminUsers(conn: DbConnection): AdminUserRow[] {
    return Array.from(conn.db.adminUsers.iter())
        .map((r) => ({
            id: idHex(r.id),
            subject: String(r.subject),
            email: String(r.email),
            name: String(r.name),
            picture: String(r.picture),
            lastLoginAtMs: microsToMs(r.lastLoginAt),
        }))
        .sort((a, b) => b.lastLoginAtMs - a.lastLoginAtMs);
}

function readAdminUserRoles(conn: DbConnection): UserRoleAssignmentRow[] {
    return Array.from(conn.db.adminUserRoles.iter()).map((r) => ({
        id: String(r.id),
        userId: idHex(r.userId),
        roleSlug: String(r.roleSlug),
        assignedBy: idHex(r.assignedBy),
        createdAtMs: microsToMs(r.createdAt),
    }));
}

function readAdminUserPermissions(conn: DbConnection): UserPermissionOverrideRow[] {
    return Array.from(conn.db.adminUserPermissions.iter()).map((r) => ({
        id: String(r.id),
        userId: idHex(r.userId),
        permission: String(r.permission),
        enabled: Boolean(r.enabled),
        grantedBy: idHex(r.grantedBy),
        updatedAtMs: microsToMs(r.updatedAt),
    }));
}

function readSiteConfigs(conn: DbConnection): SiteConfigRow[] {
    return Array.from(conn.db.siteConfig.iter())
        .map((r) => ({
            key: String(r.key),
            category: String(r.category),
            valueJson: String(r.valueJson),
            description: String(r.description),
            updatedBy: idHex(r.updatedBy),
            updatedAtMs: microsToMs(r.updatedAt),
        }))
        .sort((a, b) => a.category.localeCompare(b.category) || a.key.localeCompare(b.key));
}

function readBlogPosts(conn: DbConnection): BlogPostRow[] {
    return Array.from(conn.db.blogPost.iter())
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
}

function readBlogComments(conn: DbConnection): BlogCommentRow[] {
    return Array.from(conn.db.blogComment.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(r.id),
            postId: String(r.postId),
            authorId: idHex(r.authorId),
            bodyMd: String(r.bodyMd),
            createdAtMs: microsToMs(r.createdAt),
        }))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

function readPatchNotes(conn: DbConnection): PatchNoteRow[] {
    return Array.from(conn.db.patchNote.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(r.id),
            slug: String(r.slug),
            version: String(r.version),
            title: String(r.title),
            summary: String(r.summary),
            category: String(r.category) as PatchNoteCategory,
            coverImage: String(r.coverImage),
            contentMd: String(r.contentMd),
            status: String(r.status) as PatchNoteStatus,
            isPinned: Boolean(r.isPinned),
            authorId: idHex(r.authorId),
            createdAtMs: microsToMs(r.createdAt),
            updatedAtMs: microsToMs(r.updatedAt),
            publishedAtMs: microsToMs(r.publishedAt),
        }))
        .sort((a, b) => {
            if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
            const timeA = a.publishedAtMs || a.updatedAtMs;
            const timeB = b.publishedAtMs || b.updatedAtMs;
            return timeB - timeA || Number(b.idBigInt - a.idBigInt);
        });
}

function readCommunityBanners(conn: DbConnection): CommunityBannerRow[] {
    return Array.from(conn.db.communityBanner.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(r.id),
            slug: String(r.slug),
            eyebrow: String(r.eyebrow ?? ''),
            title: String(r.title),
            description: String(r.description ?? ''),
            secondaryText: String(r.secondaryText ?? ''),
            ctaLabel: String(r.ctaLabel),
            ctaUrl: String(r.ctaUrl),
            isExternal: Boolean(r.isExternal),
            iconKey: String(r.iconKey || 'globe'),
            accentColor: String(r.accentColor || '#FFD02B'),
            accentSecondary: String(r.accentSecondary ?? ''),
            backgroundImage: String(r.backgroundImage ?? ''),
            sortOrder: Number(r.sortOrder ?? 0),
            isEnabled: Boolean(r.isEnabled),
            updatedBy: idHex(r.updatedBy),
            createdAtMs: microsToMs(r.createdAt),
            updatedAtMs: microsToMs(r.updatedAt),
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder || Number(a.idBigInt - b.idBigInt));
}

function readNewsletterSubscribers(conn: DbConnection): NewsletterSubscriberRow[] {
    return Array.from(conn.db.adminNewsletterSubscribers.iter())
        .map((r) => {
            const rawStatus = String(r.status || 'active');
            const status: NewsletterSubscriberStatus =
                rawStatus === 'unsubscribed' || rawStatus === 'bounced' ? rawStatus : 'active';
            const parsedTags = parseJsonSafe<unknown[]>(String(r.tagsJson ?? '[]'), []);
            const tags = Array.isArray(parsedTags)
                ? parsedTags.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
                : [];
            return {
                id: String(r.id),
                idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(r.id),
                email: String(r.email),
                status,
                source: String(r.source || 'footer'),
                locale: String(r.locale || 'es'),
                tags,
                notes: String(r.notes ?? ''),
                externalProvider: String(r.externalProvider ?? ''),
                externalContactId: String(r.externalContactId ?? ''),
                lastSyncedAtMs: microsToMs(r.lastSyncedAt),
                subscribedBy: idHex(r.subscribedBy),
                createdAtMs: microsToMs(r.createdAt),
                updatedAtMs: microsToMs(r.updatedAt),
                unsubscribedAtMs: microsToMs(r.unsubscribedAt),
            };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs || Number(b.idBigInt - a.idBigInt));
}

function normalizeLootPlatform(raw: unknown): LootRedeemPlatform {
    const val = String(raw || 'steam').toLowerCase();
    if (
        val === 'steam' ||
        val === 'epic' ||
        val === 'gog' ||
        val === 'itch' ||
        val === 'playstation' ||
        val === 'xbox' ||
        val === 'nintendo' ||
        val === 'other'
    ) {
        return val;
    }
    return 'steam';
}

function normalizeLootStatus(raw: unknown): LootDropStatus {
    const val = String(raw || 'active').toLowerCase();
    if (val === 'claimed' || val === 'disabled' || val === 'expired') {
        return val;
    }
    return 'active';
}

function readLootMediaMap(conn: DbConnection): Map<string, string> {
    const map = new Map<string, string>();
    const tbl = (conn.db as unknown as {
        adminLootMedia?: { iter: () => Iterable<{ dropId: unknown; prizeLogoUrl?: unknown }> };
    }).adminLootMedia;
    if (!tbl) return map;
    for (const row of tbl.iter()) {
        map.set(String(row.dropId), String(row.prizeLogoUrl ?? '').trim());
    }
    return map;
}

function readLootDrops(conn: DbConnection): LootKeyDropRow[] {
    const mediaMap = readLootMediaMap(conn);
    return Array.from(conn.db.adminLootKeyDrops.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(r.id),
            hostGameSlug: String(r.hostGameSlug),
            hostGameTitle: String(r.hostGameTitle),
            prizeTitle: String(r.prizeTitle),
            prizeImageUrl: String(r.prizeImageUrl ?? ''),
            prizeLogoUrl: mediaMap.get(String(r.id)) ?? '',
            serialKey: String(r.serialKey),
            redeemPlatform: normalizeLootPlatform(r.redeemPlatform),
            redeemUrl: String(r.redeemUrl ?? ''),
            claimMessage: String(r.claimMessage ?? ''),
            cardColor: String(r.cardColor || '#FFD02B'),
            teaserLabel: String(r.teaserLabel || 'Carcasa Misteriosa'),
            campaignLabel: String(r.campaignLabel ?? ''),
            clicksRequired: Number(r.clicksRequired ?? 5),
            isEnabled: Boolean(r.isEnabled),
            status: normalizeLootStatus(r.status),
            expiresAtMs: Number(r.expiresAtMs ?? 0n),
            claimedByHex: String(r.claimedByHex ?? ''),
            claimedByName: String(r.claimedByName ?? ''),
            claimedAtMs: microsToMs(r.claimedAt),
            createdAtMs: microsToMs(r.createdAt),
            updatedAtMs: microsToMs(r.updatedAt),
        }))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs || Number(b.idBigInt - a.idBigInt));
}

function readLootClaims(conn: DbConnection): LootKeyClaimRow[] {
    const mediaMap = readLootMediaMap(conn);
    return Array.from(conn.db.adminLootClaims.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(r.id),
            dropId: String(r.dropId),
            hostGameSlug: String(r.hostGameSlug),
            hostGameTitle: String(r.hostGameTitle),
            claimerId: idHex(r.claimerId),
            claimerName: String(r.claimerName),
            prizeTitle: String(r.prizeTitle),
            prizeImageUrl: String(r.prizeImageUrl ?? ''),
            prizeLogoUrl: mediaMap.get(String(r.dropId)) ?? '',
            serialKey: String(r.serialKey),
            redeemPlatform: normalizeLootPlatform(r.redeemPlatform),
            redeemUrl: String(r.redeemUrl ?? ''),
            claimMessage: String(r.claimMessage ?? ''),
            cardColor: String(r.cardColor || '#FFD02B'),
            clicksRequired: Number(r.clicksRequired ?? 5),
            expiresAtMs: Number(r.expiresAtMs ?? 0n),
            claimedAtMs: microsToMs(r.claimedAt),
            openedAtMs: microsToMs(r.openedAt),
        }))
        .sort((a, b) => b.claimedAtMs - a.claimedAtMs || Number(b.idBigInt - a.idBigInt));
}

function readLootCampaigns(conn: DbConnection): LootCampaignRow[] {
    const tbl = (conn.db as unknown as {
        adminLootCampaigns?: {
            iter: () => Iterable<{
                id: unknown;
                slug?: unknown;
                name?: unknown;
                description?: unknown;
                isActive?: unknown;
                createdAt?: unknown;
                updatedAt?: unknown;
            }>;
        };
    }).adminLootCampaigns;
    if (!tbl) return [];
    return Array.from(tbl.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(String(r.id ?? 0)),
            slug: String(r.slug ?? ''),
            name: String(r.name ?? ''),
            description: String(r.description ?? ''),
            isActive: Boolean(r.isActive),
            createdAtMs: microsToMs(r.createdAt),
            updatedAtMs: microsToMs(r.updatedAt),
        }))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs || a.name.localeCompare(b.name));
}

function readLootMagicLinks(conn: DbConnection): LootMagicLinkRow[] {
    const tbl = (conn.db as unknown as {
        adminLootMagicLinks?: {
            iter: () => Iterable<{
                dropId: unknown;
                token?: unknown;
                recipientHint?: unknown;
                isActive?: unknown;
                createdAt?: unknown;
                updatedAt?: unknown;
            }>;
        };
    }).adminLootMagicLinks;
    if (!tbl) return [];
    return Array.from(tbl.iter()).map((r) => ({
        dropId: String(r.dropId),
        dropIdBigInt: typeof r.dropId === 'bigint' ? r.dropId : BigInt(String(r.dropId ?? 0)),
        token: String(r.token ?? ''),
        recipientHint: String(r.recipientHint ?? ''),
        isActive: Boolean(r.isActive),
        createdAtMs: microsToMs(r.createdAt),
        updatedAtMs: microsToMs(r.updatedAt),
    }));
}

function readGameStats(conn: DbConnection): GameStatsRow[] {
    return Array.from(conn.db.gameStats.iter())
        .map((r) => ({
            gameSlug: String(r.gameSlug),
            totalHearts: Number(r.totalHearts ?? 0n),
            totalVisits: Number(r.totalVisits ?? 0n),
        }))
        .sort((a, b) => b.totalVisits - a.totalVisits);
}

function readCatalogSummary(conn: DbConnection): CatalogSummarySnapshot {
    const tbl = (conn.db as unknown as {
        adminCatalogSummary?: {
            iter: () => Iterable<{
                dirtyCount?: unknown;
                conflictCount?: unknown;
                activeSyncCount?: unknown;
            }>;
        };
    }).adminCatalogSummary;
    if (!tbl) return EMPTY_CATALOG_SUMMARY;
    for (const r of tbl.iter()) {
        return {
            dirtyCount: Number(r.dirtyCount ?? 0),
            conflictCount: Number(r.conflictCount ?? 0),
            activeSyncCount: Number(r.activeSyncCount ?? 0),
        };
    }
    return EMPTY_CATALOG_SUMMARY;
}

function readAuditLogs(conn: DbConnection): AuditLogRow[] {
    return Array.from(conn.db.adminAuditFeed.iter())
        .map((r) => ({
            id: String(r.id),
            actorId: idHex(r.actorId),
            action: String(r.action),
            target: String(r.target),
            detailsJson: String(r.detailsJson),
            createdAtMs: microsToMs(r.createdAt),
        }))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

function readCatalogGames(conn: DbConnection): CatalogGameRow[] {
    return Array.from(conn.db.adminCatalogGames.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(r.id),
            sheetKind: (String(r.sheetKind) === 'jams' ? 'jams' : 'main') as SheetKind,
            sheetUid: String(r.sheetUid ?? '').trim(),
            sheetRowNumber: Number(r.sheetRowNumber ?? 0),
            title: String(r.title),
            slug: String(r.slug),
            syncState: String(r.syncState) as SyncState,
            sheetRowHash: String(r.sheetRowHash),
            baseRecord: parseCatalogRecord(String(r.baseSheetJson)),
            workingRecord: parseCatalogRecord(String(r.workingCopyJson)),
            dirtyFields: parseJsonSafe<string[]>(String(r.dirtyFieldsJson), []),
            warnings: parseJsonSafe<string[]>(String(r.enrichmentWarningsJson), []),
            lastError: String(r.lastError ?? ''),
            updatedBy: idHex(r.updatedBy),
            lastPulledAtMs: microsToMs(r.lastPulledAt),
            updatedAtMs: microsToMs(r.updatedAt),
        }))
        .sort((a, b) => a.title.localeCompare(b.title));
}

function readGameSubmissions(conn: DbConnection): GameSubmissionRow[] {
    return Array.from(conn.db.adminGameSubmissions.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(r.id),
            source: String(r.source),
            sourceRef: String(r.sourceRef),
            targetSheet: (String(r.targetSheet) === 'jams' ? 'jams' : 'main') as SheetKind,
            status: String(r.status) as SubmissionStatus,
            title: String(r.title),
            slug: String(r.slug),
            payload: parseCatalogRecord(String(r.payloadJson)),
            duplicateWarning: parseJsonSafe<DuplicateMatch | null>(String(r.duplicateWarningJson), null),
            reviewNotes: String(r.reviewNotes ?? ''),
            submittedBy: idHex(r.submittedBy),
            reviewedBy: idHex(r.reviewedBy),
            publishedCatalogId: String(r.publishedCatalogId ?? '0'),
            createdAtMs: microsToMs(r.createdAt),
            updatedAtMs: microsToMs(r.updatedAt),
        }))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

function readSyncJobs(conn: DbConnection): CatalogSyncJobRow[] {
    return Array.from(conn.db.adminSyncJobs.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(r.id),
            triggerKind: String(r.triggerKind),
            selectedSources: parseJsonSafe<SyncSourceKey[]>(String(r.selectedSourcesJson), []),
            forceOverwrite: Boolean(r.forceOverwrite),
            dryRun: Boolean(r.dryRun),
            targetGameId: String(r.targetGameId ?? '0'),
            status: String(r.status) as CatalogSyncJobRow['status'],
            currentSource: String(r.currentSource ?? ''),
            cursorStep: Number(r.cursorStep ?? 0),
            cursorOffset: Number(r.cursorOffset ?? 0),
            totalItems: Number(r.totalItems ?? 0),
            processedItems: Number(r.processedItems ?? 0),
            updatedItems: Number(r.updatedItems ?? 0),
            failedItems: Number(r.failedItems ?? 0),
            logs: parseJsonSafe<SyncJobLogEntry[]>(String(r.logsJson), []),
            triggeredBy: idHex(r.triggeredBy),
            startedAtMs: microsToMs(r.startedAt),
            finishedAtMs: microsToMs(r.finishedAt),
        }))
        .sort((a, b) => b.startedAtMs - a.startedAtMs);
}

function readJamCollections(conn: DbConnection): JamCollectionRow[] {
    return Array.from(conn.db.adminJamCollections.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(r.id),
            name: String(r.name),
            collectionUrl: String(r.collectionUrl),
            jamOrgUid: String(r.jamOrgUid),
            jamEdition: String(r.jamEdition),
            isActive: Boolean(r.isActive),
            lastSyncedAtMs: microsToMs(r.lastSyncedAt),
            updatedAtMs: microsToMs(r.updatedAt),
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

function readDeveloperAssignments(conn: DbConnection): DeveloperGameAssignmentRow[] {
    return Array.from(conn.db.adminDeveloperAssignments.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(String(r.id ?? 0)),
            assignmentKey: String(r.assignmentKey ?? ''),
            userId: idHex(r.userId),
            gameUid: String(r.gameUid ?? ''),
            sheetKind: (String(r.sheetKind) === 'jams' ? 'jams' : 'main') as SheetKind,
            gameSlug: String(r.gameSlug ?? ''),
            gameTitle: String(r.gameTitle ?? ''),
            roleInGame: (String(r.roleInGame) === 'collaborator' ? 'collaborator' : 'owner') as 'owner' | 'collaborator',
            isActive: Boolean(r.isActive),
            sourceClaimId: String(r.sourceClaimId ?? '0'),
            assignedBy: idHex(r.assignedBy),
            notes: String(r.notes ?? ''),
            createdAtMs: microsToMs(r.createdAt),
            updatedAtMs: microsToMs(r.updatedAt),
        }))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs || a.gameTitle.localeCompare(b.gameTitle));
}

function readDeveloperClaims(conn: DbConnection): DeveloperAuthorshipClaimRow[] {
    return Array.from(conn.db.adminDeveloperClaims.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(String(r.id ?? 0)),
            requesterId: idHex(r.requesterId),
            requesterName: String(r.requesterName ?? ''),
            requesterEmail: String(r.requesterEmail ?? ''),
            gameUid: String(r.gameUid ?? ''),
            sheetKind: (String(r.sheetKind) === 'jams' ? 'jams' : 'main') as SheetKind,
            gameSlug: String(r.gameSlug ?? ''),
            gameTitle: String(r.gameTitle ?? ''),
            claimedStudioName: String(r.claimedStudioName ?? ''),
            claimedStudioUid: String(r.claimedStudioUid ?? ''),
            linkedStudioUid: String(r.linkedStudioUid ?? ''),
            claimRole: (String(r.claimRole) === 'collaborator' ? 'collaborator' : 'owner') as 'owner' | 'collaborator',
            proofLinks: parseJsonSafe<DeveloperProofLink[]>(String(r.proofLinksJson ?? '[]'), []),
            message: String(r.message ?? ''),
            status: String(r.status) as DeveloperAuthorshipClaimRow['status'],
            reviewNotes: String(r.reviewNotes ?? ''),
            reviewedBy: idHex(r.reviewedBy),
            assignedRoleGranted: Boolean(r.assignedRoleGranted),
            createdAtMs: microsToMs(r.createdAt),
            updatedAtMs: microsToMs(r.updatedAt),
        }))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

function readDeveloperEditRequests(conn: DbConnection): DeveloperGameEditRequestRow[] {
    return Array.from(conn.db.adminDeveloperEditRequests.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(String(r.id ?? 0)),
            developerId: idHex(r.developerId),
            developerName: String(r.developerName ?? ''),
            catalogGameId: String(r.catalogGameId ?? '0'),
            catalogGameIdBigInt: typeof r.catalogGameId === 'bigint' ? r.catalogGameId : BigInt(String(r.catalogGameId ?? 0)),
            gameUid: String(r.gameUid ?? ''),
            sheetKind: (String(r.sheetKind) === 'jams' ? 'jams' : 'main') as SheetKind,
            gameSlug: String(r.gameSlug ?? ''),
            gameTitle: String(r.gameTitle ?? ''),
            baseRecord: parseCatalogRecord(String(r.baseSnapshotJson ?? '{}')),
            proposedRecord: parseCatalogRecord(String(r.proposedRecordJson ?? '{}')),
            changedFields: parseJsonSafe<string[]>(String(r.changedFieldsJson ?? '[]'), []),
            changeSummary: String(r.changeSummary ?? ''),
            status: String(r.status) as DeveloperGameEditRequestRow['status'],
            reviewNotes: String(r.reviewNotes ?? ''),
            reviewedBy: idHex(r.reviewedBy),
            createdAtMs: microsToMs(r.createdAt),
            updatedAtMs: microsToMs(r.updatedAt),
        }))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

function readDeveloperStudios(conn: DbConnection): DeveloperStudioRow[] {
    return Array.from(conn.db.developerStudio.iter())
        .map((r) => ({
            uid: String(r.uid ?? ''),
            handle: String(r.handle ?? ''),
            name: String(r.name ?? ''),
            normalizedName: String(r.normalizedName ?? ''),
            studioKind: (String(r.studioKind) === 'indie' || String(r.studioKind) === 'team' || String(r.studioKind) === 'collective'
                ? String(r.studioKind)
                : 'studio') as DeveloperStudioRow['studioKind'],
            bio: String(r.bio ?? ''),
            logoUrl: String(r.logoUrl ?? ''),
            bannerUrl: String(r.bannerUrl ?? ''),
            websiteUrl: String(r.websiteUrl ?? ''),
            country: String(r.country ?? 'Venezuela'),
            socials: parseJsonSafe<DeveloperStudioSocialLink[]>(String(r.socialsJson ?? '[]'), []),
            isVerified: Boolean(r.isVerified),
            createdAtMs: microsToMs(r.createdAt),
            updatedAtMs: microsToMs(r.updatedAt),
        }))
        .sort((a, b) => Number(b.isVerified) - Number(a.isVerified) || a.name.localeCompare(b.name));
}

function readDeveloperStudioGames(conn: DbConnection): DeveloperStudioGameRow[] {
    return Array.from(conn.db.developerStudioGame.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(String(r.id ?? 0)),
            linkKey: String(r.linkKey ?? ''),
            studioUid: String(r.studioUid ?? ''),
            gameUid: String(r.gameUid ?? ''),
            sheetKind: (String(r.sheetKind) === 'jams' ? 'jams' : 'main') as SheetKind,
            gameSlug: String(r.gameSlug ?? ''),
            gameTitle: String(r.gameTitle ?? ''),
            creditRole: (String(r.creditRole) === 'co_developer' || String(r.creditRole) === 'publisher'
                ? String(r.creditRole)
                : 'developer') as DeveloperStudioGameRow['creditRole'],
            updatedAtMs: microsToMs(r.updatedAt),
        }))
        .sort((a, b) => a.gameTitle.localeCompare(b.gameTitle));
}

function readDeveloperStudioMembers(conn: DbConnection): DeveloperStudioMemberRow[] {
    return Array.from(conn.db.adminDeveloperStudioMembers.iter())
        .map((r) => ({
            id: String(r.id),
            idBigInt: typeof r.id === 'bigint' ? r.id : BigInt(String(r.id ?? 0)),
            membershipKey: String(r.membershipKey ?? ''),
            studioUid: String(r.studioUid ?? ''),
            userId: idHex(r.userId),
            memberRole: (String(r.memberRole) === 'member' ? 'member' : 'owner') as 'owner' | 'member',
            isActive: Boolean(r.isActive),
            sourceClaimId: String(r.sourceClaimId ?? '0'),
            notes: String(r.notes ?? ''),
            createdAtMs: microsToMs(r.createdAt),
            updatedAtMs: microsToMs(r.updatedAt),
        }))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

function normalizeJamPublicationStatus(raw: unknown): JamPublicationStatus {
    const val = String(raw || 'draft').toLowerCase();
    if (
        val === 'pending_review' ||
        val === 'published' ||
        val === 'rejected' ||
        val === 'archived'
    ) {
        return val;
    }
    return 'draft';
}

function normalizeJamEventStatus(raw: unknown): JamEventLifecycleStatus {
    const val = String(raw || 'upcoming').toLowerCase();
    if (val === 'open' || val === 'active' || val === 'voting' || val === 'ended') {
        return val;
    }
    return 'upcoming';
}

function readJamEvents(conn: DbConnection): JamEventAdminRow[] {
    const tbl = (conn.db as unknown as {
        adminJamEvents?: { iter: () => Iterable<Record<string, unknown>> };
    }).adminJamEvents;
    if (!tbl) return [];
    return Array.from(tbl.iter())
        .map((r) => {
            const rawId = r.id;
            const idBigInt = typeof rawId === 'bigint' ? rawId : BigInt(String(rawId ?? 0));
            return {
                id: idBigInt.toString(),
                idBigInt,
                slugEditionKey: String(r.slugEditionKey ?? ''),
                slug: String(r.slug ?? ''),
                edition: String(r.edition ?? ''),
                ownerId: idHex(r.ownerId),
                publicationStatus: normalizeJamPublicationStatus(r.publicationStatus),
                isPublished: Boolean(r.isPublished),
                eventStatus: normalizeJamEventStatus(r.eventStatus),
                isFeatured: Boolean(r.isFeatured),
                sortPriority: Number(r.sortPriority ?? 0),
                name: String(r.name ?? ''),
                shortName: String(r.shortName ?? ''),
                tagline: String(r.tagline ?? ''),
                organizerName: String(r.organizerName ?? ''),
                platform: String(r.platform ?? ''),
                startDateIso: String(r.startDateIso ?? ''),
                endDateIso: String(r.endDateIso ?? ''),
                registrationOpenIso: String(r.registrationOpenIso ?? ''),
                registrationCloseIso: String(r.registrationCloseIso ?? ''),
                registrationUrl: String(r.registrationUrl ?? ''),
                registrationLabel: String(r.registrationLabel ?? ''),
                submissionUrl: String(r.submissionUrl ?? ''),
                onlineUrl: String(r.onlineUrl ?? ''),
                heroImage: String(r.heroImage ?? ''),
                heroGradient: String(r.heroGradient ?? ''),
                logoUrl: String(r.logoUrl ?? ''),
                accentColor: String(r.accentColor ?? '#FFD02B'),
                accentTextColor: String(r.accentTextColor ?? '#111216'),
                isCharity: Boolean(r.isCharity),
                donationUrl: String(r.donationUrl ?? ''),
                donationGoal: String(r.donationGoal ?? ''),
                attendanceMode: String(r.attendanceMode ?? 'online'),
                locationVenue: String(r.locationVenue ?? ''),
                locationAddress: String(r.locationAddress ?? ''),
                locationCity: String(r.locationCity ?? ''),
                locationState: String(r.locationState ?? ''),
                locationCountry: String(r.locationCountry ?? 'VE'),
                jamOrgUid: String(r.jamOrgUid ?? ''),
                gamesTitle: String(r.gamesTitle ?? ''),
                gamesSubtitle: String(r.gamesSubtitle ?? ''),
                statsJson: String(r.statsJson ?? '{}'),
                sectionsJson: String(r.sectionsJson ?? '{"version":1,"sections":[]}'),
                changeSummary: String(r.changeSummary ?? ''),
                reviewNotes: String(r.reviewNotes ?? ''),
                reviewedBy: idHex(r.reviewedBy),
                reviewedAtMs: microsToMs(r.reviewedAt),
                updatedBy: idHex(r.updatedBy),
                createdAtMs: microsToMs(r.createdAt),
                updatedAtMs: microsToMs(r.updatedAt),
                publishedAtMs: microsToMs(r.publishedAt),
            };
        })
        .sort((a, b) => {
            const aPending = a.publicationStatus === 'pending_review' ? 1 : 0;
            const bPending = b.publicationStatus === 'pending_review' ? 1 : 0;
            if (aPending !== bPending) return bPending - aPending;
            return b.updatedAtMs - a.updatedAtMs || Number(b.idBigInt - a.idBigInt);
        });
}

function readJamOrganizers(conn: DbConnection): JamOrganizerAdminRow[] {
    const tbl = (conn.db as unknown as {
        adminJamOrganizers?: { iter: () => Iterable<Record<string, unknown>> };
    }).adminJamOrganizers;
    if (!tbl) return [];
    return Array.from(tbl.iter())
        .map((r) => {
            const rawId = r.id;
            const idBigInt = typeof rawId === 'bigint' ? rawId : BigInt(String(rawId ?? 0));
            const rawJamId = r.jamId;
            const jamIdBigInt =
                typeof rawJamId === 'bigint' ? rawJamId : BigInt(String(rawJamId ?? 0));
            const roleRaw = String(r.role ?? 'co_organizer').toLowerCase();
            return {
                id: idBigInt.toString(),
                idBigInt,
                assignmentKey: String(r.assignmentKey ?? ''),
                jamId: jamIdBigInt.toString(),
                jamIdBigInt,
                userId: idHex(r.userId),
                role: (roleRaw === 'editor' ? 'editor' : 'co_organizer') as 'co_organizer' | 'editor',
                addedBy: idHex(r.addedBy),
                createdAtMs: microsToMs(r.createdAt),
            };
        })
        .sort(
            (a, b) =>
                a.jamId.localeCompare(b.jamId) ||
                a.role.localeCompare(b.role) ||
                a.createdAtMs - b.createdAtMs
        );
}

function readJamPublishedSnapshots(conn: DbConnection): JamPublishedSnapshotRow[] {
    const tbl = (conn.db as unknown as {
        jamEventPublished?: { iter: () => Iterable<Record<string, unknown>> };
    }).jamEventPublished;
    if (!tbl) return [];
    return Array.from(tbl.iter())
        .map((r) => {
            const rawJamId = r.jamId;
            const jamIdBigInt =
                typeof rawJamId === 'bigint' ? rawJamId : BigInt(String(rawJamId ?? 0));
            return {
                jamId: jamIdBigInt.toString(),
                jamIdBigInt,
                slugEditionKey: String(r.slugEditionKey ?? ''),
                slug: String(r.slug ?? ''),
                edition: String(r.edition ?? ''),
                ownerId: idHex(r.ownerId),
                eventStatus: normalizeJamEventStatus(r.eventStatus),
                isFeatured: Boolean(r.isFeatured),
                sortPriority: Number(r.sortPriority ?? 0),
                name: String(r.name ?? ''),
                shortName: String(r.shortName ?? ''),
                tagline: String(r.tagline ?? ''),
                organizerName: String(r.organizerName ?? ''),
                platform: String(r.platform ?? ''),
                startDateIso: String(r.startDateIso ?? ''),
                endDateIso: String(r.endDateIso ?? ''),
                registrationOpenIso: String(r.registrationOpenIso ?? ''),
                registrationCloseIso: String(r.registrationCloseIso ?? ''),
                registrationUrl: String(r.registrationUrl ?? ''),
                registrationLabel: String(r.registrationLabel ?? ''),
                submissionUrl: String(r.submissionUrl ?? ''),
                onlineUrl: String(r.onlineUrl ?? ''),
                heroImage: String(r.heroImage ?? ''),
                heroGradient: String(r.heroGradient ?? ''),
                logoUrl: String(r.logoUrl ?? ''),
                accentColor: String(r.accentColor ?? '#FFD02B'),
                accentTextColor: String(r.accentTextColor ?? '#111216'),
                isCharity: Boolean(r.isCharity),
                donationUrl: String(r.donationUrl ?? ''),
                donationGoal: String(r.donationGoal ?? ''),
                attendanceMode: String(r.attendanceMode ?? 'online'),
                locationVenue: String(r.locationVenue ?? ''),
                locationAddress: String(r.locationAddress ?? ''),
                locationCity: String(r.locationCity ?? ''),
                locationState: String(r.locationState ?? ''),
                locationCountry: String(r.locationCountry ?? 'VE'),
                jamOrgUid: String(r.jamOrgUid ?? ''),
                gamesTitle: String(r.gamesTitle ?? ''),
                gamesSubtitle: String(r.gamesSubtitle ?? ''),
                statsJson: String(r.statsJson ?? '{}'),
                sectionsJson: String(r.sectionsJson ?? '{"version":1,"sections":[]}'),
                publishedAtMs: microsToMs(r.publishedAt),
                updatedAtMs: microsToMs(r.updatedAt),
            };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export const BACKOFFICE_BLOG_POST_STATUSES = ['published', 'draft', 'archived'] as const;

export function buildBackofficeSubscriptionQueries(t: typeof tables) {
    return [
        t.rbacRole.where((row) => row.isSystem.eq(true)),
        t.rbacRole.where((row) => row.isSystem.eq(false)),
        t.myRoles,
        t.myPermissions,
        t.myAccount,
        t.adminUsers,
        t.adminUserRoles,
        t.adminUserPermissions,
        t.siteConfig.where((row) => row.scope.eq('global')),
        ...BACKOFFICE_BLOG_POST_STATUSES.map((status) =>
            t.blogPost.where((row) => row.status.eq(status))
        ),
        ...BACKOFFICE_BLOG_POST_STATUSES.map((status) =>
            t.patchNote.where((row) => row.status.eq(status))
        ),
        t.communityBanner.where((row) => row.isEnabled.eq(true)),
        t.communityBanner.where((row) => row.isEnabled.eq(false)),
        t.adminNewsletterSubscribers,
        t.adminLootKeyDrops,
        t.adminLootClaims,
        t.adminLootMedia,
        t.adminLootCampaigns,
        t.adminLootMagicLinks,
        t.gameStats.where((row) => row.scope.eq('global')),
        t.adminAuditFeed,
        t.adminCatalogSummary,
        t.adminGameSubmissions,
        t.adminJamCollections,
        t.adminDeveloperAssignments,
        t.adminDeveloperClaims,
        t.adminDeveloperEditRequests,
        t.adminDeveloperStudioMembers,
        t.adminJamEvents,
        t.adminJamOrganizers,
    ];
}

export function buildBackofficeDomainSubscriptionQueries(
    t: typeof tables,
    domain: BackofficeSubscriptionDomain,
    blogPostIds: Iterable<bigint> = []
) {
    switch (domain) {
        case 'catalogGames':
            return [t.adminCatalogGames];
        case 'syncJobs':
            return [t.adminSyncJobs];
        case 'developerStudios':
            return [
                t.developerStudio.where((row) => row.isVerified.eq(true)),
                t.developerStudio.where((row) => row.isVerified.eq(false)),
                t.developerStudioGame.where((row) => row.scope.eq('global')),
            ];
        case 'blogComments': {
            const uniqueIds = Array.from(new Set(blogPostIds)).sort((a, b) =>
                a < b ? -1 : a > b ? 1 : 0
            );
            return uniqueIds.map((postId) =>
                t.blogComment.where((row) => row.postId.eq(postId))
            );
        }
        case 'jamPublishedSnapshots':
            return [t.jamEventPublished.where((row) => row.scope.eq('global'))];
    }
}

function readSnapshot(conn: DbConnection): BackofficeDataSnapshot {
    const { roles, rolesBySlug } = readRoles(conn);
    return {
        roles,
        rolesBySlug,
        myRoleSlugs: readMyRoleSlugs(conn),
        myPermissionOverrides: readMyPermissionOverrides(conn),
        adminUsers: readAdminUsers(conn),
        adminUserRoles: readAdminUserRoles(conn),
        adminUserPermissions: readAdminUserPermissions(conn),
        siteConfigs: readSiteConfigs(conn),
        blogPosts: readBlogPosts(conn),
        blogComments: readBlogComments(conn),
        patchNotes: readPatchNotes(conn),
        communityBanners: readCommunityBanners(conn),
        newsletterSubscribers: readNewsletterSubscribers(conn),
        lootDrops: readLootDrops(conn),
        lootClaims: readLootClaims(conn),
        lootCampaigns: readLootCampaigns(conn),
        lootMagicLinks: readLootMagicLinks(conn),
        gameStats: readGameStats(conn),
        profiles: [],
        fireflies: [],
        auditLogs: readAuditLogs(conn),
        catalogSummary: readCatalogSummary(conn),
        catalogGames: readCatalogGames(conn),
        gameSubmissions: readGameSubmissions(conn),
        syncJobs: readSyncJobs(conn),
        jamCollections: readJamCollections(conn),
        developerAssignments: readDeveloperAssignments(conn),
        developerClaims: readDeveloperClaims(conn),
        developerEditRequests: readDeveloperEditRequests(conn),
        developerStudios: readDeveloperStudios(conn),
        developerStudioGames: readDeveloperStudioGames(conn),
        developerStudioMembers: readDeveloperStudioMembers(conn),
        jamEvents: readJamEvents(conn),
        jamOrganizers: readJamOrganizers(conn),
        jamPublishedSnapshots: readJamPublishedSnapshots(conn),
    };
}

function applyDirtyTables(
    prev: BackofficeDataSnapshot,
    conn: DbConnection,
    dirty: ReadonlySet<SnapshotTableKey>
): BackofficeDataSnapshot {
    if (dirty.size === 0) return prev;
    const next: BackofficeDataSnapshot = { ...prev };
    if (dirty.has('rbacRole')) {
        const { roles, rolesBySlug } = readRoles(conn);
        next.roles = roles;
        next.rolesBySlug = rolesBySlug;
    }
    if (dirty.has('myRoles')) next.myRoleSlugs = readMyRoleSlugs(conn);
    if (dirty.has('myPermissions')) next.myPermissionOverrides = readMyPermissionOverrides(conn);
    if (dirty.has('adminUsers')) next.adminUsers = readAdminUsers(conn);
    if (dirty.has('adminUserRoles')) next.adminUserRoles = readAdminUserRoles(conn);
    if (dirty.has('adminUserPermissions')) next.adminUserPermissions = readAdminUserPermissions(conn);
    if (dirty.has('siteConfig')) next.siteConfigs = readSiteConfigs(conn);
    if (dirty.has('blogPost')) next.blogPosts = readBlogPosts(conn);
    if (dirty.has('blogComment')) next.blogComments = readBlogComments(conn);
    if (dirty.has('patchNote')) next.patchNotes = readPatchNotes(conn);
    if (dirty.has('communityBanner')) next.communityBanners = readCommunityBanners(conn);
    if (dirty.has('adminNewsletterSubscribers')) {
        next.newsletterSubscribers = readNewsletterSubscribers(conn);
    }
    if (dirty.has('adminLootKeyDrops') || dirty.has('adminLootMedia')) {
        next.lootDrops = readLootDrops(conn);
    }
    if (dirty.has('adminLootClaims') || dirty.has('adminLootMedia')) {
        next.lootClaims = readLootClaims(conn);
    }
    if (dirty.has('adminLootCampaigns')) {
        next.lootCampaigns = readLootCampaigns(conn);
    }
    if (dirty.has('adminLootMagicLinks')) {
        next.lootMagicLinks = readLootMagicLinks(conn);
    }
    if (dirty.has('gameStats')) next.gameStats = readGameStats(conn);
    if (dirty.has('adminAuditFeed')) next.auditLogs = readAuditLogs(conn);
    if (dirty.has('adminCatalogSummary')) next.catalogSummary = readCatalogSummary(conn);
    if (dirty.has('adminCatalogGames')) next.catalogGames = readCatalogGames(conn);
    if (dirty.has('adminGameSubmissions')) next.gameSubmissions = readGameSubmissions(conn);
    if (dirty.has('adminSyncJobs')) next.syncJobs = readSyncJobs(conn);
    if (dirty.has('adminJamCollections')) next.jamCollections = readJamCollections(conn);
    if (dirty.has('adminDeveloperAssignments')) {
        next.developerAssignments = readDeveloperAssignments(conn);
    }
    if (dirty.has('adminDeveloperClaims')) {
        next.developerClaims = readDeveloperClaims(conn);
    }
    if (dirty.has('adminDeveloperEditRequests')) {
        next.developerEditRequests = readDeveloperEditRequests(conn);
    }
    if (dirty.has('developerStudio')) {
        next.developerStudios = readDeveloperStudios(conn);
    }
    if (dirty.has('developerStudioGame')) {
        next.developerStudioGames = readDeveloperStudioGames(conn);
    }
    if (dirty.has('adminDeveloperStudioMembers')) {
        next.developerStudioMembers = readDeveloperStudioMembers(conn);
    }
    if (dirty.has('adminJamEvents')) {
        next.jamEvents = readJamEvents(conn);
    }
    if (dirty.has('adminJamOrganizers')) {
        next.jamOrganizers = readJamOrganizers(conn);
    }
    if (dirty.has('jamEventPublished')) {
        next.jamPublishedSnapshots = readJamPublishedSnapshots(conn);
    }
    return next;
}

export interface BackofficeContextValue {
    connection: DbConnection | null;
    identity: string | null;
    isConnected: boolean;
    isSynced: boolean;
    hasSyncedOnce: boolean;
    isAuthenticated: boolean;
    isAuthLoading: boolean;
    isAuthConfigured: boolean;
    authUser: AuthUserInfo | null;
    authError: string | null;
    data: BackofficeDataSnapshot;
    effectivePermissions: Set<string>;
    isAuthorized: boolean;
    can: (permission: string) => boolean;
    acquireDomain: (domain: BackofficeSubscriptionDomain) => () => void;
    login: () => Promise<void>;
    cancelLogin: () => Promise<void>;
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
    createPatchNote: (input: PatchNoteMutationInput) => Promise<void>;
    updatePatchNote: (patchId: bigint, input: PatchNoteMutationInput) => Promise<void>;
    setPatchNoteStatus: (patchId: bigint, status: PatchNoteStatus) => Promise<void>;
    deletePatchNote: (patchId: bigint) => Promise<void>;
    createCommunityBanner: (input: CommunityBannerMutationInput) => Promise<void>;
    updateCommunityBanner: (bannerId: bigint, input: CommunityBannerMutationInput) => Promise<void>;
    setCommunityBannerEnabled: (bannerId: bigint, isEnabled: boolean) => Promise<void>;
    reorderCommunityBanners: (orderedIds: bigint[]) => Promise<void>;
    deleteCommunityBanner: (bannerId: bigint) => Promise<void>;
    updateCommunityBannersSettings: (input: CommunityBannersSettingsInput) => Promise<void>;
    adminAddNewsletterSubscriber: (input: { email: string; tags: string[]; notes: string }) => Promise<void>;
    adminUpdateNewsletterSubscriber: (
        subscriberId: bigint,
        input: { status: NewsletterSubscriberStatus; tags: string[]; notes: string }
    ) => Promise<void>;
    adminDeleteNewsletterSubscriber: (subscriberId: bigint) => Promise<void>;
    adminCreateLootDrop: (input: LootDropMutationInput) => Promise<void>;
    adminUpdateLootDrop: (dropId: bigint, input: LootDropMutationInput) => Promise<void>;
    adminSetLootDropEnabled: (dropId: bigint, isEnabled: boolean) => Promise<void>;
    adminSetLootCampaignEnabled: (campaignLabel: string, isEnabled: boolean) => Promise<void>;
    adminCreateLootCampaign: (input: LootCampaignMutationInput) => Promise<void>;
    adminUpdateLootCampaign: (campaignId: bigint, input: LootCampaignMutationInput) => Promise<void>;
    adminDeleteLootCampaign: (campaignId: bigint) => Promise<void>;
    adminDeleteLootDrop: (dropId: bigint) => Promise<void>;
    adminDeleteLootClaim: (claimId: bigint) => Promise<void>;
    adminUpsertLootMagicLink: (input: {
        dropId: bigint;
        token: string;
        recipientHint: string;
        isActive: boolean;
    }) => Promise<void>;
    adminRevokeLootMagicLink: (dropId: bigint) => Promise<void>;
    adjustUserProfile: (targetHex: string, xp: bigint, level: number) => Promise<void>;
    updateGameStats: (gameSlug: string, totalHearts: bigint, totalVisits: bigint) => Promise<void>;
    // Catalog, Moderation & Google Sheets Sync
    submitGameProposal: (targetSheet: SheetKind, payload: CatalogGameRecord, source?: string) => Promise<void>;
    updateSubmissionDraft: (submissionId: bigint, targetSheet: SheetKind, payload: CatalogGameRecord, reviewNotes: string) => Promise<void>;
    rejectGameSubmission: (submissionId: bigint, reviewNotes: string) => Promise<void>;
    saveCatalogGameDraft: (catalogId: bigint, workingCopy: CatalogGameRecord) => Promise<void>;
    discardCatalogGameDraft: (catalogId: bigint) => Promise<void>;
    upsertJamCollectionSource: (input: { id: bigint; name: string; collectionUrl: string; jamOrgUid: string; jamEdition: string; isActive: boolean }) => Promise<void>;
    deleteJamCollectionSource: (id: bigint) => Promise<void>;
    cancelCatalogSyncJob: (jobId: bigint) => Promise<void>;
    updateCatalogCronConfig: (input: { enabled: boolean; intervalHours: number; sources: SyncSourceKey[]; autoTriggerStaticBuild: boolean }) => Promise<void>;
    pullSheetsToCache: (sheetScope: 'all' | 'main' | 'jams') => Promise<string>;
    enrichEntityFromStores: (entityKind: 'catalog' | 'submission', entityId: bigint, stores: string[], force: boolean) => Promise<string>;
    approveAndPublishSubmission: (submissionId: bigint, dryRun: boolean, triggerBuild: boolean) => Promise<string>;
    pushCatalogGameToSheet: (catalogId: bigint, forceOverwriteConflict: boolean, dryRun: boolean, triggerBuild: boolean) => Promise<string>;
    pushAllDirtyGamesToSheet: (sheetScope: 'all' | 'main' | 'jams', dryRun: boolean, triggerBuild: boolean) => Promise<string>;
    backfillCatalogGameUids: (sheetScope: 'all' | 'main' | 'jams', dryRun: boolean, rebuildCache: boolean) => Promise<string>;
    startMultiSourceSyncJob: (sources: SyncSourceKey[], forceOverwrite: boolean, dryRun: boolean, targetGameId?: bigint) => Promise<bigint>;
    triggerStaticBuildDispatch: (reason: string) => Promise<string>;
    // Developers & Authorship
    adminReviewDeveloperClaim: (input: {
        claimId: bigint;
        decision: 'approve' | 'reject';
        grantDeveloperRole: boolean;
        roleInGame: 'owner' | 'collaborator';
        linkStudio: boolean;
        targetStudioUid: string;
        targetStudioName: string;
        createNewStudio: boolean;
        studioMemberRole: 'owner' | 'member';
        reviewNotes: string;
    }) => Promise<void>;
    adminUpsertDeveloperStudio: (input: {
        studioUid: string;
        name: string;
        handle: string;
        studioKind: DeveloperStudioRow['studioKind'];
        bio: string;
        logoUrl: string;
        bannerUrl: string;
        websiteUrl: string;
        country: string;
        socials: DeveloperStudioSocialLink[];
        isVerified: boolean;
    }) => Promise<void>;
    adminLinkGameToStudio: (input: {
        studioUid: string;
        gameUid: string;
        sheetKind: SheetKind;
        gameSlug: string;
        gameTitle: string;
        creditRole: DeveloperStudioGameRow['creditRole'];
    }) => Promise<void>;
    adminUnlinkGameFromStudio: (linkId: bigint) => Promise<void>;
    adminAssignStudioMember: (input: {
        studioUid: string;
        targetUserHex: string;
        memberRole: 'owner' | 'member';
        grantDeveloperRole: boolean;
        notes: string;
    }) => Promise<void>;
    adminRevokeStudioMember: (membershipId: bigint, reason: string) => Promise<void>;
    adminSyncStudiosFromCatalog: () => Promise<void>;
    adminAssignGameToDeveloper: (input: {
        targetUserHex: string;
        gameUid: string;
        sheetKind: SheetKind;
        gameSlug: string;
        gameTitle: string;
        roleInGame: 'owner' | 'collaborator';
        grantDeveloperRole: boolean;
        notes: string;
    }) => Promise<void>;
    adminRevokeDeveloperGameAssignment: (assignmentId: bigint, reason: string) => Promise<void>;
    adminUpdateDeveloperEditDraft: (requestId: bigint, proposedRecord: CatalogGameRecord, reviewNotes: string) => Promise<void>;
    adminApproveDeveloperGameEdit: (requestId: bigint, proposedRecord: CatalogGameRecord, reviewNotes: string) => Promise<void>;
    adminRejectDeveloperGameEdit: (requestId: bigint, reviewNotes: string) => Promise<void>;
    // Game Jams Moderation & Governance
    adminReviewJamEvent: (input: {
        jamId: bigint;
        decision: 'approve' | 'reject';
        reviewNotes: string;
    }) => Promise<void>;
    adminSetJamPublicationStatus: (input: {
        jamId: bigint;
        publicationStatus: JamPublicationStatus;
        reviewNotes: string;
    }) => Promise<void>;
    adminUpdateJamGovernance: (input: {
        jamId: bigint;
        isFeatured: boolean;
        sortPriority: number;
        jamOrgUid: string;
    }) => Promise<void>;
    adminReassignJamOwner: (jamId: bigint, newOwnerHex: string) => Promise<void>;
    adminDeleteJamEvent: (jamId: bigint) => Promise<void>;
    adminEnsureLegacyJamsSeeded: () => Promise<void>;
    addJamOrganizer: (
        jamId: bigint,
        userIdHex: string,
        role: 'co_organizer' | 'editor'
    ) => Promise<void>;
    removeJamOrganizer: (jamId: bigint, userIdHex: string) => Promise<void>;
}

const EMPTY_SET = new Set<string>();

const BackofficeContext = createContext<BackofficeContextValue>({
    connection: null,
    identity: null,
    isConnected: false,
    isSynced: false,
    hasSyncedOnce: false,
    isAuthenticated: false,
    isAuthLoading: true,
    isAuthConfigured: false,
    authUser: null,
    authError: null,
    data: EMPTY_SNAPSHOT,
    effectivePermissions: EMPTY_SET,
    isAuthorized: false,
    can: () => false,
    acquireDomain: () => () => {},
    login: async () => {},
    cancelLogin: async () => {},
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
    createPatchNote: async () => {},
    updatePatchNote: async () => {},
    setPatchNoteStatus: async () => {},
    deletePatchNote: async () => {},
    createCommunityBanner: async () => {},
    updateCommunityBanner: async () => {},
    setCommunityBannerEnabled: async () => {},
    reorderCommunityBanners: async () => {},
    deleteCommunityBanner: async () => {},
    updateCommunityBannersSettings: async () => {},
    adminAddNewsletterSubscriber: async () => {},
    adminUpdateNewsletterSubscriber: async () => {},
    adminDeleteNewsletterSubscriber: async () => {},
    adminCreateLootDrop: async () => {},
    adminUpdateLootDrop: async () => {},
    adminSetLootDropEnabled: async () => {},
    adminSetLootCampaignEnabled: async () => {},
    adminCreateLootCampaign: async () => {},
    adminUpdateLootCampaign: async () => {},
    adminDeleteLootCampaign: async () => {},
    adminDeleteLootDrop: async () => {},
    adminDeleteLootClaim: async () => {},
    adminUpsertLootMagicLink: async () => {},
    adminRevokeLootMagicLink: async () => {},
    adjustUserProfile: async () => {},
    updateGameStats: async () => {},
    submitGameProposal: async () => {},
    updateSubmissionDraft: async () => {},
    rejectGameSubmission: async () => {},
    saveCatalogGameDraft: async () => {},
    discardCatalogGameDraft: async () => {},
    upsertJamCollectionSource: async () => {},
    deleteJamCollectionSource: async () => {},
    cancelCatalogSyncJob: async () => {},
    updateCatalogCronConfig: async () => {},
    pullSheetsToCache: async () => '{}',
    enrichEntityFromStores: async () => '{}',
    approveAndPublishSubmission: async () => '{}',
    pushCatalogGameToSheet: async () => '{}',
    pushAllDirtyGamesToSheet: async () => '{}',
    backfillCatalogGameUids: async () => '{}',
    startMultiSourceSyncJob: async () => 0n,
    triggerStaticBuildDispatch: async () => '{}',
    adminReviewDeveloperClaim: async () => {},
    adminAssignGameToDeveloper: async () => {},
    adminRevokeDeveloperGameAssignment: async () => {},
    adminUpdateDeveloperEditDraft: async () => {},
    adminApproveDeveloperGameEdit: async () => {},
    adminRejectDeveloperGameEdit: async () => {},
    adminUpsertDeveloperStudio: async () => {},
    adminLinkGameToStudio: async () => {},
    adminUnlinkGameFromStudio: async () => {},
    adminAssignStudioMember: async () => {},
    adminRevokeStudioMember: async () => {},
    adminSyncStudiosFromCatalog: async () => {},
    adminReviewJamEvent: async () => {},
    adminSetJamPublicationStatus: async () => {},
    adminUpdateJamGovernance: async () => {},
    adminReassignJamOwner: async () => {},
    adminDeleteJamEvent: async () => {},
    adminEnsureLegacyJamsSeeded: async () => {},
    addJamOrganizer: async () => {},
    removeJamOrganizer: async () => {},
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
    const [hasSyncedOnce, setHasSyncedOnce] = useState(false);
    const [data, setData] = useState<BackofficeDataSnapshot>(EMPTY_SNAPSHOT);
    const [connectionRetryTick, setConnectionRetryTick] = useState(0);

    const rafRef = useRef<number | null>(null);
    const syncedRef = useRef(false);
    const connectionRetryAttemptRef = useRef(0);
    const connectionRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const connectionGenerationRef = useRef(0);
    const retriedOidc401Ref = useRef(false);
    const authTokenRef = useRef<string | null>(null);
    const previousSessionSubRef = useRef<string | null>(null);
    const domainRefCountsRef = useRef<Record<BackofficeSubscriptionDomain, number>>({
        catalogGames: 0,
        syncJobs: 0,
        developerStudios: 0,
        blogComments: 0,
        jamPublishedSnapshots: 0,
    });
    const [activeDomainsTick, setActiveDomainsTick] = useState(0);

    const acquireDomain = useCallback((domain: BackofficeSubscriptionDomain) => {
        domainRefCountsRef.current[domain] += 1;
        if (domainRefCountsRef.current[domain] === 1) {
            setActiveDomainsTick((t) => t + 1);
        }
        let released = false;
        return () => {
            if (released) return;
            released = true;
            domainRefCountsRef.current[domain] = Math.max(0, domainRefCountsRef.current[domain] - 1);
            if (domainRefCountsRef.current[domain] === 0) {
                setActiveDomainsTick((t) => t + 1);
            }
        };
    }, []);

    const authSessionSub = authUser?.sub ?? (authToken ? '__authenticated__' : null);

    const applyOidcUser = useCallback((user: User | null) => {
        const info = extractAuthUserInfo(user);
        if (info && user?.id_token) {
            authTokenRef.current = user.id_token;
            setAuthUser((prev) => {
                if (
                    prev &&
                    prev.sub === info.sub &&
                    prev.email === info.email &&
                    prev.name === info.name &&
                    prev.picture === info.picture &&
                    prev.roles.length === info.roles.length &&
                    prev.roles.every((r, idx) => r === info.roles[idx])
                ) {
                    return prev;
                }
                return info;
            });
            setAuthToken((prev) => (prev === user.id_token ? prev : user.id_token!));
        } else {
            authTokenRef.current = null;
            setAuthUser(null);
            setAuthToken(null);
        }
    }, []);

    // Load persisted OIDC session & listen to token lifecycle events (Web + Tauri Desktop)
    useEffect(() => {
        if (!isSpacetimeAuthConfigured) {
            setIsAuthLoading(false);
            return;
        }

        if (typeof window !== 'undefined' && window.location.pathname === '/auth/silent-callback') {
            setIsAuthLoading(false);
            return;
        }

        let mounted = true;
        const manager = getUserManager();
        const oidcStorageKey = getOidcUserStorageKey();
        const isInteractiveCallback =
            typeof window !== 'undefined' && window.location.pathname === '/auth/callback';

        if (isInteractiveCallback) {
            setIsAuthLoading(false);
        } else {
            let bootSettled = false;
            const settleBoot = () => {
                if (bootSettled || !mounted) return;
                bootSettled = true;
                setIsAuthLoading(false);
            };
            const bootTimeoutId =
                typeof window !== 'undefined' ? window.setTimeout(settleBoot, 2500) : null;

            getStoredAuthUser({ allowTopLevelSso: true })
                .then((user) => {
                    const redirectingForSilentSso = !user && Boolean(readPendingSilentSso());
                    if (mounted && !redirectingForSilentSso) {
                        applyOidcUser(user);
                    }
                    if (!redirectingForSilentSso) {
                        if (bootTimeoutId !== null && typeof window !== 'undefined') {
                            window.clearTimeout(bootTimeoutId);
                        }
                        settleBoot();
                    }
                })
                .catch(() => {
                    if (bootTimeoutId !== null && typeof window !== 'undefined') {
                        window.clearTimeout(bootTimeoutId);
                    }
                    settleBoot();
                });
        }

        if (!manager) return () => { mounted = false; };

        const onLoaded = (user: User) => {
            if (!mounted) return;
            retriedOidc401Ref.current = false;
            applyOidcUser(user);
            setAuthError(null);
        };
        const onUnloaded = () => {
            if (!mounted) return;
            if (hasExplicitlyLoggedOut()) {
                applyOidcUser(null);
            }
        };
        // Proactive serialized renewal (replaces oidc-client-ts's SilentRenewService so rotating
        // refresh_tokens are always serialized across tabs via navigator.locks).
        const onAccessTokenExpiring = () => {
            if (!mounted || hasExplicitlyLoggedOut()) return;
            renewAuthSession({ allowIframeFallback: false })
                .then(({ user }) => {
                    if (!mounted) return;
                    if (user) {
                        applyOidcUser(user);
                        setAuthError(null);
                    }
                })
                .catch(() => {
                    /* preserve state on transient failure */
                });
        };
        const onAccessTokenExpired = () => {
            if (!mounted || hasExplicitlyLoggedOut()) return;
            renewAuthSession({ allowIframeFallback: false })
                .then(({ user, terminal, needsTopLevelSso }) => {
                    if (!mounted) return;
                    if (user) {
                        applyOidcUser(user);
                        setAuthError(null);
                    } else if (terminal && !needsTopLevelSso && !syncedRef.current) {
                        applyOidcUser(null);
                    }
                })
                .catch(() => {
                    /* preserve state on transient failure */
                });
        };
        const onSilentRenewError = (err: Error) => {
            console.warn('[SpacetimeAuth] Silent renew failed:', err);
        };

        const checkSessionOnResume = () => {
            if (!mounted || hasExplicitlyLoggedOut()) return;
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            manager
                .getUser()
                .then((current) => {
                    if (!mounted) return;
                    if (!current) {
                        return getStoredAuthUser({
                            allowTopLevelSso: !authTokenRef.current,
                        }).then((recovered) => {
                            if (mounted && recovered) {
                                applyOidcUser(recovered);
                                setAuthError(null);
                            }
                        });
                    }
                    const remaining = getEffectiveTokenRemainingSeconds(current);
                    if (
                        !isUserFresh(current) ||
                        (remaining !== null && remaining <= AUTH_RENEW_LEAD_TIME_SECONDS)
                    ) {
                        return renewAuthSession({ allowIframeFallback: false }).then(
                            ({ user, terminal, needsTopLevelSso }) => {
                                if (!mounted) return;
                                if (user) {
                                    applyOidcUser(user);
                                    setAuthError(null);
                                } else if (terminal && !needsTopLevelSso && !syncedRef.current) {
                                    applyOidcUser(null);
                                }
                            }
                        );
                    }
                    applyOidcUser(current);
                })
                .catch(() => {
                    /* keep current state on transient resume check errors */
                });
        };

        const handleStorageChange = (event: StorageEvent) => {
            if (!mounted) return;
            if (event.key === AUTH_EXPLICIT_LOGOUT_KEY && event.newValue === '1') {
                applyOidcUser(null);
                return;
            }
            if (event.key === oidcStorageKey || event.key === null) {
                manager
                    .getUser()
                    .then((updated) => {
                        if (!mounted) return;
                        if (isUserFresh(updated)) {
                            applyOidcUser(updated);
                        } else if (hasExplicitlyLoggedOut()) {
                            applyOidcUser(null);
                        }
                    })
                    .catch(() => {
                        /* ignore storage sync error */
                    });
            }
        };

        manager.events.addUserLoaded(onLoaded);
        manager.events.addUserUnloaded(onUnloaded);
        manager.events.addAccessTokenExpiring(onAccessTokenExpiring);
        manager.events.addAccessTokenExpired(onAccessTokenExpired);
        manager.events.addSilentRenewError(onSilentRenewError);

        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', checkSessionOnResume);
        }
        if (typeof window !== 'undefined') {
            window.addEventListener('online', checkSessionOnResume);
            window.addEventListener('focus', checkSessionOnResume);
            window.addEventListener('storage', handleStorageChange);
        }

        return () => {
            mounted = false;
            manager.events.removeUserLoaded(onLoaded);
            manager.events.removeUserUnloaded(onUnloaded);
            manager.events.removeAccessTokenExpiring(onAccessTokenExpiring);
            manager.events.removeAccessTokenExpired(onAccessTokenExpired);
            manager.events.removeSilentRenewError(onSilentRenewError);
            if (typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', checkSessionOnResume);
            }
            if (typeof window !== 'undefined') {
                window.removeEventListener('online', checkSessionOnResume);
                window.removeEventListener('focus', checkSessionOnResume);
                window.removeEventListener('storage', handleStorageChange);
            }
        };
    }, [applyOidcUser]);

    // Connect to SpacetimeDB ONLY when authenticated with a valid SpacetimeAuth JWT.
    // Keyed by `authSessionSub` (stable user `sub`) rather than raw `authToken` so silent
    // OIDC token renewals NEVER tear down the active WebSocket or remount active forms.
    useEffect(() => {
        if (previousSessionSubRef.current !== authSessionSub) {
            previousSessionSubRef.current = authSessionSub;
            connectionGenerationRef.current += 1;
            connectionRetryAttemptRef.current = 0;
            retriedOidc401Ref.current = false;
            if (connectionRetryTimerRef.current !== null) {
                clearTimeout(connectionRetryTimerRef.current);
                connectionRetryTimerRef.current = null;
            }
            setHasSyncedOnce(false);
        }

        if (isAuthLoading) return;

        const currentToken = authTokenRef.current;
        if (!authSessionSub || !currentToken) {
            setConnection(null);
            setIdentity(null);
            setIsConnected(false);
            setIsSynced(false);
            setHasSyncedOnce(false);
            setData(EMPTY_SNAPSHOT);
            return;
        }

        let disposed = false;
        syncedRef.current = false;
        setIsSynced(false);

        let conn: DbConnection | null = null;
        const connectionGeneration = ++connectionGenerationRef.current;

        const scheduleRetry = () => {
            if (disposed || connectionRetryTimerRef.current !== null) return;
            const attempt = connectionRetryAttemptRef.current;
            const delayMs = getSpacetimeDBRetryDelay(attempt);
            connectionRetryAttemptRef.current += 1;
            connectionRetryTimerRef.current = setTimeout(() => {
                connectionRetryTimerRef.current = null;
                setConnectionRetryTick((tick) => tick + 1);
            }, delayMs);
        };

        const handleOnlineReconnect = () => {
            if (disposed || connectionRetryTimerRef.current === null) return;
            clearTimeout(connectionRetryTimerRef.current);
            connectionRetryTimerRef.current = null;
            connectionRetryAttemptRef.current = 0;
            setConnectionRetryTick((tick) => tick + 1);
        };

        if (typeof window !== 'undefined') {
            window.addEventListener('online', handleOnlineReconnect);
        }

        const dirtyTables = new Set<SnapshotTableKey>();

        const scheduleRefresh = (tableKey: SnapshotTableKey) => {
            if (disposed || !syncedRef.current || !conn) return;
            // Ignore cache-drop events emitted when an on-demand domain is not actively subscribed
            if (tableKey === 'adminCatalogGames' && domainRefCountsRef.current.catalogGames === 0) return;
            if (tableKey === 'adminSyncJobs' && domainRefCountsRef.current.syncJobs === 0) return;
            if (
                (tableKey === 'developerStudio' || tableKey === 'developerStudioGame') &&
                domainRefCountsRef.current.developerStudios === 0
            ) {
                return;
            }
            if (tableKey === 'blogComment' && domainRefCountsRef.current.blogComments === 0) return;
            if (
                tableKey === 'jamEventPublished' &&
                domainRefCountsRef.current.jamPublishedSnapshots === 0
            ) {
                return;
            }
            dirtyTables.add(tableKey);
            if (rafRef.current !== null) return;
            rafRef.current = window.requestAnimationFrame(() => {
                rafRef.current = null;
                if (!disposed && conn && dirtyTables.size > 0) {
                    const batch = new Set(dirtyTables);
                    dirtyTables.clear();
                    setData((prev) => applyDirtyTables(prev, conn!, batch));
                }
            });
        };

        try {
            conn = DbConnection.builder()
                .withUri(SPACETIMEDB_URI)
                .withDatabaseName(MODULE_NAME)
                .withToken(currentToken)
                .onConnect((c, id) => {
                    if (disposed || connectionGeneration !== connectionGenerationRef.current) {
                        c.disconnect();
                        return;
                    }
                    // Do NOT reset connectionRetryAttemptRef here: only reset in onApplied()
                    // so subscription errors escalate backoff instead of hammering 12x/min.
                    if (connectionRetryTimerRef.current !== null) {
                        clearTimeout(connectionRetryTimerRef.current);
                        connectionRetryTimerRef.current = null;
                    }
                    setAuthError(null);
                    setConnection(c);
                    setIdentity(id.toHexString());
                    setIsConnected(true);

                    const db = c.db;
                    const watchedTables: Array<{
                        key: SnapshotTableKey;
                        table: {
                            onInsert: (cb: () => void) => void;
                            onUpdate: (cb: () => void) => void;
                            onDelete: (cb: () => void) => void;
                        };
                        watchUpdates?: boolean;
                    }> = [
                        { key: 'rbacRole', table: db.rbacRole },
                        { key: 'myRoles', table: db.myRoles },
                        { key: 'myPermissions', table: db.myPermissions },
                        { key: 'adminUsers', table: db.adminUsers },
                        { key: 'adminUserRoles', table: db.adminUserRoles },
                        { key: 'adminUserPermissions', table: db.adminUserPermissions },
                        { key: 'siteConfig', table: db.siteConfig },
                        { key: 'blogPost', table: db.blogPost },
                        { key: 'blogComment', table: db.blogComment },
                        { key: 'patchNote', table: db.patchNote },
                        { key: 'communityBanner', table: db.communityBanner },
                        { key: 'adminNewsletterSubscribers', table: db.adminNewsletterSubscribers },
                        { key: 'adminLootKeyDrops', table: db.adminLootKeyDrops },
                        { key: 'adminLootClaims', table: db.adminLootClaims },
                        { key: 'adminLootMedia', table: db.adminLootMedia },
                        { key: 'adminLootCampaigns', table: db.adminLootCampaigns },
                        { key: 'adminLootMagicLinks', table: db.adminLootMagicLinks },
                        { key: 'gameStats', table: db.gameStats },
                        { key: 'adminAuditFeed', table: db.adminAuditFeed },
                        { key: 'adminCatalogSummary', table: db.adminCatalogSummary },
                        { key: 'adminCatalogGames', table: db.adminCatalogGames },
                        { key: 'adminGameSubmissions', table: db.adminGameSubmissions },
                        { key: 'adminSyncJobs', table: db.adminSyncJobs },
                        { key: 'adminJamCollections', table: db.adminJamCollections },
                        { key: 'adminDeveloperAssignments', table: db.adminDeveloperAssignments },
                        { key: 'adminDeveloperClaims', table: db.adminDeveloperClaims },
                        { key: 'adminDeveloperEditRequests', table: db.adminDeveloperEditRequests },
                        { key: 'developerStudio', table: db.developerStudio },
                        { key: 'developerStudioGame', table: db.developerStudioGame },
                        { key: 'adminDeveloperStudioMembers', table: db.adminDeveloperStudioMembers },
                        { key: 'adminJamEvents', table: db.adminJamEvents },
                        { key: 'adminJamOrganizers', table: db.adminJamOrganizers },
                        { key: 'jamEventPublished', table: db.jamEventPublished },
                    ];

                    for (const { key, table, watchUpdates = true } of watchedTables) {
                        const onChange = () => scheduleRefresh(key);
                        table.onInsert(onChange);
                        if (watchUpdates) {
                            table.onUpdate(onChange);
                        }
                        table.onDelete(onChange);
                    }

                    try {
                        c.subscriptionBuilder()
                            .onApplied(() => {
                                if (disposed || connectionGeneration !== connectionGenerationRef.current) return;
                                connectionRetryAttemptRef.current = 0;
                                retriedOidc401Ref.current = false;
                                dirtyTables.clear();
                                syncedRef.current = true;
                                setData(readSnapshot(c));
                                setIsSynced(true);
                                setHasSyncedOnce(true);
                            })
                            .onError((ctx) => {
                                if (disposed || connectionGeneration !== connectionGenerationRef.current) return;
                                const err = ctx.event;
                                setAuthError(err instanceof Error ? err.message : String(err));
                                if (!syncedRef.current) {
                                    try {
                                        c.disconnect();
                                    } catch {
                                        /* ignore if already closed */
                                    }
                                }
                            })
                            .subscribe(buildBackofficeSubscriptionQueries(tables));
                    } catch (err) {
                        setAuthError(err instanceof Error ? err.message : String(err));
                        try {
                            c.disconnect();
                        } catch {
                            /* ignore */
                        }
                    }
                })
                .onConnectError((_ctx, err) => {
                    if (disposed || connectionGeneration !== connectionGenerationRef.current) return;
                    conn = null;
                    syncedRef.current = false;
                    setConnection(null);
                    setIdentity(null);
                    setIsConnected(false);
                    setIsSynced(false);

                    // Attempt a single silent OIDC renewal on 401/expired JWT instead of retrying forever.
                    if (currentToken && isSpacetimeDBTokenAuthError(err)) {
                        if (!retriedOidc401Ref.current) {
                            retriedOidc401Ref.current = true;
                            setAuthError('Sesión expirada; renovando automáticamente…');
                            void renewAuthSession({ allowIframeFallback: false, force: true })
                                .then(async ({ user: renewed, terminal, needsTopLevelSso }) => {
                                    if (disposed || connectionGeneration !== connectionGenerationRef.current) return;
                                    if (renewed?.id_token) {
                                        applyOidcUser(renewed);
                                        connectionRetryAttemptRef.current = 0;
                                        setConnectionRetryTick((tick) => tick + 1);
                                    } else if (needsTopLevelSso) {
                                        const redirected = await startSilentSsoRedirect();
                                        if (
                                            !redirected &&
                                            !disposed &&
                                            connectionGeneration === connectionGenerationRef.current
                                        ) {
                                            if (terminal) {
                                                setAuthError('Tu sesión expiró. Vuelve a iniciar sesión.');
                                                applyOidcUser(null);
                                            } else {
                                                scheduleRetry();
                                            }
                                        }
                                    } else if (terminal) {
                                        setAuthError('Tu sesión expiró. Vuelve a iniciar sesión.');
                                        applyOidcUser(null);
                                    } else {
                                        scheduleRetry();
                                    }
                                })
                                .catch(() => {
                                    if (!disposed) scheduleRetry();
                                });
                            return;
                        }
                    }

                    setAuthError(
                        err instanceof Error
                            ? `Error de conexión con SpacetimeDB (reintentando…): ${err.message}`
                            : 'No se pudo conectar con SpacetimeDB. Reintentando automáticamente…'
                    );
                    scheduleRetry();
                })
                .onDisconnect(() => {
                    if (disposed || connectionGeneration !== connectionGenerationRef.current) return;
                    conn = null;
                    syncedRef.current = false;
                    setConnection(null);
                    setIdentity(null);
                    setIsConnected(false);
                    setIsSynced(false);
                    scheduleRetry();
                })
                .build();
        } catch (err) {
            setAuthError(err instanceof Error ? err.message : String(err));
            scheduleRetry();
        }

        return () => {
            disposed = true;
            syncedRef.current = false;
            if (typeof window !== 'undefined') {
                window.removeEventListener('online', handleOnlineReconnect);
            }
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
    }, [authSessionSub, isAuthLoading, connectionRetryTick, applyOidcUser]);

    // On-demand subscriptions for heavy or tab-scoped backoffice domains
    const catalogGamesActive = activeDomainsTick >= 0 && domainRefCountsRef.current.catalogGames > 0;
    const syncJobsActive = activeDomainsTick >= 0 && domainRefCountsRef.current.syncJobs > 0;
    const developerStudiosActive =
        activeDomainsTick >= 0 && domainRefCountsRef.current.developerStudios > 0;
    const blogCommentsActive = activeDomainsTick >= 0 && domainRefCountsRef.current.blogComments > 0;
    const jamPublishedSnapshotsActive =
        activeDomainsTick >= 0 && domainRefCountsRef.current.jamPublishedSnapshots > 0;
    const blogPostIdsKey = useMemo(
        () =>
            data.blogPosts
                .map((p) => p.id)
                .sort()
                .join(','),
        [data.blogPosts]
    );

    useEffect(() => {
        if (!isConnected || !isSynced || !connection || !catalogGamesActive) return;
        let disposed = false;
        let subHandle: SubscriptionHandle | null = null;
        try {
            subHandle = connection
                .subscriptionBuilder()
                .onApplied(() => {
                    if (disposed) return;
                    setData((prev) => ({ ...prev, catalogGames: readCatalogGames(connection) }));
                })
                .onError((ctx) => {
                    if (disposed) return;
                    console.warn('[SpacetimeDB] catalogGames subscription error:', ctx.event);
                })
                .subscribe(buildBackofficeDomainSubscriptionQueries(tables, 'catalogGames'));
        } catch (err) {
            console.warn('[SpacetimeDB] catalogGames subscribe failed:', err);
        }
        return () => {
            disposed = true;
            if (subHandle && !subHandle.isEnded()) {
                try {
                    subHandle.unsubscribe();
                } catch {
                    /* ignore */
                }
            }
        };
    }, [isConnected, isSynced, connection, catalogGamesActive]);

    useEffect(() => {
        if (!isConnected || !isSynced || !connection || !syncJobsActive) return;
        let disposed = false;
        let subHandle: SubscriptionHandle | null = null;
        try {
            subHandle = connection
                .subscriptionBuilder()
                .onApplied(() => {
                    if (disposed) return;
                    setData((prev) => ({ ...prev, syncJobs: readSyncJobs(connection) }));
                })
                .onError((ctx) => {
                    if (disposed) return;
                    console.warn('[SpacetimeDB] syncJobs subscription error:', ctx.event);
                })
                .subscribe(buildBackofficeDomainSubscriptionQueries(tables, 'syncJobs'));
        } catch (err) {
            console.warn('[SpacetimeDB] syncJobs subscribe failed:', err);
        }
        return () => {
            disposed = true;
            if (subHandle && !subHandle.isEnded()) {
                try {
                    subHandle.unsubscribe();
                } catch {
                    /* ignore */
                }
            }
        };
    }, [isConnected, isSynced, connection, syncJobsActive]);

    useEffect(() => {
        if (!isConnected || !isSynced || !connection || !developerStudiosActive) return;
        let disposed = false;
        let subHandle: SubscriptionHandle | null = null;
        try {
            subHandle = connection
                .subscriptionBuilder()
                .onApplied(() => {
                    if (disposed) return;
                    setData((prev) => ({
                        ...prev,
                        developerStudios: readDeveloperStudios(connection),
                        developerStudioGames: readDeveloperStudioGames(connection),
                    }));
                })
                .onError((ctx) => {
                    if (disposed) return;
                    console.warn('[SpacetimeDB] developerStudios subscription error:', ctx.event);
                })
                .subscribe(buildBackofficeDomainSubscriptionQueries(tables, 'developerStudios'));
        } catch (err) {
            console.warn('[SpacetimeDB] developerStudios subscribe failed:', err);
        }
        return () => {
            disposed = true;
            if (subHandle && !subHandle.isEnded()) {
                try {
                    subHandle.unsubscribe();
                } catch {
                    /* ignore */
                }
            }
        };
    }, [isConnected, isSynced, connection, developerStudiosActive]);

    useEffect(() => {
        if (!isConnected || !isSynced || !connection || !blogCommentsActive) return;
        const postIds = blogPostIdsKey
            ? blogPostIdsKey
                  .split(',')
                  .filter(Boolean)
                  .map((id) => BigInt(id))
            : [];
        const queries = buildBackofficeDomainSubscriptionQueries(tables, 'blogComments', postIds);
        if (queries.length === 0) return;
        let disposed = false;
        let subHandle: SubscriptionHandle | null = null;
        try {
            subHandle = connection
                .subscriptionBuilder()
                .onApplied(() => {
                    if (disposed) return;
                    setData((prev) => ({ ...prev, blogComments: readBlogComments(connection) }));
                })
                .onError((ctx) => {
                    if (disposed) return;
                    console.warn('[SpacetimeDB] blogComments subscription error:', ctx.event);
                })
                .subscribe(queries);
        } catch (err) {
            console.warn('[SpacetimeDB] blogComments subscribe failed:', err);
        }
        return () => {
            disposed = true;
            if (subHandle && !subHandle.isEnded()) {
                try {
                    subHandle.unsubscribe();
                } catch {
                    /* ignore */
                }
            }
        };
    }, [isConnected, isSynced, connection, blogCommentsActive, blogPostIdsKey]);

    useEffect(() => {
        if (!isConnected || !isSynced || !connection || !jamPublishedSnapshotsActive) return;
        let disposed = false;
        let subHandle: SubscriptionHandle | null = null;
        try {
            subHandle = connection
                .subscriptionBuilder()
                .onApplied(() => {
                    if (disposed) return;
                    setData((prev) => ({
                        ...prev,
                        jamPublishedSnapshots: readJamPublishedSnapshots(connection),
                    }));
                })
                .onError((ctx) => {
                    if (disposed) return;
                    console.warn('[SpacetimeDB] jamPublishedSnapshots subscription error:', ctx.event);
                })
                .subscribe(buildBackofficeDomainSubscriptionQueries(tables, 'jamPublishedSnapshots'));
        } catch (err) {
            console.warn('[SpacetimeDB] jamPublishedSnapshots subscribe failed:', err);
        }
        return () => {
            disposed = true;
            if (subHandle && !subHandle.isEnded()) {
                try {
                    subHandle.unsubscribe();
                } catch {
                    /* ignore */
                }
            }
        };
    }, [isConnected, isSynced, connection, jamPublishedSnapshotsActive]);

    useEffect(() => () => {
        if (connectionRetryTimerRef.current !== null) {
            clearTimeout(connectionRetryTimerRef.current);
            connectionRetryTimerRef.current = null;
        }
    }, []);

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
            effectivePermissions.has(PERMISSIONS.COMMUNITY_MANAGE_BANNERS) ||
            effectivePermissions.has(PERMISSIONS.NEWSLETTER_VIEW_SUBSCRIBERS) ||
            effectivePermissions.has(PERMISSIONS.NEWSLETTER_MANAGE_SUBSCRIBERS) ||
            effectivePermissions.has(PERMISSIONS.SYSTEM_MANAGE_DATA) ||
            effectivePermissions.has(PERMISSIONS.BLOG_WRITE_POST) ||
            effectivePermissions.has(PERMISSIONS.BLOG_EDIT_ANY_POST) ||
            effectivePermissions.has(PERMISSIONS.BLOG_DELETE_COMMENTS) ||
            effectivePermissions.has(PERMISSIONS.CATALOG_VIEW_ENTRIES) ||
            effectivePermissions.has(PERMISSIONS.CATALOG_MODERATE_SUBMISSIONS) ||
            effectivePermissions.has(PERMISSIONS.CATALOG_EDIT_GAMES) ||
            effectivePermissions.has(PERMISSIONS.CATALOG_SYNC_SHEETS) ||
            effectivePermissions.has(PERMISSIONS.DEVELOPER_MANAGE_AUTHORSHIP) ||
            effectivePermissions.has(PERMISSIONS.JAM_MODERATE_PAGES) ||
            effectivePermissions.has(PERMISSIONS.JAM_EDIT_ANY_PAGE) ||
            effectivePermissions.has(PERMISSIONS.JAM_MANAGE_ORGANIZERS) ||
            effectivePermissions.has(PERMISSIONS.JAM_DELETE_ANY_PAGE),
        [effectivePermissions]
    );

    const login = useCallback(async () => {
        setAuthError(null);
        const returnTo =
            typeof window !== 'undefined'
                ? `${window.location.pathname}${window.location.search}`
                : '/';
        try {
            const user = await startLogin(returnTo);
            if (user) {
                applyOidcUser(user);
            }
        } catch (err) {
            const message =
                err instanceof Error
                    ? err.message
                    : typeof err === 'string'
                        ? err
                        : 'No se pudo iniciar sesión con SpacetimeAuth.';
            setAuthError(message);
        }
    }, [applyOidcUser]);

    const cancelLogin = useCallback(async () => {
        await cancelPendingLogin();
    }, []);

    const logout = useCallback(async () => {
        setAuthError(null);
        await clearLocalSession({ explicit: true });
        setAuthUser(null);
        setAuthToken(null);
    }, []);

    const handleCompleteCallback = useCallback(async (): Promise<string> => {
        const { user, returnTo } = await completeLoginCallback();
        applyOidcUser(user);
        setIsAuthLoading(false);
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

    const createPatchNote = useCallback(
        async (input: PatchNoteMutationInput) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.createPatchNote({
                slug: input.slug,
                version: input.version,
                title: input.title,
                summary: input.summary,
                category: input.category,
                coverImage: input.coverImage,
                contentMd: input.contentMd,
                status: input.status,
                isPinned: input.isPinned,
            });
        },
        [connection]
    );

    const updatePatchNote = useCallback(
        async (patchId: bigint, input: PatchNoteMutationInput) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.updatePatchNote({
                patchId,
                slug: input.slug,
                version: input.version,
                title: input.title,
                summary: input.summary,
                category: input.category,
                coverImage: input.coverImage,
                contentMd: input.contentMd,
                status: input.status,
                isPinned: input.isPinned,
            });
        },
        [connection]
    );

    const setPatchNoteStatus = useCallback(
        async (patchId: bigint, status: PatchNoteStatus) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.setPatchNoteStatus({ patchId, status });
        },
        [connection]
    );

    const deletePatchNote = useCallback(
        async (patchId: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.deletePatchNote({ patchId });
        },
        [connection]
    );

    const createCommunityBanner = useCallback(
        async (input: CommunityBannerMutationInput) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.createCommunityBanner({
                slug: input.slug,
                eyebrow: input.eyebrow,
                title: input.title,
                description: input.description,
                secondaryText: input.secondaryText,
                ctaLabel: input.ctaLabel,
                ctaUrl: input.ctaUrl,
                isExternal: input.isExternal,
                iconKey: input.iconKey,
                accentColor: input.accentColor,
                accentSecondary: input.accentSecondary,
                backgroundImage: input.backgroundImage,
                sortOrder: input.sortOrder,
                isEnabled: input.isEnabled,
            });
        },
        [connection]
    );

    const updateCommunityBanner = useCallback(
        async (bannerId: bigint, input: CommunityBannerMutationInput) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.updateCommunityBanner({
                bannerId,
                slug: input.slug,
                eyebrow: input.eyebrow,
                title: input.title,
                description: input.description,
                secondaryText: input.secondaryText,
                ctaLabel: input.ctaLabel,
                ctaUrl: input.ctaUrl,
                isExternal: input.isExternal,
                iconKey: input.iconKey,
                accentColor: input.accentColor,
                accentSecondary: input.accentSecondary,
                backgroundImage: input.backgroundImage,
                sortOrder: input.sortOrder,
                isEnabled: input.isEnabled,
            });
        },
        [connection]
    );

    const setCommunityBannerEnabled = useCallback(
        async (bannerId: bigint, isEnabled: boolean) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.setCommunityBannerEnabled({ bannerId, isEnabled });
        },
        [connection]
    );

    const reorderCommunityBanners = useCallback(
        async (orderedIds: bigint[]) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.reorderCommunityBanners({
                orderedIdsJson: JSON.stringify(orderedIds.map((id) => id.toString())),
            });
        },
        [connection]
    );

    const deleteCommunityBanner = useCallback(
        async (bannerId: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.deleteCommunityBanner({ bannerId });
        },
        [connection]
    );

    const updateCommunityBannersSettings = useCallback(
        async (input: CommunityBannersSettingsInput) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.updateCommunityBannersSettings({
                enabled: input.enabled,
                autoRotateMs: input.autoRotateMs,
                layoutMode: input.layoutMode,
            });
        },
        [connection]
    );

    const adminAddNewsletterSubscriber = useCallback(
        async (input: { email: string; tags: string[]; notes: string }) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminAddNewsletterSubscriber({
                email: input.email,
                tagsJson: JSON.stringify(input.tags),
                notes: input.notes,
            });
        },
        [connection]
    );

    const adminUpdateNewsletterSubscriber = useCallback(
        async (
            subscriberId: bigint,
            input: { status: NewsletterSubscriberStatus; tags: string[]; notes: string }
        ) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminUpdateNewsletterSubscriber({
                subscriberId,
                status: input.status,
                tagsJson: JSON.stringify(input.tags),
                notes: input.notes,
            });
        },
        [connection]
    );

    const adminDeleteNewsletterSubscriber = useCallback(
        async (subscriberId: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminDeleteNewsletterSubscriber({ subscriberId });
        },
        [connection]
    );

    const adminCreateLootDrop = useCallback(
        async (input: LootDropMutationInput) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminCreateLootDrop({
                hostGameSlug: input.hostGameSlug,
                hostGameTitle: input.hostGameTitle,
                prizeTitle: input.prizeTitle,
                prizeImageUrl: input.prizeImageUrl,
                prizeLogoUrl: input.prizeLogoUrl,
                serialKey: input.serialKey,
                redeemPlatform: input.redeemPlatform,
                redeemUrl: input.redeemUrl,
                claimMessage: input.claimMessage,
                cardColor: input.cardColor,
                teaserLabel: input.teaserLabel,
                campaignLabel: input.campaignLabel,
                clicksRequired: Math.min(10, Math.max(3, Math.round(input.clicksRequired || 5))),
                isEnabled: input.isEnabled,
                expiresAtMs: BigInt(Math.max(0, Math.floor(input.expiresAtMs || 0))),
            });
        },
        [connection]
    );

    const adminUpdateLootDrop = useCallback(
        async (dropId: bigint, input: LootDropMutationInput) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminUpdateLootDrop({
                dropId,
                hostGameSlug: input.hostGameSlug,
                hostGameTitle: input.hostGameTitle,
                prizeTitle: input.prizeTitle,
                prizeImageUrl: input.prizeImageUrl,
                prizeLogoUrl: input.prizeLogoUrl,
                serialKey: input.serialKey,
                redeemPlatform: input.redeemPlatform,
                redeemUrl: input.redeemUrl,
                claimMessage: input.claimMessage,
                cardColor: input.cardColor,
                teaserLabel: input.teaserLabel,
                campaignLabel: input.campaignLabel,
                clicksRequired: Math.min(10, Math.max(3, Math.round(input.clicksRequired || 5))),
                isEnabled: input.isEnabled,
                expiresAtMs: BigInt(Math.max(0, Math.floor(input.expiresAtMs || 0))),
            });
        },
        [connection]
    );

    const adminSetLootDropEnabled = useCallback(
        async (dropId: bigint, isEnabled: boolean) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminSetLootDropEnabled({ dropId, isEnabled });
        },
        [connection]
    );

    const adminSetLootCampaignEnabled = useCallback(
        async (campaignLabel: string, isEnabled: boolean) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminSetLootCampaignEnabled({ campaignLabel, isEnabled });
        },
        [connection]
    );

    const adminCreateLootCampaign = useCallback(
        async (input: LootCampaignMutationInput) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminCreateLootCampaign({
                name: input.name,
                description: input.description,
                isActive: input.isActive,
            });
        },
        [connection]
    );

    const adminUpdateLootCampaign = useCallback(
        async (campaignId: bigint, input: LootCampaignMutationInput) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminUpdateLootCampaign({
                campaignId,
                name: input.name,
                description: input.description,
                isActive: input.isActive,
            });
        },
        [connection]
    );

    const adminDeleteLootCampaign = useCallback(
        async (campaignId: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminDeleteLootCampaign({ campaignId });
        },
        [connection]
    );

    const adminDeleteLootDrop = useCallback(
        async (dropId: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminDeleteLootDrop({ dropId });
        },
        [connection]
    );

    const adminDeleteLootClaim = useCallback(
        async (claimId: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminDeleteLootClaim({ claimId });
        },
        [connection]
    );

    const adminUpsertLootMagicLink = useCallback(
        async (input: {
            dropId: bigint;
            token: string;
            recipientHint: string;
            isActive: boolean;
        }) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminUpsertLootMagicLink({
                dropId: input.dropId,
                token: input.token,
                recipientHint: input.recipientHint,
                isActive: input.isActive,
            });
        },
        [connection]
    );

    const adminRevokeLootMagicLink = useCallback(
        async (dropId: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminRevokeLootMagicLink({ dropId });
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

    // --- Catalog, Moderation & Sync wrappers ---

    const submitGameProposal = useCallback(
        async (targetSheet: SheetKind, payload: CatalogGameRecord, source = 'backoffice_manual') => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.submitGameProposal({
                targetSheet,
                payloadJson: JSON.stringify(payload),
                source,
            });
        },
        [connection]
    );

    const updateSubmissionDraft = useCallback(
        async (submissionId: bigint, targetSheet: SheetKind, payload: CatalogGameRecord, reviewNotes: string) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.updateSubmissionDraft({
                submissionId,
                targetSheet,
                payloadJson: JSON.stringify(payload),
                reviewNotes,
            });
        },
        [connection]
    );

    const rejectGameSubmission = useCallback(
        async (submissionId: bigint, reviewNotes: string) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.rejectGameSubmission({ submissionId, reviewNotes });
        },
        [connection]
    );

    const saveCatalogGameDraft = useCallback(
        async (catalogId: bigint, workingCopy: CatalogGameRecord) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.saveCatalogGameDraft({
                catalogId,
                workingCopyJson: JSON.stringify(workingCopy),
            });
        },
        [connection]
    );

    const discardCatalogGameDraft = useCallback(
        async (catalogId: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.discardCatalogGameDraft({ catalogId });
        },
        [connection]
    );

    const upsertJamCollectionSource = useCallback(
        async (input: {
            id: bigint;
            name: string;
            collectionUrl: string;
            jamOrgUid: string;
            jamEdition: string;
            isActive: boolean;
        }) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.upsertJamCollectionSource(input);
        },
        [connection]
    );

    const deleteJamCollectionSource = useCallback(
        async (id: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.deleteJamCollectionSource({ id });
        },
        [connection]
    );

    const cancelCatalogSyncJob = useCallback(
        async (jobId: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.cancelCatalogSyncJob({ jobId });
        },
        [connection]
    );

    const updateCatalogCronConfig = useCallback(
        async (input: {
            enabled: boolean;
            intervalHours: number;
            sources: SyncSourceKey[];
            autoTriggerStaticBuild: boolean;
        }) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.updateCatalogCronConfig({
                enabled: input.enabled,
                intervalHours: input.intervalHours,
                sourcesJson: JSON.stringify(input.sources),
                autoTriggerStaticBuild: input.autoTriggerStaticBuild,
            });
        },
        [connection]
    );

    const pullSheetsToCache = useCallback(
        async (sheetScope: 'all' | 'main' | 'jams'): Promise<string> => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            return await connection.procedures.pullSheetsToCache({ sheetScope });
        },
        [connection]
    );

    const enrichEntityFromStores = useCallback(
        async (
            entityKind: 'catalog' | 'submission',
            entityId: bigint,
            stores: string[],
            force: boolean
        ): Promise<string> => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            return await connection.procedures.enrichEntityFromStores({
                entityKind,
                entityId,
                storesJson: JSON.stringify(stores),
                force,
            });
        },
        [connection]
    );

    const approveAndPublishSubmission = useCallback(
        async (submissionId: bigint, dryRun: boolean, triggerBuild: boolean): Promise<string> => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            return await connection.procedures.approveAndPublishSubmission({
                submissionId,
                dryRun,
                triggerBuild,
            });
        },
        [connection]
    );

    const pushCatalogGameToSheet = useCallback(
        async (
            catalogId: bigint,
            forceOverwriteConflict: boolean,
            dryRun: boolean,
            triggerBuild: boolean
        ): Promise<string> => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            return await connection.procedures.pushCatalogGameToSheet({
                catalogId,
                forceOverwriteConflict,
                dryRun,
                triggerBuild,
            });
        },
        [connection]
    );

    const pushAllDirtyGamesToSheet = useCallback(
        async (
            sheetScope: 'all' | 'main' | 'jams',
            dryRun: boolean,
            triggerBuild: boolean
        ): Promise<string> => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            return await connection.procedures.pushAllDirtyGamesToSheet({
                sheetScope,
                dryRun,
                triggerBuild,
            });
        },
        [connection]
    );

    const backfillCatalogGameUids = useCallback(
        async (
            sheetScope: 'all' | 'main' | 'jams',
            dryRun: boolean,
            rebuildCache: boolean
        ): Promise<string> => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            return await connection.procedures.backfillCatalogGameUids({
                sheetScope,
                dryRun,
                rebuildCache,
            });
        },
        [connection]
    );

    const startMultiSourceSyncJob = useCallback(
        async (
            sources: SyncSourceKey[],
            forceOverwrite: boolean,
            dryRun: boolean,
            targetGameId = 0n
        ): Promise<bigint> => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            return await connection.procedures.startMultiSourceSyncJob({
                selectedSourcesJson: JSON.stringify(sources),
                forceOverwrite,
                dryRun,
                targetGameId,
            });
        },
        [connection]
    );

    const triggerStaticBuildDispatch = useCallback(
        async (reason: string): Promise<string> => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            return await connection.procedures.triggerStaticBuildDispatch({ reason });
        },
        [connection]
    );

    const adminReviewDeveloperClaim = useCallback(
        async (input: {
            claimId: bigint;
            decision: 'approve' | 'reject';
            grantDeveloperRole: boolean;
            roleInGame: 'owner' | 'collaborator';
            linkStudio: boolean;
            targetStudioUid: string;
            targetStudioName: string;
            createNewStudio: boolean;
            studioMemberRole: 'owner' | 'member';
            reviewNotes: string;
        }) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminReviewDeveloperClaim({
                claimId: input.claimId,
                decision: input.decision,
                grantDeveloperRole: input.grantDeveloperRole,
                roleInGame: input.roleInGame,
                linkStudio: input.linkStudio,
                targetStudioUid: input.targetStudioUid,
                targetStudioName: input.targetStudioName,
                createNewStudio: input.createNewStudio,
                studioMemberRole: input.studioMemberRole,
                reviewNotes: input.reviewNotes,
            });
        },
        [connection]
    );

    const adminUpsertDeveloperStudio = useCallback(
        async (input: {
            studioUid: string;
            name: string;
            handle: string;
            studioKind: DeveloperStudioRow['studioKind'];
            bio: string;
            logoUrl: string;
            bannerUrl: string;
            websiteUrl: string;
            country: string;
            socials: DeveloperStudioSocialLink[];
            isVerified: boolean;
        }) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminUpsertDeveloperStudio({
                studioUid: input.studioUid,
                name: input.name,
                handle: input.handle,
                studioKind: input.studioKind,
                bio: input.bio,
                logoUrl: input.logoUrl,
                bannerUrl: input.bannerUrl,
                websiteUrl: input.websiteUrl,
                country: input.country,
                socialsJson: JSON.stringify(input.socials),
                isVerified: input.isVerified,
            });
        },
        [connection]
    );

    const adminLinkGameToStudio = useCallback(
        async (input: {
            studioUid: string;
            gameUid: string;
            sheetKind: SheetKind;
            gameSlug: string;
            gameTitle: string;
            creditRole: DeveloperStudioGameRow['creditRole'];
        }) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminLinkGameToStudio({
                studioUid: input.studioUid,
                gameUid: input.gameUid,
                sheetKind: input.sheetKind,
                gameSlug: input.gameSlug,
                gameTitle: input.gameTitle,
                creditRole: input.creditRole,
            });
        },
        [connection]
    );

    const adminUnlinkGameFromStudio = useCallback(
        async (linkId: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminUnlinkGameFromStudio({ linkId });
        },
        [connection]
    );

    const adminAssignStudioMember = useCallback(
        async (input: {
            studioUid: string;
            targetUserHex: string;
            memberRole: 'owner' | 'member';
            grantDeveloperRole: boolean;
            notes: string;
        }) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminAssignStudioMember({
                studioUid: input.studioUid,
                targetUserId: Identity.fromString(input.targetUserHex),
                memberRole: input.memberRole,
                grantDeveloperRole: input.grantDeveloperRole,
                notes: input.notes,
            });
        },
        [connection]
    );

    const adminRevokeStudioMember = useCallback(
        async (membershipId: bigint, reason: string) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminRevokeStudioMember({ membershipId, reason });
        },
        [connection]
    );

    const adminSyncStudiosFromCatalog = useCallback(async () => {
        if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
        await connection.reducers.adminSyncStudiosFromCatalog({});
    }, [connection]);

    const adminAssignGameToDeveloper = useCallback(
        async (input: {
            targetUserHex: string;
            gameUid: string;
            sheetKind: SheetKind;
            gameSlug: string;
            gameTitle: string;
            roleInGame: 'owner' | 'collaborator';
            grantDeveloperRole: boolean;
            notes: string;
        }) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminAssignGameToDeveloper({
                targetUserId: Identity.fromString(input.targetUserHex),
                gameUid: input.gameUid,
                sheetKind: input.sheetKind,
                gameSlug: input.gameSlug,
                gameTitle: input.gameTitle,
                roleInGame: input.roleInGame,
                grantDeveloperRole: input.grantDeveloperRole,
                notes: input.notes,
            });
        },
        [connection]
    );

    const adminRevokeDeveloperGameAssignment = useCallback(
        async (assignmentId: bigint, reason: string) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminRevokeDeveloperGameAssignment({
                assignmentId,
                reason,
            });
        },
        [connection]
    );

    const adminUpdateDeveloperEditDraft = useCallback(
        async (requestId: bigint, proposedRecord: CatalogGameRecord, reviewNotes: string) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminUpdateDeveloperEditDraft({
                requestId,
                proposedRecordJson: JSON.stringify(proposedRecord),
                reviewNotes,
            });
        },
        [connection]
    );

    const adminApproveDeveloperGameEdit = useCallback(
        async (requestId: bigint, proposedRecord: CatalogGameRecord, reviewNotes: string) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminApproveDeveloperGameEdit({
                requestId,
                proposedRecordJson: JSON.stringify(proposedRecord),
                reviewNotes,
            });
        },
        [connection]
    );

    const adminRejectDeveloperGameEdit = useCallback(
        async (requestId: bigint, reviewNotes: string) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminRejectDeveloperGameEdit({
                requestId,
                reviewNotes,
            });
        },
        [connection]
    );

    const adminReviewJamEvent = useCallback(
        async (input: {
            jamId: bigint;
            decision: 'approve' | 'reject';
            reviewNotes: string;
        }) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminReviewJamEvent({
                jamId: input.jamId,
                decision: input.decision,
                reviewNotes: input.reviewNotes,
            });
        },
        [connection]
    );

    const adminSetJamPublicationStatus = useCallback(
        async (input: {
            jamId: bigint;
            publicationStatus: JamPublicationStatus;
            reviewNotes: string;
        }) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminSetJamPublicationStatus({
                jamId: input.jamId,
                publicationStatus: input.publicationStatus,
                reviewNotes: input.reviewNotes,
            });
        },
        [connection]
    );

    const adminUpdateJamGovernance = useCallback(
        async (input: {
            jamId: bigint;
            isFeatured: boolean;
            sortPriority: number;
            jamOrgUid: string;
        }) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminUpdateJamGovernance({
                jamId: input.jamId,
                isFeatured: input.isFeatured,
                sortPriority: input.sortPriority,
                jamOrgUid: input.jamOrgUid,
            });
        },
        [connection]
    );

    const adminReassignJamOwner = useCallback(
        async (jamId: bigint, newOwnerHex: string) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminReassignJamOwner({
                jamId,
                newOwnerId: Identity.fromString(newOwnerHex.trim()),
            });
        },
        [connection]
    );

    const adminDeleteJamEvent = useCallback(
        async (jamId: bigint) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.adminDeleteJamEvent({ jamId });
        },
        [connection]
    );

    const adminEnsureLegacyJamsSeeded = useCallback(async () => {
        if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
        await connection.reducers.adminEnsureLegacyJamsSeeded({});
    }, [connection]);

    const addJamOrganizer = useCallback(
        async (jamId: bigint, userIdHex: string, role: 'co_organizer' | 'editor') => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.addJamOrganizer({
                jamId,
                userId: Identity.fromString(userIdHex.trim()),
                role,
            });
        },
        [connection]
    );

    const removeJamOrganizer = useCallback(
        async (jamId: bigint, userIdHex: string) => {
            if (!connection) throw new Error('Sin conexión con SpacetimeDB.');
            await connection.reducers.removeJamOrganizer({
                jamId,
                userId: Identity.fromString(userIdHex.trim()),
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
            hasSyncedOnce,
            isAuthenticated: Boolean(authUser && authToken),
            isAuthLoading,
            isAuthConfigured: isSpacetimeAuthConfigured,
            authUser,
            authError,
            data,
            effectivePermissions,
            isAuthorized,
            can,
            acquireDomain,
            login,
            cancelLogin,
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
            createPatchNote,
            updatePatchNote,
            setPatchNoteStatus,
            deletePatchNote,
            createCommunityBanner,
            updateCommunityBanner,
            setCommunityBannerEnabled,
            reorderCommunityBanners,
            deleteCommunityBanner,
            updateCommunityBannersSettings,
            adminAddNewsletterSubscriber,
            adminUpdateNewsletterSubscriber,
            adminDeleteNewsletterSubscriber,
            adminCreateLootDrop,
            adminUpdateLootDrop,
            adminSetLootDropEnabled,
            adminSetLootCampaignEnabled,
            adminCreateLootCampaign,
            adminUpdateLootCampaign,
            adminDeleteLootCampaign,
            adminDeleteLootDrop,
            adminDeleteLootClaim,
            adminUpsertLootMagicLink,
            adminRevokeLootMagicLink,
            adjustUserProfile,
            updateGameStats,
            submitGameProposal,
            updateSubmissionDraft,
            rejectGameSubmission,
            saveCatalogGameDraft,
            discardCatalogGameDraft,
            upsertJamCollectionSource,
            deleteJamCollectionSource,
            cancelCatalogSyncJob,
            updateCatalogCronConfig,
            pullSheetsToCache,
            enrichEntityFromStores,
            approveAndPublishSubmission,
            pushCatalogGameToSheet,
            pushAllDirtyGamesToSheet,
            backfillCatalogGameUids,
            startMultiSourceSyncJob,
            triggerStaticBuildDispatch,
            adminReviewDeveloperClaim,
            adminAssignGameToDeveloper,
            adminRevokeDeveloperGameAssignment,
            adminUpdateDeveloperEditDraft,
            adminApproveDeveloperGameEdit,
            adminRejectDeveloperGameEdit,
            adminUpsertDeveloperStudio,
            adminLinkGameToStudio,
            adminUnlinkGameFromStudio,
            adminAssignStudioMember,
            adminRevokeStudioMember,
            adminSyncStudiosFromCatalog,
            adminReviewJamEvent,
            adminSetJamPublicationStatus,
            adminUpdateJamGovernance,
            adminReassignJamOwner,
            adminDeleteJamEvent,
            adminEnsureLegacyJamsSeeded,
            addJamOrganizer,
            removeJamOrganizer,
        }),
        [
            connection,
            identity,
            isConnected,
            isSynced,
            hasSyncedOnce,
            authUser,
            authToken,
            isAuthLoading,
            authError,
            data,
            effectivePermissions,
            isAuthorized,
            can,
            acquireDomain,
            login,
            cancelLogin,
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
            createPatchNote,
            updatePatchNote,
            setPatchNoteStatus,
            deletePatchNote,
            createCommunityBanner,
            updateCommunityBanner,
            setCommunityBannerEnabled,
            reorderCommunityBanners,
            deleteCommunityBanner,
            updateCommunityBannersSettings,
            adminAddNewsletterSubscriber,
            adminUpdateNewsletterSubscriber,
            adminDeleteNewsletterSubscriber,
            adminCreateLootDrop,
            adminUpdateLootDrop,
            adminSetLootDropEnabled,
            adminSetLootCampaignEnabled,
            adminCreateLootCampaign,
            adminUpdateLootCampaign,
            adminDeleteLootCampaign,
            adminDeleteLootDrop,
            adminDeleteLootClaim,
            adminUpsertLootMagicLink,
            adminRevokeLootMagicLink,
            adjustUserProfile,
            updateGameStats,
            submitGameProposal,
            updateSubmissionDraft,
            rejectGameSubmission,
            saveCatalogGameDraft,
            discardCatalogGameDraft,
            upsertJamCollectionSource,
            deleteJamCollectionSource,
            cancelCatalogSyncJob,
            updateCatalogCronConfig,
            pullSheetsToCache,
            enrichEntityFromStores,
            approveAndPublishSubmission,
            pushCatalogGameToSheet,
            pushAllDirtyGamesToSheet,
            backfillCatalogGameUids,
            startMultiSourceSyncJob,
            triggerStaticBuildDispatch,
            adminReviewDeveloperClaim,
            adminAssignGameToDeveloper,
            adminRevokeDeveloperGameAssignment,
            adminUpdateDeveloperEditDraft,
            adminApproveDeveloperGameEdit,
            adminRejectDeveloperGameEdit,
            adminUpsertDeveloperStudio,
            adminLinkGameToStudio,
            adminUnlinkGameFromStudio,
            adminAssignStudioMember,
            adminRevokeStudioMember,
            adminSyncStudiosFromCatalog,
        ]
    );

    return <BackofficeContext.Provider value={value}>{children}</BackofficeContext.Provider>;
};

export const useBackoffice = () => useContext(BackofficeContext);
