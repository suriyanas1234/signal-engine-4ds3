/**
 * Array-backed Segment Tree for O(log N) range queries (Min, Max, Sum, SMA)
 * and O(log N) point updates over financial tick series.
 *
 * Uses three contiguous Float64Array buffers (minTree, maxTree, sumTree) of
 * length 4 * N (3 * 4N * 8 = 96N bytes).
 */

export interface RangeQueryResult {
  min: number;
  max: number;
  sum: number;
  sma: number;
  nodesVisited: number;
}

export interface NaiveRangeQueryResult {
  min: number;
  max: number;
  sum: number;
  sma: number;
  elementsScanned: number;
}

export class SegmentTree {
  private n = 0;
  private minTree: Float64Array = new Float64Array(0);
  private maxTree: Float64Array = new Float64Array(0);
  private sumTree: Float64Array = new Float64Array(0);

  constructor(prices?: Float64Array | number[]) {
    if (prices !== undefined) {
      this.build(prices);
    }
  }

  /** Number of leaf elements currently indexed by the tree. */
  get length(): number {
    return this.n;
  }

  /** Total typed-array memory footprint in bytes (3 x 4N x 8 bytes = 96N). */
  get memoryBytes(): number {
    return (
      this.minTree.byteLength +
      this.maxTree.byteLength +
      this.sumTree.byteLength
    );
  }

  /**
   * Builds the segment tree in O(N) time from a price array.
   */
  build(prices: Float64Array | number[]): void {
    this.n = prices.length;
    if (this.n === 0) {
      this.minTree = new Float64Array(0);
      this.maxTree = new Float64Array(0);
      this.sumTree = new Float64Array(0);
      return;
    }

    const capacity = 4 * this.n;
    this.minTree = new Float64Array(capacity);
    this.maxTree = new Float64Array(capacity);
    this.sumTree = new Float64Array(capacity);

    this.buildNode(prices, 1, 0, this.n - 1);
  }

  private buildNode(
    prices: Float64Array | number[],
    node: number,
    start: number,
    end: number
  ): void {
    if (start === end) {
      const val = prices[start];
      this.minTree[node] = val;
      this.maxTree[node] = val;
      this.sumTree[node] = val;
      return;
    }

    const mid = (start + end) >>> 1;
    const left = node << 1;
    const right = left | 1;

    this.buildNode(prices, left, start, mid);
    this.buildNode(prices, right, mid + 1, end);

    this.minTree[node] =
      this.minTree[left] < this.minTree[right]
        ? this.minTree[left]
        : this.minTree[right];
    this.maxTree[node] =
      this.maxTree[left] > this.maxTree[right]
        ? this.maxTree[left]
        : this.maxTree[right];
    this.sumTree[node] = this.sumTree[left] + this.sumTree[right];
  }

  /**
   * Queries inclusive range [L, R] in O(log N) time.
   */
  query(L: number, R: number): RangeQueryResult {
    if (this.n === 0) {
      throw new RangeError("Cannot query an empty SegmentTree.");
    }
    if (!Number.isInteger(L) || !Number.isInteger(R)) {
      throw new RangeError(`Range indices must be integers: [${L}, ${R}]`);
    }
    if (L < 0 || R >= this.n || L > R) {
      throw new RangeError(
        `Invalid query range [${L}, ${R}] for length ${this.n}.`
      );
    }

    let min = Infinity;
    let max = -Infinity;
    let sum = 0;
    let nodesVisited = 0;

    const visit = (node: number, start: number, end: number): void => {
      nodesVisited++;
      if (L <= start && end <= R) {
        if (this.minTree[node] < min) min = this.minTree[node];
        if (this.maxTree[node] > max) max = this.maxTree[node];
        sum += this.sumTree[node];
        return;
      }

      const mid = (start + end) >>> 1;
      const left = node << 1;
      const right = left | 1;

      if (L <= mid) {
        visit(left, start, mid);
      }
      if (R > mid) {
        visit(right, mid + 1, end);
      }
    };

    visit(1, 0, this.n - 1);

    const count = R - L + 1;
    return {
      min,
      max,
      sum,
      sma: sum / count,
      nodesVisited,
    };
  }

  /**
   * Updates a single tick price at `index` in O(log N) time.
   */
  update(index: number, newPrice: number): void {
    if (this.n === 0) {
      throw new RangeError("Cannot update an empty SegmentTree.");
    }
    if (!Number.isInteger(index) || index < 0 || index >= this.n) {
      throw new RangeError(
        `Update index ${index} out of bounds [0, ${this.n - 1}].`
      );
    }

    this.updateNode(1, 0, this.n - 1, index, newPrice);
  }

  private updateNode(
    node: number,
    start: number,
    end: number,
    index: number,
    newPrice: number
  ): void {
    if (start === end) {
      this.minTree[node] = newPrice;
      this.maxTree[node] = newPrice;
      this.sumTree[node] = newPrice;
      return;
    }

    const mid = (start + end) >>> 1;
    const left = node << 1;
    const right = left | 1;

    if (index <= mid) {
      this.updateNode(left, start, mid, index, newPrice);
    } else {
      this.updateNode(right, mid + 1, end, index, newPrice);
    }

    this.minTree[node] =
      this.minTree[left] < this.minTree[right]
        ? this.minTree[left]
        : this.minTree[right];
    this.maxTree[node] =
      this.maxTree[left] > this.maxTree[right]
        ? this.maxTree[left]
        : this.maxTree[right];
    this.sumTree[node] = this.sumTree[left] + this.sumTree[right];
  }
}

/**
 * Formats a byte count using SI decimal units (1 KB = 1,000 B, 1 MB = 1,000,000 B)
 * so 3 * 4N * 8 bytes (96N bytes) formats cleanly as:
 * 1K -> 96 KB, 10K -> 960 KB, 100K -> 9.6 MB, 500K -> 48.0 MB.
 */
export function formatMemoryFootprint(bytes: number): string {
  if (bytes < 1_000) return `${bytes} B`;
  if (bytes < 1_000_000) {
    const kb = bytes / 1_000;
    return Number.isInteger(kb) ? `${kb} KB` : `${kb.toFixed(1)} KB`;
  }
  const mb = bytes / 1_000_000;
  return `${mb.toFixed(1)} MB`;
}

/**
 * Naive O(N) time, O(1) auxiliary space baseline range query
 * looping directly from L to R without slicing or allocating.
 */
export function naiveRangeQuery(
  prices: Float64Array | number[],
  L: number,
  R: number
): NaiveRangeQueryResult {
  const n = prices.length;
  if (n === 0) {
    throw new RangeError("Cannot query an empty price array.");
  }
  if (!Number.isInteger(L) || !Number.isInteger(R)) {
    throw new RangeError(`Range indices must be integers: [${L}, ${R}]`);
  }
  if (L < 0 || R >= n || L > R) {
    throw new RangeError(
      `Invalid query range [${L}, ${R}] for length ${n}.`
    );
  }

  let min = Infinity;
  let max = -Infinity;
  let sum = 0;

  for (let i = L; i <= R; i++) {
    const val = prices[i];
    if (val < min) min = val;
    if (val > max) max = val;
    sum += val;
  }

  const count = R - L + 1;
  return {
    min,
    max,
    sum,
    sma: sum / count,
    elementsScanned: count,
  };
}
