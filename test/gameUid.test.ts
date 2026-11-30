import { describe, expect, it } from 'vitest';
import {
    GAME_UID_REGEX,
    isValidGameUid,
    normalizeGameUid,
    parseCatalogRecord,
} from '@/spacetimedb/catalogTypes';
import {
    generateGameUid,
    isValidGameUid as isValidBackendGameUid,
    normalizeGameUid as normalizeBackendGameUid,
} from '../../venezuela-juega-spacetimedb/spacetimedb/src/catalog/gameUid';

describe('Immutable Game UID system (vj_<16 base32>)', () => {
    it('generates deterministic 19-char vj_<16 base32> UIDs with zero collisions across a batch', () => {
        const seen = new Set<string>();
        const ts = 1_764_470_400_000_000n;

        for (let i = 0; i < 250; i++) {
            const uid = generateGameUid(
                {
                    timestampMicros: ts,
                    sheetKind: i % 2 === 0 ? 'main' : 'jams',
                    slug: `juego-de-prueba-${i}`,
                    salt: i,
                },
                seen
            );
            expect(uid).toMatch(GAME_UID_REGEX);
            expect(uid.length).toBe(19);
            expect(isValidGameUid(uid)).toBe(true);
            expect(isValidBackendGameUid(uid)).toBe(true);
            expect(seen.has(uid)).toBe(false);
            seen.add(uid);
        }

        // Determinism check: same inputs produce identical UID when not in existingUids
        const a = generateGameUid({ timestampMicros: ts, sheetKind: 'main', slug: 'false-oath', salt: 1 });
        const b = generateGameUid({ timestampMicros: ts, sheetKind: 'main', slug: 'false-oath', salt: 1 });
        expect(a).toBe(b);
    });

    it('rejects legacy sequential numbers and invalid formats cleanly', () => {
        expect(isValidGameUid('1')).toBe(false);
        expect(isValidGameUid('206')).toBe(false);
        expect(isValidGameUid('vj_short')).toBe(false);
        expect(isValidGameUid('vj_0123456789abcdef')).toBe(true);
        expect(normalizeGameUid('  VJ_0123456789ABCDEF  ')).toBe('vj_0123456789abcdef');
        expect(normalizeBackendGameUid('206')).toBe('');
        expect(normalizeGameUid(206)).toBe('');

        const fromLegacy = parseCatalogRecord(JSON.stringify({ title: 'False Oath', uid: 1 }));
        expect(fromLegacy.uid).toBe('');

        const fromValid = parseCatalogRecord(
            JSON.stringify({ title: 'False Oath', uid: 'VJ_0123456789ABCDEF' })
        );
        expect(fromValid.uid).toBe('vj_0123456789abcdef');
    });
});
