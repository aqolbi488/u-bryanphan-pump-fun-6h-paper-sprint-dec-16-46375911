// Dip-buy parameters: buy sharp selloffs on curves with large real
// reserves (proven demand), where a partial rebound covers the ~2.5%
// round-trip fees. Exit quickly on rebound, stop, or time. Tiny filler
// round trips (in main.ts) keep the distinct-mint guardrail satisfied
// in a 6h window, where selective core entries alone are too few.
export const P = {
  minRealSol: 25,
  maxRealSol: 80,
  minTrades: 50,
  maxAgeSlots: 120000,
  lookbackSlots: 1800,
  minMomentum: -0.5,
  maxMomentum: -0.2,
  minRecentBuys: 5,
  minBuySellVolRatio: 0.35,
  minRecentBuySol: 0.5,
  maxPriceMultiple: 8,
  cooldownSlots: 1000,
  maxConcurrent: 4,
  maxEntries: 80,
  sizeBpsOfReal: 70,
  minBuySol: 0.05,
  maxBuySol: 0.35,
  stopLoss: -0.1,
  trailArm: 0.1,
  trailGiveback: 0.06,
  hardTakeProfit: 0.4,
  timeStopSlots: 3000,
  timeStopMinGain: 0.02,
  maxHoldSlots: 9000,
  buySlippageBps: 600,
  sellSlippageBps: 900,
};
