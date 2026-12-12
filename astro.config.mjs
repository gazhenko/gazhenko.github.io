import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://gazhenko.dev',
  trailingSlash: 'ignore',
  compressHTML: false,
  integrations: [sitemap()],
  // Old Jekyll URLs, so links from 2019 keep working.
  redirects: {
    '/blog': '/writing/',
    '/woodworking/1_dining-table': '/woodworking/dining-table/',
    '/life': '/',
  },
});
