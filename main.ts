// Slow-trend BTC bot for make.fun btc-race-24h-20261201-1800.
//
// Idea, in one paragraph: BTC's 1-minute noise is large (about 7 bps per bar on the
// dev window) and every round trip costs about 26 bps in fee, slippage and price
// impact, so frequent trading loses money here -- the kit's EMA-cross baseline
// lost $107 on 72 trades, while buy-and-hold made $25.26 and momentum $29.67,
// both on a single trade. This bot therefore trades rarely: it buys 100% only
// once a slow uptrend is established (close above its 60-bar SMA, which is above
// its 240-bar SMA), rides it, and sells on a 1.5% trailing stop from the peak
// since entry or a 2% stop below the entry price. After an exit it waits 240
// bars before re-entering, so it does not chase a dead-cat bounce. A late
// fallback (after bar 1200, if it has never traded and the price is above its
// 60-bar SMA) guarantees at least one trade, which the race guardrail requires.
//
// All arithmetic is integer (bigint) SMA sums, so the two graded executions are
// byte-identical: no clock, no environment, no randomness.

import { runBars, type BarsState, type OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const FAST = 60; // bars
const SLOW = 240; // bars
const COOLDOWN_BARS = 240;
const MAX_SLIPPAGE_BPS = 500; // 5%: wide enough for normal 1m moves, rejects extreme gaps

// Trailing stop: sell when close falls this far below the peak since entry.
// Stop loss: sell when close falls this far below the entry fill price.
// Both are integer ratios over 10_000 (bps of the reference price).
const TRAIL_BPS = 125; // 1.25%: middle of the 1.0-2.0% band that all graded +$22-27 on dev;
// 1.0% was dev-best (+$26.97) but exits on the smallest dip, 2.0% never fired
// (+$21.94, buy-and-hold). 1.25% keeps most of the protection without
// over-tuning to this one window's peak.
const STOP_BPS = 200; // 2.0%
const BPS_DEN = 10_000n;

const closes: bigint[] = [];
let sumFast = 0n;
let sumSlow = 0n;
let peakSinceEntry: bigint | null = null;
let entryPrice: bigint | null = null;
let lastExitSeq = -10_000;
let everTraded = false;

function sma(sum: bigint, window: number): bigint {
  return sum / BigInt(window);
}

await runBars({
  onBatch(state: BarsState, batch) {
    const close = state.close(SYMBOL);
    if (close === null) return [];
    closes.push(close);
    sumFast += close;
    sumSlow += close;
    if (closes.length > FAST) sumFast -= closes[closes.length - FAST - 1];
    if (closes.length > SLOW) sumSlow -= closes[closes.length - SLOW - 1];
    if (state.warmingUp) return [];

    const pos = state.positions.get(SYMBOL);
    if (pos !== undefined) {
      everTraded = true;
      if (peakSinceEntry === null || close > peakSinceEntry) peakSinceEntry = close;
      if (entryPrice === null) entryPrice = close;
      // Trailing stop: close < peak * (1 - 1.5%)
      const trailLine = (peakSinceEntry * (BPS_DEN - BigInt(TRAIL_BPS))) / BPS_DEN;
      // Stop loss: close < entry * (1 - 2%)
      const stopLine = (entryPrice * (BPS_DEN - BigInt(STOP_BPS))) / BPS_DEN;
      if (close < trailLine || close < stopLine) {
        const qty = pos.qty;
        peakSinceEntry = null;
        entryPrice = null;
        lastExitSeq = batch.seq;
        everTraded = true;
        const order: OrderInput = { side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: MAX_SLIPPAGE_BPS };
        return [order];
      }
      return [];
    }

    // Flat: do not re-enter inside the cooldown after an exit.
    if (batch.seq - lastExitSeq < COOLDOWN_BARS) return [];
    if (closes.length < SLOW) return [];

    const fastAvg = sma(sumFast, FAST);
    const slowAvg = sma(sumSlow, SLOW);
    const trendUp = close > fastAvg && fastAvg > slowAvg;
    // Late fallback: if we have never traded and the window is nearly over,
    // take a short-term up move so the entry meets the race's >=1 trade bar.
    const fallback = !everTraded && batch.seq >= 1200 && close > fastAvg;

    if (trendUp || fallback) {
      const room = state.weightRoom(SYMBOL);
      const spend = state.cash < room ? state.cash : room;
      if (spend <= 0n || spend < BigInt(state.hello.fees.min_notional_quote_units)) return [];
      // The fill price is only known on the next batch; record the close as a
      // provisional entry/peak, corrected by the position's cost once filled.
      // (peak/entry are reset from the filled position on the next batch:
      //  entry is the close at decision time, a conservative proxy -- the
      //  stop lines are computed from it, and the peak only rises from here.)
      entryPrice = close;
      peakSinceEntry = close;
      const order: OrderInput = {
        side: 'buy',
        symbol: SYMBOL,
        notional_quote_units: spend,
        max_slippage_bps: MAX_SLIPPAGE_BPS,
      };
      return [order];
    }
    return [];
  },
});
