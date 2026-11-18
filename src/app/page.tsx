import { Cpu } from "lucide-react";
import { RangeInspectorPanel } from "@/components/RangeInspectorPanel";
import { BenchmarkRunnerPanel } from "@/components/BenchmarkRunnerPanel";
import { LiveScreenerPanel } from "@/components/LiveScreenerPanel";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="mb-6 flex flex-col justify-between gap-4 border-b border-slate-800/80 pb-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <Cpu className="h-4 w-4" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
              SignalEngine 4DS3
            </h1>
            <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">
              DSA Portfolio
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate-400">
            High-Frequency Financial Screener &amp; Signal Engine — Zero-Dependency TypeScript Algorithms
          </p>
        </div>

        <div className="flex flex-wrap gap-2 font-mono text-[11px]">
          <span className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1 text-sky-300">
            SegmentTree: O(log N)
          </span>
          <span className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
            MonotonicDeque: O(1) amort.
          </span>
          <span className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-amber-300">
            TopKHeap: O(log K)
          </span>
        </div>
      </header>

      {/* Three Interactive Panels */}
      <div className="space-y-6">
        <RangeInspectorPanel />
        <BenchmarkRunnerPanel />
        <LiveScreenerPanel />
      </div>

      <footer className="mt-8 border-t border-slate-800/70 pt-4 text-center font-mono text-xs text-slate-500">
        SignalEngine 4DS3 · Built with Next.js App Router, TypeScript &amp; Tailwind CSS
      </footer>
    </main>
  );
}
