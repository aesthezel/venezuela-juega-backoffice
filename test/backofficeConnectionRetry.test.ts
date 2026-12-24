import { describe, expect, it } from 'vitest';
import {
    getSpacetimeDBRetryDelay,
    isSpacetimeDBTokenAuthError,
    SPACETIMEDB_RETRY_MAX_DELAY_MS,
} from '@/spacetimedb/connectionRetry';

describe('Backoffice SpacetimeDB connection retry policy', () => {
    it('doubles the delay after each consecutive failed attempt', () => {
        expect([0, 1, 2, 3].map(getSpacetimeDBRetryDelay)).toEqual([
            5_000,
            10_000,
            20_000,
            40_000,
        ]);
    });

    it('caps long outages at five minutes and handles invalid attempt values safely', () => {
        expect(getSpacetimeDBRetryDelay(20)).toBe(SPACETIMEDB_RETRY_MAX_DELAY_MS);
        expect(getSpacetimeDBRetryDelay(-1)).toBe(5_000);
        expect(getSpacetimeDBRetryDelay(Number.NaN)).toBe(5_000);
    });

    it('detects 401 and invalid JWT handshake errors', () => {
        expect(isSpacetimeDBTokenAuthError({ status: 401 })).toBe(true);
        expect(isSpacetimeDBTokenAuthError({ name: 'WebSocketTokenError', message: 'bad token' })).toBe(true);
        expect(isSpacetimeDBTokenAuthError(new Error('HTTP 401 Unauthorized'))).toBe(true);
        expect(isSpacetimeDBTokenAuthError(new Error('Failed to verify token'))).toBe(true);
        expect(isSpacetimeDBTokenAuthError(new Error('Network offline'))).toBe(false);
        expect(isSpacetimeDBTokenAuthError(null)).toBe(false);
    });
});
