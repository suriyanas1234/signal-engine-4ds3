export {
  SegmentTree,
  naiveRangeQuery,
  formatMemoryFootprint,
  type RangeQueryResult,
  type NaiveRangeQueryResult,
  type SegmentNodeStatus,
  type SegmentTreeVisualNode,
  type CoveredSegmentInfo,
  type SegmentQueryTrace,
  type SegmentUpdateStep,
  type SegmentUpdateTrace,
} from "./segmentTree";

export {
  MonotonicDeque,
  naiveRollingExtrema,
  type ExtremaSnapshot,
  type RollingExtremaResult,
  type DequeEntryView,
  type DequeStateSnapshot,
} from "./monotonicDeque";

export {
  TopKHeap,
  naiveTopK,
  type TopKEntry,
} from "./topKHeap";

export {
  createMulberry32,
  nextGaussian,
  generateGBMSeries,
  MarketSimulator,
  type GBMOptions,
  type TickerState,
} from "./marketGenerator";

export { parsePriceCSV, type ParsedCSVResult } from "./csvParser";
