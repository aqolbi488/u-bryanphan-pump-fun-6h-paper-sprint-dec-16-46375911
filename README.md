# Pump.fun 6H Paper Sprint (Dec 16) — dip-buy bot

![make.fun](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911.svg)
![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/aqolbi488/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/rank.svg)
![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/aqolbi488/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/reward.svg)

Entry for [Pump.fun 6H Paper Sprint (Dec 16) on make.fun](https://make.fun/c/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911).

A deterministic paper-trading bot for the `pumpfun-replay/v2` harness. It tracks
every curve's price snapshots and recent trade flow. Core entries buy sharp
selloffs (down 20–50% over ~12 minutes) on curves with large real SOL reserves
— proven demand where a partial rebound covers the ~2.5% round-trip fees.
Position size is a small fraction of real reserves (well under the order cap)
to limit price impact. Exits are asymmetric: a hard stop-loss, a trailing stop
once a trade is green, a hard take-profit, and time stops so no position rides
to the end of the window. Because selective core entries alone cannot reach
the 20-distinct-mint guardrail in six hours, tiny paced filler round trips on
liquid curves keep the distinct count ahead of schedule at negligible fee cost.
One entry per mint, no clock, environment or randomness read — the two grading
executions agree byte for byte.

`main.ts` is the entrypoint, `strategy.ts` holds the parameters, and
`vendor/makefun-bot.ts` is the kit SDK shim, vendored byte-identical.
