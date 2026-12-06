# SignalEngine 4DS3 — High-Frequency Financial Screener & Signal Engine

> **Live Demo (GitHub Pages):** [https://suriyanas1234.github.io/signal-engine-4ds3/](https://suriyanas1234.github.io/signal-engine-4ds3/)

A production-quality **Next.js (App Router) + TypeScript + Tailwind CSS** portfolio application demonstrating high-frequency financial data structures and algorithms with zero external algorithmic dependencies, paired naive baselines, and interactive benchmarking.

---

## Core Algorithmic Engine (`src/lib/engine/`)

| Module | Data Structure | Operation | Optimal Time | Naive Baseline Time | Space Complexity |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`segmentTree.ts`](src/lib/engine/segmentTree.ts) | Array-backed `Float64Array` Segment Tree | `build` / `query(L, R)` / `update` | `O(N)` / `O(log N)` / `O(log N)` | `O(N)` per range query | `O(4N)` (`96 * N` bytes) |
| [`monotonicDeque.ts`](src/lib/engine/monotonicDeque.ts) | Circular `Int32Array` Monotonic Deque | `push(price)` rolling Max & Min | `O(1)` amortized per tick | `O(W)` per tick (`O(N * W)` total) | `O(W)` |
| [`topKHeap.ts`](src/lib/engine/topKHeap.ts) | Bounded Min-Heap + `Map<string, number>` | `upsert(entry)` / `peek()` | `O(log K)` / `O(1)` root reject | `O(M log M)` full sort | `O(K)` |
| [`marketGenerator.ts`](src/lib/engine/marketGenerator.ts) | Mulberry32 PRNG + GBM | Deterministic tick & watchlist gen | `O(N)` | — | `O(N)` |

---

## Interactive Dashboard (`src/app/page.tsx`)

1. **Interactive Price Chart & Range Inspector**: HTML5 Canvas rendering of 5,000 GBM ticks with pointer drag-selection and `[L, R]` sliders. Displays `Min`, `Max`, `SMA`, `Segment Tree Nodes Visited` vs. `Naive Elements Scanned`, and real-time `MATCH VERIFIED` parity assertion.
2. **Live Benchmark Runner**: Benchmarks `Q = 10,000` randomized range queries across `N ∈ {1,000; 10,000; 100,000; 500,000}` ticks using `performance.now()`, reporting wall-clock latency, speedup factor, memory footprint, and a one-click **Copy Table** button for reports.
3. **Live 60fps Streaming Ticker & Top-10 Screener**: Streams simulated ticks across 500 symbols at 60fps, updating the `MonotonicDeque` rolling channel and `TopKHeap` Volatility Leaderboard with live per-tick latency in microseconds (`µs`).

---

## Local Setup & Commands

```bash
# Install dependencies
npm install

# Run unit & fuzz test suite (Vitest)
npm test

# Start development server
npm run dev

# Build static export for GitHub Pages (outputs to ./out)
npm run build
```

---

## Deployment (GitHub Pages & Vercel)

- **GitHub Pages**: Configured with `output: "export"` and `images: { unoptimized: true }` in `next.config.ts`. Pushing to `main` triggers [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which runs `npm test`, builds `./out`, and deploys to GitHub Pages.
  - In your GitHub repository, go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
- **Vercel**: Import the repository directly on Vercel; Next.js App Router is detected automatically.
