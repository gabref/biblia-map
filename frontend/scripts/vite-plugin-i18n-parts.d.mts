import type { Plugin } from 'vite';

/** Serves `virtual:i18n/<locale>-<part>`: one part of a dictionary, cut at build time (see the .mjs). */
export function i18nParts(): Plugin;
