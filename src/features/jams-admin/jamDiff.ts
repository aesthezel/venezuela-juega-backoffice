import type { JamEventAdminRow, JamPublishedSnapshotRow } from '@/spacetimedb/BackofficeProvider';

export const HEX_IDENTITY_RE = /^[0-9a-f]{64}$/i;

export interface ParsedJamSection {
    id: string;
    type: string;
    title: string;
    enabled: boolean;
}

export interface JamDiffEntry {
    key: string;
    label: string;
    liveValue: string;
    draftValue: string;
}

export function formatShortIdentity(hex: string): string {
    if (!hex) return 'Sin asignar';
    if (hex.length <= 16) return hex;
    return `${hex.slice(0, 8)}…${hex.slice(-6)}`;
}

export function parseJamSections(rawJson: string): ParsedJamSection[] {
    try {
        const parsed = JSON.parse(rawJson || '{}') as { sections?: unknown };
        const arr = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed?.sections)
                ? parsed.sections
                : [];
        return arr
            .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
            .map((item, idx) => ({
                id: String(item.id ?? `section-${idx + 1}`),
                type: String(item.type ?? 'unknown'),
                title: String(item.title ?? item.venueName ?? item.label ?? ''),
                enabled: item.enabled !== false,
            }));
    } catch {
        return [];
    }
}

function summarizeSections(rawJson: string): string {
    const sections = parseJamSections(rawJson);
    if (sections.length === 0) return '0 segmentos';
    const activeCount = sections.filter((s) => s.enabled).length;
    const names = sections.map((s) =>
        `${s.type}${s.title ? ` (${s.title})` : ''}${s.enabled ? '' : ' [oculto]'}`
    );
    return `${activeCount}/${sections.length} activos: ${names.join(', ')}`;
}

function formatDiffValue(val: unknown): string {
    if (typeof val === 'boolean') return val ? 'Sí' : 'No';
    const str = String(val ?? '').trim();
    return str.length > 0 ? str : '—';
}

const COMPARED_FIELDS: ReadonlyArray<{
    key: keyof JamEventAdminRow & keyof JamPublishedSnapshotRow;
    label: string;
}> = [
    { key: 'name', label: 'Nombre' },
    { key: 'shortName', label: 'Nombre corto' },
    { key: 'slug', label: 'Slug' },
    { key: 'edition', label: 'Edición' },
    { key: 'tagline', label: 'Tagline' },
    { key: 'eventStatus', label: 'Estado del evento' },
    { key: 'isFeatured', label: 'Destacada' },
    { key: 'sortPriority', label: 'Prioridad de orden' },
    { key: 'organizerName', label: 'Organizador' },
    { key: 'platform', label: 'Plataforma' },
    { key: 'startDateIso', label: 'Inicio' },
    { key: 'endDateIso', label: 'Cierre' },
    { key: 'registrationOpenIso', label: 'Apertura de inscripción' },
    { key: 'registrationCloseIso', label: 'Cierre de inscripción' },
    { key: 'registrationUrl', label: 'URL de inscripción' },
    { key: 'registrationLabel', label: 'Etiqueta de inscripción' },
    { key: 'submissionUrl', label: 'URL de entregas' },
    { key: 'onlineUrl', label: 'URL online / Discord' },
    { key: 'attendanceMode', label: 'Modalidad' },
    { key: 'locationVenue', label: 'Sede / Venue' },
    { key: 'locationAddress', label: 'Dirección' },
    { key: 'locationCity', label: 'Ciudad' },
    { key: 'locationState', label: 'Estado' },
    { key: 'locationCountry', label: 'País' },
    { key: 'jamOrgUid', label: 'Sede histórica (jam_org_uid)' },
    { key: 'gamesTitle', label: 'Título sección juegos' },
    { key: 'gamesSubtitle', label: 'Subtítulo sección juegos' },
    { key: 'isCharity', label: 'Evento benéfico' },
    { key: 'donationUrl', label: 'URL de donación' },
    { key: 'donationGoal', label: 'Meta de donación' },
    { key: 'heroImage', label: 'Imagen hero' },
    { key: 'heroGradient', label: 'Gradiente hero' },
    { key: 'logoUrl', label: 'Logo' },
    { key: 'accentColor', label: 'Color de acento' },
    { key: 'accentTextColor', label: 'Color texto acento' },
    { key: 'statsJson', label: 'Estadísticas (JSON)' },
];

export function computeJamDiff(
    draft: JamEventAdminRow,
    live: JamPublishedSnapshotRow
): JamDiffEntry[] {
    const diffs: JamDiffEntry[] = [];

    for (const field of COMPARED_FIELDS) {
        const liveVal = live[field.key];
        const draftVal = draft[field.key];
        if (String(liveVal ?? '') !== String(draftVal ?? '')) {
            diffs.push({
                key: field.key,
                label: field.label,
                liveValue: formatDiffValue(liveVal),
                draftValue: formatDiffValue(draftVal),
            });
        }
    }

    if (live.sectionsJson !== draft.sectionsJson) {
        diffs.push({
            key: 'sectionsJson',
            label: 'Segmentos de página',
            liveValue: summarizeSections(live.sectionsJson),
            draftValue: summarizeSections(draft.sectionsJson),
        });
    }

    return diffs;
}
