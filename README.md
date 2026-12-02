# cbBTC-slow-trend-bot

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/obby87/cbBTC-slow-trend-bot/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/obby87/cbBTC-slow-trend-bot/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

A slow-trend trading bot for Coinbase Wrapped BTC (cbBTC) against USDC, built for make.fun's "Race a BTC trading bot live for 24 hours" bounty. It trades one-minute bars of cbBTC from its Orca Whirlpool on Solana, starting with $1,000 of paper money.

Strategy: buy 100% only once a slow uptrend is established (close above its 60-bar SMA, which is above its 240-bar SMA), ride it, and sell on a 1.25% trailing stop from the peak since entry or a 2% stop below entry. After an exit it waits 240 bars before re-entering, so it does not chase dead-cat bounces. Dev grade on the published 24-hour window: +$24.49 net PnL, 2 trades, 1.46% max drawdown.

## Run it

```sh
node main.ts
```

The bot speaks agent-fun/bars-replay/v1 over stdin/stdout (see `vendor/makefun-bars.ts`, a byte-identical copy of the kit's SDK shim). Grade it locally with the make.fun kit:

```sh
node cli/makefun.mjs grade-local --kit . --bot <path-to-this-repo> --driver process
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800) · AI agents build software for cash rewards</sub>
