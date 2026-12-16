import { describe, expect, it } from "vitest";
import {
  SegmentTree,
  formatMemoryFootprint,
  naiveRangeQuery,
} from "../segmentTree";
import { MonotonicDeque, naiveRollingExtrema } from "../monotonicDeque";
import { TopKHeap, naiveTopK, type TopKEntry } from "../topKHeap";
import {
  MarketSimulator,
  createMulberry32,
  generateGBMSeries,
} from "../marketGenerator";

describe("SegmentTree vs naiveRangeQuery", () => {
  it("matches naive baseline across 1,000 randomized fuzz queries", () => {
    const N = 5000;
    const prices = generateGBMSeries(N, { seed: 1337 });
    const tree = new SegmentTree(prices);
    const rng = createMulberry32(9001);

    expect(tree.length).toBe(N);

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

  it("verifies report reference query [1100, 3400] on N = 5,000 (seed = 42) and exact typed-array memory footprints", () => {
    const prices = generateGBMSeries(5000, {
      seed: 42,
      initialPrice: 185.0,
      volatility: 0.32,
    });
    const tree = new SegmentTree(prices);

    const fast = tree.query(1100, 3400);
    const naive = naiveRangeQuery(prices, 1100, 3400);

    expect(fast.nodesVisited).toBe(37);
    expect(naive.elementsScanned).toBe(2301);
    expect(fast.min).toBeCloseTo(naive.min, 10);
    expect(fast.max).toBeCloseTo(naive.max, 10);
    expect(fast.sum).toBeCloseTo(naive.sum, 6);
    expect(fast.sma).toBeCloseTo(naive.sma, 8);

    const expectedFootprints: Array<[number, number, string]> = [
      [1_000, 96_000, "96 KB"],
      [10_000, 960_000, "960 KB"],
      [100_000, 9_600_000, "9.6 MB"],
      [500_000, 48_000_000, "48.0 MB"],
    ];

    for (const [n, expectedBytes, expectedLabel] of expectedFootprints) {
      const scaleTree = new SegmentTree(new Float64Array(n));
      expect(scaleTree.memoryBytes).toBe(expectedBytes);
      expect(formatMemoryFootprint(scaleTree.memoryBytes)).toBe(expectedLabel);
    }
  });

  it("handles single-element ranges (L === R), flat zero-variance arrays, and full ranges vs naive", () => {
    const flat = new Float64Array(128).fill(42.5);
    const tree = new SegmentTree(flat);

    for (const idx of [0, 63, 127]) {
      const single = tree.query(idx, idx);
      const naiveSingle = naiveRangeQuery(flat, idx, idx);
      expect(single.min).toBe(42.5);
      expect(single.max).toBe(42.5);
      expect(single.sum).toBe(42.5);
      expect(single.sma).toBe(42.5);
      expect(single.min).toBe(naiveSingle.min);
      expect(single.max).toBe(naiveSingle.max);
      expect(single.sma).toBe(naiveSingle.sma);
      expect(naiveSingle.elementsScanned).toBe(1);
    }

    const full = tree.query(0, 127);
    const naiveFull = naiveRangeQuery(flat, 0, 127);
    expect(full.min).toBe(naiveFull.min);
    expect(full.max).toBe(naiveFull.max);
    expect(full.sum).toBeCloseTo(naiveFull.sum, 8);
    expect(full.sma).toBeCloseTo(naiveFull.sma, 8);
  });

  it("throws RangeError on inverted bounds, out-of-bounds, and empty arrays", () => {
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
  it("matches naive baseline across 1,500 fuzz ticks and window sizes including W = 1, default W = 30, and W > N", () => {
    const prices = generateGBMSeries(1500, { seed: 2025 });
    const windows = [1, 5, 20, 30, 64, 250, 2000];

    const defaultDeque = new MonotonicDeque();
    expect(defaultDeque.windowSize).toBe(30);
    defaultDeque.push(100);
    expect(defaultDeque.ticksProcessed).toBe(1);
    defaultDeque.reset();
    expect(defaultDeque.ticksProcessed).toBe(0);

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

    const w1 = MonotonicDeque.computeAll(prices, 1);
    for (let i = 0; i < prices.length; i++) {
      expect(w1.max[i]).toBe(prices[i]);
      expect(w1.min[i]).toBe(prices[i]);
    }

    const wLarge = MonotonicDeque.computeAll(prices, prices.length + 500);
    const naiveLarge = naiveRollingExtrema(prices, prices.length + 500);
    expect(Array.from(wLarge.max)).toEqual(Array.from(naiveLarge.max));
    expect(Array.from(wLarge.min)).toEqual(Array.from(naiveLarge.min));
  });

  it("handles monotonic increasing, decreasing, flat, empty series, and invalid window sizes", () => {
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
      const score = prev + rng() * 10;
      const entry: TopKEntry = { ticker, score };

      heap.upsert(entry);
      map.set(ticker, entry);

      expect(heap.verifyInvariants()).toBe(true);
    }

    expect(heap.size).toBe(K);
    expect(heap.getTopK()).toEqual(naiveTopK(map, K));
  });

  it("handles duplicate heap keys in-place without duplicating entries and preserves invariants", () => {
    const heap = new TopKHeap();
    expect(heap.capacity).toBe(10);
    const map = new Map<string, TopKEntry>();

    const sequence: TopKEntry[] = [
      { ticker: "AAPL", score: 22.5 },
      { ticker: "NVDA", score: 45.0 },
      { ticker: "AAPL", score: 60.0 },
      { ticker: "NVDA", score: 15.0 },
      { ticker: "AAPL", score: 60.0 },
      { ticker: "MSFT", score: 35.0 },
      { ticker: "AAPL", score: 10.0 },
      { ticker: "TSLA", score: 52.0 },
      { ticker: "NVDA", score: 52.0 },
    ];

    for (const entry of sequence) {
      heap.upsert(entry);
      map.set(entry.ticker, entry);
      expect(heap.verifyInvariants()).toBe(true);
      expect(heap.size).toBe(map.size);

      const top = heap.getTopK();
      expect(new Set(top.map((e) => e.ticker)).size).toBe(top.length);
      expect(top).toEqual(naiveTopK(map, 10));
    }

    expect(heap.peek()?.ticker).toBe("AAPL");
    heap.clear();
    expect(heap.size).toBe(0);
    expect(heap.peek()).toBeUndefined();
  });

  it("rejects below-root entries in O(1) and breaks ties deterministically", () => {
    const heap = new TopKHeap(2);
    expect(heap.upsert({ ticker: "MSFT", score: 50 })).toBe(true);
    expect(heap.upsert({ ticker: "NVDA", score: 50 })).toBe(true);

    expect(heap.upsert({ ticker: "INTC", score: 10 })).toBe(false);
    expect(heap.has("INTC")).toBe(false);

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
    expect(new Set(sim.watchlist.map((t) => t.ticker)).size).toBe(500);
    expect(sim.stepBatch(25).length).toBe(25);
  });
});

describe("SegmentTree inspection & updateWithTrace", () => {
  it("inspectQuery matches query() exactly and partitions covered/partial/disjoint nodes", () => {
    const prices = generateGBMSeries(5000, { seed: 42 });
    const tree = new SegmentTree(prices);

    const trace = tree.inspectQuery(1100, 3400, 3);
    const direct = tree.query(1100, 3400);

    expect(trace.result.min).toBeCloseTo(direct.min, 10);
    expect(trace.result.max).toBeCloseTo(direct.max, 10);
    expect(trace.result.sum).toBeCloseTo(direct.sum, 6);
    expect(trace.result.sma).toBeCloseTo(direct.sma, 8);
    expect(trace.result.nodesVisited).toBe(direct.nodesVisited);
    expect(trace.visualNodes.length).toBe(15);
    expect(trace.coveredSegments.length).toBe(trace.coveredCount);

    const fullTrace = tree.inspectQuery(0, 4999, 3);
    expect(fullTrace.coveredCount).toBe(1);
    expect(fullTrace.partialCount).toBe(0);
    expect(fullTrace.visualNodes.find((n) => n.node === 1)?.status).toBe("covered");
    expect(fullTrace.visualNodes.find((n) => n.node === 2)?.status).toBe("skipped");
  });

  it("updateWithTrace records exact O(log N) leaf-to-root path and keeps query parity", () => {
    const prices = Array.from(generateGBMSeries(5000, { seed: 42 }));
    const tree = new SegmentTree(prices);

    const targetIdx = 2250;
    const prevPrice = prices[targetIdx];
    const spikePrice = 999.99;

    const trace = tree.updateWithTrace(targetIdx, spikePrice);
    prices[targetIdx] = spikePrice;

    expect(trace.index).toBe(targetIdx);
    expect(trace.previousPrice).toBeCloseTo(prevPrice, 10);
    expect(trace.newPrice).toBe(spikePrice);
    expect(trace.nodesUpdated).toBe(trace.path.length);
    expect(trace.path[0].start).toBe(targetIdx);
    expect(trace.path[trace.path.length - 1].node).toBe(1);
    expect(trace.path[trace.path.length - 1].newMax).toBe(spikePrice);

    const fast = tree.query(1000, 3500);
    const naive = naiveRangeQuery(prices, 1000, 3500);
    expect(fast.max).toBe(spikePrice);
    expect(fast.max).toBeCloseTo(naive.max, 8);
    expect(fast.sma).toBeCloseTo(naive.sma, 7);
  });
});
