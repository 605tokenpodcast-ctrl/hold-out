/** What's in the survivor's hands or before it as it works, besides the tools, that more than one kind of work has: each a few hundred corners, made the first time it's wanted. */
import { held, tool as toolOf } from '../gear';
import { Build } from '../kit';
import type { Stuffs } from './stuff';

/** Long things run along -z, held at 0: the hand's own way (acts.ts, Put). Models may not be here yet (`S.tool`, `S.gear` null): then a plain one does. */
export type Make = (S: Stuffs) => Build;
export const props: Record<string, Make> = {
  // A stick being carved, its far end already white.
  whittle: (S) => S.tool ? new Build().add(S.tool, held('whittle')) : new Build().log(S.plain, [0, 0, 0.09], [0, 0.002, -0.1], 0.0135, '#6d5539', 0.013, 8).log(S.plain, [0, 0.002, -0.1], [0, 0, -0.27], 0.0125, '#d9bd8c', 0.006, 8),
  axe: (S) => S.tool ? new Build().add(S.tool, toolOf('axe')) : new Build().log(S.plain, [0, 0, 0.3], [0, 0, -0.4], 0.016, '#9a7448', 0.016, 8),
};
