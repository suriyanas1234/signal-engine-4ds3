import {
  ChevronRight,
  Cpu,
  Layers3,
  MemoryStick,
  Terminal,
} from "lucide-react";
import { RangeInspector } from "@/components/RangeInspector";
import { BenchmarkRunner } from "@/components/BenchmarkRunner";
import { StreamingScreener } from "@/components/StreamingScreener";

interface StructureSpec {
  name: string;
  paradigm: string;
  file: string;
  accent: string;
  badgeClass: string;
  operations: Array<{ op: string; optimal: string; naive: string }>;
  space: string;
  memoryLayout: string;
  tradeoffs: string;
}

const ARCHITECTURE_SPECS: StructureSpec[] = [
  {
    name: "SegmentTree",
    paradigm: "Divide & Conquer",
    file: "src/lib/engine/segmentTree.ts",
    accent: "text-sky-300",
    badgeClass: "border-sky-500/30 bg-sky-500/10 text-sky-300",
    operations: [
      { op: "build(prices)", optimal: "O(N)", naive: "O(1)" },
      { op: "query(L, R)", optimal: "O(log N)", naive: "O(N) / O(1) space" },
      { op: "update(i, val)", optimal: "O(log N)", naive: "O(1)" },
    ],
    space: "O(4N) · 96N bytes",
    memoryLayout:
      "3 contiguous Float64Array buffers (minTree, maxTree, sumTree) of length 4N (96 KB @ 1K, 960 KB @ 10K, 9.6 MB @ 100K, 48.0 MB @ 500K).",
    tradeoffs:
      "Trades O(4N) preallocated typed-array space against naive O(1) auxiliary space to achieve O(log N) range Min/Max/SMA queries and dynamic O(log N) point updates.",
  },
  {
    name: "MonotonicDeque",
    paradigm: "Decrease & Conquer / Queues",
    file: "src/lib/engine/monotonicDeque.ts",
    accent: "text-emerald-300",
    badgeClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    operations: [
      { op: "push(price)", optimal: "O(1) amort.", naive: "O(W)" },
      { op: "computeAll(N)", optimal: "O(N)", naive: "O(N · W)" },
      { op: "max / min peek", optimal: "O(1)", naive: "O(W)" },
    ],
    space: "O(W) fixed ring",
    memoryLayout:
      "Two circular Int32Array(W + 1) index deques (default W = 30) paired with a Float64Array(W) rolling price ring — zero heap allocations during 60fps streaming.",
    tradeoffs:
      "Dominated historical ticks are evicted from the back and expired ticks from the front; each element enters and leaves at most once for O(1) amortized updates.",
  },
  {
    name: "TopKHeap",
    paradigm: "Transform & Conquer / Heaps",
    file: "src/lib/engine/topKHeap.ts",
    accent: "text-amber-300",
    badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    operations: [
      { op: "upsert(entry)", optimal: "O(log K)", naive: "O(M log M)" },
      { op: "root reject", optimal: "O(1)", naive: "O(M log M)" },
      { op: "getTopK()", optimal: "O(K log K)", naive: "O(M log M)" },
    ],
    space: "O(K) bounded",
    memoryLayout:
      "Bounded array-backed binary Min-Heap of capacity K = 10 paired with Map<string, number> (ticker → heap index) for O(1) duplicate lookup and in-place sift.",
    tradeoffs:
      "When K ≪ M (10 vs 500 symbols), non-qualifying updates are rejected in O(1) against heap[0], eliminating full-watchlist re-sorts while keeping deterministic tie-breaking.",
  },
];

export default function HomePage() {
  return (
    <main className="mx-auto max-w-7xl overflow-x-hidden px-3.5 py-5 sm:px-6 sm:py-6 lg:px-8">
      <header className="mb-6 flex flex-col justify-between gap-4 border-b border-slate-800/90 pb-5 md:flex-row md:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-emerald-400">
              <Cpu className="h-4 w-4" />
            </div>
            <h1 className="text-lg font-bold tracking-tight text-slate-100 sm:text-2xl">
              SignalEngine 4DS3
            </h1>
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 font-mono text-[10.5px] text-slate-300">
              <Terminal className="h-3 w-3 text-emerald-400" />
              DSA Terminal
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-400 sm:text-sm">
            High-Frequency Financial Screener &amp; Signal Engine — Zero-Dependency TypeScript Data Structures
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-sky-300">
            SegmentTree: O(log N)
          </span>
          <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
            MonotonicDeque: O(1) amort.
          </span>
          <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-amber-300">
            TopKHeap: O(log K)
          </span>
          <a
            href="#architecture"
            className="rounded-md border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
          >
            Specs ↓
          </a>
        </div>
      </header>

      <div className="space-y-5 sm:space-y-6">
        <RangeInspector />
        <BenchmarkRunner />
        <StreamingScreener />

        {/* Algorithmic Complexity & Architecture Reference */}
        <details
          id="architecture"
          open
          className="group min-w-0 overflow-hidden rounded-xl border border-slate-800/90 bg-[#0d1118] shadow-xl"
        >
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3.5 text-left transition hover:bg-slate-900/50 sm:px-5 [&::-webkit-details-marker]:hidden">
            <div className="flex items-center gap-2">
              <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-90" />
              <Layers3 className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-semibold tracking-tight text-slate-100 sm:text-base">
                Algorithmic Complexity &amp; Architecture
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1 rounded border border-slate-800 bg-[#0a0e14] px-2 py-0.5">
                <Cpu className="h-3 w-3 text-emerald-400" />
                Zero External DSA Deps
              </span>
              <span className="inline-flex items-center gap-1 rounded border border-slate-800 bg-[#0a0e14] px-2 py-0.5">
                <MemoryStick className="h-3 w-3 text-sky-400" />
                TypedArray Memory Layout
              </span>
            </div>
          </summary>

          <div className="border-t border-slate-800/80 p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {ARCHITECTURE_SPECS.map((spec) => (
                <div
                  key={spec.name}
                  className="flex min-w-0 flex-col rounded-lg border border-slate-800/90 bg-[#0a0e14] p-4"
                >
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3
                        className={`font-mono text-sm font-semibold ${spec.accent}`}
                      >
                        {spec.name}
                      </h3>
                      <div className="font-mono text-[10px] text-slate-400">
                        {spec.paradigm}
                      </div>
                      <div className="truncate font-mono text-[10.5px] text-slate-500">
                        {spec.file}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[10px] font-medium ${spec.badgeClass}`}
                    >
                      {spec.space}
                    </span>
                  </div>

                  <div className="mb-3 overflow-x-auto rounded border border-slate-800/80 bg-[#080b10]">
                    <table className="w-full text-left font-mono text-[11px]">
                      <thead className="border-b border-slate-800/80 text-[9.5px] uppercase text-slate-500">
                        <tr>
                          <th className="px-2.5 py-1.5">Operation</th>
                          <th className="px-2 py-1.5 text-emerald-400">
                            Optimal
                          </th>
                          <th className="px-2.5 py-1.5 text-right text-rose-400">
                            Naive
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/50">
                        {spec.operations.map((op) => (
                          <tr key={op.op}>
                            <td className="px-2.5 py-1.5 text-slate-300">
                              {op.op}
                            </td>
                            <td className="px-2 py-1.5 font-semibold text-emerald-300">
                              {op.optimal}
                            </td>
                            <td className="px-2.5 py-1.5 text-right text-slate-400">
                              {op.naive}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-2 text-xs leading-relaxed text-slate-400">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                        Memory Layout
                      </span>
                      <p className="mt-0.5 text-slate-300">
                        {spec.memoryLayout}
                      </p>
                    </div>
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                        Engineering Trade-Offs
                      </span>
                      <p className="mt-0.5">{spec.tradeoffs}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </details>
      </div>

      <footer className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-slate-800/80 pt-4 font-mono text-[11px] text-slate-500 sm:flex-row">
        <span>
          SignalEngine 4DS3 · SFWRTECH 4DS3 Zero-Dependency DSA Portfolio
        </span>
        <span>
          Next.js App Router · Static Export · Verified Parity vs Naive Baselines
        </span>
      </footer>
    </main>
  );
}
