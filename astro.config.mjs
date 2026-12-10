// @ts-check
import { defineConfig, envField } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import vercel from '@astrojs/vercel';

// https://astro.build/config
export default defineConfig({
  vite: {
    plugins: [tailwindcss()]
  },

  adapter: vercel(),
  env: {
        schema: {
            RESEND_API_KEY: envField.string({
                context: "server",
                access: "secret",
                optional: true,
            }),
            CONTACT_TO_EMAIL: envField.string({
                context: "server",
                access: "secret",
                optional: true,
            }),
            CONTACT_FROM_EMAIL: envField.string({
                context: "server",
                access: "secret",
                optional: true,
            }),
            RESEND_FROM_EMAIL: envField.string({
                context: "server",
                access: "secret",
                optional: true,
            }),
        },
    },
});