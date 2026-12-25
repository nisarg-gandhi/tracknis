import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { workSchema } from './data/work-schema';

export const collections = {
  work: defineCollection({ loader: glob({ pattern: '*.md', base: './src/content/work' }), schema: workSchema }),
};
