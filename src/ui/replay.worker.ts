/// <reference lib="webworker" />
import { judge, liveRules, type RunSetup, type Claim } from '../sim/replay';
import type { Input } from '../sim/state';
import { replayStory } from './story';

type Job =
  | { kind?: 'judge'; id: string; setup: RunSetup; inputs: Input[]; claim: Claim; latest: number | null }
  | { kind: 'story'; id: string; setup: RunSetup; inputs: Input[] };

// Replays run off the main thread so the board stays smooth on phones.
self.onmessage = (e: MessageEvent<Job>) => {
  const job = e.data, post = (m: unknown) => (self as unknown as Worker).postMessage(m);
  if (job.kind === 'story') {
    // #120/#124: a finished run played out again, for the week's-end story and the camp tour.
    try { post({ id: job.id, run: replayStory(job.setup, job.inputs) }); }
    catch (err) { post({ id: job.id, run: null, why: String(err) }); }
    return;
  }
  const { id, setup, inputs, claim, latest } = job;
  try { post({ id, ...judge(setup, inputs, claim, liveRules(latest)) }); }
  catch (err) { post({ id, verdict: 'bad', why: String(err) }); }
};
