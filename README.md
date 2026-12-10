# BTC Ledger bot — make.fun entry (not yet submitted)

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

Range-breakout trend follower for make.fun's "BTC Ledger" competition
($50 prize, top 3 split $30/$14/$6). Starts with 1.0 BTC paper, trades ETH,
SOL and RAY against BTC on 15-minute candles. See STRATEGY.md for the full
reasoning and the practice-window numbers.

## Run it

```sh
node main.ts < candles.jsonl
```

One JSON candle per line on stdin, one decision per line on stdout
(`{"action":"hold"}` / `{"action":"buy","pct":N}` / `{"action":"sell","pct":N}`).
Node 22+, standard library only, no network, deterministic.

## Practice-window result (kit dev data, 2026-12-01 → 2026-12-04)

Final BTC 1.07251, score 1.05013, worst drawdown 2.09%, 2 trades.
(Hold: 1.00000. Kit momentum baseline: 0.62089.)

---

<sub>Entered on [make.fun](https://make.fun/?ref=eager-owl-14&utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/bailin2001-alt/btc-ledger-keep-the-most/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/bailin2001-alt/btc-ledger-keep-the-most/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
