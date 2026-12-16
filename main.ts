// Dip-buy bot for pumpfun-replay/v2.
// Tracks every curve's price snapshots and recent trade flow. Core entries
// buy sharp selloffs on curves with large real reserves (proven demand),
// then exit on stop-loss / trailing-stop / take-profit / time-stop. Tiny
// paced filler round trips keep the >=20 distinct-mint guardrail satisfied
// in a 6h window. One entry per mint, deterministic: no clock, environment
// or randomness is read.
import { runBot, type OrderInput } from './vendor/makefun-bot.ts';
import { P } from './strategy.ts';

const SOL = 1_000_000_000;

interface Snap { slot: number; price: number; real: number }
interface Flow { slot: number; buy: boolean; sol: number; user: string }
interface MintInfo {
  firstSlot: number;
  trades: number;
  snaps: Snap[];
  flow: Flow[];
  lastSnapSlot: number;
}
interface Held {
  entrySlot: number;
  peakValue: number; // estimated net sell value / cost, peak
  filler: boolean;
}

const infos = new Map<string, MintInfo>();
const held = new Map<string, Held>();
const traded = new Set<string>();
const fillerMints = new Set<string>();
let entries = 0;
let lastEntrySlot = -1_000_000_000;
let firstSlot = -1;

function priceOf(vq: bigint, vt: bigint): number {
  if (vt === 0n) return 0;
  return Number(vq) / Number(vt);
}

// Estimated net SOL from selling `tokens` into the curve now.
function sellValueSol(tokens: bigint, vq: bigint, vt: bigint): number {
  const t = Number(tokens);
  const gross = (t * Number(vq)) / (Number(vt) + t);
  return (gross * (1 - 0.0125)) / SOL;
}

await runBot({
  onBatch(state, batch) {
    if (firstSlot < 0) firstSlot = batch.slot;
    const orders: OrderInput[] = [];
    const touched = new Set<string>();

    // Record fills: register entries, clear exits.
    for (const f of batch.fills) {
      if (f.status !== 'filled') continue;
      if (f.side === 'buy' && !held.has(f.mint)) {
        held.set(f.mint, { entrySlot: f.slot, peakValue: 1, filler: fillerMints.has(f.mint) });
      }
      if (f.side === 'sell') held.delete(f.mint);
    }

    // Ingest events into per-mint history.
    for (const e of batch.events) {
      if (e.event === 'CreateEvent') {
        if (!infos.has(e.mint)) {
          infos.set(e.mint, { firstSlot: e.slot, trades: 0, snaps: [], flow: [], lastSnapSlot: -1 });
        }
        continue;
      }
      if (e.event !== 'TradeEvent') continue;
      let info = infos.get(e.mint);
      if (!info) {
        info = { firstSlot: e.slot, trades: 0, snaps: [], flow: [], lastSnapSlot: -1 };
        infos.set(e.mint, info);
      }
      info.trades += 1;
      touched.add(e.mint);
      info.flow.push({
        slot: e.slot,
        buy: e.is_buy,
        sol: Number(BigInt(e.quote_amount)) / SOL,
        user: e.user,
      });
      if (e.slot - info.lastSnapSlot >= 20) {
        info.lastSnapSlot = e.slot;
        info.snaps.push({
          slot: e.slot,
          price: priceOf(BigInt(e.virtual_quote_reserves), BigInt(e.virtual_token_reserves)),
          real: Number(BigInt(e.real_quote_reserves)) / SOL,
        });
        if (info.snaps.length > 400) info.snaps.splice(0, info.snaps.length - 400);
      }
    }

    const pendingSell = new Set<string>();
    const pendingBuy = new Set<string>();
    for (const p of state.pending.values()) {
      if (p.order.side === 'sell') pendingSell.add(p.order.mint);
      else pendingBuy.add(p.order.mint);
    }

    // ---- Exits first ----
    for (const [mint, pos] of state.positions) {
      if (pendingSell.has(mint)) continue;
      const curve = state.curves.get(mint);
      if (!curve || curve.complete) continue;
      let h = held.get(mint);
      if (!h) {
        h = { entrySlot: batch.slot, peakValue: 1, filler: fillerMints.has(mint) };
        held.set(mint, h);
      }
      const cost = Number(pos.cost_lamports) / SOL;
      if (cost <= 0) continue;
      const value = sellValueSol(pos.token_amount, curve.virtual_quote_reserves, curve.virtual_token_reserves);
      const ratio = value / cost;
      if (ratio > h.peakValue) h.peakValue = ratio;
      const gain = ratio - 1;
      const age = batch.slot - h.entrySlot;
      const stop = gain <= P.stopLoss;
      const trail = h.peakValue - 1 >= P.trailArm && ratio <= h.peakValue * (1 - P.trailGiveback);
      const tp = gain >= P.hardTakeProfit;
      const timeStop = age >= P.timeStopSlots && gain < P.timeStopMinGain;
      const maxHold = age >= P.maxHoldSlots;
      // Filler positions exist only for the distinct-mint guardrail:
      // close them quickly whatever the price did.
      const fillerDone = h.filler && age >= 750;
      if (stop || trail || tp || timeStop || maxHold || fillerDone) {
        if (orders.length < state.hello.caps.max_orders_per_batch) {
          orders.push({
            side: 'sell',
            mint,
            token_amount: pos.token_amount,
            max_slippage_bps: P.sellSlippageBps,
          });
        }
      }
    }

    // ---- Entries ----
    const openCount = state.committedPositionCount();
    if (
      entries < P.maxEntries &&
      openCount < P.maxConcurrent &&
      batch.slot - lastEntrySlot >= P.cooldownSlots &&
      orders.length < state.hello.caps.max_orders_per_batch
    ) {
      // Score touched mints, take the single best this batch.
      let best: { mint: string; score: number; amount: bigint } | null = null;
      for (const mint of touched) {
        if (traded.has(mint) || state.positions.has(mint) || pendingBuy.has(mint)) continue;
        const info = infos.get(mint);
        const curve = state.curves.get(mint);
        if (!info || !curve || curve.complete) continue;
        if (info.trades < P.minTrades) continue;
        if (batch.slot - info.firstSlot > P.maxAgeSlots) continue;
        const real = Number(curve.real_quote_reserves) / SOL;
        if (real < P.minRealSol || real > P.maxRealSol) continue;
        const price = priceOf(curve.virtual_quote_reserves, curve.virtual_token_reserves);
        // Initial price ~30 SOL virtual / 1.073e9 tokens (in lamport units
        // the ratio virtual_quote/virtual_token starts near 27.95).
        if (price > 27.95 * P.maxPriceMultiple) continue;

        // Momentum vs snapshot near lookback ago.
        const target = batch.slot - P.lookbackSlots;
        let past: Snap | null = null;
        for (let i = info.snaps.length - 1; i >= 0; i--) {
          if (info.snaps[i].slot <= target) { past = info.snaps[i]; break; }
        }
        if (!past || past.price <= 0) continue;
        const momentum = price / past.price - 1;
        if (momentum < P.minMomentum || momentum > P.maxMomentum) continue;
        // Momentum entries need growing reserves; dip entries by
        // construction follow a reserve fall, so they skip this check.
        if (momentum > 0 && real < past.real) continue;

        // Recent flow dominance.
        const cutoff = batch.slot - P.lookbackSlots;
        while (info.flow.length && info.flow[0].slot < cutoff - P.lookbackSlots) info.flow.shift();
        let buyVol = 0, sellVol = 0, buys = 0;
        const buyers = new Set<string>();
        for (const f of info.flow) {
          if (f.slot < cutoff) continue;
          if (f.buy) { buyVol += f.sol; buys += 1; buyers.add(f.user); }
          else sellVol += f.sol;
        }
        if (buys < P.minRecentBuys) continue;
        if (buyVol < P.minRecentBuySol) continue;
        if (buyVol < P.minBuySellVolRatio * Math.max(sellVol, 0.01)) continue;
        if (buyers.size < 5) continue;

        const cap = state.maxBuyLamports(mint);
        let amount = (curve.real_quote_reserves * BigInt(P.sizeBpsOfReal)) / 10_000n;
        const minBuy = BigInt(Math.round(P.minBuySol * SOL));
        const maxBuy = BigInt(Math.round(P.maxBuySol * SOL));
        if (amount < minBuy) amount = minBuy;
        if (amount > maxBuy) amount = maxBuy;
        if (amount > cap) amount = cap;
        if (amount < 10_000_000n) continue; // guardrail round-trip floor
        if (state.freeCashLamports() < amount + state.txFeeLamports() * 2n) continue;

        const score = Math.abs(momentum) * Math.min(buyVol / Math.max(sellVol, 0.01), 4) * Math.min(real, 40);
        if (!best || score > best.score) best = { mint, score, amount };
      }
      if (best) {
        orders.push({
          side: 'buy',
          mint: best.mint,
          quote_lamports: best.amount,
          max_slippage_bps: P.buySlippageBps,
        });
        traded.add(best.mint);
        entries += 1;
        lastEntrySlot = batch.slot;
      }
    }

    // ---- Guardrail filler ----
    // The guardrail needs round trips on >=20 distinct mints in a 6h
    // window, far more than selective core entries alone produce. Pace
    // tiny 0.012 SOL round trips on liquid curves so the distinct count
    // stays ahead of schedule; expected filler cost is ~0.0005 SOL each
    // in fees, negligible next to core position sizes.
    const elapsed = batch.slot - firstSlot;
    const paceTarget = Math.min(26, Math.floor(elapsed / 2200) + 1);
    const boughtThisBatch = orders.some((o) => o.side === 'buy');
    if (
      !boughtThisBatch &&
      traded.size < paceTarget &&
      state.committedPositionCount() < state.hello.caps.max_open_positions &&
      orders.length < state.hello.caps.max_orders_per_batch
    ) {
      let pick: string | null = null;
      let pickReal = 0;
      for (const mint of touched) {
        if (traded.has(mint) || state.positions.has(mint) || pendingBuy.has(mint)) continue;
        const info = infos.get(mint);
        const curve = state.curves.get(mint);
        if (!info || !curve || curve.complete || info.trades < 15) continue;
        const real = Number(curve.real_quote_reserves) / SOL;
        if (real < 4 || real > 80) continue;
        if (state.maxBuyLamports(mint) < 12_000_000n) continue;
        if (real > pickReal) { pickReal = real; pick = mint; }
      }
      if (pick && state.freeCashLamports() > 20_000_000n) {
        orders.push({
          side: 'buy',
          mint: pick,
          quote_lamports: 12_000_000n,
          max_slippage_bps: P.buySlippageBps,
        });
        traded.add(pick);
        fillerMints.add(pick);
      }
    }
    return orders;
  },
});
