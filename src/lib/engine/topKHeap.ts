/**
 * Bounded Min-Heap of capacity K paired with a Map<string, number>
 * (ticker -> heap index) for O(log K) in-place updates and O(1) root filtering.
 */

export interface TopKEntry {
  ticker: string;
  score: number;
  price?: number;
  changePct?: number;
}

/**
 * Returns true if `a` is strictly "worse" (smaller priority) than `b`
 * so that `a` sits closer to the min-heap root.
 */
function isWorse(a: TopKEntry, b: TopKEntry): boolean {
  if (a.score !== b.score) {
    return a.score < b.score;
  }
  // On tie, alphabetically later ticker is considered lower priority
  return a.ticker > b.ticker;
}

export class TopKHeap {
  readonly capacity: number;
  private heap: TopKEntry[] = [];
  private indexMap: Map<string, number> = new Map();

  constructor(capacity: number) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new RangeError(
        `capacity K must be a positive integer, received ${capacity}.`
      );
    }
    this.capacity = capacity;
  }

  get size(): number {
    return this.heap.length;
  }

  clear(): void {
    this.heap = [];
    this.indexMap.clear();
  }

  /**
   * Returns the current K-th best (minimum) entry in O(1), or undefined if empty.
   */
  peek(): TopKEntry | undefined {
    return this.heap[0];
  }

  /**
   * Checks whether a ticker is currently tracked inside the Top-K heap in O(1).
   */
  has(ticker: string): boolean {
    return this.indexMap.has(ticker);
  }

  /**
   * Inserts or updates a ticker in O(log K) without creating duplicates.
   * New tickers that do not beat the min-heap root are rejected in O(1).
   */
  upsert(entry: TopKEntry): boolean {
    const existingIdx = this.indexMap.get(entry.ticker);

    if (existingIdx !== undefined) {
      const prev = this.heap[existingIdx];
      this.heap[existingIdx] = { ...entry };
      if (isWorse(this.heap[existingIdx], prev)) {
        this.siftUp(existingIdx);
      } else {
        this.siftDown(existingIdx);
      }
      return true;
    }

    if (this.heap.length < this.capacity) {
      const idx = this.heap.length;
      this.heap.push({ ...entry });
      this.indexMap.set(entry.ticker, idx);
      this.siftUp(idx);
      return true;
    }

    // Compare against root in O(1) before replacing/sifting
    const root = this.heap[0];
    if (!isWorse(root, entry)) {
      return false;
    }

    this.indexMap.delete(root.ticker);
    this.heap[0] = { ...entry };
    this.indexMap.set(entry.ticker, 0);
    this.siftDown(0);
    return true;
  }

  /**
   * Returns the Top-K entries sorted descending by score (then ticker ascending).
   */
  getTopK(): TopKEntry[] {
    return [...this.heap].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.ticker < b.ticker ? -1 : a.ticker > b.ticker ? 1 : 0;
    });
  }

  /**
   * Exposes internal index map integrity for testing invariants.
   */
  verifyInvariants(): boolean {
    if (this.heap.length > this.capacity) return false;
    if (this.indexMap.size !== this.heap.length) return false;
    for (let i = 0; i < this.heap.length; i++) {
      if (this.indexMap.get(this.heap[i].ticker) !== i) return false;
      const left = (i << 1) + 1;
      const right = left + 1;
      if (left < this.heap.length && isWorse(this.heap[left], this.heap[i])) {
        return false;
      }
      if (right < this.heap.length && isWorse(this.heap[right], this.heap[i])) {
        return false;
      }
    }
    return true;
  }

  private swap(i: number, j: number): void {
    const a = this.heap[i];
    const b = this.heap[j];
    this.heap[i] = b;
    this.heap[j] = a;
    this.indexMap.set(b.ticker, i);
    this.indexMap.set(a.ticker, j);
  }

  private siftUp(idx: number): void {
    let i = idx;
    while (i > 0) {
      const parent = (i - 1) >>> 1;
      if (isWorse(this.heap[i], this.heap[parent])) {
        this.swap(i, parent);
        i = parent;
      } else {
        break;
      }
    }
  }

  private siftDown(idx: number): void {
    let i = idx;
    const len = this.heap.length;
    while (true) {
      const left = (i << 1) + 1;
      const right = left + 1;
      let smallest = i;

      if (left < len && isWorse(this.heap[left], this.heap[smallest])) {
        smallest = left;
      }
      if (right < len && isWorse(this.heap[right], this.heap[smallest])) {
        smallest = right;
      }
      if (smallest === i) break;

      this.swap(i, smallest);
      i = smallest;
    }
  }
}

/**
 * Naive O(M log M) baseline sorting all M tickers on every query.
 */
export function naiveTopK(
  tickersMap: Map<string, TopKEntry>,
  K: number
): TopKEntry[] {
  if (!Number.isInteger(K) || K <= 0) {
    throw new RangeError(`K must be a positive integer, received ${K}.`);
  }

  const all = Array.from(tickersMap.values());
  all.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.ticker < b.ticker ? -1 : a.ticker > b.ticker ? 1 : 0;
  });

  return all.slice(0, K).map((e) => ({ ...e }));
}
