import { describe, it, expect } from 'vitest';
import { tables } from '../src/spacetimedb/module_bindings';
import {
    BACKOFFICE_BLOG_POST_STATUSES,
    buildBackofficeDomainSubscriptionQueries,
    buildBackofficeSubscriptionQueries,
} from '../src/spacetimedb/BackofficeProvider';

describe('Backoffice SpacetimeDB subscription queries', () => {
    it('filters boot tables by indexed columns instead of sequential full-table scans', () => {
        const sql = buildBackofficeSubscriptionQueries(tables).map((q) => q.toSql());

        // No sequential scans on any public table
        expect(sql).not.toContain('SELECT * FROM "blog_post"');
        expect(sql).not.toContain('SELECT * FROM "patch_note"');
        expect(sql).not.toContain('SELECT * FROM "rbac_role"');
        expect(sql).not.toContain('SELECT * FROM "site_config"');
        expect(sql).not.toContain('SELECT * FROM "community_banner"');
        expect(sql).not.toContain('SELECT * FROM "game_stats"');

        // Unused / noisy tables removed from backoffice
        expect(sql.some((q) => q.includes('"profile"'))).toBe(false);
        expect(sql.some((q) => q.includes('"firefly"'))).toBe(false);

        // Heavy domains moved to on-demand subscriptions
        expect(sql).not.toContain('SELECT * FROM "admin_catalog_games"');
        expect(sql).not.toContain('SELECT * FROM "admin_sync_jobs"');
        expect(sql.some((q) => q.includes('"blog_comment"'))).toBe(false);
        expect(sql.some((q) => q.includes('"developer_studio"'))).toBe(false);
        expect(sql.some((q) => q.includes('"developer_studio_game"'))).toBe(false);
        expect(sql.some((q) => q.includes('"jam_event_published"'))).toBe(false);

        for (const status of BACKOFFICE_BLOG_POST_STATUSES) {
            expect(sql.some((q) => q.includes('blog_post') && q.includes(`'${status}'`))).toBe(true);
            expect(sql.some((q) => q.includes('patch_note') && q.includes(`'${status}'`))).toBe(true);
        }
        expect(sql.filter((q) => q.toLowerCase().includes('rbac_role') && q.toLowerCase().includes('is_system'))).toHaveLength(2);
        expect(sql.some((q) => q.includes('site_config') && q.includes('scope') && q.includes("'global'"))).toBe(true);
        expect(sql.filter((q) => q.toLowerCase().includes('community_banner') && q.toLowerCase().includes('is_enabled'))).toHaveLength(2);
        expect(sql.some((q) => q.includes('game_stats') && q.includes('scope') && q.includes("'global'"))).toBe(true);
    });

    it('retains required lightweight admin views in the boot subscription', () => {
        const sql = buildBackofficeSubscriptionQueries(tables).map((q) => q.toSql());

        expect(sql).toContain('SELECT * FROM "admin_catalog_summary"');
        expect(sql).toContain('SELECT * FROM "admin_newsletter_subscribers"');
        expect(sql).toContain('SELECT * FROM "admin_loot_key_drops"');
        expect(sql).toContain('SELECT * FROM "admin_loot_claims"');
        expect(sql).toContain('SELECT * FROM "admin_loot_media"');
        expect(sql).toContain('SELECT * FROM "admin_loot_campaigns"');
        expect(sql).toContain('SELECT * FROM "admin_loot_magic_links"');
        expect(sql).toContain('SELECT * FROM "admin_developer_assignments"');
        expect(sql).toContain('SELECT * FROM "admin_developer_claims"');
        expect(sql).toContain('SELECT * FROM "admin_developer_edit_requests"');
        expect(sql).toContain('SELECT * FROM "admin_developer_studio_members"');
        expect(sql).toContain('SELECT * FROM "admin_users"');
        expect(sql).toContain('SELECT * FROM "admin_jam_events"');
        expect(sql).toContain('SELECT * FROM "admin_jam_organizers"');
    });

    it('builds indexed on-demand domain subscriptions for heavy tables', () => {
        expect(buildBackofficeDomainSubscriptionQueries(tables, 'catalogGames').map((q) => q.toSql())).toEqual([
            'SELECT * FROM "admin_catalog_games"',
        ]);
        expect(buildBackofficeDomainSubscriptionQueries(tables, 'syncJobs').map((q) => q.toSql())).toEqual([
            'SELECT * FROM "admin_sync_jobs"',
        ]);

        const studioSql = buildBackofficeDomainSubscriptionQueries(tables, 'developerStudios').map((q) => q.toSql().toLowerCase());
        expect(studioSql.filter((q) => q.includes('developer_studio') && q.includes('is_verified'))).toHaveLength(2);
        expect(studioSql.some((q) => q.includes('developer_studio_game') && q.includes('scope') && q.includes("'global'"))).toBe(true);

        const commentSql = buildBackofficeDomainSubscriptionQueries(tables, 'blogComments', [5n, 2n, 5n]).map((q) => q.toSql());
        expect(commentSql).toHaveLength(2);
        expect(commentSql[0]).toContain('"post_id" = 2');
        expect(commentSql[1]).toContain('"post_id" = 5');

        const jamPublishedSql = buildBackofficeDomainSubscriptionQueries(tables, 'jamPublishedSnapshots').map((q) => q.toSql());
        expect(jamPublishedSql).toHaveLength(1);
        expect(jamPublishedSql[0]).toContain('jam_event_published');
        expect(jamPublishedSql[0]).toContain('scope');
        expect(jamPublishedSql[0]).toContain("'global'");
    });
});
