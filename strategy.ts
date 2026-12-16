// Fee-survival parameters for a 6-hour unseen pump.fun replay window.
// Round-trip curve fees are ~2.5% plus tx fees, so entries must be selective
// and exits asymmetric: cut losers fast, let momentum winners run with a
// trailing stop. Sizes stay a small fraction of real reserves to limit
// price impact; capital is mostly idle by design (drawdown guardrail).
export const P = {
  // Entry filters
  minRealSol: 10, // real SOL reserve floor: proven demand, cap >= 0.1 SOL
  maxRealSol: 70, // avoid late-stage curves near completion
  minTrades: 35,
  maxAgeSlots: 90000, // ~10h of slots; final window is 6h
  lookbackSlots: 900, // momentum window (~6 minutes)
  minMomentum: 0.10, // +10% over lookback
  maxMomentum: 0.85, // not already vertical
  minRecentBuys: 8,
  minBuySellVolRatio: 1.7,
  minRecentBuySol: 1.2,
  maxPriceMultiple: 6, // vs initial curve price; avoid exhausted runners
  cooldownSlots: 6000, // global spacing between entries
  maxConcurrent: 3,
  maxEntries: 60,
  // Sizing: fraction of real reserve, bounded
  sizeBpsOfReal: 70, // 0.70% of real reserve (cap is 100 bps)
  minBuySol: 0.05,
  maxBuySol: 0.35,
  // Exits (on estimated net sell value vs cost)
  stopLoss: -0.16,
  trailArm: 0.35, // trailing stop arms at +35%
  trailGiveback: 0.14, // exit after 14% pullback from peak value
  hardTakeProfit: 1.6,
  timeStopSlots: 7500, // ~50 minutes
  timeStopMinGain: 0.08, // exit at time stop unless comfortably green
  maxHoldSlots: 22000, // absolute cap ~2.4h
  buySlippageBps: 600,
  sellSlippageBps: 900,
};
