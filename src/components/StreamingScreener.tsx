"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, Radio, StepForward, Zap } from "lucide-react";
import { MonotonicDeque } from "@/lib/engine/monotonicDeque";
import { TopKHeap, type TopKEntry } from "@/lib/engine/topKHeap";
import { MarketSimulator } from "@/lib/engine/marketGenerator";

const WINDOW_SIZE = 30;
const HISTORY_LIMIT = 140;
const WATCHLIST_SIZE = 500;
const TOP_K = 10;

interface ChannelPoint {
  price: number;
  max: number;
  min: number;
}

export function StreamingScreener() {
  const [isStreaming, setIsStreaming] = useState(false);
  const [topK, setTopK] = useState<TopKEntry[]>([]);
  const [latencyUs, setLatencyUs] = useState<number>(0);
  const [ticksProcessed, setTicksProcessed] = useState<number>(0);
  const [channelSnapshot, setChannelSnapshot] = useState<{
    ticker: string;
    price: number;
    max: number;
    min: number;
    spread: number;
  }>({ ticker: "AAPL", price: 0, max: 0, min: 0, spread: 0 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<MarketSimulator | null>(null);
  const dequeRef = useRef<MonotonicDeque | null>(null);
  const heapRef = useRef<TopKHeap | null>(null);
  const historyRef = useRef<ChannelPoint[]>([]);
  const totalTicksRef = useRef<number>(0);
  const windowElapsedMsRef = useRef<number>(0);
  const windowTicksRef = useRef<number>(0);

  const drawChannel = useCallback(() => {
    const canvas = canvasRef.current;
    const history = historyRef.current;
    if (!canvas || history.length === 0) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = window.devicePixelRatio || 1;
    if (
      canvas.width !== Math.floor(rect.width * dpr) ||
      canvas.height !== Math.floor(rect.height * dpr)
    ) {
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = rect.width;
    const h = rect.height;
    const padL = w < 420 ? 46 : 54;
    const padR = 12;
    const padT = 14;
    const padB = 18;
    const plotW = Math.max(1, w - padL - padR);
    const plotH = Math.max(1, h - padT - padB);

    ctx.fillStyle = "#0a0e14";
    ctx.fillRect(0, 0, w, h);

    let yMin = Infinity;
    let yMax = -Infinity;
    for (const pt of history) {
      if (pt.min < yMin) yMin = pt.min;
      if (pt.max > yMax) yMax = pt.max;
    }
    const yPad = (yMax - yMin) * 0.12 || 0.5;
    yMin -= yPad;
    yMax += yPad;

    const xFor = (i: number) =>
      padL + (i / Math.max(1, history.length - 1)) * plotW;
    const yFor = (v: number) =>
      padT + (1 - (v - yMin) / (yMax - yMin)) * plotH;

    // Gridlines
    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 1;
    ctx.font = "10.5px var(--font-jetbrains-mono), monospace";
    ctx.fillStyle = "#64748b";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let i = 0; i <= 3; i++) {
      const frac = i / 3;
      const y = padT + frac * plotH;
      const val = yMax - frac * (yMax - yMin);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillText(`$${val.toFixed(2)}`, padL - 6, y);
    }

    // Shaded rolling [min, max] channel
    ctx.beginPath();
    for (let i = 0; i < history.length; i++) {
      const x = xFor(i);
      const y = yFor(history[i].max);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let i = history.length - 1; i >= 0; i--) {
      ctx.lineTo(xFor(i), yFor(history[i].min));
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(56, 189, 248, 0.10)";
    ctx.fill();

    // Rolling Max line
    ctx.beginPath();
    for (let i = 0; i < history.length; i++) {
      const x = xFor(i);
      const y = yFor(history[i].max);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Rolling Min line
    ctx.beginPath();
    for (let i = 0; i < history.length; i++) {
      const x = xFor(i);
      const y = yFor(history[i].min);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "#f87171";
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Spot Price line
    ctx.beginPath();
    for (let i = 0; i < history.length; i++) {
      const x = xFor(i);
      const y = yFor(history[i].price);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 1.75;
    ctx.stroke();
  }, []);

  const advanceOneFrame = useCallback(
    (commitReactState: boolean) => {
      const sim = simRef.current;
      const deque = dequeRef.current;
      const heap = heapRef.current;
      if (!sim || !deque || !heap) return;

      const batchSize = 30;
      const updates = sim.stepBatch(batchSize);

      const t0 = performance.now();
      for (let i = 0; i < updates.length; i++) {
        const u = updates[i];
        heap.upsert({
          ticker: u.ticker,
          score: u.ewmaVolatility,
          price: u.price,
          changePct: u.changePct,
        });
      }
      const lead = sim.watchlist[0];
      const snap = deque.push(lead.price);
      const elapsedMs = performance.now() - t0;

      const history = historyRef.current;
      history.push({ price: snap.price, max: snap.max, min: snap.min });
      if (history.length > HISTORY_LIMIT) {
        history.shift();
      }

      totalTicksRef.current += batchSize;
      windowElapsedMsRef.current += elapsedMs;
      windowTicksRef.current += batchSize;
      drawChannel();

      if (commitReactState) {
        const perTickUs =
          (windowElapsedMsRef.current * 1000) /
          Math.max(1, windowTicksRef.current);
        windowElapsedMsRef.current = 0;
        windowTicksRef.current = 0;
        setLatencyUs(perTickUs);
        setTopK(heap.getTopK());
        setTicksProcessed(totalTicksRef.current);
        setChannelSnapshot({
          ticker: lead.ticker,
          price: snap.price,
          max: snap.max,
          min: snap.min,
          spread: snap.spread,
        });
      }
    },
    [drawChannel]
  );

  // Initialize deterministic simulator + warmup once
  useEffect(() => {
    const sim = new MarketSimulator(WATCHLIST_SIZE, 2026);
    const deque = new MonotonicDeque(WINDOW_SIZE);
    const heap = new TopKHeap(TOP_K);

    const history: ChannelPoint[] = [];
    for (let i = 0; i < 60; i++) {
      sim.stepBatch(25);
      const lead = sim.watchlist[0];
      const snap = deque.push(lead.price);
      history.push({ price: snap.price, max: snap.max, min: snap.min });
    }

    const tWarmStart = performance.now();
    for (const item of sim.watchlist) {
      heap.upsert({
        ticker: item.ticker,
        score: item.ewmaVolatility,
        price: item.price,
        changePct: item.changePct,
      });
    }
    const warmupPerTickUs =
      ((performance.now() - tWarmStart) * 1000) /
      Math.max(1, sim.watchlist.length);

    simRef.current = sim;
    dequeRef.current = deque;
    heapRef.current = heap;
    historyRef.current = history;
    totalTicksRef.current = 60 * 25;

    const latest = history[history.length - 1];
    setChannelSnapshot({
      ticker: sim.watchlist[0].ticker,
      price: latest.price,
      max: latest.max,
      min: latest.min,
      spread: latest.max - latest.min,
    });
    setLatencyUs(warmupPerTickUs);
    setTopK(heap.getTopK());
    setTicksProcessed(totalTicksRef.current);
  }, []);

  useEffect(() => {
    drawChannel();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(drawChannel);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [ticksProcessed, drawChannel]);

  useEffect(() => {
    if (!isStreaming) return;
    let rafId = 0;
    let frameCount = 0;

    const tick = () => {
      frameCount++;
      // Throttle React state updates (~15Hz) while canvas renders at 60fps
      advanceOneFrame(frameCount % 4 === 0);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isStreaming, advanceOneFrame]);

  return (
    <section className="min-w-0 rounded-xl border border-slate-800/90 bg-[#0d1118] p-4 shadow-xl sm:p-5">
      <div className="mb-4 flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Radio
              className={`h-4 w-4 shrink-0 ${
                isStreaming ? "animate-pulse text-emerald-400" : "text-amber-400"
              }`}
            />
            <h2 className="text-sm font-semibold tracking-tight text-slate-100 sm:text-base">
              3. Live Streaming Screener (60fps)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Streams M = {WATCHLIST_SIZE} symbols via{" "}
            <code className="font-mono text-sky-300">
              MonotonicDeque(W={WINDOW_SIZE})
            </code>{" "}
            and{" "}
            <code className="font-mono text-amber-300">
              TopKHeap(K={TOP_K})
            </code>{" "}
            tracking EWMA volatility.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0a0e14] px-2.5 py-1.5 font-mono text-xs">
            <Zap className="h-3.5 w-3.5 text-amber-400" />
            <span className="text-slate-400">Latency:</span>
            <span className="font-semibold text-emerald-300 tabular-nums">
              {latencyUs.toFixed(2)} µs/tick
            </span>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0a0e14] px-2.5 py-1.5 font-mono text-xs text-slate-300 tabular-nums">
            Ticks: {ticksProcessed.toLocaleString()}
          </div>

          <button
            type="button"
            disabled={isStreaming}
            onClick={() => advanceOneFrame(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 disabled:opacity-40"
          >
            <StepForward className="h-3.5 w-3.5 text-sky-400" />
            Step +1
          </button>

          <button
            type="button"
            onClick={() => setIsStreaming((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              isStreaming
                ? "border border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                : "bg-sky-500 text-slate-950 hover:bg-sky-400"
            }`}
          >
            {isStreaming ? (
              <>
                <Pause className="h-3.5 w-3.5 fill-current" />
                Pause Stream
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                Start 60fps Stream
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Monotonic Deque Rolling Channel */}
        <div className="flex min-w-0 flex-col rounded-lg border border-slate-800 bg-[#0a0e14] p-3.5 lg:col-span-7">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono font-semibold text-slate-100">
                {channelSnapshot.ticker}
              </span>
              <span className="font-mono text-slate-400">
                Rolling Extrema Channel (W={WINDOW_SIZE})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
              <span className="text-emerald-400">
                Max ${channelSnapshot.max.toFixed(2)}
              </span>
              <span className="text-slate-100">
                Spot ${channelSnapshot.price.toFixed(2)}
              </span>
              <span className="text-rose-400">
                Min ${channelSnapshot.min.toFixed(2)}
              </span>
            </div>
          </div>

          <canvas ref={canvasRef} className="h-64 w-full sm:h-72" />

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-500 tabular-nums">
            <span>Channel Spread: ${channelSnapshot.spread.toFixed(2)}</span>
            <span>Amortized O(1) / tick · Int32Array Ring Buffers</span>
          </div>
        </div>

        {/* Top-10 Volatility Leaderboard */}
        <div className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-slate-800 bg-[#0a0e14] lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-slate-200">
              Top-10 EWMA Volatility Leaderboard
            </span>
            <span className="font-mono text-[11px] text-amber-300">
              Min-Heap O(log K)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[300px] text-left text-xs">
              <thead className="border-b border-slate-800/70 font-mono text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-2 py-2">Ticker</th>
                  <th className="px-2 py-2 text-right">Price</th>
                  <th className="px-2 py-2 text-right">Chg %</th>
                  <th className="px-3 py-2 text-right">EWMA Vol</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50 font-mono tabular-nums">
                {topK.map((entry, idx) => {
                  const chg = entry.changePct ?? 0;
                  return (
                    <tr key={entry.ticker} className="hover:bg-slate-800/30">
                      <td className="px-3 py-2 text-slate-500">{idx + 1}</td>
                      <td className="px-2 py-2 font-semibold text-slate-100">
                        {entry.ticker}
                      </td>
                      <td className="px-2 py-2 text-right text-slate-300">
                        ${(entry.price ?? 0).toFixed(2)}
                      </td>
                      <td
                        className={`px-2 py-2 text-right ${
                          chg >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {chg >= 0 ? "+" : ""}
                        {chg.toFixed(2)}%
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-amber-300">
                        {entry.score.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-auto border-t border-slate-800/80 px-3.5 py-2.5 font-mono text-[10.5px] text-slate-500">
            Bounded heap (K={TOP_K}) +{" "}
            <code className="text-slate-300">Map&lt;string, number&gt;</code> ·
            O(1) root filter rejects non-Top-K ticks immediately.
          </div>
        </div>
      </div>
    </section>
  );
}
