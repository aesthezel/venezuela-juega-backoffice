import { ComponentChildren } from 'preact';
import { useBackoffice } from '@/spacetimedb/BackofficeProvider';

interface PermissionGateProps {
    permission?: string;
    anyOf?: string[];
    fallback?: ComponentChildren;
    children: ComponentChildren;
}

export const PermissionGate = ({
    permission,
    anyOf,
    fallback = null,
    children,
}: PermissionGateProps) => {
    const { can } = useBackoffice();

    const allowed = permission
        ? can(permission)
        : anyOf && anyOf.length > 0
            ? anyOf.some((p) => can(p))
            : true;

    if (!allowed) {
        return <>{fallback}</>;
    }

    return <>{children}</>;
};
