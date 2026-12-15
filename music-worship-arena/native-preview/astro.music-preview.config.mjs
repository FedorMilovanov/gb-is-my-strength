import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
export default defineConfig({site:'https://gospod-bog.ru',trailingSlash:'always',output:'static',devToolbar:{enabled:false},integrations:[mdx(),react()]});
