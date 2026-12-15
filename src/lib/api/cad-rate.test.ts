import { readFileSync } from 'node:fs';
import { get } from 'svelte/store';
import { describe, expect, it } from 'vitest';
import {
  DEMO_CAD_PER_BTC,
  createCadRateController,
  sampleRatePath
} from './cad-rate';

function harness(now = new Date('2026-10-31T12:00:00Z'), withMarket = false) {
  let listener: ((session: { status: 'booting' | 'signed-out' | 'signed-in' }) => void) | null = null;
  let resolveFetch: (value: { cadPerBtc: number; rails: Record<string, { enabled: boolean }> }) => void = () => {};
  let rejectFetch: (error: unknown) => void = () => {};
  let resolveMarket: (value: number | null) => void = () => {};
  let rejectMarket: (error: unknown) => void = () => {};
  const controller = createCadRateController({
    subscribe: (run) => {
      listener = run;
      return () => {
        listener = null;
      };
    },
    fetchStatus: () =>
      new Promise((resolve, reject) => {
        resolveFetch = resolve;
        rejectFetch = reject;
      }),
    fetchMarket: withMarket
      ? () =>
          new Promise((resolve, reject) => {
            resolveMarket = resolve;
            rejectMarket = reject;
          })
      : undefined,
    now: () => now
  });
  return {
    store: controller.store,
    stop: controller.stop,
    emit(status: 'booting' | 'signed-out' | 'signed-in') {
      listener?.({ status });
    },
    resolve(value: { cadPerBtc: number; rails: Record<string, { enabled: boolean }> }) {
      resolveFetch(value);
    },
    reject(error: unknown) {
      rejectFetch(error);
    },
    resolveMarket(value: number | null) {
      resolveMarket(value);
    },
    rejectMarket(error: unknown) {
      rejectMarket(error);
    }
  };
}

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('sampleRatePath', () => {
  it('ends on the headline rate and does not change between calls', () => {
    const first = sampleRatePath(DEMO_CAD_PER_BTC);
    const second = sampleRatePath(DEMO_CAD_PER_BTC);
    expect(first).toEqual(second);
    expect(first).toHaveLength(12);
    expect(first.at(-1)).toBe(DEMO_CAD_PER_BTC);
    expect(first.slice(0, -1).some((point) => point !== DEMO_CAD_PER_BTC)).toBe(true);
  });
});

describe('createCadRateController', () => {
  it('shows the sample until a session is signed in', () => {
    const { store, emit, stop } = harness();
    emit('booting');
    expect(get(store)).toMatchObject({ cadPerBtc: DEMO_CAD_PER_BTC, source: 'sample', asOf: null });
    emit('signed-out');
    expect(get(store).source).toBe('sample');
    stop();
  });

  it('publishes a host rate once, with the time it arrived', async () => {
    const { store, emit, resolve, stop } = harness();
    emit('signed-in');
    expect(get(store).source).toBe('loading');
    resolve({ cadPerBtc: 110_000, rails: { lightning: { enabled: false } } });
    await flush();
    expect(get(store)).toMatchObject({
      cadPerBtc: 110_000,
      source: 'host',
      asOf: new Date('2026-10-31T12:00:00Z'),
      rails: { lightning: { enabled: false } }
    });
    stop();
  });

  it('does not badge a failed or empty host rate as live', async () => {
    const failed = harness();
    failed.emit('signed-in');
    failed.reject(new Error('down'));
    await flush();
    expect(get(failed.store)).toMatchObject({
      cadPerBtc: DEMO_CAD_PER_BTC,
      source: 'unavailable',
      asOf: null,
      rails: null
    });
    failed.stop();

    const empty = harness();
    empty.emit('signed-in');
    empty.resolve({ cadPerBtc: 0, rails: {} });
    await flush();
    expect(get(empty.store).source).toBe('unavailable');
    empty.stop();
  });

  it('drops a late response after sign-out', async () => {
    const { store, emit, resolve, stop } = harness();
    emit('signed-in');
    const late = resolve;
    emit('signed-out');
    late({ cadPerBtc: 120_000, rails: { fiat: { enabled: true } } });
    await flush();
    expect(get(store)).toMatchObject({ cadPerBtc: DEMO_CAD_PER_BTC, source: 'sample', rails: null });
    stop();
  });

  it('puts the sample figure back when the session ends', async () => {
    const { store, emit, resolve, stop } = harness();
    emit('signed-in');
    resolve({ cadPerBtc: 110_000, rails: {} });
    await flush();
    emit('signed-out');
    expect(get(store)).toMatchObject({ cadPerBtc: DEMO_CAD_PER_BTC, source: 'sample', asOf: null });
    stop();
  });

  it('publishes a dated market spot for a signed-out session', async () => {
    const now = new Date('2026-10-31T12:00:00Z');
    const { store, emit, resolveMarket, stop } = harness(now, true);
    emit('signed-out');
    expect(get(store)).toMatchObject({ cadPerBtc: DEMO_CAD_PER_BTC, source: 'sample', asOf: null });
    resolveMarket(120_000);
    await flush();
    expect(get(store)).toEqual({
      cadPerBtc: 120_000,
      source: 'market',
      asOf: now,
      rails: null
    });
    stop();
  });

  it('leaves the sample figure when the public spot rejects', async () => {
    const rejected = harness(new Date('2026-10-31T12:00:00Z'), true);
    rejected.emit('signed-out');
    rejected.rejectMarket(new Error('down'));
    await flush();
    expect(get(rejected.store)).toEqual({
      cadPerBtc: DEMO_CAD_PER_BTC,
      source: 'sample',
      asOf: null,
      rails: null
    });
    rejected.stop();

    const empty = harness(new Date('2026-10-31T12:00:00Z'), true);
    empty.emit('signed-out');
    empty.resolveMarket(0);
    await flush();
    expect(get(empty.store)).toEqual({
      cadPerBtc: DEMO_CAD_PER_BTC,
      source: 'sample',
      asOf: null,
      rails: null
    });
    empty.stop();
  });

  it('does not let a late market spot overwrite a host rate', async () => {
    const now = new Date('2026-10-31T12:00:00Z');
    const { store, emit, resolve, resolveMarket, stop } = harness(now, true);
    emit('signed-out');
    emit('signed-in');
    resolve({ cadPerBtc: 110_000, rails: { lightning: { enabled: true } } });
    await flush();
    resolveMarket(120_000);
    await flush();
    expect(get(store)).toEqual({
      cadPerBtc: 110_000,
      source: 'host',
      asOf: now,
      rails: { lightning: { enabled: true } }
    });
    stop();
  });
});

describe('demo rate defaults', () => {
  it('starts every rate surface from the shared store', () => {
    const files = [
      'src/lib/components/CheckoutFlow.svelte',
      'src/lib/components/DcaPlanner.svelte',
      'src/lib/components/RateSparkline.svelte',
      'src/lib/components/RailsStatus.svelte',
      'src/lib/components/RateBadge.svelte',
      'src/routes/pitch/+page.svelte'
    ];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).toContain('cadRate');
      expect(text, file).not.toMatch(/cadPerBtc = \$state(?:<number>)?\(\s*(?:50_?000|98_?500|100_?000|96_?500)\s*\)/);
      expect(text, file).not.toMatch(/btcCad = \$state\(\s*135_?820\s*\)/);
      expect(text, file).not.toMatch(/let rate = \$state\(\s*(?:98_?500|96_?500)\s*\)/);
    }
    for (const file of [
      'src/lib/components/CheckoutFlow.svelte',
      'src/lib/components/DcaPlanner.svelte',
      'src/routes/pitch/+page.svelte'
    ]) {
      expect(readFileSync(file, 'utf8'), file).toContain('DEMO_CAD_PER_BTC');
    }
  });
});
