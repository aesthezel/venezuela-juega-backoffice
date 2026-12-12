import type { IconDefinition, IconName } from '@fortawesome/fontawesome-svg-core';
import {
    faBullhorn,
    faGamepad,
    faGlobe,
    faHeart,
    faStar,
    faTrophy,
    faUsers,
} from '@fortawesome/free-solid-svg-icons';
import { BRAND_ICON_PATHS } from './brandIconData';

function makeBrandIcon(key: string): IconDefinition {
    const entry = BRAND_ICON_PATHS[key];
    if (!entry) return faGlobe;
    const [width, height, svgPath] = entry;
    return {
        prefix: 'fab',
        iconName: key as IconName,
        icon: [width, height, [], '', svgPath],
    };
}

export interface CommunityIconOption {
    key: string;
    label: string;
    icon: IconDefinition;
}

export const COMMUNITY_ICON_OPTIONS: readonly CommunityIconOption[] = [
    { key: 'discord', label: 'Discord', icon: makeBrandIcon('discord') },
    { key: 'instagram', label: 'Instagram', icon: makeBrandIcon('instagram') },
    { key: 'tiktok', label: 'TikTok', icon: makeBrandIcon('tiktok') },
    { key: 'youtube', label: 'YouTube', icon: makeBrandIcon('youtube') },
    { key: 'twitch', label: 'Twitch', icon: makeBrandIcon('twitch') },
    { key: 'x', label: 'X / Twitter', icon: makeBrandIcon('x') },
    { key: 'whatsapp', label: 'WhatsApp', icon: makeBrandIcon('whatsapp') },
    { key: 'telegram', label: 'Telegram', icon: makeBrandIcon('telegram') },
    { key: 'github', label: 'GitHub', icon: makeBrandIcon('github') },
    { key: 'facebook', label: 'Facebook', icon: makeBrandIcon('facebook') },
    { key: 'linkedin', label: 'LinkedIn', icon: makeBrandIcon('linkedin') },
    { key: 'reddit', label: 'Reddit', icon: makeBrandIcon('reddit') },
    { key: 'bluesky', label: 'Bluesky', icon: makeBrandIcon('bluesky') },
    { key: 'threads', label: 'Threads', icon: makeBrandIcon('threads') },
    { key: 'steam', label: 'Steam', icon: makeBrandIcon('steam') },
    { key: 'itch', label: 'Itch.io', icon: makeBrandIcon('itch') },
    { key: 'patreon', label: 'Patreon', icon: makeBrandIcon('patreon') },
    { key: 'kickstarter', label: 'Kickstarter', icon: makeBrandIcon('kickstarter') },
    { key: 'globe', label: 'Web', icon: faGlobe },
    { key: 'users', label: 'Comunidad', icon: faUsers },
    { key: 'bullhorn', label: 'Anuncio', icon: faBullhorn },
    { key: 'trophy', label: 'Game Jam', icon: faTrophy },
    { key: 'gamepad', label: 'Juegos', icon: faGamepad },
    { key: 'star', label: 'Destacado', icon: faStar },
    { key: 'heart', label: 'Apoyo', icon: faHeart },
];

const ICON_BY_KEY = new Map<string, IconDefinition>(
    COMMUNITY_ICON_OPTIONS.map((item) => [item.key, item.icon])
);

export function getCommunityIconDefinition(key: string): IconDefinition {
    return ICON_BY_KEY.get(key.trim().toLowerCase()) ?? faGlobe;
}

export function getContrastTextColor(hexColor: string): '#0D0A19' | '#F7F5FF' {
    const clean = hexColor.trim().replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#F7F5FF';
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
    return luminance > 0.42 ? '#0D0A19' : '#F7F5FF';
}

export interface CommunityNetworkPreset {
    id: string;
    label: string;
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
}

export const COMMUNITY_NETWORK_PRESETS: readonly CommunityNetworkPreset[] = [
    {
        id: 'discord',
        label: 'Discord',
        slug: 'community-discord',
        eyebrow: 'COMUNIDAD · DISCORD',
        title: 'Únete a nuestro servidor de Discord',
        description:
            'Comparte avances, busca equipo para Game Jams y conecta en tiempo real con desarrolladores venezolanos.',
        secondaryText: '',
        ctaLabel: 'Unirme a Discord',
        ctaUrl: 'https://discord.gg/venezuelajuega',
        isExternal: true,
        iconKey: 'discord',
        accentColor: '#5865F2',
        accentSecondary: '#22D3EE',
    },
    {
        id: 'instagram',
        label: 'Instagram',
        slug: 'community-instagram',
        eyebrow: 'COMUNIDAD · INSTAGRAM',
        title: 'Síguenos en Instagram',
        description:
            'Trailers, estrenos semanales, devlogs destacados y el pulso visual de los estudios hechos en Venezuela.',
        secondaryText: '',
        ctaLabel: 'Seguir en Instagram',
        ctaUrl: 'https://www.instagram.com/venezuelajuega',
        isExternal: true,
        iconKey: 'instagram',
        accentColor: '#F245C0',
        accentSecondary: '#FFD02B',
    },
    {
        id: 'tiktok',
        label: 'TikTok',
        slug: 'community-tiktok',
        eyebrow: 'COMUNIDAD · TIKTOK',
        title: 'Descubre clips y gameplays en TikTok',
        description:
            'Videos cortos con curiosidades, gameplays rápidos y momentos de los videojuegos creados en Venezuela.',
        secondaryText: '',
        ctaLabel: 'Seguir en TikTok',
        ctaUrl: 'https://www.tiktok.com/@venezuelajuega',
        isExternal: true,
        iconKey: 'tiktok',
        accentColor: '#FE2C55',
        accentSecondary: '#25F4EE',
    },
    {
        id: 'youtube',
        label: 'YouTube',
        slug: 'community-youtube',
        eyebrow: 'COMUNIDAD · YOUTUBE',
        title: 'Suscríbete a nuestro canal de YouTube',
        description:
            'Entrevistas a estudios, showcases de Game Jams, análisis y trailers oficiales de la escena local.',
        secondaryText: '',
        ctaLabel: 'Ir a YouTube',
        ctaUrl: 'https://www.youtube.com/@venezuelajuega',
        isExternal: true,
        iconKey: 'youtube',
        accentColor: '#FF203A',
        accentSecondary: '#FFD02B',
    },
    {
        id: 'twitch',
        label: 'Twitch',
        slug: 'community-twitch',
        eyebrow: 'COMUNIDAD · TWITCH',
        title: 'Acompáñanos en directo por Twitch',
        description:
            'Probamos juegos venezolanos en vivo, cubrimos jams y conversamos con creadores de toda la región.',
        secondaryText: '',
        ctaLabel: 'Ver en Twitch',
        ctaUrl: 'https://www.twitch.tv/venezuelajuega',
        isExternal: true,
        iconKey: 'twitch',
        accentColor: '#9146FF',
        accentSecondary: '#22D3EE',
    },
    {
        id: 'x',
        label: 'X / Twitter',
        slug: 'community-x',
        eyebrow: 'COMUNIDAD · X',
        title: 'Mantente al día en X (Twitter)',
        description:
            'Noticias al instante, convocatorias de eventos, lanzamientos en Steam y novedades del archivo.',
        secondaryText: '',
        ctaLabel: 'Seguir en X',
        ctaUrl: 'https://x.com/venezuelajuega',
        isExternal: true,
        iconKey: 'x',
        accentColor: '#1DA1F2',
        accentSecondary: '#F7F5FF',
    },
    {
        id: 'whatsapp',
        label: 'WhatsApp',
        slug: 'community-whatsapp',
        eyebrow: 'COMUNIDAD · WHATSAPP',
        title: 'Únete al canal de WhatsApp',
        description:
            'Recibe alertas directas de Game Jams, estrenos venezolanos y convocatorias importantes en tu teléfono.',
        secondaryText: '',
        ctaLabel: 'Unirme al canal',
        ctaUrl: 'https://whatsapp.com/channel/',
        isExternal: true,
        iconKey: 'whatsapp',
        accentColor: '#25D366',
        accentSecondary: '#FFD02B',
    },
    {
        id: 'telegram',
        label: 'Telegram',
        slug: 'community-telegram',
        eyebrow: 'COMUNIDAD · TELEGRAM',
        title: 'Conecta en nuestra comunidad de Telegram',
        description:
            'Noticias, recursos de desarrollo y avisos rápidos de la comunidad gamer y dev venezolana.',
        secondaryText: '',
        ctaLabel: 'Abrir Telegram',
        ctaUrl: 'https://t.me/venezuelajuega',
        isExternal: true,
        iconKey: 'telegram',
        accentColor: '#26A5E4',
        accentSecondary: '#22D3EE',
    },
    {
        id: 'github',
        label: 'GitHub',
        slug: 'community-github',
        eyebrow: 'CÓDIGO ABIERTO · GITHUB',
        title: 'Colabora en el código de Venezuela Juega',
        description:
            'El archivo es open source. Propón mejoras, reporta bugs o contribuye nuevas herramientas para la comunidad.',
        secondaryText: '',
        ctaLabel: 'Ver repositorio',
        ctaUrl: 'https://github.com/aesthezel/venezuela-juega',
        isExternal: true,
        iconKey: 'github',
        accentColor: '#8B5CF6',
        accentSecondary: '#22D3EE',
    },
];

export const QUICK_ACCENT_SWATCHES = [
    '#5865F2',
    '#F245C0',
    '#FE2C55',
    '#FF203A',
    '#9146FF',
    '#25D366',
    '#26A5E4',
    '#FFD02B',
    '#00A185',
    '#2F6BFF',
] as const;
