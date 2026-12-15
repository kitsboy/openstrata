/**
 * One CAD-per-BTC figure for every rate tile.
 *
 * Demo mode shows DEMO_CAD_PER_BTC. A signed-in session reads
 * /api/v1/rails/status once; a later response from an older session is
 * dropped. Signing out puts the sample figure back. A failed or empty host
 * rate is `unavailable`, so a tile cannot badge the sample number as live.
 */

import { writable, type Writable } from 'svelte/store';
import { auth, type AuthSession } from './auth';
import { fetchRailsStatus, DEMO_CAD_PER_BTC, type RailsStatus } from './rails';

export { DEMO_CAD_PER_BTC };

/** Sample rail flags. A host response replaces them. */
export const DEMO_RAILS: RailsStatus['rails'] = {
  fiat: { enabled: true },
  onchain: { enabled: true },
  lightning: { enabled: true },
  liquid: { enabled: false },
  paynym_bip47: { enabled: false },
  nostr: { enabled: false }
};

export type CadRateSource = 'sample' | 'loading' | 'host' | 'unavailable';

export interface CadRateSnapshot {
  cadPerBtc: number;
  source: CadRateSource;
  /** Set only when source is `host`. */
  asOf: Date | null;
  /** Null in sample mode — callers fall back to DEMO_RAILS. */
  rails: RailsStatus['rails'] | null;
}

export function sampleSnapshot(): CadRateSnapshot {
  return { cadPerBtc: DEMO_CAD_PER_BTC, source: 'sample', asOf: null, rails: null };
}

/**
 * A stable sample path whose last point is the headline rate.
 * Seeded from the rate, so a reload draws the same line.
 */
export function sampleRatePath(base: number, points = 12): number[] {
  const count = Math.max(2, points);
  let state = Math.abs(Math.round(base)) >>> 0 || 1;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const out: number[] = [];
  let value = base * 0.92;
  for (let i = 0; i < count - 1; i += 1) {
    value += (next() - 0.45) * base * 0.02;
    out.push(Math.round(value));
  }
  out.push(Math.round(base));
  return out;
}

type StatusResult = Pick<RailsStatus, 'cadPerBtc' | 'rails'>;

export function createCadRateController(deps: {
  store?: Writable<CadRateSnapshot>;
  subscribe: (run: (session: Pick<AuthSession, 'status'>) => void) => () => void;
  fetchStatus: () => Promise<StatusResult>;
  now?: () => Date;
}): { store: Writable<CadRateSnapshot>; stop: () => void } {
  const store = deps.store ?? writable(sampleSnapshot());
  const now = deps.now ?? (() => new Date());
  let generation = 0;

  const stop = deps.subscribe((session) => {
    const gen = ++generation;
    if (session.status !== 'signed-in') {
      store.set(sampleSnapshot());
      return;
    }
    store.update((current) => ({
      cadPerBtc: current.cadPerBtc,
      source: 'loading',
      asOf: null,
      rails: current.rails
    }));
    deps.fetchStatus().then(
      (status) => {
        if (gen !== generation) return;
        if (status.cadPerBtc > 0) {
          store.set({
            cadPerBtc: status.cadPerBtc,
            source: 'host',
            asOf: now(),
            rails: status.rails
          });
          return;
        }
        store.set({ ...sampleSnapshot(), source: 'unavailable' });
      },
      () => {
        if (gen !== generation) return;
        store.set({ ...sampleSnapshot(), source: 'unavailable' });
      }
    );
  });

  return { store, stop };
}

export const cadRate = writable<CadRateSnapshot>(sampleSnapshot());

let started = false;
let stopWatch: (() => void) | null = null;

/** One subscription for the whole page. Safe to call from every tile. */
export function ensureCadRate(): void {
  if (started) return;
  started = true;
  stopWatch = createCadRateController({
    store: cadRate,
    subscribe: (run) => auth.subscribe((session) => run(session)),
    fetchStatus: () => fetchRailsStatus()
  }).stop;
}

/** Tests reset the singleton so a later ensureCadRate subscribes again. */
export function resetCadRateForTests(): void {
  stopWatch?.();
  stopWatch = null;
  started = false;
  cadRate.set(sampleSnapshot());
}
