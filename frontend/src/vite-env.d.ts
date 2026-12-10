/// <reference types="vite/client" />

/** One part of a dictionary, cut from src/i18n/<locale>.ts at build time (scripts/vite-plugin-i18n-parts.mjs). */
declare module 'virtual:i18n/*' {
   const messages: Partial<import('./i18n/en').Messages>;
   export default messages;
}
