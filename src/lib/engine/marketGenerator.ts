/**
 * Deterministic Market Data Generator using Mulberry32 PRNG and
 * Geometric Brownian Motion (GBM) for reproducible tick series and
 * a multi-ticker simulated watchlist.
 */

export function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a standard normal variate N(0, 1) using Box-Muller transform.
 */
export function nextGaussian(rng: () => number): number {
  let u1 = rng();
  if (u1 < 1e-12) u1 = 1e-12;
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

export interface GBMOptions {
  seed?: number;
  initialPrice?: number;
  drift?: number; // annualized mu, e.g. 0.08
  volatility?: number; // annualized sigma, e.g. 0.25
  dt?: number; // time step, e.g. 1 / (252 * 390)
}

/**
 * Generates a deterministic Float64Array of `count` prices via Geometric Brownian Motion:
 *   ΔS_t = S_t * (μ * Δt + σ * ε * √Δt)
 * integrated in exact log-normal form to preserve strict positivity:
 *   S_{t+1} = S_t * exp((μ - 0.5 * σ^2) * Δt + σ * √Δt * ε)
 */
export function generateGBMSeries(
  count: number,
  options: GBMOptions = {}
): Float64Array {
  const {
    seed = 42,
    initialPrice = 150.0,
    drift = 0.08,
    volatility = 0.28,
    dt = 1 / (252 * 390),
  } = options;

  if (count <= 0) return new Float64Array(0);

  const rng = createMulberry32(seed);
  const prices = new Float64Array(count);
  prices[0] = initialPrice;

  const driftTerm = (drift - 0.5 * volatility * volatility) * dt;
  const volStep = volatility * Math.sqrt(dt);

  for (let i = 1; i < count; i++) {
    const z = nextGaussian(rng);
    prices[i] = prices[i - 1] * Math.exp(driftTerm + volStep * z);
  }

  return prices;
}

export interface TickerState {
  ticker: string;
  price: number;
  openPrice: number;
  ewmaVolatility: number; // annualized % volatility estimate
  changePct: number;
  baseVol: number;
}

const CORE_TICKERS = [
  "AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "TSLA", "BRKB", "AVGO", "JPM",
  "LLY", "V", "UNH", "XOM", "MA", "COST", "HD", "PG", "JNJ", "NFLX",
  "AMD", "CRM", "ADBE", "ORCL", "CSCO", "INTC", "QCOM", "TXN", "AMAT", "MU",
  "PLTR", "SNOW", "CRWD", "PANW", "DDOG", "NET", "COIN", "SQ", "SHOP", "UBER",
];

function generateTickerSymbol(index: number, rng: () => number): string {
  if (index < CORE_TICKERS.length) {
    return CORE_TICKERS[index];
  }
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  // Deterministic unique 4-char symbol derived from index
  const c0 = letters[Math.floor(index / (26 * 26)) % 26];
  const c1 = letters[Math.floor(index / 26) % 26];
  const c2 = letters[index % 26];
  const c3 = letters[Math.floor(rng() * 26)];
  return `${c0}${c1}${c2}${c3}`;
}

export class MarketSimulator {
  private rng: () => number;
  readonly watchlist: TickerState[];

  constructor(symbolCount = 500, seed = 2026) {
    this.rng = createMulberry32(seed);
    this.watchlist = [];

    const used = new Set<string>();
    for (let i = 0; i < symbolCount; i++) {
      let sym = generateTickerSymbol(i, this.rng);
      while (used.has(sym)) {
        sym = generateTickerSymbol(i + 1000, this.rng);
      }
      used.add(sym);

      const initialPrice = 20 + this.rng() * 480;
      const baseVol = 0.12 + this.rng() * 0.55;
      this.watchlist.push({
        ticker: sym,
        price: initialPrice,
        openPrice: initialPrice,
        ewmaVolatility: baseVol * 100,
        changePct: 0,
        baseVol,
      });
    }
  }

  /**
   * Advances `batchSize` randomly selected tickers by one GBM tick
   * and returns the updated TickerState entries.
   */
  stepBatch(batchSize = 25): TickerState[] {
    const dt = 1 / (252 * 390);
    const sqrtDt = Math.sqrt(dt);
    const updated: TickerState[] = [];
    const m = this.watchlist.length;

    for (let i = 0; i < batchSize; i++) {
      const idx = Math.floor(this.rng() * m);
      const item = this.watchlist[idx];
      const z = nextGaussian(this.rng);

      // Occasional volatility burst simulation
      const shock = this.rng() < 0.04 ? 2.8 : 1.0;
      const stepVol = item.baseVol * shock;
      const logReturn = (0.05 - 0.5 * stepVol * stepVol) * dt + stepVol * sqrtDt * z;

      item.price = Math.max(0.5, item.price * Math.exp(logReturn));
      item.changePct = ((item.price - item.openPrice) / item.openPrice) * 100;

      // Annualized instantaneous volatility via EWMA
      const instVolPct = Math.abs(logReturn) / sqrtDt * 100;
      item.ewmaVolatility = 0.85 * item.ewmaVolatility + 0.15 * instVolPct;

      updated.push(item);
    }

    return updated;
  }
}
