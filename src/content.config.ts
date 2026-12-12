import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const link = z.object({ label: z.string(), href: z.url() });

const projects = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/projects' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      kind: z.enum(['game', 'handheld', 'app', 'tool']),
      // The world this project's page lives in, when it shares one (see src/data/worlds.ts).
      // Defaults to the project's own id, if that's a world.
      world: z.string().optional(),
      // One sentence, shown on the home page.
      summary: z.string(),
      // What a visitor can do with it today.
      status: z.enum(['Download', 'Play in browser', 'Open source', 'In development', 'Live']),
      // Short facts shown next to the title, e.g. "Unity 6", "iPhone".
      tags: z.array(z.string()).default([]),
      started: z.coerce.date(),
      updated: z.coerce.date(),
      links: z.array(link).default([]),
      cover: image().optional(),
      coverAlt: z.string().optional(),
      gallery: z.array(z.object({ src: image(), alt: z.string() })).default([]),
      // Higher sorts first within its section.
      weight: z.number().default(0),
      studio: z.string().optional(),
    }),
});

const writing = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/writing' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    description: z.string(),
  }),
});

const woodworking = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/woodworking' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      date: z.coerce.date(),
      description: z.string(),
      cover: image(),
      coverAlt: z.string(),
    }),
});

export const collections = { projects, writing, woodworking };
