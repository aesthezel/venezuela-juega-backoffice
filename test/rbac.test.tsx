// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/preact';
import {
    PERMISSIONS,
    resolveEffectivePermissions,
} from '@/spacetimedb/permissions';
import { PermissionSwitchMatrix } from '@/features/rbac/PermissionSwitchMatrix';

describe('Backoffice RBAC resolution', () => {
    it('inherits permissions from assigned roles and respects explicit overrides', () => {
        const rolesBySlug = {
            blog_author: {
                slug: 'blog_author',
                permissions: [PERMISSIONS.BACKOFFICE_ACCESS_PANEL, PERMISSIONS.BLOG_WRITE_POST],
            },
            moderator: {
                slug: 'moderator',
                permissions: [PERMISSIONS.BLOG_DELETE_COMMENTS],
            },
        };

        const effective = resolveEffectivePermissions(
            ['blog_author', 'moderator'],
            rolesBySlug,
            [
                { permission: PERMISSIONS.BLOG_DELETE_COMMENTS, enabled: false }, // revoke inherited
                { permission: 'jam_manage_entries', enabled: true }, // custom feature permission
            ]
        );

        expect(effective.has(PERMISSIONS.BACKOFFICE_ACCESS_PANEL)).toBe(true);
        expect(effective.has(PERMISSIONS.BLOG_WRITE_POST)).toBe(true);
        expect(effective.has(PERMISSIONS.BLOG_DELETE_COMMENTS)).toBe(false);
        expect(effective.has('jam_manage_entries')).toBe(true);
    });
});

describe('PermissionSwitchMatrix UI', () => {
    afterEach(() => {
        cleanup();
    });

    it('calls onToggle when switching a permission and allows adding custom feature permissions', async () => {
        const onToggle = vi.fn().mockResolvedValue(undefined);
        const { getByLabelText, getByPlaceholderText, getByRole } = render(
            <PermissionSwitchMatrix
                effectivePermissions={new Set([PERMISSIONS.BACKOFFICE_ACCESS_PANEL])}
                inheritedPermissions={new Set([PERMISSIONS.BACKOFFICE_ACCESS_PANEL])}
                overridesByPermission={{}}
                onToggle={onToggle}
            />
        );

        const blogWriteToggle = getByLabelText(`Permiso ${PERMISSIONS.BLOG_WRITE_POST}`);
        fireEvent.click(blogWriteToggle);
        await waitFor(() => {
            expect(onToggle).toHaveBeenCalledWith(PERMISSIONS.BLOG_WRITE_POST, true);
        });

        const customInput = getByPlaceholderText(/jam_manage_entries/i);
        fireEvent.input(customInput, { target: { value: 'studio_edit_profile' } });
        fireEvent.submit(customInput.closest('form')!);
        await waitFor(() => {
            expect(onToggle).toHaveBeenCalledWith('studio_edit_profile', true);
        });
    });
});
