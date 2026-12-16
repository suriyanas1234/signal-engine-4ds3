"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  Zap,
} from "lucide-react";
import {
  SegmentTree,
  formatMemoryFootprint,
  naiveRangeQuery,
  type SegmentUpdateTrace,
} from "@/lib/engine/segmentTree";
import { generateGBMSeries } from "@/lib/engine/marketGenerator";
import { SegmentTreeVisualizer } from "./SegmentTreeVisualizer";

const SERIES_LENGTH = 5000;

interface DatasetState {
  prices: Float64Array;
  tree: SegmentTree;
}

function buildDataset(seed: number): DatasetState {
  const prices = generateGBMSeries(SERIES_LENGTH, {
    seed,
    initialPrice: 185.0,
    volatility: 0.32,
  });
  return {
    prices,
    tree: new SegmentTree(prices),
  };
}

export function RangeInspector() {
  const [seed, setSeed] = useState(42);
  const [dataset, setDataset] = useState<DatasetState>(() => buildDataset(42));
  const [mutationVersion, setMutationVersion] = useState(0);
  const [rangeL, setRangeL] = useState(1100);
  const [rangeR, setRangeR] = useState(3400);
  const [isDragging, setIsDragging] = useState(false);
  const [updateTrace, setUpdateTrace] = useState<SegmentUpdateTrace | null>(
    null
  );
  const [spikeIndices, setSpikeIndices] = useState<number[]>([]);

  const spikeCountRef = useRef(0);
  const dragAnchorRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const { prices, tree } = dataset;
  const safeL = Math.max(0, Math.min(rangeL, rangeR, prices.length - 1));
  const safeR = Math.min(prices.length - 1, Math.max(rangeL, rangeR, 0));

  const comparison = useMemo(() => {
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

  const loadSeed = (nextSeed: number) => {
    setSeed(nextSeed);
    setDataset(buildDataset(nextSeed));
    setUpdateTrace(null);
    setSpikeIndices([]);
    spikeCountRef.current = 0;
    setRangeL(1100);
    setRangeR(3400);
    setMutationVersion((v) => v + 1);
  };

  const handleInjectSpike = () => {
    const span = safeR - safeL;
    const offsets = [0.5, 0.35, 0.65, 0.25, 0.75];
    const frac = offsets[spikeCountRef.current % offsets.length];
    const targetIdx = Math.min(
      safeR,
      Math.max(safeL, Math.round(safeL + span * frac))
    );
    const spikePrice = Number((comparison.fast.max * 1.18).toFixed(2));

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

      // Min/Max pixel-column envelope downsampling so spikes remain visible
      const bucketCount = Math.min(prices.length, Math.max(1, Math.floor(plotW)));
      ctx.beginPath();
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
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Max, SMA, Min reference lines within [L, R]
      const { min, max, sma } = comparison.fast;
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

      // Point-update spike markers
      for (const sIdx of spikeIndices) {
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

      // X-axis tick labels
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const tickSteps = w < 460 ? 3 : 5;
      for (let i = 0; i <= tickSteps; i++) {
        const idx = Math.round((i / tickSteps) * (prices.length - 1));
        ctx.fillText(idx.toLocaleString(), xForIdx(idx), padT + plotH + 7);
      }
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [prices, safeL, safeR, comparison, spikeIndices]);

  const indexFromPointer = (clientX: number): number => {
    const canvas = canvasRef.current;
    if (!canvas) return 0;
    const rect = canvas.getBoundingClientRect();
    const padL = rect.width < 460 ? 48 : 58;
    const padR = 14;
    const plotW = Math.max(1, rect.width - padL - padR);
    const rel = Math.max(0, Math.min(1, (clientX - rect.left - padL) / plotW));
    return Math.round(rel * (prices.length - 1));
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
    comparison.naive.elementsScanned / Math.max(1, comparison.fast.nodesVisited)
  ).toFixed(1);

  return (
    <section className="min-w-0 rounded-xl border border-slate-800/90 bg-[#0d1118] p-4 shadow-xl sm:p-5">
      <div className="mb-4 flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="h-4 w-4 shrink-0 text-sky-400" />
            <h2 className="text-sm font-semibold tracking-tight text-slate-100 sm:text-base">
              1. Segment Tree Range Inspector
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Drag directly on the chart or adjust sliders to query{" "}
            <code className="font-mono text-sky-300">[L, R]</code> across{" "}
            <span className="font-mono text-slate-200 tabular-nums">
              {prices.length.toLocaleString()}
            </span>{" "}
            GBM ticks (Seed #{seed} ·{" "}
            <span className="font-mono text-slate-300">
              {formatMemoryFootprint(tree.memoryBytes)}
            </span>{" "}
            typed-array memory).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold ${
              comparison.verified
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/35 bg-rose-500/10 text-rose-300"
            }`}
          >
            {comparison.verified ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            {comparison.verified ? "MATCH VERIFIED" : "MISMATCH"}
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

          {spikeIndices.length > 0 && (
            <button
              type="button"
              onClick={() => loadSeed(seed)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}

          <button
            type="button"
            onClick={() => loadSeed(seed + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            New Seed ({seed})
          </button>
        </div>
      </div>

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
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={prices.length - 1}
            value={safeL}
            onChange={(e) => setRangeL(Math.min(Number(e.target.value), safeR))}
            className="w-full accent-emerald-400"
          />
        </div>
        <div>
          <div className="mb-1 flex justify-between font-mono text-xs text-slate-400">
            <span>Right Bound (R)</span>
            <span className="text-slate-200 tabular-nums">
              {safeR.toLocaleString()}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={prices.length - 1}
            value={safeR}
            onChange={(e) => setRangeR(Math.max(Number(e.target.value), safeL))}
            className="w-full accent-emerald-400"
          />
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5 sm:gap-3">
        <div className="rounded-lg border border-slate-800/80 bg-[#0a0e14] p-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
            Min
          </div>
          <div className="mt-1 font-mono text-base font-semibold text-rose-400 tabular-nums sm:text-lg">
            ${comparison.fast.min.toFixed(2)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0a0e14] p-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
            Max
          </div>
          <div className="mt-1 font-mono text-base font-semibold text-emerald-400 tabular-nums sm:text-lg">
            ${comparison.fast.max.toFixed(2)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0a0e14] p-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
            SMA
          </div>
          <div className="mt-1 font-mono text-base font-semibold text-amber-300 tabular-nums sm:text-lg">
            ${comparison.fast.sma.toFixed(2)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0a0e14] p-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
            SegTree Nodes Visited
          </div>
          <div className="mt-1 font-mono text-base font-semibold text-sky-400 tabular-nums sm:text-lg">
            {comparison.fast.nodesVisited}{" "}
            <span className="text-[11px] font-normal text-slate-500">nodes</span>
          </div>
        </div>

        <div className="col-span-2 rounded-lg border border-slate-800/80 bg-[#0a0e14] p-3 sm:col-span-1">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
            Naive Scanned
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 font-mono text-base font-semibold text-slate-200 tabular-nums sm:text-lg">
            <span>{comparison.naive.elementsScanned.toLocaleString()}</span>
            <span className="text-xs text-emerald-400">
              ({reductionRatio}x less)
            </span>
          </div>
        </div>
      </div>

      {/* Collapsible Segment Tree State Visualizer */}
      <SegmentTreeVisualizer
        trace={comparison.trace}
        updateTrace={updateTrace}
        rangeL={safeL}
        rangeR={safeR}
        seriesLength={prices.length}
      />
    </section>
  );
}
