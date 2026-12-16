# SignalEngine 4DS3 — High-Frequency Financial Screener & Signal Engine

> **Live Demo (GitHub Pages):** [https://suriyanas1234.github.io/signal-engine-4ds3/](https://suriyanas1234.github.io/signal-engine-4ds3/)  
> **Course:** SFWRTECH 4DS3 — Data Structures & Algorithms (Final Portfolio)

A minimal, zero-dependency TypeScript algorithmic engine and interactive **Next.js (App Router) + Tailwind CSS** dashboard implementing financial data structures paired with naive brute-force baselines, real-time parity assertions, and multi-scale performance benchmarks.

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

    subgraph App["Dashboard (src/app/page.tsx) & Tests"]
        S1["1. RangeInspector + SegmentTreeVisualizer<br/>N=5,000, seed=42, MATCH VERIFIED"]
        S2["2. BenchmarkRunner.tsx<br/>Q=10,000 across 1K → 500K"]
        S3["3. StreamingScreener.tsx<br/>60fps M=500, W=30, K=10"]
        S4["Algorithmic Complexity & Architecture<br/>Big-O, Paradigms & Memory Cards"]
        VT["engine.test.ts (Vitest)<br/>15 Fuzz & Edge-Case Tests"]
    end

    MG --> ST & MD & TK & NS & ND & NT
    ST & NS --> S1 & S2
    MD & TK --> S3
    Engine & Baselines --> VT
```

### Directory Structure

```text
signal-engine-4ds3/
├── .github/
│   └── workflows/
│       └── deploy.yml              # CI test + static GitHub Pages deploy
├── src/
│   ├── app/
│   │   ├── globals.css             # Minimal Tailwind styles
│   │   ├── layout.tsx              # Root layout & metadata
│   │   └── page.tsx                # Main dashboard + Algorithmic Complexity & Architecture panel
│   ├── components/                 # Focused, modular UI panels
│   │   ├── RangeInspector.tsx      # Section 1: Price chart + [L, R] Segment Tree query
│   │   ├── SegmentTreeVisualizer.tsx # Interactive top-4-level tree traversal & update trace
│   │   ├── BenchmarkRunner.tsx     # Section 2: Q = 10,000 multi-scale benchmark runner
│   │   └── StreamingScreener.tsx   # Section 3: 60fps Monotonic Deque + Top-K leaderboard
│   └── lib/
│       └── engine/                 # Pure, zero-dependency TypeScript algorithms
│           ├── segmentTree.ts      # Segment Tree + naiveRangeQuery baseline
│           ├── monotonicDeque.ts   # Ring-buffer Monotonic Deque + naiveRollingExtrema
│           ├── topKHeap.ts         # Bounded Min-Heap + Map + naiveTopK baseline
│           ├── marketGenerator.ts  # Seeded Mulberry32 GBM simulator
│           └── __tests__/
│               └── engine.test.ts  # Unit & fuzz tests against naive baselines
├── next.config.ts                  # Static export config (`output: 'export'`)
├── package.json                    # Runtime & test dependencies
├── tsconfig.json
└── README.md
```

---

## Interactive Dashboard (`src/app/page.tsx`)

1. **Segment Tree Range Inspector ([`RangeInspector.tsx`](src/components/RangeInspector.tsx) + [`SegmentTreeVisualizer.tsx`](src/components/SegmentTreeVisualizer.tsx)):**
   - Defaults to `N = 5,000` deterministic GBM ticks (`seed = 42`, query `[1100, 3400]`) with pointer drag-selection on the Canvas, `[L, R]` sliders, **New Seed**, and **Inject Price Spike** (`O(log N)` point update).
   - Displays `Min`, `Max`, `SMA`, `SegTree Nodes Visited` (`37`) vs. `Naive Scanned` (`2,301`), typed-array memory (`480 KB`), and a real-time **`MATCH VERIFIED`** badge.
   - Includes a collapsible **Data Structure State Visualizer** rendering the top 4 levels of the Segment Tree (`Covered` / `Partial` / `Disjoint` / `Skipped`), clickable heap-slot inspection, exact `O(1)` covered terminal segments, and the `O(log N)` leaf-to-root update trace.
2. **Benchmark Runner ([`BenchmarkRunner.tsx`](src/components/BenchmarkRunner.tsx)):**
   - Benchmarks `Q = 10,000` randomized range queries `[L, R]` (`0 <= L <= R < N`) across `N ∈ {1,000; 10,000; 100,000; 500,000}` ticks.
   - Reports **Naive Scan Total (ms)**, **Segment Tree Total (ms)**, **Speedup Factor**, **Typed-Array Memory** (`96 KB`, `960 KB`, `9.6 MB`, `48.0 MB`), a Log₁₀/Linear dual-bar comparison chart, and a **Copy Benchmark Results** button exporting report-ready Markdown.
3. **Live Streaming Screener ([`StreamingScreener.tsx`](src/components/StreamingScreener.tsx)):**
   - Streams `M = 500` simulated symbols at 60fps via `MonotonicDeque(W = 30)` and `TopKHeap(K = 10)` tracking EWMA volatility.
   - Displays the live rolling `[min, max]` channel Canvas, Top-10 EWMA Volatility Leaderboard, `Start/Pause` & `Step +1` controls, and per-tick engine latency in microseconds (`µs/tick`).
4. **Algorithmic Complexity & Architecture ([`page.tsx`](src/app/page.tsx)):**
   - Collapsible reference cards (linked via `Specs ↓` in the header) comparing Optimal vs. Naive Big-O complexities, SFWRTECH 4DS3 course paradigms, typed-array memory layouts, and engineering trade-offs for `SegmentTree`, `MonotonicDeque`, and `TopKHeap`.

---

## Core Engine & Big-O Complexity

| Module | Data Structure | Operations | Optimal Time | Naive Baseline | Auxiliary Space |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`segmentTree.ts`](src/lib/engine/segmentTree.ts) | Array-backed Segment Tree (`minTree`, `maxTree`, `sumTree` `Float64Array` of length `4N`) | `build` / `query(L, R)` / `update` | `O(N)` / `O(log N)` / `O(log N)` | `naiveRangeQuery`: `O(N)` scan in `O(1)` aux space | `O(4N)` (`3 × 4N × 8 = 96N` bytes) |
| [`monotonicDeque.ts`](src/lib/engine/monotonicDeque.ts) | Dual Circular `Int32Array` Ring-Buffer Deques (`W = 30`, configurable) | `push(price)` rolling Max & Min | `O(1)` amortized per tick (`O(N)` total) | `naiveRollingExtrema`: `O(W)` backward scan (`O(N · W)` total) | `O(W)` fixed ring buffers |
| [`topKHeap.ts`](src/lib/engine/topKHeap.ts) | Bounded Binary Min-Heap (`K = 10`) + `Map<string, number>` index | `upsert` / root reject / `getTopK` | `O(log K)` / `O(1)` reject / `O(K log K)` | `naiveTopK`: `O(M log M)` full sort (`M = 500`) | `O(K)` bounded |
| [`marketGenerator.ts`](src/lib/engine/marketGenerator.ts) | Seeded Mulberry32 PRNG + Geometric Brownian Motion | `generateGBMSeries` / `stepBatch` | `O(N)` / `O(batchSize)` | — | `O(N)` / `O(M)` |

### Reference Verification & Typed-Array Memory Footprint

- **Deterministic Reference Check (`N = 5,000`, `seed = 42`, query `[1100, 3400]`):** `SegmentTree.query(1100, 3400)` visits **37 nodes** and matches `naiveRangeQuery`, which scans **2,301 elements** (`62.2×` fewer operations).
- **Exact Segment Tree Memory Footprint (`3 × 4N × 8 = 96N` bytes):** `1K` → **96 KB**, `10K` → **960 KB**, `100K` → **9.6 MB**, `500K` → **48.0 MB**.

---

## SFWRTECH 4DS3 Course Paradigm Notes

1. **Brute Force vs. Divide & Conquer (`segmentTree.ts`):** Contrasts an `O(N)` linear scan in `O(1)` auxiliary space against an implicit binary Segment Tree partitioning `[0, N - 1]` into dyadic intervals for `O(log N)` range queries and leaf-to-root point updates.
2. **Decrease & Conquer / Queues (`monotonicDeque.ts`):** Prunes dominated historical ticks from the back and expires out-of-window indices from the front of fixed `Int32Array` ring buffers (`W = 30`), achieving amortized `O(1)` updates vs. `O(W)` backward scans.
3. **Transform & Conquer / Heaps (`topKHeap.ts`):** Pairs a bounded Min-Heap (`K = 10`) with a `Map<string, number>` ticker-to-index table to turn `O(M log M)` full watchlist sorting (`M = 500`) into `O(log K)` in-place sifts and `O(1)` root rejections.
4. **Space-Time Trade-offs:** Trades preallocated contiguous typed-array memory (`96N` bytes for `SegmentTree`; `O(W)` ring buffers for `MonotonicDeque`) for cache locality, zero GC churn, and orders-of-magnitude lower query latency.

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

# Start development server
npm run dev

# Build static production bundle (outputs to ./out)
npm run build
```

---

## Deployment

- **GitHub Pages:** Configured with `output: "export"` and `images: { unoptimized: true }` in [`next.config.ts`](next.config.ts). Pushing to `main` triggers [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), running `npm test`, building `./out`, and deploying automatically.
