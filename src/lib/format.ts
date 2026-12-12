import type { CollectionEntry } from 'astro:content';

const monthYear = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export const formatMonth = (d: Date) => monthYear.format(d);
export const formatDate = (d: Date) => fullDate.format(d);
export const year = (d: Date) => d.getUTCFullYear();

export const byWeight = (a: CollectionEntry<'projects'>, b: CollectionEntry<'projects'>) =>
  b.data.weight - a.data.weight || b.data.updated.valueOf() - a.data.updated.valueOf();
