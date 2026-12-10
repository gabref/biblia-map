import { core } from './all/core';
import { events } from './all/events';
import { manifest, setFiles } from './manifest';

export { manifest };
export const fixtureAxis = core.axis;
export const fixtureEras = events.events.filter((event) => event.kind === 'era');

export const fixtureFiles: Readonly<Record<string, unknown>> = {
   'manifest.json': manifest, ...setFiles,
};
