/**
 * Photo textures from Poly Haven (free, CC0; see ../art/CREDITS.md), made ready by the scripts in ../art. They're
 * fetched while the title screen is up. A picture that can't be had is painted in code instead (paint.ts).
 */
import bark from './art/bark.webp';
import bedrock from './art/bedrock.webp';
import birch from './art/birch.webp';
import bough from './art/bough.webp';
import cirrus from './art/cirrus.webp';
import cloud from './art/cloud.webp';
import eaves from './art/eaves.webp';
import fabric from './art/fabric.webp';
import fern from './art/fern.webp';
import flame from './art/flame.webp';
import floor from './art/floor.webp';
import grass from './art/grass.webp';
import gravel from './art/gravel.webp';
import ice from './art/ice.webp';
import leaves from './art/leaves.webp';
import litter from './art/litter.webp';
import lumps from './art/lumps.webp';
import moss from './art/moss.webp';
import prints from './art/prints.webp';
import range from './art/range.webp';
import scans from './art/scans.webp';
import smoke from './art/smoke.webp';
import snow from './art/snow.webp';
import stone from './art/stone.webp';
import thatch from './art/thatch.webp';
import thatch_n from './art/thatch_n.webp';
import timber from './art/timber.webp';
import timber_n from './art/timber_n.webp';
import turf from './art/turf.webp';

import { loadAir } from './air';
import { loadWalks } from './walks';
import { loadFigure } from './figure';
import { loadModel, model } from './models';
import { loadScans } from './scans';
import { loadStars } from './night';

const FILES = { bark, bedrock, birch, bough, cirrus, cloud, eaves, fabric, flame, floor, gravel, ice, litter, lumps, moss, prints, range, scans, smoke, snow, stone, thatch, thatch_n, timber, timber_n, turf };
/** Only for the plants drawn in code, when the Blender ones can't be had. */
const SPARE = { fern, grass, leaves };
export type Photo = keyof typeof FILES | keyof typeof SPARE;

const got = new Map<Photo, HTMLImageElement>();
/** How long a slow connection may hold up the start of a run, ms. */
const PATIENCE = 12000;
let all: Promise<void> | null = null, done = false;

async function fetchOne(name: Photo) {
  for (let tries = 0; tries < 2; tries++) {
    const im = new Image();
    im.src = { ...FILES, ...SPARE }[name];
    try { await im.decode(); got.set(name, im); return; } catch { /* once more, then paint it */ }
  }
}

let asked = 0, came = 0;
const counted = (l: Promise<unknown>[]) => { asked = l.length; for (const p of l) void p.then(() => { came++; }, () => { came++; }); return l; };
/** How much of what a run waits for is in, 0..1. */
export const fetched = () => (done ? 1 : asked ? came / asked : 0);
/** Starts fetching (once); settles when every picture and shape is in, has failed, or has taken too long. Never rejects. */
export function loadPhotos(): Promise<void> {
  return all ??= Promise.race([
    Promise.all(counted([loadFigure(), loadWalks(), loadModel('survivor'), loadModel('spruce'), loadModel('spruce2'), loadModel('spruce3'), loadModel('spruce4'), Promise.all([loadModel('flora'), loadModel('wild'), loadModel('birchstump'), loadModel('shrooms')]).then(() => model('flora') && model('wild') ? undefined : Promise.all((Object.keys(SPARE) as Photo[]).map(fetchOne))), loadModel('rides'), loadModel('tools'), loadModel('rocks'), loadModel('fallen'), ...(Object.keys(FILES) as Photo[]).map(fetchOne), loadScans(), loadStars(), loadAir()])).then(() => undefined),
    new Promise<void>((r) => { setTimeout(r, PATIENCE); }),
  ]).then(() => { done = true; });
}
export const photosReady = () => done;
export const photo = (name: Photo) => got.get(name);
