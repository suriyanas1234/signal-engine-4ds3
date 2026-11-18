"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, AlertTriangle, RefreshCw, Activity } from "lucide-react";
import {
  SegmentTree,
  naiveRangeQuery,
  generateGBMSeries,
} from "@/lib/engine";

const SERIES_LENGTH = 5000;

export function RangeInspectorPanel() {
  const [seed, setSeed] = useState(42);
  const [rangeL, setRangeL] = useState(1100);
  const [rangeR, setRangeR] = useState(3400);
  const [isDragging, setIsDragging] = useState(false);
  const dragAnchorRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const { prices, tree } = useMemo(() => {
    const p = generateGBMSeries(SERIES_LENGTH, {
      seed,
      initialPrice: 185.0,
      volatility: 0.32,
    });
    const st = new SegmentTree(p);
    return { prices: p, tree: st };
  }, [seed]);

  const safeL = Math.max(0, Math.min(rangeL, rangeR));
  const safeR = Math.min(SERIES_LENGTH - 1, Math.max(rangeL, rangeR));

  const queryComparison = useMemo(() => {
    const fast = tree.query(safeL, safeR);
    const naive = naiveRangeQuery(prices, safeL, safeR);
    const eps = 1e-6;
    const verified =
      Math.abs(fast.min - naive.min) < eps &&
      Math.abs(fast.max - naive.max) < eps &&
      Math.abs(fast.sma - naive.sma) < eps;

    return { fast, naive, verified };
  }, [tree, prices, safeL, safeR]);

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
      const padL = 54;
      const padR = 16;
      const padT = 18;
      const padB = 26;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;

      // Clear background
      ctx.fillStyle = "#0d1117";
      ctx.fillRect(0, 0, w, h);

      // Compute global min/max for Y scale
      let gMin = Infinity;
      let gMax = -Infinity;
      for (let i = 0; i < prices.length; i++) {
        if (prices[i] < gMin) gMin = prices[i];
        if (prices[i] > gMax) gMax = prices[i];
      }
      const yPad = (gMax - gMin) * 0.08 || 1;
      const yMin = gMin - yPad;
      const yMax = gMax + yPad;

      const xForIdx = (idx: number) =>
        padL + (idx / (prices.length - 1)) * plotW;
      const yForVal = (val: number) =>
        padT + (1 - (val - yMin) / (yMax - yMin)) * plotH;

      // Subtle grid lines
      ctx.strokeStyle = "rgba(148, 163, 184, 0.1)";
      ctx.lineWidth = 1;
      ctx.font = "11px var(--font-jetbrains-mono), monospace";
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
        ctx.fillText(`$${val.toFixed(1)}`, padL - 8, y);
      }

      // Highlight selected [L, R] band
      const xL = xForIdx(safeL);
      const xR = xForIdx(safeR);
      ctx.fillStyle = "rgba(16, 185, 129, 0.10)";
      ctx.fillRect(xL, padT, Math.max(2, xR - xL), plotH);

      ctx.strokeStyle = "rgba(16, 185, 129, 0.5)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(xL, padT);
      ctx.lineTo(xL, padT + plotH);
      ctx.moveTo(xR, padT);
      ctx.lineTo(xR, padT + plotH);
      ctx.stroke();

      // Downsample price line to pixel columns for crisp 60fps rendering
      const step = Math.max(1, Math.floor(prices.length / plotW));
      ctx.beginPath();
      for (let i = 0; i < prices.length; i += step) {
        const x = xForIdx(i);
        const y = yForVal(prices[i]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineTo(xForIdx(prices.length - 1), yForVal(prices[prices.length - 1]));
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Draw Max, SMA, Min reference lines within [L, R]
      const { min, max, sma } = queryComparison.fast;
      const drawRefLine = (val: number, color: string, label: string) => {
        const y = yForVal(val);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(xL, y);
        ctx.lineTo(xR, y);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.fillText(`${label} $${val.toFixed(2)}`, Math.min(xL + 6, w - 120), y - 3);
        ctx.restore();
      };

      drawRefLine(max, "#34d399", "MAX");
      drawRefLine(sma, "#fbbf24", "SMA");
      drawRefLine(min, "#f87171", "MIN");

      // X-axis tick labels
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      for (let i = 0; i <= 5; i++) {
        const idx = Math.round((i / 5) * (prices.length - 1));
        ctx.fillText(idx.toLocaleString(), xForIdx(idx), padT + plotH + 6);
      }
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [prices, safeL, safeR, queryComparison]);

  const indexFromPointer = (clientX: number): number => {
    const canvas = canvasRef.current;
    if (!canvas) return 0;
    const rect = canvas.getBoundingClientRect();
    const padL = 54;
    const padR = 16;
    const plotW = rect.width - padL - padR;
    const rel = Math.max(0, Math.min(1, (clientX - rect.left - padL) / plotW));
    return Math.round(rel * (SERIES_LENGTH - 1));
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
    <section className="rounded-xl border border-slate-800/80 bg-[#0f131a] p-5 shadow-lg">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-400" />
            <h2 className="text-base font-semibold text-slate-100">
              1. Interactive Price Chart &amp; Segment Tree Range Inspector
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Drag directly on the chart or adjust sliders to query{" "}
            <code className="font-mono text-sky-300">[L, R]</code> across{" "}
            {SERIES_LENGTH.toLocaleString()} GBM ticks.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-medium ${
              queryComparison.verified
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-300"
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
            onClick={() => setSeed((s) => s + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            New Seed ({seed})
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0d1117]">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="h-72 w-full cursor-crosshair touch-none select-none"
        />
      </div>

      {/* Range Sliders */}
      <div className="mt-4 grid grid-cols-1 gap-4 rounded-lg border border-slate-800/70 bg-slate-900/40 p-3.5 sm:grid-cols-2">
        <div>
          <div className="mb-1 flex justify-between font-mono text-xs text-slate-400">
            <span>Left Bound (L)</span>
            <span className="text-slate-200 tabular-nums">{safeL}</span>
          </div>
          <input
            type="range"
            min={0}
            max={SERIES_LENGTH - 1}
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
            <span className="text-slate-200 tabular-nums">{safeR}</span>
          </div>
          <input
            type="range"
            min={0}
            max={SERIES_LENGTH - 1}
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
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-lg border border-slate-800/80 bg-slate-900/50 p-3">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">
            Range Min
          </div>
          <div className="mt-1 font-mono text-lg font-semibold text-rose-400 tabular-nums">
            ${queryComparison.fast.min.toFixed(2)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-slate-900/50 p-3">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">
            Range Max
          </div>
          <div className="mt-1 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
            ${queryComparison.fast.max.toFixed(2)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-slate-900/50 p-3">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">
            Range SMA
          </div>
          <div className="mt-1 font-mono text-lg font-semibold text-amber-300 tabular-nums">
            ${queryComparison.fast.sma.toFixed(2)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-slate-900/50 p-3">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">
            SegTree Nodes Visited
          </div>
          <div className="mt-1 font-mono text-lg font-semibold text-sky-400 tabular-nums">
            {queryComparison.fast.nodesVisited}
          </div>
        </div>

        <div className="col-span-2 rounded-lg border border-slate-800/80 bg-slate-900/50 p-3 sm:col-span-1">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">
            Naive Scanned
          </div>
          <div className="mt-1 flex items-baseline gap-2 font-mono text-lg font-semibold text-slate-200 tabular-nums">
            <span>{queryComparison.naive.elementsScanned.toLocaleString()}</span>
            <span className="text-xs text-emerald-400">({reductionRatio}x less)</span>
          </div>
        </div>
      </div>
    </section>
  );
}
