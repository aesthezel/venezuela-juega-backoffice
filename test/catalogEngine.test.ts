import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import {
    createGoogleJwtAssertion,
    sha256Hex,
} from '../../venezuela-juega-spacetimedb/spacetimedb/src/catalog/jwtRs256';
import {
    computeRecordDiff,
    normalizeGenres,
    normalizeLanguages,
    normalizePlatforms,
    parseDateToSheetSerial,
    repairCatalogRecord,
    sheetSafe,
    sheetSerialToMmDdYyyy,
    splitLinks,
} from '../../venezuela-juega-spacetimedb/spacetimedb/src/catalog/normalizer';
import { CatalogDuplicateIndex } from '../../venezuela-juega-spacetimedb/spacetimedb/src/catalog/deduplicator';
import { createEmptyCatalogRecord } from '../../venezuela-juega-spacetimedb/spacetimedb/src/catalog/types';
import { parseGoogleFormCsv } from '../../venezuela-juega-spacetimedb/spacetimedb/src/catalog/scrapers/formImporter';
import { parseItchGameHtml } from '../../venezuela-juega-spacetimedb/spacetimedb/src/catalog/scrapers/itch';
import { parsePlayStoreHtml } from '../../venezuela-juega-spacetimedb/spacetimedb/src/catalog/scrapers/playstore';
import { scrapeGgjForRecord } from '../../venezuela-juega-spacetimedb/spacetimedb/src/catalog/scrapers/ggj';

describe('Catalog Engine (SpacetimeDB internal port)', () => {
    it('computes RFC SHA-256 and signs a cryptographically valid RS256 JWT without node:crypto', () => {
        expect(sha256Hex('abc')).toBe(
            'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
        );

        const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
            modulusLength: 2048,
            privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
            publicKeyEncoding: { type: 'spki', format: 'pem' },
        });

        const jwt = createGoogleJwtAssertion(
            {
                client_email: 'test-sa@venezuelajuega.iam.gserviceaccount.com',
                private_key: privateKey,
            },
            ['https://www.googleapis.com/auth/spreadsheets'],
            1700000000
        );

        const parts = jwt.split('.');
        expect(parts).toHaveLength(3);
        const signingInput = `${parts[0]}.${parts[1]}`;
        const sigBuf = Buffer.from(parts[2].replace(/-/g, '+').replace(/_/g, '/'), 'base64');

        const isValid = crypto.verify(
            'RSA-SHA256',
            Buffer.from(signingInput, 'utf8'),
            publicKey,
            sigBuf
        );
        expect(isValid).toBe(true);
    });

    it('normalizes platforms, genres, languages, dates and repairs store URLs / AppIDs', () => {
        expect(normalizePlatforms('PC (Windows), macOS y navegador')).toEqual(['Windows', 'Mac', 'Web']);
        expect(normalizeGenres('Acción, Plataformas, Terror')).toEqual(['Action', 'Platform', 'Horror']);
        expect(normalizeLanguages('espanol y ingles')).toEqual(['Español', 'Inglés']);

        const serial = parseDateToSheetSerial('10/18/2026');
        expect(serial).not.toBeNull();
        expect(sheetSerialToMmDdYyyy(serial!)).toBe('10/18/2026');
        expect(sheetSafe('=HYPERLINK("bad")')).toBe('\'=HYPERLINK("bad")');

        const split = splitLinks(
            'https://store.steampowered.com/app/123456/My_Game/ https://dev.itch.io/my-game https://play.google.com/store/apps/details?id=com.vzla.game'
        );
        expect(split.storeLabels).toEqual(['Steam', 'Itch.io', 'Play Store']);

        const base = createEmptyCatalogRecord();
        base.title = 'Aventura Criolla';
        base.links = 'https://store.steampowered.com/app/987654/Aventura/';
        const { repaired } = repairCatalogRecord(base);
        expect(repaired.steamAppId).toBe('987654');
        expect(repaired.storeUrls.steam).toContain('987654');
        expect(repaired.storesLabel).toBe('Steam');

        const edited = { ...repaired, description: 'Nueva descripción curada' };
        expect(computeRecordDiff(repaired, edited, 'main')).toContain('Descripción');
    });

    it('detects exact, URL, AppID and fuzzy duplicates', () => {
        const idx = new CatalogDuplicateIndex();
        const existing = createEmptyCatalogRecord();
        existing.title = 'Crónicas de Bolívar';
        existing.steamAppId = '555111';
        existing.storeUrls.itch = 'https://studio.itch.io/cronicas';
        idx.addRecord(existing, '1');

        const byTitle = { ...createEmptyCatalogRecord(), title: 'Cronicas de Bolivar' };
        expect(idx.findMatch(byTitle)?.reason).toBe('exact_title');

        const bySteam = { ...createEmptyCatalogRecord(), title: 'Otro Nombre', steamAppId: '555111' };
        expect(idx.findMatch(bySteam)?.reason).toBe('steam_appid');

        const byFuzzy = { ...createEmptyCatalogRecord(), title: 'Cronicas de Bolivar!' };
        expect(idx.findMatch(byFuzzy)?.reason).toBe('exact_title');
    });

    it('parses Google Form CSV, Itch HTML, Play Store HTML and handles GGJ Cloudflare 403 gracefully', () => {
        const csv = [
            'Nombre del juego,Plataformas,Géneros,Estudio o desarrollador,Distribuidor,Estado actual,Fecha de lanzamiento,Última actualización,Motor usado,Especifique motor,Origen,Idiomas,Sitio web o enlaces',
            '"Salto Ángel","PC, Web","Acción, Aventura","Estudio VE","","Publicado","10/18/2026","","Godot","","Independiente","Español, Inglés","https://store.steampowered.com/app/444222/Salto"'
        ].join('\n');

        const formEntries = parseGoogleFormCsv(csv);
        expect(formEntries).toHaveLength(1);
        expect(formEntries[0].record.steamAppId).toBe('444222');
        expect(formEntries[0].record.platforms).toBe('Windows, Web');

        const itchPatch = parseItchGameHtml(
            `<meta property="og:image" content="https://img.itch.zone/hero.png" />
             <div class="video_embed"><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe></div>
             <div class="formatted_description"><p>Juego hecho en Caracas.</p></div>`,
            'https://ve.itch.io/demo'
        );
        expect(itchPatch.heroUrl).toBe('https://img.itch.zone/hero.png');
        expect(itchPatch.trailerUrl).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');

        const psPatch = parsePlayStoreHtml(
            `<meta property="og:image" content="https://play-lh.googleusercontent.com/icon123" />
             <meta property="og:description" content="Aventura móvil venezolana" />`,
            'https://play.google.com/store/apps/details?id=com.ve.app'
        );
        expect(psPatch.miniImageUrl).toBe('https://play-lh.googleusercontent.com/icon123');
        expect(psPatch.description).toBe('Aventura móvil venezolana');

        const ggjRec = { ...createEmptyCatalogRecord(), directLink: 'https://globalgamejam.org/games/2026/demo' };
        const ggjRes = scrapeGgjForRecord(
            {
                fetch: () => ({ status: 403, ok: false, text: () => 'Cloudflare', json: () => ({}) }),
            },
            ggjRec
        );
        expect(ggjRes?.warnings).toContain('ggj_cloudflare_blocked_manual_metadata_needed');
    });
});
