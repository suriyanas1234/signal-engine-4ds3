"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Activity,
  Upload,
  Zap,
  RotateCcw,
} from "lucide-react";
import {
  SegmentTree,
  naiveRangeQuery,
  formatMemoryFootprint,
  generateGBMSeries,
  parsePriceCSV,
  type SegmentUpdateTrace,
} from "@/lib/engine";
import { SegmentTreeVisualizer } from "./SegmentTreeVisualizer";

const DEFAULT_GBM_LENGTH = 5000;

interface DatasetMeta {
  kind: "gbm" | "csv";
  label: string;
  columnName?: string;
  labels?: string[];
  skippedRows?: number;
}

interface ActiveDataset {
  prices: Float64Array;
  tree: SegmentTree;
  meta: DatasetMeta;
}

function buildGBMDataset(seed: number): ActiveDataset {
  const prices = generateGBMSeries(DEFAULT_GBM_LENGTH, {
    seed,
    initialPrice: 185.0,
    volatility: 0.32,
  });
  return {
    prices,
    tree: new SegmentTree(prices),
    meta: {
      kind: "gbm",
      label: `GBM Seed #${seed}`,
    },
  };
}

export function RangeInspectorPanel() {
  const [seed, setSeed] = useState(42);
  const [dataset, setDataset] = useState<ActiveDataset>(() =>
    buildGBMDataset(42)
  );
  const [mutationVersion, setMutationVersion] = useState(0);
  const [rangeL, setRangeL] = useState(1100);
  const [rangeR, setRangeR] = useState(3400);
  const [isDragging, setIsDragging] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [updateTrace, setUpdateTrace] = useState<SegmentUpdateTrace | null>(
    null
  );
  const [spikeIndices, setSpikeIndices] = useState<number[]>([]);
  const spikeCountRef = useRef(0);

  const dragAnchorRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { prices, tree, meta } = dataset;
  const seriesLength = prices.length;

  const safeL = Math.max(0, Math.min(rangeL, rangeR, seriesLength - 1));
  const safeR = Math.min(
    seriesLength - 1,
    Math.max(rangeL, rangeR, 0)
  );

  const queryComparison = useMemo(() => {
    // mutationVersion ensures re-query after O(log N) in-place SegmentTree.update
    void mutationVersion;
    const trace = tree.inspectQuery(safeL, safeR, 3);
    const fast = trace.result;
    const naive = naiveRangeQuery(prices, safeL, safeR);
    const eps = 1e-6;
    const verified =
      Math.abs(fast.min - naive.min) < eps &&
      Math.abs(fast.max - naive.max) < eps &&
      Math.abs(fast.sma - naive.sma) < eps;

    return { fast, naive, trace, verified };
  }, [tree, prices, safeL, safeR, mutationVersion]);

  const loadGBMSeed = (nextSeed: number) => {
    const next = buildGBMDataset(nextSeed);
    setSeed(nextSeed);
    setDataset(next);
    setCsvError(null);
    setUpdateTrace(null);
    setSpikeIndices([]);
    spikeCountRef.current = 0;
    setRangeL(Math.floor(next.prices.length * 0.22));
    setRangeR(Math.floor(next.prices.length * 0.68));
    setMutationVersion((v) => v + 1);
  };

  const handleCSVUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parsePriceCSV(text);
      const nextTree = new SegmentTree(parsed.prices);
      setDataset({
        prices: parsed.prices,
        tree: nextTree,
        meta: {
          kind: "csv",
          label: file.name,
          columnName: parsed.columnName,
          labels: parsed.labels,
          skippedRows: parsed.skippedRows,
        },
      });
      setCsvError(null);
      setUpdateTrace(null);
      setSpikeIndices([]);
      spikeCountRef.current = 0;
      const n = parsed.prices.length;
      setRangeL(Math.floor(n * 0.15));
      setRangeR(Math.max(1, Math.floor(n * 0.75)));
      setMutationVersion((v) => v + 1);
    } catch (err) {
      setCsvError(
        err instanceof Error ? err.message : "Failed to parse CSV file."
      );
    }
  };

  const handleInjectSpike = () => {
    const span = safeR - safeL;
    // Choose midpoint first, then deterministic offset inside [safeL, safeR] on repeat clicks
    const offsets = [0.5, 0.35, 0.65, 0.25, 0.75];
    const frac = offsets[spikeCountRef.current % offsets.length];
    const targetIdx = Math.min(
      safeR,
      Math.max(safeL, Math.round(safeL + span * frac))
    );

    const currentRangeMax = queryComparison.fast.max;
    const spikePrice = Number((currentRangeMax * 1.18).toFixed(2));

    // Genuine O(log N) point update on SegmentTree + sync underlying array for naive parity
    const trace = tree.updateWithTrace(targetIdx, spikePrice);
    prices[targetIdx] = spikePrice;

    spikeCountRef.current += 1;
    setUpdateTrace(trace);
    setSpikeIndices((prev) =>
      prev.includes(targetIdx) ? prev : [...prev, targetIdx]
    );
    setMutationVersion((v) => v + 1);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.scale(dpr, dpr);

      const w = rect.width;
      const h = rect.height;
      const padL = w < 460 ? 48 : 58;
      const padR = 14;
      const padT = 18;
      const padB = 26;
      const plotW = Math.max(1, w - padL - padR);
      const plotH = Math.max(1, h - padT - padB);

      ctx.fillStyle = "#0a0e14";
      ctx.fillRect(0, 0, w, h);

      let gMin = Infinity;
      let gMax = -Infinity;
      for (let i = 0; i < prices.length; i++) {
        if (prices[i] < gMin) gMin = prices[i];
        if (prices[i] > gMax) gMax = prices[i];
      }
      const yPad = (gMax - gMin) * 0.09 || 1;
      const yMin = gMin - yPad;
      const yMax = gMax + yPad;

      const denomX = Math.max(1, prices.length - 1);
      const xForIdx = (idx: number) => padL + (idx / denomX) * plotW;
      const yForVal = (val: number) =>
        padT + (1 - (val - yMin) / (yMax - yMin)) * plotH;

      // Grid lines
      ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
      ctx.lineWidth = 1;
      ctx.font = "10.5px var(--font-jetbrains-mono), monospace";
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";

      for (let i = 0; i <= 4; i++) {
        const frac = i / 4;
        const y = padT + frac * plotH;
        const val = yMax - frac * (yMax - yMin);
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
        ctx.fillText(`$${val.toFixed(1)}`, padL - 6, y);
      }

      // Highlight selected [L, R] band
      const xL = xForIdx(safeL);
      const xR = xForIdx(safeR);
      ctx.fillStyle = "rgba(16, 185, 129, 0.09)";
      ctx.fillRect(xL, padT, Math.max(2, xR - xL), plotH);

      ctx.strokeStyle = "rgba(16, 185, 129, 0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(xL, padT);
      ctx.lineTo(xL, padT + plotH);
      ctx.moveTo(xR, padT);
      ctx.lineTo(xR, padT + plotH);
      ctx.stroke();

      // Min/Max pixel-column envelope downsampling so spikes are NEVER missed
      const bucketCount = Math.min(prices.length, Math.max(1, Math.floor(plotW)));
      ctx.beginPath();
      if (prices.length <= bucketCount * 2) {
        for (let i = 0; i < prices.length; i++) {
          const x = xForIdx(i);
          const y = yForVal(prices[i]);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      } else {
        for (let b = 0; b < bucketCount; b++) {
          const i0 = Math.floor((b / bucketCount) * prices.length);
          const i1 = Math.min(
            prices.length - 1,
            Math.floor(((b + 1) / bucketCount) * prices.length)
          );
          let bMin = prices[i0];
          let bMax = prices[i0];
          let minIdx = i0;
          let maxIdx = i0;
          for (let j = i0; j <= i1; j++) {
            const v = prices[j];
            if (v < bMin) {
              bMin = v;
              minIdx = j;
            }
            if (v > bMax) {
              bMax = v;
              maxIdx = j;
            }
          }
          const firstIdx = Math.min(minIdx, maxIdx);
          const secondIdx = Math.max(minIdx, maxIdx);
          const x1 = xForIdx(firstIdx);
          const y1 = yForVal(prices[firstIdx]);
          if (b === 0) ctx.moveTo(x1, y1);
          else ctx.lineTo(x1, y1);
          if (secondIdx !== firstIdx) {
            ctx.lineTo(xForIdx(secondIdx), yForVal(prices[secondIdx]));
          }
        }
      }
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Draw Max, SMA, Min reference lines within [L, R]
      const { min, max, sma } = queryComparison.fast;
      const drawRefLine = (val: number, color: string, label: string) => {
        const y = yForVal(val);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(xL, y);
        ctx.lineTo(xR, y);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.fillText(
          `${label} $${val.toFixed(2)}`,
          Math.min(xL + 6, w - 118),
          Math.max(padT + 11, y - 3)
        );
        ctx.restore();
      };

      drawRefLine(max, "#34d399", "MAX");
      drawRefLine(sma, "#fbbf24", "SMA");
      drawRefLine(min, "#f87171", "MIN");

      // Draw point-update spike markers
      for (const sIdx of spikeIndices) {
        if (sIdx < 0 || sIdx >= prices.length) continue;
        const sx = xForIdx(sIdx);
        const sy = yForVal(prices[sIdx]);
        ctx.save();
        ctx.strokeStyle = "rgba(232, 121, 249, 0.55)";
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(sx, padT);
        ctx.lineTo(sx, padT + plotH);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = "#e879f9";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#0a0e14";
        ctx.stroke();
        ctx.restore();
      }

      // X-axis labels
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const tickSteps = w < 460 ? 3 : 5;
      for (let i = 0; i <= tickSteps; i++) {
        const idx = Math.round((i / tickSteps) * (prices.length - 1));
        const lbl =
          meta.kind === "csv" && meta.labels?.[idx]
            ? meta.labels[idx].slice(0, 10)
            : idx.toLocaleString();
        ctx.fillText(lbl, xForIdx(idx), padT + plotH + 7);
      }
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [prices, safeL, safeR, queryComparison, spikeIndices, meta]);

  const indexFromPointer = (clientX: number): number => {
    const canvas = canvasRef.current;
    if (!canvas) return 0;
    const rect = canvas.getBoundingClientRect();
    const padL = rect.width < 460 ? 48 : 58;
    const padR = 14;
    const plotW = Math.max(1, rect.width - padL - padR);
    const rel = Math.max(0, Math.min(1, (clientX - rect.left - padL) / plotW));
    return Math.round(rel * (seriesLength - 1));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const idx = indexFromPointer(e.clientX);
    dragAnchorRef.current = idx;
    setIsDragging(true);
    setRangeL(idx);
    setRangeR(idx);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDragging || dragAnchorRef.current === null) return;
    const idx = indexFromPointer(e.clientX);
    const anchor = dragAnchorRef.current;
    setRangeL(Math.min(anchor, idx));
    setRangeR(Math.max(anchor, idx));
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragAnchorRef.current = null;
  };

  const reductionRatio = (
    queryComparison.naive.elementsScanned /
    Math.max(1, queryComparison.fast.nodesVisited)
  ).toFixed(1);

  return (
    <section className="min-w-0 rounded-xl border border-slate-800/90 bg-[#0d1118] p-4 shadow-xl sm:p-5">
      {/* Header & Controls */}
      <div className="mb-4 flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="h-4 w-4 shrink-0 text-sky-400" />
            <h2 className="text-sm font-semibold tracking-tight text-slate-100 sm:text-base">
              1. Interactive Price Chart &amp; Segment Tree Range Inspector
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Drag directly on the chart or adjust sliders to query{" "}
            <code className="font-mono text-sky-300">[L, R]</code> across{" "}
            <span className="font-mono text-slate-200 tabular-nums">
              {seriesLength.toLocaleString()}
            </span>{" "}
            ticks ({meta.kind === "csv" ? `${meta.label} · ${meta.columnName}` : meta.label} ·{" "}
            <span className="font-mono text-slate-300">
              {formatMemoryFootprint(tree.memoryBytes)}
            </span>{" "}
            typed-array memory).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold ${
              queryComparison.verified
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/35 bg-rose-500/10 text-rose-300"
            }`}
          >
            {queryComparison.verified ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            {queryComparison.verified ? "MATCH VERIFIED" : "MISMATCH"}
          </span>

          <button
            type="button"
            onClick={handleInjectSpike}
            className="inline-flex items-center gap-1.5 rounded-lg border border-fuchsia-500/40 bg-fuchsia-500/15 px-3 py-1.5 text-xs font-medium text-fuchsia-200 transition hover:bg-fuchsia-500/25"
            title="Calls segmentTree.update(index, newPrice) in O(log N) time"
          >
            <Zap className="h-3.5 w-3.5 text-fuchsia-400" />
            Inject Price Spike
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-500/20"
            title="Upload historical stock CSV (auto-detects Close or Price column)"
          >
            <Upload className="h-3.5 w-3.5 text-sky-400" />
            Upload Custom CSV
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv,.txt"
            onChange={handleCSVUpload}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => loadGBMSeed(meta.kind === "csv" ? seed : seed + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {meta.kind === "csv" ? "Reset GBM" : `New Seed (${seed})`}
          </button>
        </div>
      </div>

      {/* Inline CSV / Point-Update status banner */}
      {csvError && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 font-mono text-xs text-rose-300">
          <span>CSV Error: {csvError}</span>
          <button
            type="button"
            onClick={() => setCsvError(null)}
            className="text-rose-200 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {(meta.kind === "csv" || spikeIndices.length > 0) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-1.5 font-mono text-[11px] text-slate-300 tabular-nums">
          <div className="flex flex-wrap items-center gap-3">
            {meta.kind === "csv" && (
              <span className="text-sky-300">
                CSV Loaded: <strong>{meta.label}</strong> (col:{" "}
                {meta.columnName} · {seriesLength.toLocaleString()} rows)
              </span>
            )}
            {spikeIndices.length > 0 && updateTrace && (
              <span className="text-fuchsia-300">
                Last Point Update: <code>update({updateTrace.index}, ${updateTrace.newPrice.toFixed(2)})</code>{" "}
                — <strong>{updateTrace.nodesUpdated}</strong> nodes updated in{" "}
                <code>O(log N)</code>
              </span>
            )}
          </div>
          {spikeIndices.length > 0 && (
            <button
              type="button"
              onClick={() => loadGBMSeed(seed)}
              className="inline-flex items-center gap-1 text-slate-400 transition hover:text-slate-200"
            >
              <RotateCcw className="h-3 w-3" />
              Clear Spikes
            </button>
          )}
        </div>
      )}

      {/* Price Chart Canvas */}
      <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0a0e14]">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="h-64 w-full cursor-crosshair touch-none select-none sm:h-72"
        />
      </div>

      {/* Range Sliders */}
      <div className="mt-4 grid grid-cols-1 gap-4 rounded-lg border border-slate-800/80 bg-[#0a0e14] p-3.5 sm:grid-cols-2">
        <div>
          <div className="mb-1 flex justify-between font-mono text-xs text-slate-400">
            <span>Left Bound (L)</span>
            <span className="text-slate-200 tabular-nums">
              {safeL.toLocaleString()}
              {meta.kind === "csv" && meta.labels?.[safeL]
                ? ` (${meta.labels[safeL]})`
                : ""}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(0, seriesLength - 1)}
            value={safeL}
            onChange={(e) => {
              const val = Number(e.target.value);
              setRangeL(Math.min(val, safeR));
            }}
            className="w-full accent-emerald-400"
          />
        </div>
        <div>
          <div className="mb-1 flex justify-between font-mono text-xs text-slate-400">
            <span>Right Bound (R)</span>
            <span className="text-slate-200 tabular-nums">
              {safeR.toLocaleString()}
              {meta.kind === "csv" && meta.labels?.[safeR]
                ? ` (${meta.labels[safeR]})`
                : ""}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(0, seriesLength - 1)}
            value={safeR}
            onChange={(e) => {
              const val = Number(e.target.value);
              setRangeR(Math.max(val, safeL));
            }}
            className="w-full accent-emerald-400"
          />
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5 sm:gap-3">
        <div className="rounded-lg border border-slate-800/80 bg-[#0a0e14] p-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
            Range Min
          </div>
          <div className="mt-1 font-mono text-base font-semibold text-rose-400 tabular-nums sm:text-lg">
            ${queryComparison.fast.min.toFixed(2)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0a0e14] p-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
            Range Max
          </div>
          <div className="mt-1 font-mono text-base font-semibold text-emerald-400 tabular-nums sm:text-lg">
            ${queryComparison.fast.max.toFixed(2)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0a0e14] p-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
            Range SMA
          </div>
          <div className="mt-1 font-mono text-base font-semibold text-amber-300 tabular-nums sm:text-lg">
            ${queryComparison.fast.sma.toFixed(2)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0a0e14] p-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
            SegTree Nodes Visited
          </div>
          <div className="mt-1 font-mono text-base font-semibold text-sky-400 tabular-nums sm:text-lg">
            {queryComparison.fast.nodesVisited}{" "}
            <span className="text-[11px] font-normal text-slate-500">nodes</span>
          </div>
        </div>

        <div className="col-span-2 rounded-lg border border-slate-800/80 bg-[#0a0e14] p-3 sm:col-span-1">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
            Naive Scanned
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 font-mono text-base font-semibold text-slate-200 tabular-nums sm:text-lg">
            <span>{queryComparison.naive.elementsScanned.toLocaleString()}</span>
            <span className="text-xs text-emerald-400">
              ({reductionRatio}x less)
            </span>
          </div>
        </div>
      </div>

      {/* Collapsible Segment Tree State Visualizer */}
      <SegmentTreeVisualizer
        trace={queryComparison.trace}
        updateTrace={updateTrace}
        rangeL={safeL}
        rangeR={safeR}
        seriesLength={seriesLength}
      />
    </section>
  );
}
