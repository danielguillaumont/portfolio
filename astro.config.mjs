// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readFileSync } from 'node:fs';

const profile = JSON.parse(readFileSync(new URL('./content/profile.json', import.meta.url), 'utf8'));

// https://astro.build/config
export default defineConfig({
  site: process.env.SITE_URL || profile.site,
  integrations: [sitemap()],
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  build: { inlineStylesheets: 'auto' },
});
