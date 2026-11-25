import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'path';

export default defineConfig({
    base: '/',
    server: {
        port: 5174,
        strictPort: true,
    },
    plugins: [
        preact(),
        tailwindcss(),
    ],
    resolve: {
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
