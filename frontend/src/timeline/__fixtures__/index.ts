import { core } from './all/core';
import { events } from './all/events';
import { checklists } from './checklists';
import { manifest, setFiles } from './manifest';

export { checklists, manifest };
export const fixtureAxis = core.axis;
export const fixtureEras = events.events.filter((event) => event.kind === 'era');

export const fixtureFiles: Readonly<Record<string, unknown>> = {
   'manifest.json': manifest, 'checklists.json': checklists, ...setFiles,
};
