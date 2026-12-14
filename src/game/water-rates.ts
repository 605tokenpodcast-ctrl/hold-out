/**
 * How lively open water looks (#63), kept Phaser-free so tests can check it. Looks only: these
 * read the sim (season, hour, weather, the fish's own rate) and never change it.
 */
import type { Weather } from '../sim/climate';
import { sunTimes } from '../sim/climate';

/** The best fish rate of the year (late fall), to scale rises against. */
export const BEST_FISH_RATE = 0.42;

/**
 * Fish rises a second near you: they follow the sim's fish rate (so they thin out as fishing gets
 * harder) and peak round sunrise and sunset, when fish come up to feed.
 */
export function riseRate(day: number, hour: number, fishRate: number): number {
  const { rise, set } = sunTimes(day);
  const near = Math.min(Math.abs(hour - rise), Math.abs(hour - set));
  const feed = 0.12 + 0.88 * Math.exp(-(near * near) / (2 * 1.1 * 1.1));
  return 0.45 * (fishRate / BEST_FISH_RATE) * feed;
}

/** 0..1 how hard waves lap the shore: harder in wind and on exposed shores, barely on calm days. */
export function lapStrength(w: Weather, open: number): number {
  const base = w === 'blizzard' ? 1 : w === 'wind' ? 0.85 : w === 'rain' || w === 'snow' ? 0.45 : 0.3;
  return Math.min(1, base * (0.55 + 0.6 * open));
}

/** Cat's-paws (wind ripple streaks) a second: only on windy days; glassy otherwise. */
export function catspawRate(w: Weather): number {
  return w === 'blizzard' ? 2.2 : w === 'wind' ? 1.6 : 0;
}

/** Rain rings a second on the water round you. */
export function rainRingRate(w: Weather): number {
  return w === 'rain' ? 9 : 0;
}

