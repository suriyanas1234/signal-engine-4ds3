export {
  SegmentTree,
  naiveRangeQuery,
  type RangeQueryResult,
  type NaiveRangeQueryResult,
} from "./segmentTree";

export {
  MonotonicDeque,
  naiveRollingExtrema,
  type ExtremaSnapshot,
  type RollingExtremaResult,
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
