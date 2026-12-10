# Strategy: range-breakout trend follower

## The game

Score = final BTC × (1 − worst drawdown), on 288 fifteen-minute candles of
ETH, SOL and RAY quoted in BTC. Every trade pays 0.3% and must be at least
20% of total holdings, and fills land at the *next* candle's open. Two facts
drive every choice below:

1. **Drawdown is half the score.** A bot that gains 9% while suffering a 10%
   drawdown scores ~0.98 — worse than never trading (1.00). Avoiding
   drawdown matters as much as catching return.
2. **Fees punish churn.** The kit's own momentum baseline (buy every up
   candle, sell every down candle) makes 440 trades on the practice window
   and scores 0.62. Every round trip costs 0.6% plus the open-vs-close slip.

## Rules

- **Entry (breakout with a margin).** When not holding an asset, buy 50% of
  total holdings only if its close breaks above the highest close of the
  previous 24 candles (6 hours) by more than 1%. The 1% margin is the whole
  point: in flat chop the fast/slow moving-average cross fires constantly
  and bleeds fees, while a 1% break above a 6-hour high only happens on a
  real move. No breakout, no trade, no fee.
- **Exit (slow).** When holding, sell 100% only if the close falls below the
  mean of the previous 48 closes (12 hours). Fast exits were tested and
  rejected: they turn every pullback into a round trip. The position is
  allowed to breathe; the 48-close mean only lets go once the trend has
  genuinely turned.
- **Sizing.** Orders are sized as a percent of total holdings E (BTC balance
  + positions at latest closes), which the bot mirrors exactly with BigInt
  arithmetic — it tracks its own fills, pending orders and latest closes, so
  its E matches the replay's. 50% per asset means at most ~87% deployed
  across three assets, leaving BTC in reserve and capping the drawdown any
  one asset can inflict.
- **Eligibility trade.** An entry needs at least one filled trade to take a
  prize. From step 260 (last ~7 hours), if no trade has filled yet and
  nothing is held, the bot buys 20% of the asset with the best 48-candle
  return. In a trending window this never fires; in a flat window it is the
  only trade, at minimum size.

## What it does not do

- No shorting (the protocol has no short side), no leverage, no
  cross-asset hedging. It is long-only in alts versus BTC.
- No float anywhere: prices are integer strings in pBTC, all arithmetic is
  BigInt, so two runs on the same candles give identical answers.
- No network, no clock, no randomness. The decision depends only on the
  candles seen so far.

## Practice-window results (kit dev data, 2026-12-01 → 2026-12-04)

| bot | final BTC | score | worst DD | trades |
| --- | --- | --- | --- | --- |
| hold (no trades) | 1.00000 | 1.00000 | 0.00% | 0 |
| kit momentum baseline | 0.78797 | 0.62089 | 21.20% | 440 |
| MA 8/48 crossover, buy 50% | 1.04925 | 1.00597 | 4.12% | 18 |
| **this bot** | **1.07251** | **1.05013** | **2.09%** | **2** |

The practice window was flat for ~60 hours, then all three alts rallied
7–10% against BTC in the last 12 hours. This bot sat out the chop, bought
the breakout, and held it to the end. The 2.09% drawdown is the rally's own
pullback while holding.

Robustness checks (same code, other windows): first half of practice
0.99–1.00 (no trade — safe), time-reversed practice (alts falling)
1.00 (no trade — safe, safety trade fires only in the flat/no-trade case),
seeded random-walk flat windows ~0.99 with the safety trade guaranteeing at
least one filled trade. The parameters are not a knife-edge: margins
1.0–1.2%, buy 40–60%, lookbacks 24–48 and exit means 48–96 all give the
same practice score (same two breakout trades).
