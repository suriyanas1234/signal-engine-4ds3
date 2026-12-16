# SignalEngine 4DS3 — High-Frequency Financial Screener & Signal Engine

> **Live Demo (GitHub Pages):** [https://suriyanas1234.github.io/signal-engine-4ds3/](https://suriyanas1234.github.io/signal-engine-4ds3/)  
> **Course:** SFWRTECH 4DS3 — Data Structures & Algorithms (Final Portfolio)

A zero-dependency TypeScript algorithmic engine and interactive **Next.js (App Router) + Tailwind CSS** quantitative dashboard implementing core financial data structures paired with naive brute-force baselines, real-time parity assertions, and interactive performance benchmarks.

---

## System Architecture

```mermaid
flowchart LR
    MG["marketGenerator.ts<br/>Mulberry32 PRNG + GBM<br/>ΔS_t = S_t(μΔt + σε√Δt)"]

    subgraph Engine["Zero-Dependency Engine (src/lib/engine/)"]
        ST["segmentTree.ts<br/>3 × Float64Array(4N)<br/>query / update: O(log N)"]
        MD["monotonicDeque.ts<br/>2 × Int32Array(W+1) Rings<br/>push(price): O(1) amort."]
        TK["topKHeap.ts<br/>Min-Heap(K=10) + Map Index<br/>upsert: O(log K) / O(1) reject"]
    end

    subgraph Baselines["Paired Naive Baselines"]
        NS["naiveRangeQuery<br/>O(N) time, O(1) aux space"]
        ND["naiveRollingExtrema<br/>O(W) / tick · O(N·W) total"]
        NT["naiveTopK<br/>O(M log M) full re-sort"]
    end

    subgraph App["Interactive Dashboard (src/app/page.tsx) & Tests"]
        S1["1. Segment Tree Range Inspector<br/>N=5,000, seed=42, MATCH VERIFIED"]
        S2["2. Live Benchmark Runner<br/>Q=10,000 across 1K → 500K"]
        S3["3. 60fps Live Screener<br/>M=500 symbols, W=30, K=10"]
        VT["Vitest Suite (npm test)<br/>Fuzz + Edge-Case Parity"]
    end

    MG --> ST
    MG --> MD
    MG --> TK
    MG --> NS
    MG --> ND
    MG --> NT

    ST --> S1
    NS --> S1
    ST --> S2
    NS --> S2
    MD --> S3
    TK --> S3
    Engine --> VT
    Baselines --> VT
```

### Repository Layout

```text
src/
├── app/
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                          # Main 3-section quantitative dashboard + architecture specs
├── components/
│   ├── RangeInspectorPanel.tsx           # Section 1: Segment Tree Range Inspector & Canvas chart
│   ├── SegmentTreeVisualizer.tsx         # Interactive top-4-level tree traversal & update trace
│   ├── BenchmarkRunnerPanel.tsx          # Section 2: Multi-scale Q=10,000 benchmark runner
│   ├── LiveScreenerPanel.tsx             # Section 3: 60fps M=500 streaming screener & ring inspector
│   └── ArchitectureDrawer.tsx            # Big-O complexity, paradigms & typed-array memory layout
└── lib/engine/
    ├── segmentTree.ts                    # SegmentTree + naiveRangeQuery + formatMemoryFootprint
    ├── monotonicDeque.ts                 # MonotonicDeque (W=30) + naiveRollingExtrema
    ├── topKHeap.ts                       # TopKHeap (K=10) + Map index + naiveTopK
    ├── marketGenerator.ts                # Mulberry32 PRNG + GBM series & M=500 MarketSimulator
    ├── csvParser.ts                      # Zero-dependency OHLCV CSV parser for custom uploads
    ├── index.ts                          # Engine barrel exports
    └── __tests__/engine.test.ts          # Vitest fuzz & edge-case verification suite
```

---

## Core Algorithmic Engine & Big-O Complexity

| Module | Data Structure | Operations | Optimal Time | Naive Baseline | Auxiliary Space |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`segmentTree.ts`](src/lib/engine/segmentTree.ts) | Array-backed Segment Tree (`minTree`, `maxTree`, `sumTree` `Float64Array` of length `4N`) | `build(prices)` / `query(L, R)` / `update(i, p)` | `O(N)` / `O(log N)` / `O(log N)` | `naiveRangeQuery`: `O(N)` scan in `O(1)` aux space | `O(4N)` (`3 × 4N × 8 = 96N` bytes) |
| [`monotonicDeque.ts`](src/lib/engine/monotonicDeque.ts) | Dual Circular `Int32Array` Ring-Buffer Deques (`W = 30`, configurable) | `push(price)` rolling Max & Min | `O(1)` amortized per tick (`O(N)` total) | `naiveRollingExtrema`: `O(W)` backward scan (`O(N · W)` total) | `O(W)` fixed ring buffers |
| [`topKHeap.ts`](src/lib/engine/topKHeap.ts) | Bounded Binary Min-Heap (`K = 10`) + `Map<string, number>` index | `upsert(entry)` / root reject / `getTopK()` | `O(log K)` / `O(1)` reject / `O(K log K)` | `naiveTopK`: `O(M log M)` full sort (`M = 500`) | `O(K)` bounded |
| [`marketGenerator.ts`](src/lib/engine/marketGenerator.ts) | Seeded Mulberry32 PRNG + Geometric Brownian Motion | `generateGBMSeries` / `MarketSimulator.stepBatch` | `O(N)` / `O(batchSize)` | — | `O(N)` / `O(M)` |

### Reference Verification & Typed-Array Memory Footprint

- **Deterministic Reference Check (`N = 5,000`, `seed = 42`, query `[1100, 3400]`):**
  - `SegmentTree.query(1100, 3400)` visits **37 nodes** and returns identical `min`, `max`, `sum`, and `sma` to `naiveRangeQuery`, which linearly scans **2,301 elements** (`62.2×` fewer operations).
- **Exact Segment Tree Memory Footprint (`3 × 4N × 8 bytes = 96N bytes`):**

| Dataset Scale (`N`) | Formula (`3 × 4N × 8 B`) | Typed-Array Memory Footprint |
| ---: | ---: | ---: |
| `1,000` | `96,000 B` | **96 KB** |
| `10,000` | `960,000 B` | **960 KB** |
| `100,000` | `9,600,000 B` | **9.6 MB** |
| `500,000` | `48,000,000 B` | **48.0 MB** |

---

## SFWRTECH 4DS3 Course Paradigm Notes

1. **Brute Force vs. Divide & Conquer (`segmentTree.ts`)**
   - *Brute Force (`naiveRangeQuery`):* Scans `prices[L..R]` linearly in `O(N)` time and `O(1)` auxiliary space without precomputation.
   - *Divide & Conquer (`SegmentTree`):* Recursively partitions `[0, N - 1]` into dyadic sub-intervals stored in 1-indexed binary heap layout (`2i`, `2i + 1`). Each range query decomposes `[L, R]` into `O(log N)` completely covered segments, and point updates propagate along a single leaf-to-root path in `O(log N)`.
2. **Decrease & Conquer / Queues (`monotonicDeque.ts`)**
   - *Brute Force (`naiveRollingExtrema`):* Rescans the trailing `W` ticks backward on every arrival in `O(W)` per tick (`O(N · W)` total).
   - *Decrease & Conquer (`MonotonicDeque`):* Maintains strictly monotonic candidate indices inside fixed-capacity circular `Int32Array` ring buffers (`W = 30`). Dominated indices are pruned from the back and out-of-window indices expire from the front; since each tick is pushed once and popped at most once, the amortized cost is `O(1)` per tick.
3. **Transform & Conquer / Heaps (`topKHeap.ts`)**
   - *Brute Force (`naiveTopK`):* Re-sorts all `M = 500` symbols by EWMA volatility on every update in `O(M log M)` time.
   - *Transform & Conquer (`TopKHeap`):* Maintains a bounded binary Min-Heap of capacity `K = 10` paired with a `Map<string, number>` mapping each ticker to its live heap index. Existing tickers update in-place via `siftUp`/`siftDown` in `O(log K)` (keeping the index map synchronized on every swap), while non-qualifying tickers are rejected in `O(1)` against `heap[0]`.
4. **Space-Time Trade-offs**
   - Preallocating contiguous typed arrays (`Float64Array` for `SegmentTree` at 96 bytes/tick; `Int32Array` ring buffers for `MonotonicDeque`) trades predictable linear/window memory (`96 KB` → `48.0 MB`) against naive `O(1)` auxiliary space to eliminate pointer chasing, minimize garbage collection pauses, and deliver orders-of-magnitude query speedups.

---

## Interactive Dashboard (`src/app/page.tsx`)

1. **Section 1 — Segment Tree Range Inspector:** Defaults to `N = 5,000` deterministic GBM ticks (`seed = 42`, `[1100, 3400]`) with pointer drag-selection, `[L, R]` sliders, CSV upload, `O(log N)` price-spike injection, live top-4-level tree visualization, `Min` / `Max` / `SMA`, `SegTree Nodes Visited` (`37`) vs. `Naive Scanned` (`2,301`), and a real-time **`MATCH VERIFIED`** badge.
2. **Section 2 — Benchmark Runner:** Executes `Q = 10,000` randomized range queries `[L, R]` (`0 <= L <= R < N`) across `N ∈ {1,000; 10,000; 100,000; 500,000}` ticks, reporting **Naive Scan Total Time (ms)**, **Segment Tree Total Time (ms)**, **Speedup Factor**, **Typed-Array Memory Footprint** (`96 KB`, `960 KB`, `9.6 MB`, `48.0 MB`), Log₁₀/Linear dual-bar chart, and a one-click **Copy Benchmark Results** button for direct Markdown export into reports.
3. **Section 3 — Live Streaming Screener:** Streams `M = 500` simulated tickers at 60fps using `MonotonicDeque(W = 30)` and `TopKHeap(K = 10)` tracking EWMA volatility, displaying the rolling price channel, live `Int32Array` ring-buffer pointers/evictions, Top-10 leaderboard, and per-tick latency in microseconds (`µs/tick`).

---

## Automated Verification (`npm test`)

The Vitest suite ([`src/lib/engine/__tests__/engine.test.ts`](src/lib/engine/__tests__/engine.test.ts)) cross-checks every optimal structure against its naive baseline across:
- Randomized fuzz queries (`1,000` range queries, `500` interleaved updates, `1,500` streaming ticks, `1,000` heap upserts)
- Deterministic reference verification (`N = 5,000`, `seed = 42`, `[1100, 3400]` → `37` nodes visited vs. `2,301` elements scanned) and exact memory footprints (`96 KB`, `960 KB`, `9.6 MB`, `48.0 MB`)
- Documented edge cases: inverted bounds (`L > R`), out-of-bounds indices, single-element queries (`L === R`), flat zero-variance price arrays, duplicate heap keys, and boundary window sizes (`W = 1`, `W = 30`, `W > N`)

---

## Local Setup & Commands

```bash
# Clone the repository
git clone https://github.com/suriyanas1234/signal-engine-4ds3.git
cd signal-engine-4ds3

# Install dependencies
npm install

# Run unit & fuzz test suite (Vitest)
npm test

# Start local development server
npm run dev

# Build static production bundle (outputs to ./out)
npm run build
```

---

## Deployment (GitHub Pages & Vercel)

- **GitHub Pages:** Configured with `output: "export"` and `images: { unoptimized: true }` in [`next.config.ts`](next.config.ts). Pushing to `main` triggers [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which runs `npm test`, builds `./out`, and publishes automatically to GitHub Pages.
- **Vercel:** Import the repository directly on Vercel; Next.js App Router is detected automatically.
