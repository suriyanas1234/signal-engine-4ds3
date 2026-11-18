"use client";

import React, { useState } from "react";
import { Play, Copy, Check, Gauge } from "lucide-react";
import {
  SegmentTree,
  naiveRangeQuery,
  createMulberry32,
  generateGBMSeries,
} from "@/lib/engine";

const DATASET_SIZES = [1_000, 10_000, 100_000, 500_000] as const;
const QUERY_COUNT = 10_000;

interface BenchmarkResult {
  n: number;
  q: number;
  buildMs: number;
  segTreeQueryMs: number;
  naiveQueryMs: number;
  speedup: number;
  segTreeMemoryBytes: number;
  rawArrayMemoryBytes: number;
  avgNodesVisited: number;
  avgElementsScanned: number;
  verified: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function BenchmarkRunnerPanel() {
  const [selectedN, setSelectedN] = useState<number>(100_000);
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<BenchmarkResult | null>(null);
  const [copied, setCopied] = useState(false);

  const runBenchmark = () => {
    setIsRunning(true);
    setCopied(false);

    // Defer execution one frame so the running state renders cleanly
    setTimeout(() => {
      const prices = generateGBMSeries(selectedN, { seed: 2026 });
      const rng = createMulberry32(7777);

      // Pre-generate Q random [L, R] pairs so RNG overhead is excluded from timings
      const lefts = new Int32Array(QUERY_COUNT);
      const rights = new Int32Array(QUERY_COUNT);
      for (let i = 0; i < QUERY_COUNT; i++) {
        const a = Math.floor(rng() * selectedN);
        const b = Math.floor(rng() * selectedN);
        lefts[i] = Math.min(a, b);
        rights[i] = Math.max(a, b);
      }

      const tBuildStart = performance.now();
      const tree = new SegmentTree(prices);
      const buildMs = performance.now() - tBuildStart;

      // Segment Tree Q queries
      let totalNodes = 0;
      let segChecksum = 0;
      const tSegStart = performance.now();
      for (let i = 0; i < QUERY_COUNT; i++) {
        const res = tree.query(lefts[i], rights[i]);
        totalNodes += res.nodesVisited;
        segChecksum += res.sma;
      }
      const segTreeQueryMs = performance.now() - tSegStart;

      // Naive Scan Q queries
      let totalScanned = 0;
      let naiveChecksum = 0;
      const tNaiveStart = performance.now();
      for (let i = 0; i < QUERY_COUNT; i++) {
        const res = naiveRangeQuery(prices, lefts[i], rights[i]);
        totalScanned += res.elementsScanned;
        naiveChecksum += res.sma;
      }
      const naiveQueryMs = performance.now() - tNaiveStart;

      const speedup = naiveQueryMs / Math.max(0.001, segTreeQueryMs);
      const verified = Math.abs(segChecksum - naiveChecksum) < 1e-2;

      setResult({
        n: selectedN,
        q: QUERY_COUNT,
        buildMs,
        segTreeQueryMs,
        naiveQueryMs,
        speedup,
        segTreeMemoryBytes: tree.memoryBytes,
        rawArrayMemoryBytes: prices.byteLength,
        avgNodesVisited: totalNodes / QUERY_COUNT,
        avgElementsScanned: totalScanned / QUERY_COUNT,
        verified,
      });
      setIsRunning(false);
    }, 30);
  };

  const copyMarkdown = async () => {
    if (!result) return;
    const md = [
      `### Benchmark Results (N = ${result.n.toLocaleString()}, Q = ${result.q.toLocaleString()})`,
      `| Metric | Segment Tree (O(log N)) | Naive Scan (O(N)) |`,
      `| --- | --- | --- |`,
      `| Query Time (${result.q.toLocaleString()} queries) | ${result.segTreeQueryMs.toFixed(2)} ms | ${result.naiveQueryMs.toFixed(2)} ms |`,
      `| Speedup Factor | ${result.speedup.toFixed(1)}x | 1.0x |`,
      `| Avg Work / Query | ${result.avgNodesVisited.toFixed(1)} nodes | ${Math.round(result.avgElementsScanned).toLocaleString()} elements |`,
      `| Memory Footprint | ${formatBytes(result.segTreeMemoryBytes)} | ${formatBytes(result.rawArrayMemoryBytes)} |`,
      `| Build Time | ${result.buildMs.toFixed(2)} ms | 0.00 ms |`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API fallback ignored in non-secure contexts
    }
  };

  const maxMs = result
    ? Math.max(result.naiveQueryMs, result.segTreeQueryMs, 0.01)
    : 1;

  return (
    <section className="rounded-xl border border-slate-800/80 bg-[#0f131a] p-5 shadow-lg">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-slate-100">
              2. Live Benchmark Runner (Q = 10,000 Queries)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Measures <code className="font-mono text-emerald-300">performance.now()</code>{" "}
            wall-clock latency, speedup factor, and typed-array memory footprint.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-slate-800 bg-slate-900/70 p-0.5">
            {DATASET_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                disabled={isRunning}
                onClick={() => setSelectedN(size)}
                className={`rounded-md px-2.5 py-1 font-mono text-xs transition ${
                  selectedN === size
                    ? "bg-emerald-500/20 font-semibold text-emerald-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {size.toLocaleString()}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={isRunning}
            onClick={runBenchmark}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {isRunning ? "Running..." : "Run Benchmark"}
          </button>

          {result && (
            <button
              type="button"
              onClick={copyMarkdown}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? "Copied" : "Copy Table"}
            </button>
          )}
        </div>
      </div>

      {!result ? (
        <div className="flex h-44 flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 bg-slate-900/20 text-center">
          <p className="text-sm text-slate-400">
            Select a dataset size <code className="font-mono text-slate-200">N</code> and
            click <span className="font-semibold text-emerald-400">Run Benchmark</span> to
            execute 10,000 randomized range queries.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Comparison Table */}
          <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0d1117] lg:col-span-7">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-900/60 font-mono text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Metric</th>
                  <th className="px-4 py-2.5 text-emerald-400">
                    Segment Tree O(log N)
                  </th>
                  <th className="px-4 py-2.5 text-rose-400">Naive Scan O(N)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                <tr>
                  <td className="px-4 py-2.5 font-sans text-slate-300">
                    Query Time ({result.q.toLocaleString()} queries)
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-emerald-300">
                    {result.segTreeQueryMs.toFixed(2)} ms
                  </td>
                  <td className="px-4 py-2.5 text-rose-300">
                    {result.naiveQueryMs.toFixed(2)} ms
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans text-slate-300">
                    Speedup Factor
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-amber-300">
                    {result.speedup.toFixed(1)}x faster
                  </td>
                  <td className="px-4 py-2.5 text-slate-500">1.0x baseline</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans text-slate-300">
                    Avg Work / Query
                  </td>
                  <td className="px-4 py-2.5 text-sky-300">
                    {result.avgNodesVisited.toFixed(1)} nodes
                  </td>
                  <td className="px-4 py-2.5 text-slate-300">
                    {Math.round(result.avgElementsScanned).toLocaleString()} elements
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans text-slate-300">
                    Memory Footprint
                  </td>
                  <td className="px-4 py-2.5 text-slate-200">
                    {formatBytes(result.segTreeMemoryBytes)}
                  </td>
                  <td className="px-4 py-2.5 text-slate-400">
                    {formatBytes(result.rawArrayMemoryBytes)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans text-slate-300">
                    Build Time &amp; Parity
                  </td>
                  <td className="px-4 py-2.5 text-slate-200">
                    {result.buildMs.toFixed(2)} ms
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={
                        result.verified ? "text-emerald-400" : "text-rose-400"
                      }
                    >
                      {result.verified ? "CHECKSUM MATCH" : "MISMATCH"}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Visual Bar Chart */}
          <div className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#0d1117] p-4 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Execution Time Comparison
                </span>
                <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300">
                  {result.speedup.toFixed(1)}x Speedup
                </span>
              </div>

              <div className="mt-5 space-y-4">
                <div>
                  <div className="mb-1.5 flex justify-between font-mono text-xs">
                    <span className="text-emerald-300">Segment Tree</span>
                    <span className="text-slate-200 tabular-nums">
                      {result.segTreeQueryMs.toFixed(2)} ms
                    </span>
                  </div>
                  <div className="h-5 w-full overflow-hidden rounded bg-slate-800/80">
                    <div
                      className="h-full rounded bg-emerald-500 transition-all duration-500"
                      style={{
                        width: `${Math.max(
                          2,
                          (result.segTreeQueryMs / maxMs) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex justify-between font-mono text-xs">
                    <span className="text-rose-300">Naive Linear Scan</span>
                    <span className="text-slate-200 tabular-nums">
                      {result.naiveQueryMs.toFixed(2)} ms
                    </span>
                  </div>
                  <div className="h-5 w-full overflow-hidden rounded bg-slate-800/80">
                    <div
                      className="h-full rounded bg-rose-500/85 transition-all duration-500"
                      style={{
                        width: `${Math.max(
                          2,
                          (result.naiveQueryMs / maxMs) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-slate-800/80 pt-3 font-mono text-[11px] text-slate-400">
              Dataset: N = {result.n.toLocaleString()} ticks · Space: 3 × 4N Float64Array
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
