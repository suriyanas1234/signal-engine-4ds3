"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, GitBranch, Sparkles } from "lucide-react";
import type {
  SegmentQueryTrace,
  SegmentTreeVisualNode,
  SegmentUpdateTrace,
} from "@/lib/engine/segmentTree";

interface SegmentTreeVisualizerProps {
  trace: SegmentQueryTrace;
  updateTrace: SegmentUpdateTrace | null;
  rangeL: number;
  rangeR: number;
  seriesLength: number;
}

const SVG_WIDTH = 920;
const SVG_HEIGHT = 310;
const LEVEL_Y = [40, 114, 192, 272];
const NODE_W = [148, 134, 116, 100];
const NODE_H = [44, 44, 44, 44];

function getNodePosition(nodeId: number, depth: number): { x: number; y: number } {
  const levelStart = 1 << depth;
  const posInLevel = nodeId - levelStart;
  const slots = levelStart;
  const padX = 24;
  const usableW = SVG_WIDTH - padX * 2;
  const slotW = usableW / slots;
  return {
    x: padX + slotW * (posInLevel + 0.5),
    y: LEVEL_Y[depth] ?? 272,
  };
}

function statusPalette(status: SegmentTreeVisualNode["status"]) {
  switch (status) {
    case "covered":
      return {
        fill: "rgba(16, 185, 129, 0.16)",
        stroke: "#34d399",
        edge: "#34d399",
        title: "#a7f3d0",
        sub: "#6ee7b7",
        opacity: 1,
        dashed: false,
        label: "COVERED · O(1) HIT",
      };
    case "partial":
      return {
        fill: "rgba(245, 158, 11, 0.14)",
        stroke: "#fbbf24",
        edge: "#f59e0b",
        title: "#fde68a",
        sub: "#fcd34d",
        opacity: 1,
        dashed: false,
        label: "PARTIAL · SPLITS",
      };
    case "disjoint":
      return {
        fill: "rgba(15, 23, 42, 0.72)",
        stroke: "#475569",
        edge: "#334155",
        title: "#64748b",
        sub: "#475569",
        opacity: 0.65,
        dashed: true,
        label: "DISJOINT · PRUNED",
      };
    case "skipped":
    default:
      return {
        fill: "rgba(15, 23, 42, 0.45)",
        stroke: "#1e293b",
        edge: "#1e293b",
        title: "#475569",
        sub: "#334155",
        opacity: 0.42,
        dashed: true,
        label: "SKIPPED (ANCESTOR TERMINATED)",
      };
  }
}

export function SegmentTreeVisualizer({
  trace,
  updateTrace,
  rangeL,
  rangeR,
  seriesLength,
}: SegmentTreeVisualizerProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<number>(1);

  const nodeMap = useMemo(() => {
    const map = new Map<number, SegmentTreeVisualNode>();
    for (const vn of trace.visualNodes) {
      map.set(vn.node, vn);
    }
    return map;
  }, [trace.visualNodes]);

  const updatedNodeSet = useMemo(() => {
    const set = new Set<number>();
    if (updateTrace) {
      for (const step of updateTrace.path) {
        set.add(step.node);
      }
    }
    return set;
  }, [updateTrace]);

  const selectedNode = nodeMap.get(selectedNodeId) ?? nodeMap.get(1) ?? null;

  return (
    <div className="mt-4 overflow-hidden rounded-lg border border-slate-800/90 bg-[#0a0e14]">
      {/* Collapsible Header */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="flex w-full flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-left transition hover:bg-slate-900/60"
      >
        <div className="flex items-center gap-2">
          {isOpen ? (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" />
          )}
          <GitBranch className="h-3.5 w-3.5 text-sky-400" />
          <span className="text-xs font-semibold text-slate-200">
            Data Structure State Visualizer
          </span>
          <span className="hidden rounded border border-slate-700/80 bg-slate-800/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline">
            Top 4 Levels · query([{rangeL}, {rangeR}])
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
          <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {trace.coveredCount} O(1) Hits
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            {trace.partialCount} Splits
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800/60 px-2 py-0.5 text-slate-400">
            <span className="h-1.5 w-1.5 rounded-full bg-slate-500" />
            {trace.prunedCount} Pruned
          </span>
        </div>
      </button>

      {isOpen && (
        <div className="border-t border-slate-800/80 p-3.5">
          {/* Legend */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-400">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm border border-emerald-400 bg-emerald-500/20" />
                <span className="text-emerald-300">Covered</span> (
                <code>[s,e] ⊆ [L,R]</code>, returns O(1))
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm border border-amber-400 bg-amber-500/20" />
                <span className="text-amber-300">Partial</span> (recurses L/R)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-slate-600 bg-slate-900" />
                <span>Disjoint / Skipped</span>
              </span>
              {updateTrace && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm border-2 border-fuchsia-400 bg-fuchsia-500/20" />
                  <span className="text-fuchsia-300">Last Point Update Path</span>
                </span>
              )}
            </div>
            <span className="text-[10px] text-slate-500">
              Click any node to inspect heap slot
            </span>
          </div>

          {/* Interactive SVG Tree (Horizontally scrollable on narrow mobile screens) */}
          <div className="overflow-x-auto rounded-md border border-slate-800/80 bg-[#080b10] p-2">
            <svg
              viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
              className="mx-auto h-auto min-w-[680px] w-full max-w-[920px]"
              role="img"
              aria-label={`Segment Tree top 4 levels traversal for query range ${rangeL} to ${rangeR}`}
            >
              {/* Depth guide labels */}
              {LEVEL_Y.map((y, d) => (
                <text
                  key={`lvl-${d}`}
                  x={6}
                  y={y + 4}
                  fill="#475569"
                  fontSize="9"
                  fontFamily="var(--font-jetbrains-mono), monospace"
                >
                  d{d}
                </text>
              ))}

              {/* Edges */}
              {trace.visualNodes.map((vn) => {
                const parentPos = getNodePosition(vn.node, vn.depth);
                const parentH = NODE_H[vn.depth] ?? 44;
                const children = [vn.leftChild, vn.rightChild].filter(
                  (c): c is number => c !== undefined
                );

                return children.map((childId) => {
                  const child = nodeMap.get(childId);
                  if (!child) return null;
                  const childPos = getNodePosition(child.node, child.depth);
                  const childH = NODE_H[child.depth] ?? 44;
                  const pal = statusPalette(child.status);
                  const isUpdateEdge =
                    updatedNodeSet.has(vn.node) && updatedNodeSet.has(child.node);

                  return (
                    <line
                      key={`edge-${vn.node}-${child.node}`}
                      x1={parentPos.x}
                      y1={parentPos.y + parentH / 2}
                      x2={childPos.x}
                      y2={childPos.y - childH / 2}
                      stroke={isUpdateEdge ? "#e879f9" : pal.edge}
                      strokeWidth={
                        isUpdateEdge
                          ? 2.2
                          : child.status === "covered" || child.status === "partial"
                          ? 1.5
                          : 1
                      }
                      strokeDasharray={
                        !isUpdateEdge && pal.dashed ? "3 3" : undefined
                      }
                      opacity={isUpdateEdge ? 0.95 : pal.opacity}
                    />
                  );
                });
              })}

              {/* Nodes */}
              {trace.visualNodes.map((vn) => {
                const pos = getNodePosition(vn.node, vn.depth);
                const w = NODE_W[vn.depth] ?? 100;
                const h = NODE_H[vn.depth] ?? 44;
                const pal = statusPalette(vn.status);
                const isSelected = selectedNode?.node === vn.node;
                const isUpdated = updatedNodeSet.has(vn.node);
                const hasDeeperRecursion =
                  vn.depth === trace.maxDepth &&
                  vn.status === "partial" &&
                  vn.start !== vn.end;

                return (
                  <g
                    key={`node-${vn.node}`}
                    transform={`translate(${pos.x - w / 2}, ${pos.y - h / 2})`}
                    onClick={() => setSelectedNodeId(vn.node)}
                    className="cursor-pointer"
                    opacity={isUpdated ? 1 : pal.opacity}
                  >
                    {/* Outer halo for updated or selected node */}
                    {(isUpdated || isSelected) && (
                      <rect
                        x={-3}
                        y={-3}
                        width={w + 6}
                        height={h + 6}
                        rx={8}
                        fill="none"
                        stroke={isUpdated ? "#e879f9" : "#38bdf8"}
                        strokeWidth={isUpdated ? 1.75 : 1.25}
                        strokeDasharray={isSelected && !isUpdated ? "4 2" : undefined}
                      />
                    )}

                    <rect
                      x={0}
                      y={0}
                      width={w}
                      height={h}
                      rx={6}
                      fill={pal.fill}
                      stroke={pal.stroke}
                      strokeWidth={vn.status === "covered" ? 1.75 : 1.25}
                      strokeDasharray={pal.dashed ? "3 2" : undefined}
                    />

                    {/* Line 1: Heap index + interval */}
                    <text
                      x={w / 2}
                      y={16}
                      textAnchor="middle"
                      fill={pal.title}
                      fontSize={vn.depth === 3 ? "9.5" : "10.5"}
                      fontWeight="600"
                      fontFamily="var(--font-jetbrains-mono), monospace"
                    >
                      #{vn.node} [{vn.start}..{vn.end}]
                    </text>

                    {/* Line 2: Compact Min/Max */}
                    <text
                      x={w / 2}
                      y={32}
                      textAnchor="middle"
                      fill={pal.sub}
                      fontSize={vn.depth === 3 ? "8.5" : "9.5"}
                      fontFamily="var(--font-jetbrains-mono), monospace"
                    >
                      {vn.depth === 3
                        ? `$${vn.min.toFixed(0)}–$${vn.max.toFixed(0)}`
                        : `min $${vn.min.toFixed(1)} · max $${vn.max.toFixed(1)}`}
                    </text>

                    {/* Indicator if partial node continues below depth 3 */}
                    {hasDeeperRecursion && (
                      <text
                        x={w / 2}
                        y={h + 12}
                        textAnchor="middle"
                        fill="#fbbf24"
                        fontSize="8.5"
                        fontFamily="var(--font-jetbrains-mono), monospace"
                      >
                        ↓ descends
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Selected Node Detail Strip */}
          {selectedNode && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-800/80 bg-slate-900/50 px-3 py-2 font-mono text-[11px] tabular-nums">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-sky-300">
                  tree[{selectedNode.node}]
                </span>
                <span className="text-slate-400">
                  range [{selectedNode.start.toLocaleString()}..
                  {selectedNode.end.toLocaleString()}] (
                  {(selectedNode.end - selectedNode.start + 1).toLocaleString()} ticks)
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    selectedNode.status === "covered"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : selectedNode.status === "partial"
                      ? "bg-amber-500/15 text-amber-300"
                      : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {statusPalette(selectedNode.status).label}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-slate-300">
                <span>
                  Min: <strong className="text-rose-400">${selectedNode.min.toFixed(2)}</strong>
                </span>
                <span>
                  Max: <strong className="text-emerald-400">${selectedNode.max.toFixed(2)}</strong>
                </span>
                <span>
                  SMA:{" "}
                  <strong className="text-amber-300">
                    $
                    {(
                      selectedNode.sum /
                      (selectedNode.end - selectedNode.start + 1)
                    ).toFixed(2)}
                  </strong>
                </span>
              </div>
            </div>
          )}

          {/* Exact O(1) Covered Terminal Segments Collected Across Full Tree */}
          <div className="mt-3">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 font-mono text-[11px]">
              <span className="text-slate-400">
                Exact O(1) Covered Segments Combined ({trace.coveredSegments.length}{" "}
                nodes cover {(rangeR - rangeL + 1).toLocaleString()} ticks):
              </span>
              <span className="text-slate-500">
                Tree height ≈ ⌈log₂({seriesLength.toLocaleString()})⌉ ={" "}
                {Math.ceil(Math.log2(Math.max(2, seriesLength)))}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {trace.coveredSegments.map((seg) => (
                <span
                  key={`cov-${seg.node}`}
                  className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300 tabular-nums"
                  title={`Heap index #${seg.node} at depth ${seg.depth}: min $${seg.min.toFixed(2)}, max $${seg.max.toFixed(2)}`}
                >
                  <span className="text-emerald-500">d{seg.depth}</span>
                  <span>
                    [{seg.start}..{seg.end}]
                  </span>
                </span>
              ))}
            </div>
          </div>

          {/* Point Update O(log N) Leaf-to-Root Trace */}
          {updateTrace && (
            <div className="mt-3.5 rounded-md border border-fuchsia-500/30 bg-fuchsia-500/[0.06] p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                <div className="flex items-center gap-1.5 text-fuchsia-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span className="font-semibold">
                    Point Update O(log N) Leaf-to-Root Path
                  </span>
                  <span className="rounded bg-fuchsia-500/20 px-1.5 py-0.5 text-[10px]">
                    {updateTrace.nodesUpdated} nodes updated
                  </span>
                </div>
                <div className="text-slate-300">
                  <code>
                    update({updateTrace.index}, ${updateTrace.newPrice.toFixed(2)})
                  </code>{" "}
                  <span className="text-slate-500">
                    (prev ${updateTrace.previousPrice.toFixed(2)})
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 font-mono text-[10px] tabular-nums">
                {updateTrace.path.map((step, i) => {
                  const maxChanged = Math.abs(step.newMax - step.prevMax) > 1e-9;
                  return (
                    <React.Fragment key={`upd-${step.node}`}>
                      <div
                        className={`shrink-0 rounded border px-2 py-1 ${
                          i === 0
                            ? "border-fuchsia-400/70 bg-fuchsia-500/20 text-fuchsia-200"
                            : i === updateTrace.path.length - 1
                            ? "border-sky-400/60 bg-sky-500/15 text-sky-200"
                            : maxChanged
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                            : "border-slate-700 bg-slate-900/70 text-slate-300"
                        }`}
                      >
                        <div className="font-semibold">
                          {i === 0
                            ? "LEAF"
                            : i === updateTrace.path.length - 1
                            ? "ROOT"
                            : `d${step.depth}`}{" "}
                          #{step.node}
                        </div>
                        <div className="text-[9px] text-slate-400">
                          [{step.start}..{step.end}]
                        </div>
                        <div className="text-[9px] text-emerald-300">
                          max ${step.newMax.toFixed(1)}
                        </div>
                      </div>
                      {i < updateTrace.path.length - 1 && (
                        <span className="shrink-0 text-slate-600">→</span>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
