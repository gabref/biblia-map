/**
 * Compatibility shim. Route-level code splitting and prefetch live in `routing/pageRegistry.tsx`.
 */
export { pageNameFromPath as routeIdFromPath } from '../routing/pageRegistry';
export type { ShellPageName as LazyRouteId } from '../routing/pageRegistry';
