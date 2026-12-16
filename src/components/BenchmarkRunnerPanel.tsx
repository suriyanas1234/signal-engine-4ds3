"use client";

import React, { useRef, useState } from "react";
import { Play, Layers, Copy, Check, Gauge } from "lucide-react";
import {
  SegmentTree,
  naiveRangeQuery,
  formatMemoryFootprint,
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

function formatShortScale(n: number): string {
  return n >= 1000 ? `${n / 1000}K` : String(n);
}

function formatMs(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  if (ms >= 100) return `${ms.toFixed(0)}ms`;
  if (ms >= 10) return `${ms.toFixed(1)}ms`;
  return `${ms.toFixed(2)}ms`;
}

function yieldToUI(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      setTimeout(resolve, 24);
    });
  });
}

function executeScaleBenchmark(n: number): BenchmarkResult {
  const prices = generateGBMSeries(n, { seed: 2026 });
  const rng = createMulberry32(7777);

  // Pre-generate Q random [L, R] pairs so RNG overhead is excluded from timings
  const lefts = new Int32Array(QUERY_COUNT);
  const rights = new Int32Array(QUERY_COUNT);
  for (let i = 0; i < QUERY_COUNT; i++) {
    const a = Math.floor(rng() * n);
    const b = Math.floor(rng() * n);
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
    segChecksum += res.min + res.max + res.sma;
  }
  const segTreeQueryMs = performance.now() - tSegStart;

  // Naive Scan Q queries
  let totalScanned = 0;
  let naiveChecksum = 0;
  const tNaiveStart = performance.now();
  for (let i = 0; i < QUERY_COUNT; i++) {
    const res = naiveRangeQuery(prices, lefts[i], rights[i]);
    totalScanned += res.elementsScanned;
    naiveChecksum += res.min + res.max + res.sma;
  }
  const naiveQueryMs = performance.now() - tNaiveStart;

  const speedup = naiveQueryMs / Math.max(0.001, segTreeQueryMs);
  const verified = Math.abs(segChecksum - naiveChecksum) < 1e-1;

  return {
    n,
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
  };
}

export function BenchmarkRunnerPanel() {
  const [selectedN, setSelectedN] = useState<number>(100_000);
  const [resultsByN, setResultsByN] = useState<Record<number, BenchmarkResult>>(
    {}
  );
  const [isRunning, setIsRunning] = useState(false);
  const [runningStatus, setRunningStatus] = useState<string | null>(null);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [useLogScale, setUseLogScale] = useState(true);
  const [copied, setCopied] = useState(false);
  const runIdRef = useRef(0);

  const completedScales = DATASET_SIZES.filter((n) => resultsByN[n]).map(
    (n) => resultsByN[n]
  );

  const runSingleScale = async (n: number) => {
    const myRunId = ++runIdRef.current;
    setSelectedN(n);
    setIsRunning(true);
    setCopied(false);
    setRunningStatus(`Benchmarking N = ${n.toLocaleString()}...`);
    setProgressPct(35);

    await yieldToUI();
    if (runIdRef.current !== myRunId) return;

    const res = executeScaleBenchmark(n);
    setResultsByN((prev) => ({ ...prev, [n]: res }));
    setProgressPct(100);
    setIsRunning(false);
    setRunningStatus(null);
  };

  const runAllScales = async () => {
    const myRunId = ++runIdRef.current;
    setIsRunning(true);
    setCopied(false);
    setProgressPct(0);

    for (let i = 0; i < DATASET_SIZES.length; i++) {
      if (runIdRef.current !== myRunId) return;
      const n = DATASET_SIZES[i];
      setSelectedN(n);
      setRunningStatus(
        `Running N = ${n.toLocaleString()} (${i + 1}/${DATASET_SIZES.length})...`
      );
      setProgressPct(Math.round((i / DATASET_SIZES.length) * 100));

      // Yield before each heavy benchmark so browser repaints progress cleanly
      await yieldToUI();
      if (runIdRef.current !== myRunId) return;

      const res = executeScaleBenchmark(n);
      setResultsByN((prev) => ({ ...prev, [n]: res }));
      setProgressPct(Math.round(((i + 1) / DATASET_SIZES.length) * 100));
    }

    setIsRunning(false);
    setRunningStatus(null);
  };

  const copyMarkdownTable = async () => {
    if (completedScales.length === 0) return;

    const header = [
      `### SignalEngine 4DS3 Benchmark Results (Q = ${QUERY_COUNT.toLocaleString()} Random Range Queries)`,
      ``,
      `| Dataset Size (N) | Naive Scan Total Time (ms) | Segment Tree Total Time (ms) | Speedup Factor | Typed-Array Memory Footprint | Avg Nodes vs Scanned | Build Time (ms) | Parity |`,
      `| ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |`,
    ];

    const rows = completedScales.map(
      (r) =>
        `| ${r.n.toLocaleString()} | ${r.naiveQueryMs.toFixed(2)} ms | ${r.segTreeQueryMs.toFixed(2)} ms | **${r.speedup.toFixed(1)}x** | ${formatMemoryFootprint(r.segTreeMemoryBytes)} | ${r.avgNodesVisited.toFixed(1)} vs ${Math.round(r.avgElementsScanned).toLocaleString()} | ${r.buildMs.toFixed(2)} ms | ${r.verified ? "PASS" : "FAIL"} |`
    );

    const md = [...header, ...rows].join("\n");

    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback copy via temporary textarea
      const ta = document.createElement("textarea");
      ta.value = md;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  // Chart scaling helpers (SVG dual-bar comparison across all 4 scales)
  const chartW = 540;
  const chartH = 232;
  const padL = 48;
  const padR = 16;
  const padT = 26;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const allValues = completedScales.flatMap((r) => [
    r.segTreeQueryMs,
    r.naiveQueryMs,
  ]);
  const maxVal = Math.max(10, ...allValues);

  // Log10 floor at 0.1 ms so sub-millisecond SegmentTree bars stay crisp and visible
  const minLog = -1; // 10^-1 = 0.1 ms
  const maxLog = Math.max(1, Math.ceil(Math.log10(maxVal * 1.35)));

  const barHeightForMs = (ms: number): number => {
    const safeMs = Math.max(0.1, ms);
    if (useLogScale) {
      const ratio = (Math.log10(safeMs) - minLog) / (maxLog - minLog);
      return Math.max(4, Math.min(plotH, ratio * plotH));
    }
    return Math.max(3, (safeMs / (maxVal * 1.12)) * plotH);
  };

  const yTicks = useLogScale
    ? Array.from({ length: maxLog - minLog + 1 }, (_, i) => {
        const exp = minLog + i;
        const val = Math.pow(10, exp);
        const y = padT + plotH - ((exp - minLog) / (maxLog - minLog)) * plotH;
        return {
          y,
          label: val >= 1000 ? `${val / 1000}s` : val >= 1 ? `${val}ms` : `${val}`,
        };
      })
    : [0, 0.25, 0.5, 0.75, 1].map((frac) => ({
        y: padT + plotH - frac * plotH,
        label: formatMs(frac * maxVal * 1.12),
      }));

  return (
    <section className="min-w-0 rounded-xl border border-slate-800/90 bg-[#0d1118] p-4 shadow-xl sm:p-5">
      {/* Header & Actions */}
      <div className="mb-4 flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Gauge className="h-4 w-4 shrink-0 text-emerald-400" />
            <h2 className="text-sm font-semibold tracking-tight text-slate-100 sm:text-base">
              2. Live Benchmark Runner (Q = 10,000 Queries)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Compares{" "}
            <code className="font-mono text-emerald-300">SegmentTree O(log N)</code>{" "}
            vs{" "}
            <code className="font-mono text-rose-300">Naive Scan O(N)</code> using{" "}
            <code className="font-mono text-slate-300">performance.now()</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap rounded-lg border border-slate-800 bg-[#0a0e14] p-0.5">
            {DATASET_SIZES.map((size) => {
              const hasResult = Boolean(resultsByN[size]);
              return (
                <button
                  key={size}
                  type="button"
                  disabled={isRunning}
                  onClick={() => setSelectedN(size)}
                  className={`relative rounded-md px-2.5 py-1 font-mono text-xs tabular-nums transition ${
                    selectedN === size
                      ? "bg-emerald-500/20 font-semibold text-emerald-300"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {formatShortScale(size)}
                  {hasResult && (
                    <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 align-middle" />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={isRunning}
            onClick={() => runSingleScale(selectedN)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Run {formatShortScale(selectedN)}
          </button>

          <button
            type="button"
            disabled={isRunning}
            onClick={runAllScales}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <Layers className="h-3.5 w-3.5" />
            {isRunning ? "Running..." : "Run All Scales (1K → 500K)"}
          </button>

          {completedScales.length > 0 && (
            <button
              type="button"
              onClick={copyMarkdownTable}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? "Copied!" : "Copy Benchmark Results"}
            </button>
          )}
        </div>
      </div>

      {/* Non-blocking progress bar during sequential suite run */}
      {isRunning && (
        <div className="mb-4 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] px-3.5 py-2.5">
          <div className="mb-1.5 flex items-center justify-between font-mono text-xs text-emerald-300 tabular-nums">
            <span>{runningStatus ?? "Running benchmark..."}</span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${Math.max(8, progressPct)}%` }}
            />
          </div>
        </div>
      )}

      {completedScales.length === 0 ? (
        <div className="flex min-h-[176px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 bg-[#0a0e14] p-6 text-center">
          <p className="max-w-lg text-sm text-slate-400">
            Click{" "}
            <span className="font-semibold text-emerald-400">
              Run All Scales (1K → 500K)
            </span>{" "}
            to sequentially benchmark all four dataset sizes without blocking the
            UI, or run an individual scale above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Multi-Scale Comparison Table */}
          <div className="min-w-0 overflow-x-auto rounded-lg border border-slate-800 bg-[#0a0e14] lg:col-span-7">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-900/60 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-3.5 py-2.5">Scale (N)</th>
                  <th className="px-2.5 py-2.5 text-right text-rose-400">
                    Naive Scan Total (ms)
                  </th>
                  <th className="px-2.5 py-2.5 text-right text-emerald-400">
                    Segment Tree Total (ms)
                  </th>
                  <th className="px-2.5 py-2.5 text-right text-amber-300">
                    Speedup Factor
                  </th>
                  <th className="px-2.5 py-2.5 text-right">
                    Typed-Array Memory
                  </th>
                  <th className="px-2.5 py-2.5 text-right">Avg Work</th>
                  <th className="px-3.5 py-2.5 text-right">Build</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                {DATASET_SIZES.map((size) => {
                  const row = resultsByN[size];
                  const isActive = selectedN === size;
                  if (!row) {
                    return (
                      <tr key={size} className="text-slate-600">
                        <td className="px-3.5 py-2.5 font-semibold">
                          {size.toLocaleString()}
                        </td>
                        <td colSpan={6} className="px-2.5 py-2.5 text-right text-[11px]">
                          Not run yet
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr
                      key={size}
                      onClick={() => setSelectedN(size)}
                      className={`cursor-pointer transition ${
                        isActive
                          ? "bg-emerald-500/[0.07]"
                          : "hover:bg-slate-800/30"
                      }`}
                    >
                      <td className="px-3.5 py-2.5 font-semibold text-slate-100">
                        <div className="flex items-center gap-1.5">
                          <span>{row.n.toLocaleString()}</span>
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              row.verified ? "bg-emerald-400" : "bg-rose-400"
                            }`}
                            title={
                              row.verified
                                ? "Checksum parity verified"
                                : "Checksum mismatch"
                            }
                          />
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-rose-300">
                        {row.naiveQueryMs.toFixed(2)} ms
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-semibold text-emerald-300">
                        {row.segTreeQueryMs.toFixed(2)} ms
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-semibold text-amber-300">
                        {row.speedup.toFixed(1)}x
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-slate-300">
                        {formatMemoryFootprint(row.segTreeMemoryBytes)}
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-[11px] text-slate-300">
                        <span className="text-sky-300">
                          {row.avgNodesVisited.toFixed(0)}
                        </span>{" "}
                        <span className="text-slate-600">/</span>{" "}
                        <span>
                          {Math.round(row.avgElementsScanned).toLocaleString()}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right text-slate-400">
                        {row.buildMs.toFixed(1)} ms
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 px-3.5 py-2 font-mono text-[10.5px] text-slate-500">
              <span>
                Space: 3 × 4N × 8 bytes (96N bytes: 96 KB / 960 KB / 9.6 MB / 48.0 MB) · Q ={" "}
                {QUERY_COUNT.toLocaleString()} random [L, R] queries
              </span>
              <span className="text-emerald-400/90">
                All {completedScales.filter((r) => r.verified).length}/
                {completedScales.length} checksums verified
              </span>
            </div>
          </div>

          {/* Dual-Bar Log/Linear SVG Comparison Chart */}
          <div className="flex min-w-0 flex-col justify-between rounded-lg border border-slate-800 bg-[#0a0e14] p-3.5 lg:col-span-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 font-mono text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-emerald-300">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                  SegTree O(log N)
                </span>
                <span className="inline-flex items-center gap-1.5 text-rose-300">
                  <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
                  Naive O(N)
                </span>
              </div>

              <div className="flex rounded-md border border-slate-800 bg-slate-900/70 p-0.5 font-mono text-[10px]">
                <button
                  type="button"
                  onClick={() => setUseLogScale(true)}
                  className={`rounded px-2 py-0.5 transition ${
                    useLogScale
                      ? "bg-sky-500/20 font-semibold text-sky-300"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Log₁₀
                </button>
                <button
                  type="button"
                  onClick={() => setUseLogScale(false)}
                  className={`rounded px-2 py-0.5 transition ${
                    !useLogScale
                      ? "bg-sky-500/20 font-semibold text-sky-300"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Linear
                </button>
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="h-auto w-full min-w-[300px]"
                role="img"
                aria-label="Execution time comparison chart between Segment Tree and Naive Scan across dataset scales"
              >
                {/* Horizontal gridlines & Y ticks */}
                {yTicks.map((tick, idx) => (
                  <g key={`yt-${idx}`}>
                    <line
                      x1={padL}
                      y1={tick.y}
                      x2={chartW - padR}
                      y2={tick.y}
                      stroke="rgba(148,163,184,0.10)"
                      strokeWidth={1}
                    />
                    <text
                      x={padL - 6}
                      y={tick.y + 3}
                      textAnchor="end"
                      fill="#64748b"
                      fontSize="9.5"
                      fontFamily="var(--font-jetbrains-mono), monospace"
                    >
                      {tick.label}
                    </text>
                  </g>
                ))}

                {/* Baseline axis */}
                <line
                  x1={padL}
                  y1={padT + plotH}
                  x2={chartW - padR}
                  y2={padT + plotH}
                  stroke="#334155"
                  strokeWidth={1}
                />

                {/* Grouped dual bars for all 4 scales */}
                {DATASET_SIZES.map((size, i) => {
                  const groupW = plotW / DATASET_SIZES.length;
                  const groupCx = padL + groupW * (i + 0.5);
                  const barW = 28;
                  const gap = 8;
                  const row = resultsByN[size];

                  return (
                    <g key={`grp-${size}`}>
                      {row ? (
                        <>
                          {/* SegTree Bar */}
                          {(() => {
                            const hSeg = barHeightForMs(row.segTreeQueryMs);
                            const ySeg = padT + plotH - hSeg;
                            const xSeg = groupCx - barW - gap / 2;
                            return (
                              <g>
                                <rect
                                  x={xSeg}
                                  y={ySeg}
                                  width={barW}
                                  height={hSeg}
                                  rx={3}
                                  fill="#10b981"
                                  opacity={0.92}
                                />
                                <text
                                  x={xSeg + barW / 2}
                                  y={ySeg - 4}
                                  textAnchor="middle"
                                  fill="#6ee7b7"
                                  fontSize="8.5"
                                  fontFamily="var(--font-jetbrains-mono), monospace"
                                >
                                  {formatMs(row.segTreeQueryMs)}
                                </text>
                              </g>
                            );
                          })()}

                          {/* Naive Bar */}
                          {(() => {
                            const hNaive = barHeightForMs(row.naiveQueryMs);
                            const yNaive = padT + plotH - hNaive;
                            const xNaive = groupCx + gap / 2;
                            return (
                              <g>
                                <rect
                                  x={xNaive}
                                  y={yNaive}
                                  width={barW}
                                  height={hNaive}
                                  rx={3}
                                  fill="#f43f5e"
                                  opacity={0.88}
                                />
                                <text
                                  x={xNaive + barW / 2}
                                  y={yNaive - 4}
                                  textAnchor="middle"
                                  fill="#fda4af"
                                  fontSize="8.5"
                                  fontFamily="var(--font-jetbrains-mono), monospace"
                                >
                                  {formatMs(row.naiveQueryMs)}
                                </text>
                              </g>
                            );
                          })()}

                          {/* Speedup pill at top */}
                          <text
                            x={groupCx}
                            y={13}
                            textAnchor="middle"
                            fill="#fbbf24"
                            fontSize="9.5"
                            fontWeight="600"
                            fontFamily="var(--font-jetbrains-mono), monospace"
                          >
                            {row.speedup.toFixed(1)}x
                          </text>
                        </>
                      ) : (
                        <rect
                          x={groupCx - 24}
                          y={padT + plotH - 18}
                          width={48}
                          height={18}
                          rx={3}
                          fill="rgba(30,41,59,0.4)"
                          stroke="#334155"
                          strokeDasharray="3 2"
                        />
                      )}

                      {/* Scale X label */}
                      <text
                        x={groupCx}
                        y={padT + plotH + 17}
                        textAnchor="middle"
                        fill={row ? "#cbd5e1" : "#475569"}
                        fontSize="10.5"
                        fontWeight="600"
                        fontFamily="var(--font-jetbrains-mono), monospace"
                      >
                        N={formatShortScale(size)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
