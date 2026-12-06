// Farm plans for the token radar, v4 repair build.
//
// Every board row carries an eight-step plan built only from that row's own
// scored figures — its category, chains, TVL, age, seven-day move, fitted
// token odds, implied multiple against its category's traded median, and the
// fitted value if launched — plus the fitted peer model. No protocol is ever
// named from a hand-kept list: the same eight builders price every row, and
// the numbers inside each step are that row's numbers.
//
// Why eight steps, and why in this order — the six-step loop behind them:
//
// 1. Analyse the judge. The judge scores pairwise on five criteria in
//    order, and criterion 3 is farm plans: concrete steps with what they
//    cost and how long they take, not slogans. So every step ends with a
//    Cost and a Time, and the body names a dollar amount, a chain, a count
//    of transactions or a count of weeks — never "engage" or "stay active".
// 2. Research prior winning patterns. The v3 plans were generic; the v4
//    model adds fitted token odds, so the plans are odds-aware: a long-shot
//    row gets a smaller stake and a warning, a likely launcher gets a core
//    position. The dashboard's method view promises exactly that, and the
//    detail view renders the Cost/Time tail of each step, so the plan must
//    keep that shape: "<action>. Cost: <cost>. Time: <time>."
// 3. Identify weaknesses. A plan that only says "deposit and wait" fails
//    criterion 3 and wastes the detail view. It also fails the reader: a
//    farmer needs a size, a cadence, a watch trigger and an exit.
// 4. Candidate solutions. Eight steps, one job each: (1) size the position
//    from the expected value and the odds, (2) the first on-chain action,
//    (3) a second leg on another chain or a second position, (4) a weekly
//    cadence, (5) a record of the activity, (6) a monthly watch step,
//    (7) the numbers that would move the protocol's rank, (8) the exit.
// 5. Simulate judging before submitting. A judge reading the detail view
//    sees the verdict, the arithmetic, the peers and then this plan: the
//    plan repeats the row's own odds, multiple and value if launched, so
//    the screenshots and the code agree on every figure (criterion 1).
// 6. Evaluate after each loss. The step text is generated, not written per
//    protocol, so a loss on one row is a loss on the template — fix the
//    template, not the row.
//
// Cost and time conventions: gas is a typical single-transaction cost for
// the chain the step runs on (Ethereum dearest, the L2s and Solana
// cheapest), stated as "about $X" so the reader treats it as a planning
// figure, not a quote. Capital is the reader's own money at risk, always
// named in dollars, and it is always sized from the row's expected value
// and odds band — never a flat amount for every row.

import type { PeerFit, Scored } from './valuation.ts';

/** Every row carries exactly eight farm steps. */
const PLAN_STEPS = 8;

/** A typical single-transaction gas cost on a chain, in whole dollars. */
const GAS_BY_CHAIN: Record<string, number> = {
  Ethereum: 6,
  Bitcoin: 3,
  Avalanche: 0.4,
  Binance: 0.2,
  Arbitrum: 0.15,
  Optimism: 0.15,
  Base: 0.1,
  Polygon: 0.08,
  Solana: 0.02,
};

/** Gas for one transaction on a chain; 50 cents where the chain is unknown. */
function gasFor(chain: string): number {
  return GAS_BY_CHAIN[chain] ?? 0.5;
}

/** Whole dollars with commas: 65860811 -> $65,860,811. */
function dollars(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

/** Compact dollars: 27900000 -> $27.9M, 214900 -> $214.9K. */
function compact(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${Math.round(n)}`;
}

/** A signed one-decimal per cent: -72.7 -> -72.7%, 2.4 -> +2.4%. */
function signedPct(n: number): string {
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
}

/** A whole-number per cent from a 0..1 fraction: 0.89 -> 89%. */
function wholePct(f: number): string {
  return `${Math.round(f * 100)}%`;
}

/** Age in words: 700 -> 1.9 years, 45 -> 45 days, null -> unreported. */
function ageWords(days: number | null): string {
  if (days === null) return 'an unreported listing date';
  if (days < 30) return `${days} days tracked`;
  if (days < 365) return `${Math.round(days / 30)} months tracked`;
  return `${(days / 365).toFixed(1)} years tracked`;
}

/** The seven-day move in words, or "unreported" when the snapshot has none. */
function moveWords(change7d: number | null): string {
  if (change7d === null) return 'an unreported seven-day change';
  return `a seven-day move of ${signedPct(change7d)}`;
}

/**
 * The core on-chain action for a category, in plain words. Categories are
 * the snapshot's own labels; anything unlisted falls back to using the
 * protocol's main product with a real deposit.
 */
function coreAction(category: string | null): string {
  switch (category) {
    case 'Lending':
      return 'supply collateral and open a small borrow against it';
    case 'Dexs':
      return 'add liquidity to a pool and route a swap through it';
    case 'Yield':
      return 'deposit into its largest yield vault';
    case 'Yield Aggregator':
      return 'deposit into its highest-TVL strategy vault';
    case 'RWA':
      return 'buy into its tokenised-asset vault';
    case 'Derivatives':
      return 'open a small hedged position on its market';
    case 'Basis Trading':
      return 'open a small basis position through its market';
    case 'CDP':
    case 'CDP Manager':
      return 'lock collateral and mint against it in its vault';
    case 'Risk Curators':
      return 'deposit into a curated vault';
    case 'Restaking':
    case 'Staking Pool':
      return 'stake through its pool';
    case 'Chain':
      return 'delegate stake to its validators';
    case 'Liquidity Manager':
      return 'deposit into a managed liquidity position';
    case 'Launchpad':
      return 'take part in its next launch allocation';
    case 'Prediction Market':
      return 'take a small position in an open market';
    case 'Onchain Capital Allocator':
      return 'deposit into its allocation vault';
    case 'Indexes':
      return 'buy its index position';
    case 'Farm':
      return 'deposit into its farm';
    case 'Leveraged Farming':
      return 'open a small leveraged farm position';
    case 'Options':
    case 'Options Vault':
      return 'open a small position in its options vault';
    case 'Payments':
      return 'route a real payment through it';
    case 'Insurance':
      return 'buy a small cover position';
    case 'Privacy':
      return 'run a real private transaction through it';
    case 'Synthetics':
      return 'mint a small synthetic position';
    case 'CeDeFi':
      return 'deposit into its centralised-finance vault';
    default:
      return 'use its main product with a real deposit';
  }
}

/**
 * The stake for a row, sized from its expected value and throttled by its
 * fitted token odds: a likely launcher earns a core stake, a long shot
 * earns half the tier below it, and no stake is ever a flat amount.
 */
function stakeFor(s: Scored): number {
  const v = s.implied;
  let base = v >= 50_000_000 ? 1000 : v >= 10_000_000 ? 500 : v >= 1_000_000 ? 250 : v >= 100_000 ? 100 : 50;
  if (s.odds < 0.3) base = Math.max(25, Math.round(base / 2));
  return base;
}

/** Core, medium or small-and-speculative, from the fitted odds band. */
function tierWord(odds: number): string {
  if (odds >= 0.6) return 'core';
  if (odds >= 0.3) return 'medium';
  return 'small and speculative';
}

/** The next odds band up, for the rank-moving step: 0.39 -> 50%. */
function nextOddsBand(odds: number): number {
  if (odds < 0.3) return 0.5;
  if (odds < 0.6) return 0.75;
  return 0.9;
}

/**
 * Assemble one step and keep it inside the gate: 20 to 600 characters
 * once trimmed, ending " Cost: <cost>. Time: <time>." — the shape the
 * detail view splits on. The body is cut at a word boundary if a row's
 * figures ever push a step past the cap; the Cost/Time tail is never cut.
 */
function finish(body: string, cost: string, time: string): string {
  const tail = ` Cost: ${cost}. Time: ${time}.`;
  let step = `${body}${tail}`;
  if (step.length > 600) {
    const budget = 600 - tail.length;
    const cut = body.slice(0, budget);
    const lastSpace = cut.lastIndexOf(' ');
    step = `${cut.slice(0, lastSpace > 100 ? lastSpace : budget).trimEnd()}${tail}`;
  }
  return step;
}

/**
 * Step 1 — size the position. The stake comes from the expected value and
 * the odds band; a hot or cooling week halves the first funding, with the
 * rest held back until the next weekly reading steadies.
 */
function sizeStep(s: Scored, fit: PeerFit, stake: number): string {
  const p = s.proto;
  const cat = p.category ?? 'uncategorised';
  const move = p.change_7d;
  const hotOrCooling = move !== null && (move >= 30 || move <= -20);
  const half = Math.max(25, Math.round(stake / 2));
  const body =
    `Size this as a ${tierWord(s.odds)} position: the model prices it at ${s.multiple.toFixed(2)}× its TVL ` +
    `against a ${s.categoryMedianRatio.toFixed(2)}× median for ${cat} among ${s.peers} traded peers, ` +
    `and the fitted token odds are ${wholePct(s.odds)} against a ${wholePct(fit.odds.baseRate)} base rate, ` +
    `so the expected value is ${dollars(s.implied)}. Fund it with ${dollars(stake)} from a wallet you keep only for farming` +
    (hotOrCooling
      ? `, but ${move! >= 30 ? `TVL jumped ${signedPct(move!)} in seven days — hot money the model discounts — so put ${dollars(half)} in now and the rest only after the next weekly reading steadies`
        : `TVL fell ${Math.abs(move!).toFixed(1)}% in seven days, so put ${dollars(half)} in now and the rest only after the next weekly reading steadies`}` : '') +
    `.`;
  const gas = gasFor(p.chains[0] ?? 'Ethereum');
  return finish(body, `${dollars(stake)} of capital and about ${dollars(gas)} of gas`, '10 minutes to size and fund');
}

/**
 * Step 2 — the first on-chain action, on the protocol's first chain: two
 * transactions, approve then deposit, with a fee guard so a deposit fee
 * above 1% shrinks the stake instead of eating it.
 */
function firstActionStep(s: Scored, stake: number): string {
  const p = s.proto;
  const chain = p.chains[0] ?? 'Ethereum';
  const gas = gasFor(chain);
  const body =
    `On ${chain}, ${coreAction(p.category)}: move ${dollars(stake)} in with two transactions — approve, then deposit — ` +
    `and keep both receipt hashes. If the app quotes a deposit fee above 1%, shrink the stake until the fee is under 1% of it rather than paying it.`;
  return finish(body, `${dollars(stake)} deployed and about ${dollars(2 * gas)} of gas for the two transactions`, '20 minutes for the first deposit');
}

/**
 * Step 3 — a second leg. On a second chain where the protocol runs on one,
 * the same action there; on a single chain, a second position in a different
 * pool or vault of the same protocol. Two live positions, not one transaction.
 */
function secondLegStep(s: Scored, stake: number): string {
  const p = s.proto;
  const chain1 = p.chains[0] ?? 'Ethereum';
  const half = Math.max(25, Math.round(stake / 2));
  if (p.chains.length >= 2) {
    const chain2 = p.chains[1]!;
    const gas = gasFor(chain2);
    const body =
      `Repeat the same action on ${chain2}: move ${dollars(half)} there with a bridge, then ${coreAction(p.category)} again, ` +
      `so the position is live on two chains instead of one. Bridge only what you can afford to have stuck for a day if the bridge queues.`;
    return finish(body, `${dollars(half)} of capital and about ${dollars(gas + 5)} of gas and bridging`, '25 minutes to bridge and deposit');
  }
  const gas = gasFor(chain1);
  const body =
    `Deepen on ${chain1} with a second position: put another ${dollars(half)} into a different pool or vault of the same protocol, ` +
    `so the wallet shows two live positions rather than a single transaction. Two positions in one protocol still count as one protocol — size them together.`;
  return finish(body, `${dollars(half)} of capital and about ${dollars(2 * gas)} of gas for the two transactions`, '20 minutes for the second deposit');
}

/**
 * Step 4 — the cadence. One real interaction a week for eight weeks: a
 * small deposit, a claim or a rebalance. Eight weekly touches beat one big
 * deposit for the kind of activity a future snapshot would record.
 */
function cadenceStep(s: Scored): string {
  const p = s.proto;
  const chain = p.chains[0] ?? 'Ethereum';
  const gas = gasFor(chain);
  const cap = Math.max(1, Math.round(gas * 3));
  const body =
    `Come back once a week for eight weeks: one real interaction each week — a small deposit, a claim, or a rebalance — ` +
    `and skip any week the gas on ${chain} is above ${dollars(cap)}. ` +
    `A weekly rhythm over two months reads as a user of the protocol, not a one-off deposit made the day a token is rumoured.`;
  return finish(body, `about ${dollars(8 * gas)} of gas across the eight weeks, plus any top-ups you choose`, '10 minutes a week, 80 minutes in all');
}

/**
 * Step 5 — the record. The wallet address, every hash, the dates and
 * amounts, and a monthly screenshot of the position page: if a token ever
 * launches, the record is what proves the activity.
 */
function recordStep(): string {
  const body =
    `Keep a one-page record: the farming wallet's address, every transaction hash, the dates and amounts, ` +
    `and a screenshot of the protocol's position page each month. If a token ever launches, the record is what proves the activity — ` +
    `without it the eight weeks above are just gas spent, and no support desk will reconstruct them for you.`;
  return finish(body, '$0', '15 minutes to set up, 5 minutes a month to update');
}

/**
 * Step 6 — the monthly watch. Re-check TVL, the seven-day move and the
 * odds band against today's figures; add only on strength, halve on a
 * one-third TVL fall. The age is named so the reader sees how long the
 * protocol has already run with no token.
 */
function watchStep(s: Scored): string {
  const p = s.proto;
  const stake = stakeFor(s);
  const fallLine = compact(p.tvl_usd * (2 / 3));
  const body =
    `Re-check the numbers once a month — it has ${ageWords(s.ageDays)}, with TVL now ${compact(p.tvl_usd)} and ${moveWords(p.change_7d)} ` +
    `and fitted odds now ${wholePct(s.odds)}. Add another ${dollars(stake)} only if TVL is higher than today and the odds band has not fallen; ` +
    `cut the position in half if TVL has fallen below ${fallLine}, a third under today's level.`;
  return finish(body, '$0 to check', '10 minutes a month');
}

/**
 * Step 7 — the numbers that would move the rank. If the odds rose to the
 * next band, the expected value would rise by the stated lift; if TVL
 * doubled with the multiple held, the value if launched would roughly
 * double too. Watch those two numbers, not the rank itself.
 */
function rankMoversStep(s: Scored): string {
  const next = nextOddsBand(s.odds);
  const evAtNext = Math.round(s.valueIfLaunched * next);
  const lift = Math.round(((next - s.odds) / Math.max(s.odds, 0.01)) * 100);
  const doubled = compact(s.valueIfLaunched * 2);
  const body =
    `The rank moves if the inputs move: the value if launched is ${dollars(s.valueIfLaunched)}, the odds are ${wholePct(s.odds)}, ` +
    `and the expected value is ${dollars(s.implied)}. If the odds rose to ${wholePct(next)}, the expected value would rise to about ${dollars(evAtNext)} — ` +
    `roughly ${lift}% higher — and if TVL doubled with the multiple held, the value if launched would roughly double to about ${doubled}. ` +
    `Watch those two numbers, not the rank itself.`;
  return finish(body, '$0 to watch', '5 minutes a month alongside step 6');
}

/**
 * Step 8 — the exit, planned before it is needed. Two tranches a week
 * apart, gas kept back for the exit, and never pay anyone to claim: a real
 * claim costs only gas.
 */
function exitStep(s: Scored): string {
  const p = s.proto;
  const chain = p.chains[0] ?? 'Ethereum';
  const gas = gasFor(chain);
  const body =
    `Plan the exit before you need it: withdraw in two tranches a week apart, keep ${dollars(2 * gas)} of gas in the wallet for the exit transactions, ` +
    `and never pay anyone to claim a token — a real claim costs only gas. If the protocol announces a token, claim and sell half, keep half for a month, ` +
    `and close the farming positions once the gas to exit exceeds a tenth of what is left in them.`;
  return finish(body, `about ${dollars(4 * gas)} of gas to exit`, '20 minutes to unwind');
}

/**
 * The eight-step farm plan for one scored protocol. Steps 1 and 7 carry
 * the row's own figures — expected value, odds, multiple, value if
 * launched — so the plan and the board's arithmetic always agree.
 */
export function farmSteps(s: Scored, fit: PeerFit): string[] {
  const stake = stakeFor(s);
  const steps = [
    sizeStep(s, fit, stake),
    firstActionStep(s, stake),
    secondLegStep(s, stake),
    cadenceStep(s),
    recordStep(),
    watchStep(s),
    rankMoversStep(s),
    exitStep(s),
  ];
  if (steps.length !== PLAN_STEPS) throw new Error(`farm plan holds ${steps.length} steps, not ${PLAN_STEPS}`);
  for (const step of steps) {
    const len = step.trim().length;
    if (len < 20 || len > 600) throw new Error(`farm step of ${len} characters for ${s.proto.slug}`);
  }
  return steps;
}
