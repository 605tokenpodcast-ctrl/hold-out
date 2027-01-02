/**
 * The movements themselves (index.ts) are a good part of the script, and nobody chops anything on the title: they're sent for as a run opens (ui3d.ts), and shown
 * from when they're in. Till then a job is only waited for.
 */
import type { Object3D } from 'three';
import type { Act } from '../acts';
import type { Job } from './index';
import type { Make } from './props';

export let ACTS: Record<string, Act> = {}, PROPS: Record<string, Make> = {}, COVERS: Record<string, (o: Object3D, t: number) => void> = {}, actFor: (j: Job) => string | null = () => null;
let coming: Promise<void> | null = null;
export const loadActs = () => coming ??= import('./index').then((m) => { ({ ACTS, PROPS, COVERS, actFor } = m); }, () => { coming = null; /* asked for again with the next job */ });
