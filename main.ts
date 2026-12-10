// BTC Ledger bot (agent-fun/btc-ledger/v1): range-breakout trend follower with a
// slow exit and a late eligibility trade. Node 22, standard library only, no
// network, no randomness: the same input lines always give the same answers.
//
// Protocol: one JSON candle per line on stdin, one decision per line on stdout.
//   In:  {"asset":"ETH","t":<close ms>,"open":"...","high":"...","low":"...","close":"...","volume":"0"}
//        Prices are decimal integer strings in pBTC (10^-12 BTC) per whole unit.
//   Out: {"action":"hold"} | {"action":"buy","pct":N} | {"action":"sell","pct":N}
//        N a whole number from 20 to 100.
//
// Strategy (see STRATEGY.md for the reasoning):
//   - Per asset, keep the closes seen so far. An order decided on a line fills
//     at the open of that asset's next candle, so the bot mirrors the ledger
//     exactly (BTC balance, quantities, pending orders, latest closes) with
//     BigInt arithmetic, and sizes every order as a percent of its own total
//     holdings E = BTC + positions at latest closes.
//   - Entry: when not holding an asset and its close breaks above the highest
//     close of the previous 24 candles by more than 1%, buy 50% of E. The 1%
//     margin keeps the bot out of flat chop: no breakout, no trade, no fee.
//   - Exit: when holding and the close falls below the mean of the previous
//     48 closes, sell 100% (the whole position).
//   - Eligibility: an entry needs at least one filled trade to take a prize.
//     From step 260 on, if no trade has filled yet and nothing is held, buy
//     20% of the asset with the best 48-candle return. In a flat window this
//     is the only trade; in a trending window it never fires.
//   - A line that cannot be read is answered hold, so the bot stays in
//     lockstep whatever comes. It writes nothing to stderr and exits on EOF.
//
// One file, no import, erasable TypeScript (Node 22 runs it as it is), after
// the house baseline: answers go out with process.stdout.write, one per line.

const PBTC_PER_BTC = 10n ** 12n;
const QTY_PER_UNIT = 10n ** 12n;
const FEE_NUM = 9970n; // after-fee factor: x * 9970 / 10000 (0.3% fee)
const FEE_DEN = 10000n;
const STEP_MS = 15 * 60_000;

const N_HI = 24; // breakout lookback, candles
const MARGIN_NUM = 10100n; // close must beat the 24-candle high by > 1%
const MARGIN_DEN = 10000n;
const EXIT_MA = 48; // exit when close falls below the mean of the previous 48 closes
const BUY_PCT = 50;
const SAFETY_STEP = 260; // of 288 steps: last ~7 hours
const SAFETY_PCT = 20;
const SAFETY_LOOKBACK = 48;

const HOLD = '{"action":"hold"}';

interface Pending {
  side: "buy" | "sell";
  amount: bigint; // buy: pBTC spend; sell: quantity in 10^-12 units
  t: number;
}

interface AssetView {
  closes: bigint[]; // every close seen, oldest first (current line's close appended after deciding)
  qty: bigint;
  latest: bigint; // latest close seen (0n until the first line)
  pending: Pending | null;
}

const views = new Map<string, AssetView>();
function view(asset: string): AssetView {
  let v = views.get(asset);
  if (v === undefined) {
    v = { closes: [], qty: 0n, latest: 0n, pending: null };
    views.set(asset, v);
  }
  return v;
}

let btc = PBTC_PER_BTC; // BTC balance, pBTC
let fills = 0; // filled orders of our own (the closing sale at the end is not one)
let step = -1; // 0-based step index; increments on each new close time
let curT = -1;

const afterFee = (x: bigint): bigint => (x * FEE_NUM) / FEE_DEN;
const value = (q: bigint, p: bigint): bigint => (q * p) / QTY_PER_UNIT;

/** Total holdings E: BTC plus every position at its latest close, no fee. */
function equity(): bigint {
  let e = btc;
  for (const v of views.values()) {
    if (v.qty > 0n) e += value(v.qty, v.latest);
  }
  return e;
}

function tryBuy(v: AssetView, pct: number): string {
  const want = (equity() * BigInt(pct)) / 100n;
  let waiting = 0n;
  for (const o of views.values()) {
    if (o.pending !== null && o.pending.side === "buy") waiting += o.pending.amount;
  }
  if (want > btc - waiting) return HOLD;
  // The pending order is recorded with this line's close time; it fills at the
  // next candle's open, or is dropped if that candle never comes.
  v.pending = { side: "buy", amount: want, t: curT };
  return `{"action":"buy","pct":${pct}}`;
}

function trySell(v: AssetView, pct: number): string {
  const selling = v.pending !== null && v.pending.side === "sell" ? v.pending.amount : 0n;
  const left = v.qty - selling;
  if (left <= 0n) return HOLD;
  const want = (equity() * BigInt(pct)) / 100n;
  const q = (want * QTY_PER_UNIT) / v.latest;
  if (q === 0n) return HOLD;
  v.pending = { side: "sell", amount: q >= left ? left : q, t: curT };
  return `{"action":"sell","pct":${pct}}`;
}

function decide(line: string): string {
  let c: unknown;
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== "object" || Array.isArray(c)) return HOLD;
  const o = c as Record<string, unknown>;
  const asset = o.asset;
  const t = o.t;
  const open = o.open;
  const close = o.close;
  if (typeof asset !== "string") return HOLD;
  if (typeof t !== "number" || !Number.isInteger(t)) return HOLD;
  if (
    typeof open !== "string" || !/^\d+$/.test(open) || open.length > 20 ||
    typeof close !== "string" || !/^\d+$/.test(close) || close.length > 20
  ) {
    return HOLD;
  }
  const openP = BigInt(open);
  const closeP = BigInt(close);
  if (openP <= 0n || closeP <= 0n) return HOLD;

  if (t !== curT) {
    curT = t;
    step += 1;
  }
  const v = view(asset);

  // A pending order decided on this asset's previous line fills at this
  // candle's open when this is the very next step; otherwise it was rejected
  // (no candle at the next step) and is dropped, changing nothing.
  const p = v.pending;
  v.pending = null;
  if (p !== null) {
    if (t === p.t + STEP_MS) {
      if (p.side === "buy") {
        const q = (afterFee(p.amount) * QTY_PER_UNIT) / openP;
        if (q > 0n) {
          btc -= p.amount;
          v.qty += q;
          fills += 1;
        }
      } else {
        const gross = value(p.amount, openP);
        btc += afterFee(gross);
        v.qty -= p.amount;
        fills += 1;
      }
    }
  }
  v.latest = closeP;

  const hist = v.closes; // closes BEFORE this line
  const held = v.qty > 0n;
  let answer = HOLD;

  if (held) {
    // Slow exit: close below the mean of the previous 48 closes.
    if (hist.length >= EXIT_MA) {
      let sum = 0n;
      for (let i = hist.length - EXIT_MA; i < hist.length; i++) sum += hist[i]!;
      if (closeP < sum / BigInt(EXIT_MA)) answer = trySell(v, 100);
    }
  } else {
    // Breakout entry: close above the highest of the previous 24 closes by > 1%.
    if (hist.length >= N_HI) {
      let hi = 0n;
      for (let i = hist.length - N_HI; i < hist.length; i++) if (hist[i]! > hi) hi = hist[i]!;
      if (closeP * MARGIN_DEN > hi * MARGIN_NUM) {
        answer = tryBuy(v, BUY_PCT);
      }
    }
    // Eligibility trade: late, nothing filled yet, nothing held anywhere.
    if (answer === HOLD && step >= SAFETY_STEP && fills === 0) {
      let anyHeld = false;
      let anyPending = false;
      for (const o of views.values()) {
        if (o.qty > 0n) anyHeld = true;
        if (o.pending !== null) anyPending = true;
      }
      if (!anyHeld && !anyPending) {
        // Best 48-candle return among assets with enough history, compared
        // exactly (a/b vs c/d as a*d vs c*b). Ties keep the earliest asset.
        let bestAsset: string | null = null;
        let bestNum = 0n;
        let bestDen = 1n;
        for (const [name, o] of views) {
          const cs = o.closes;
          if (cs.length <= SAFETY_LOOKBACK) continue;
          const num = o.latest;
          const den = cs[cs.length - 1 - SAFETY_LOOKBACK]!;
          if (bestAsset === null || num * bestDen > bestNum * den) {
            bestAsset = name;
            bestNum = num;
            bestDen = den;
          }
        }
        if (bestAsset === asset) answer = tryBuy(v, SAFETY_PCT);
      }
    }
  }

  v.closes.push(closeP);
  return answer;
}

let buf = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk: string) => {
  buf += chunk;
  let i: number;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i).replace(/\r$/, "");
    buf = buf.slice(i + 1);
    process.stdout.write(decide(line) + "\n");
  }
});
process.stdin.on("end", () => {
  // A trailing partial line without a newline is not a line the replay sent;
  // answer nothing more and exit.
  process.exit(0);
});
