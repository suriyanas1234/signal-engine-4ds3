/**
 * Fixed-window Monotonic Deque for O(1) amortized sliding-window
 * maximum and minimum tracking over streaming financial ticks.
 */

export interface ExtremaSnapshot {
  tickIndex: number;
  price: number;
  max: number;
  min: number;
  spread: number;
  windowCount: number;
}

export interface RollingExtremaResult {
  max: Float64Array;
  min: Float64Array;
}

class IndexRingDeque {
  private buf: Int32Array;
  private cap: number;
  private head = 0;
  private tail = 0;
  private count = 0;

  constructor(capacity: number) {
    this.cap = Math.max(1, capacity);
    this.buf = new Int32Array(this.cap);
  }

  get size(): number {
    return this.count;
  }

  get isEmpty(): boolean {
    return this.count === 0;
  }

  front(): number {
    return this.buf[this.head];
  }

  back(): number {
    const idx = (this.tail - 1 + this.cap) % this.cap;
    return this.buf[idx];
  }

  pushBack(val: number): void {
    this.buf[this.tail] = val;
    this.tail = (this.tail + 1) % this.cap;
    this.count++;
  }

  popFront(): void {
    this.head = (this.head + 1) % this.cap;
    this.count--;
  }

  popBack(): void {
    this.tail = (this.tail - 1 + this.cap) % this.cap;
    this.count--;
  }

  clear(): void {
    this.head = 0;
    this.tail = 0;
    this.count = 0;
  }
}

export class MonotonicDeque {
  readonly windowSize: number;
  private ringPrices: Float64Array;
  private maxDeque: IndexRingDeque;
  private minDeque: IndexRingDeque;
  private tickIndex = 0;

  constructor(windowSize: number) {
    if (!Number.isInteger(windowSize) || windowSize <= 0) {
      throw new RangeError(
        `windowSize must be a positive integer, received ${windowSize}.`
      );
    }
    this.windowSize = windowSize;
    this.ringPrices = new Float64Array(windowSize);
    // Capacity is windowSize + 1 to safely hold incoming index before/after eviction
    this.maxDeque = new IndexRingDeque(windowSize + 1);
    this.minDeque = new IndexRingDeque(windowSize + 1);
  }

  get ticksProcessed(): number {
    return this.tickIndex;
  }

  reset(): void {
    this.ringPrices.fill(0);
    this.maxDeque.clear();
    this.minDeque.clear();
    this.tickIndex = 0;
  }

  /**
   * Pushes a new price tick and returns the updated rolling extrema in amortized O(1).
   */
  push(price: number): ExtremaSnapshot {
    const t = this.tickIndex;
    const w = this.windowSize;
    const slot = t % w;
    this.ringPrices[slot] = price;

    const expiredCutoff = t - w;

    // Maintain strictly decreasing deque for rolling max
    while (!this.maxDeque.isEmpty && this.maxDeque.front() <= expiredCutoff) {
      this.maxDeque.popFront();
    }
    while (
      !this.maxDeque.isEmpty &&
      this.ringPrices[this.maxDeque.back() % w] <= price
    ) {
      this.maxDeque.popBack();
    }
    this.maxDeque.pushBack(t);

    // Maintain strictly increasing deque for rolling min
    while (!this.minDeque.isEmpty && this.minDeque.front() <= expiredCutoff) {
      this.minDeque.popFront();
    }
    while (
      !this.minDeque.isEmpty &&
      this.ringPrices[this.minDeque.back() % w] >= price
    ) {
      this.minDeque.popBack();
    }
    this.minDeque.pushBack(t);

    this.tickIndex = t + 1;

    const max = this.ringPrices[this.maxDeque.front() % w];
    const min = this.ringPrices[this.minDeque.front() % w];

    return {
      tickIndex: t,
      price,
      max,
      min,
      spread: max - min,
      windowCount: Math.min(this.tickIndex, w),
    };
  }

  /**
   * Computes rolling extrema over an entire price array in O(N) total time.
   */
  static computeAll(
    prices: Float64Array | number[],
    windowSize: number
  ): RollingExtremaResult {
    const deque = new MonotonicDeque(windowSize);
    const n = prices.length;
    const max = new Float64Array(n);
    const min = new Float64Array(n);

    for (let i = 0; i < n; i++) {
      const snap = deque.push(prices[i]);
      max[i] = snap.max;
      min[i] = snap.min;
    }

    return { max, min };
  }
}

/**
 * Naive O(N * W) baseline rescanning trailing W elements for every tick.
 */
export function naiveRollingExtrema(
  prices: Float64Array | number[],
  windowSize: number
): RollingExtremaResult {
  if (!Number.isInteger(windowSize) || windowSize <= 0) {
    throw new RangeError(
      `windowSize must be a positive integer, received ${windowSize}.`
    );
  }

  const n = prices.length;
  const max = new Float64Array(n);
  const min = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    const start = Math.max(0, i - windowSize + 1);
    let localMax = -Infinity;
    let localMin = Infinity;

    for (let j = start; j <= i; j++) {
      const v = prices[j];
      if (v > localMax) localMax = v;
      if (v < localMin) localMin = v;
    }

    max[i] = localMax;
    min[i] = localMin;
  }

  return { max, min };
}
