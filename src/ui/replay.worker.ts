/// <reference lib="webworker" />
import { judge, liveRules, type RunSetup, type Claim } from '../sim/replay';
import type { Input } from '../sim/state';

// Replays run off the main thread so the board stays smooth on phones.
self.onmessage = (e: MessageEvent<{ id: string; setup: RunSetup; inputs: Input[]; claim: Claim; latest: number | null }>) => {
  const { id, setup, inputs, claim, latest } = e.data;
  try { (self as unknown as Worker).postMessage({ id, ...judge(setup, inputs, claim, liveRules(latest)) }); }
  catch (err) { (self as unknown as Worker).postMessage({ id, verdict: 'bad', why: String(err) }); }
};
