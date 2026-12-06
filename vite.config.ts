import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'path';

const tauriDevHost = process.env.TAURI_DEV_HOST;

export default defineConfig({
    base: '/',
    clearScreen: false,
    envPrefix: ['VITE_', 'TAURI_ENV_*'],
    server: {
        port: 5174,
        strictPort: true,
        host: tauriDevHost || false,
        hmr: tauriDevHost
            ? {
                  protocol: 'ws',
                  host: tauriDevHost,
                  port: 5175,
              }
            : undefined,
        watch: {
            ignored: ['**/src-tauri/**'],
        },
    },
    plugins: [
        preact(),
        tailwindcss(),
    ],
    resolve: {
        dedupe: ['preact', 'preact/hooks', 'preact/compat'],
        alias: [
            { find: '@', replacement: resolve(__dirname, './src') },
            { find: 'react-dom/test-utils', replacement: 'preact/test-utils' },
            { find: 'react-dom', replacement: 'preact/compat' },
            { find: 'react', replacement: 'preact/compat' },
        ],
    },
    build: {
        rollupOptions: {
            output: {
                manualChunks(id: string) {
                    if (id.includes('oidc-client-ts')) return 'oidc';
                    if (id.includes('@fortawesome')) return 'fontawesome';
                    if (id.includes('preact') || id.includes('@preact')) return 'preact';
                },
            },
        },
    },
});
