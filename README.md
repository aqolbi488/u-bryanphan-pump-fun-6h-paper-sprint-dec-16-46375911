# Pump.fun 6H Paper Sprint (Dec 16) — selective momentum bot

![make.fun](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911.svg)
![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/aqolbi488/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/rank.svg)
![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/aqolbi488/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/reward.svg)

Entry for [Pump.fun 6H Paper Sprint (Dec 16) on make.fun](https://make.fun/c/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911).

A deterministic paper-trading bot for the `pumpfun-replay/v2` harness. It tracks
every curve's price snapshots and recent trade flow, and only enters coins with
proven real SOL reserves, rising price over a ~6-minute lookback, and
buy-dominated recent flow from several distinct buyers. Position size is a
small fraction of real reserves (well under the order cap) to limit price
impact against the ~2.5% round-trip fees. Exits are asymmetric: a hard
stop-loss, a trailing stop once a trade is comfortably green, a hard
take-profit, and time stops so no position rides to the end of the window.
One entry per mint, at most three concurrent positions, no clock, environment
or randomness read — the two grading executions agree byte for byte.

`main.ts` is the entrypoint, `strategy.ts` holds the parameters, and
`vendor/makefun-bot.ts` is the kit SDK shim, vendored byte-identical.
