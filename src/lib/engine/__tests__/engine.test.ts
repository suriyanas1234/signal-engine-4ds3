import { describe, expect, it } from "vitest";
import {
  SegmentTree,
  naiveRangeQuery,
  MonotonicDeque,
  naiveRollingExtrema,
  TopKHeap,
  naiveTopK,
  createMulberry32,
  generateGBMSeries,
  MarketSimulator,
  type TopKEntry,
} from "../index";

describe("SegmentTree vs naiveRangeQuery", () => {
  it("matches naive baseline across 1,000 randomized fuzz queries", () => {
    const N = 5000;
    const prices = generateGBMSeries(N, { seed: 1337 });
    const tree = new SegmentTree(prices);
    const rng = createMulberry32(9001);

    for (let q = 0; q < 1000; q++) {
      const a = Math.floor(rng() * N);
      const b = Math.floor(rng() * N);
      const L = Math.min(a, b);
      const R = Math.max(a, b);

      const fast = tree.query(L, R);
      const naive = naiveRangeQuery(prices, L, R);

      expect(fast.min).toBeCloseTo(naive.min, 8);
      expect(fast.max).toBeCloseTo(naive.max, 8);
      expect(fast.sum).toBeCloseTo(naive.sum, 5);
      expect(fast.sma).toBeCloseTo(naive.sma, 7);
      expect(fast.nodesVisited).toBeGreaterThan(0);
      expect(naive.elementsScanned).toBe(R - L + 1);
    }
  });

  it("handles interleaved point updates and queries accurately", () => {
    const N = 1000;
    const prices = Array.from(generateGBMSeries(N, { seed: 77 }));
    const tree = new SegmentTree(prices);
    const rng = createMulberry32(4242);

    for (let step = 0; step < 500; step++) {
      const idx = Math.floor(rng() * N);
      const newVal = 50 + rng() * 300;
      prices[idx] = newVal;
      tree.update(idx, newVal);

      const a = Math.floor(rng() * N);
      const b = Math.floor(rng() * N);
      const L = Math.min(a, b);
      const R = Math.max(a, b);

      const fast = tree.query(L, R);
      const naive = naiveRangeQuery(prices, L, R);

      expect(fast.min).toBeCloseTo(naive.min, 8);
      expect(fast.max).toBeCloseTo(naive.max, 8);
      expect(fast.sum).toBeCloseTo(naive.sum, 5);
      expect(fast.sma).toBeCloseTo(naive.sma, 7);
    }
  });

  it("handles single-element ranges, flat price arrays, and full ranges", () => {
    const flat = new Float64Array(128).fill(42.5);
    const tree = new SegmentTree(flat);

    const single = tree.query(63, 63);
    expect(single.min).toBe(42.5);
    expect(single.max).toBe(42.5);
    expect(single.sum).toBe(42.5);
    expect(single.sma).toBe(42.5);

    const full = tree.query(0, 127);
    expect(full.min).toBe(42.5);
    expect(full.max).toBe(42.5);
    expect(full.sum).toBeCloseTo(42.5 * 128, 8);
    expect(full.sma).toBeCloseTo(42.5, 8);
  });

  it("throws RangeError on invalid ranges, out-of-bounds, and empty arrays", () => {
    const prices = [10, 20, 30, 40];
    const tree = new SegmentTree(prices);

    expect(() => tree.query(3, 1)).toThrow(RangeError);
    expect(() => naiveRangeQuery(prices, 3, 1)).toThrow(RangeError);

    expect(() => tree.query(-1, 2)).toThrow(RangeError);
    expect(() => naiveRangeQuery(prices, -1, 2)).toThrow(RangeError);

    expect(() => tree.query(0, 4)).toThrow(RangeError);
    expect(() => naiveRangeQuery(prices, 0, 4)).toThrow(RangeError);

    expect(() => tree.query(0.5, 2)).toThrow(RangeError);
    expect(() => tree.update(-1, 100)).toThrow(RangeError);
    expect(() => tree.update(4, 100)).toThrow(RangeError);

    const emptyTree = new SegmentTree([]);
    expect(() => emptyTree.query(0, 0)).toThrow(RangeError);
    expect(() => emptyTree.update(0, 1)).toThrow(RangeError);
    expect(() => naiveRangeQuery([], 0, 0)).toThrow(RangeError);
  });
});

describe("MonotonicDeque vs naiveRollingExtrema", () => {
  it("matches naive baseline across 1,500 fuzz ticks and multiple window sizes", () => {
    const prices = generateGBMSeries(1500, { seed: 2025 });
    const windows = [1, 5, 20, 64, 250, 2000];

    for (const w of windows) {
      const fast = MonotonicDeque.computeAll(prices, w);
      const naive = naiveRollingExtrema(prices, w);

      expect(fast.max.length).toBe(prices.length);
      expect(fast.min.length).toBe(prices.length);

      for (let i = 0; i < prices.length; i++) {
        expect(fast.max[i]).toBe(naive.max[i]);
        expect(fast.min[i]).toBe(naive.min[i]);
      }
    }
  });

  it("handles monotonic increasing, decreasing, flat, and empty series", () => {
    const inc = [1, 2, 3, 4, 5, 6, 7, 8];
    const dec = [8, 7, 6, 5, 4, 3, 2, 1];
    const flat = [10, 10, 10, 10, 10];

    for (const arr of [inc, dec, flat]) {
      const fast = MonotonicDeque.computeAll(arr, 3);
      const naive = naiveRollingExtrema(arr, 3);
      expect(Array.from(fast.max)).toEqual(Array.from(naive.max));
      expect(Array.from(fast.min)).toEqual(Array.from(naive.min));
    }

    const emptyFast = MonotonicDeque.computeAll([], 5);
    expect(emptyFast.max.length).toBe(0);
    expect(emptyFast.min.length).toBe(0);

    expect(() => new MonotonicDeque(0)).toThrow(RangeError);
    expect(() => new MonotonicDeque(-3)).toThrow(RangeError);
    expect(() => naiveRollingExtrema([1, 2], 0)).toThrow(RangeError);
  });
});

describe("TopKHeap vs naiveTopK", () => {
  it("maintains exact Top-K when M <= K with arbitrary up/down updates", () => {
    const K = 15;
    const heap = new TopKHeap(K);
    const map = new Map<string, TopKEntry>();
    const rng = createMulberry32(555);
    const tickers = Array.from({ length: 12 }, (_, i) => `SYM${i}`);

    for (let step = 0; step < 500; step++) {
      const ticker = tickers[Math.floor(rng() * tickers.length)];
      const entry: TopKEntry = {
        ticker,
        score: Math.round(rng() * 10000) / 100,
      };
      heap.upsert(entry);
      map.set(ticker, entry);

      expect(heap.verifyInvariants()).toBe(true);
      expect(heap.getTopK()).toEqual(naiveTopK(map, K));
    }
  });

  it("matches naiveTopK across 1,000 randomized insertions and upward score updates", () => {
    const K = 10;
    const heap = new TopKHeap(K);
    const map = new Map<string, TopKEntry>();
    const rng = createMulberry32(8888);

    for (let i = 0; i < 1000; i++) {
      const id = Math.floor(rng() * 500);
      const ticker = `T${String(id).padStart(3, "0")}`;
      const prev = map.get(ticker)?.score ?? 0;
      // Non-decreasing score updates ensure evicted items never become stale top-K
      const score = prev + rng() * 10;
      const entry: TopKEntry = { ticker, score };

      heap.upsert(entry);
      map.set(ticker, entry);

      expect(heap.verifyInvariants()).toBe(true);
    }

    expect(heap.size).toBe(K);
    expect(heap.getTopK()).toEqual(naiveTopK(map, K));
  });

  it("rejects below-root entries in O(1) and breaks ties deterministically", () => {
    const heap = new TopKHeap(2);
    expect(heap.upsert({ ticker: "MSFT", score: 50 })).toBe(true);
    expect(heap.upsert({ ticker: "NVDA", score: 50 })).toBe(true);

    // Lower score rejected immediately
    expect(heap.upsert({ ticker: "INTC", score: 10 })).toBe(false);
    expect(heap.has("INTC")).toBe(false);

    // Equal score with alphabetically earlier ticker replaces worse tie ("NVDA")
    expect(heap.upsert({ ticker: "AAPL", score: 50 })).toBe(true);
    expect(heap.getTopK().map((x) => x.ticker)).toEqual(["AAPL", "MSFT"]);

    expect(() => new TopKHeap(0)).toThrow(RangeError);
    expect(() => naiveTopK(new Map(), 0)).toThrow(RangeError);
  });
});

describe("MarketGenerator reproducibility & watchlist", () => {
  it("generates identical GBM series for identical seeds", () => {
    const a = generateGBMSeries(500, { seed: 42 });
    const b = generateGBMSeries(500, { seed: 42 });
    const c = generateGBMSeries(500, { seed: 99 });

    expect(Array.from(a)).toEqual(Array.from(b));
    expect(Array.from(a)).not.toEqual(Array.from(c));
  });

  it("creates 500 unique symbols in MarketSimulator", () => {
    const sim = new MarketSimulator(500, 2026);
    expect(sim.watchlist.length).toBe(500);
    const unique = new Set(sim.watchlist.map((t) => t.ticker));
    expect(unique.size).toBe(500);

    const batch = sim.stepBatch(25);
    expect(batch.length).toBe(25);
  });
});
