import { describe, it, expect } from 'vitest';
import { tables } from '../src/spacetimedb/module_bindings';
import {
    BACKOFFICE_BLOG_POST_STATUSES,
    buildBackofficeSubscriptionQueries,
} from '../src/spacetimedb/BackofficeProvider';

describe('Backoffice SpacetimeDB subscription queries', () => {
    it('filters blog_post by indexed status values instead of a sequential full-table scan', () => {
        const sql = buildBackofficeSubscriptionQueries(tables).map((q) => q.toSql());

        expect(sql).not.toContain('SELECT * FROM "blog_post"');
        for (const status of BACKOFFICE_BLOG_POST_STATUSES) {
            expect(sql.some((q) => q.includes('blog_post') && q.includes(`'${status}'`))).toBe(true);
        }
    });

    it('retains required admin views and tables', () => {
        const sql = buildBackofficeSubscriptionQueries(tables).map((q) => q.toSql());

        expect(sql).toContain('SELECT * FROM "rbac_role"');
        expect(sql).toContain('SELECT * FROM "site_config"');
        expect(sql).toContain('SELECT * FROM "community_banner"');
        expect(sql).toContain('SELECT * FROM "admin_newsletter_subscribers"');
        expect(sql).toContain('SELECT * FROM "admin_loot_key_drops"');
        expect(sql).toContain('SELECT * FROM "admin_loot_claims"');
        expect(sql).toContain('SELECT * FROM "admin_loot_media"');
        expect(sql).toContain('SELECT * FROM "admin_loot_campaigns"');
        expect(sql).toContain('SELECT * FROM "admin_loot_magic_links"');
        expect(sql).toContain('SELECT * FROM "admin_developer_assignments"');
        expect(sql).toContain('SELECT * FROM "admin_developer_claims"');
        expect(sql).toContain('SELECT * FROM "admin_developer_edit_requests"');
        expect(sql).toContain('SELECT * FROM "developer_studio"');
        expect(sql).toContain('SELECT * FROM "developer_studio_game"');
        expect(sql).toContain('SELECT * FROM "admin_developer_studio_members"');
        expect(sql).toContain('SELECT * FROM "game_stats"');
        expect(sql).toContain('SELECT * FROM "firefly"');
        expect(sql).toContain('SELECT * FROM "admin_users"');
    });
});
