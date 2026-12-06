import { Cpu, Terminal } from "lucide-react";
import { RangeInspectorPanel } from "@/components/RangeInspectorPanel";
import { BenchmarkRunnerPanel } from "@/components/BenchmarkRunnerPanel";
import { LiveScreenerPanel } from "@/components/LiveScreenerPanel";
import { ArchitectureDrawer } from "@/components/ArchitectureDrawer";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-7xl overflow-x-hidden px-3.5 py-5 sm:px-6 sm:py-6 lg:px-8">
      {/* Terminal Header */}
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

      {/* Interactive Showcase Panels */}
      <div className="space-y-5 sm:space-y-6">
        <RangeInspectorPanel />
        <BenchmarkRunnerPanel />
        <LiveScreenerPanel />
        <ArchitectureDrawer />
      </div>

      <footer className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-slate-800/80 pt-4 font-mono text-[11px] text-slate-500 sm:flex-row">
        <span>
          SignalEngine 4DS3 · Zero-Dependency TypeScript DSA Portfolio
        </span>
        <span>
          Next.js App Router · Static Export · Verified Parity vs Naive Baselines
        </span>
      </footer>
    </main>
  );
}
