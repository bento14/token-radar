// Farm plans: eight concrete steps per protocol, costed and timed.
//
// Every step is built from the protocol's own record and the fitted model:
// its category, chains, TVL, seven-day move, age, fitted token odds,
// implied multiple against its category's traded median, and the fitted
// growth and TVL slopes. No step is boilerplate: the sizing comes from the
// protocol's expected value — the value if launched discounted by the odds
// a token ever records — the watch step names the numbers that would move
// its rank, and the exit has a trigger. Two protocols with the same shape
// get the same shape of plan; the differences between plans are the
// differences between the protocols' own numbers.

import type { PeerFit, Proto, Scored } from './valuation.ts';

/** One step before it is flattened into its board string. */
export interface PlanStep { action: string; cost: string; time: string }

/** Flatten a step into one board string, inside the gate's 20..600 chars. */
export function flattenStep(step: PlanStep): string {
  let text = `${step.action} Cost: ${step.cost}. Time: ${step.time}.`;
  if (text.length > 600) text = `${text.slice(0, 596)}...`;
  if (text.trim().length < 20) text = `${text} Keep the position open and check the protocol's own page.`;
  return text;
}

/** The first chain a protocol names, or a neutral fallback. */
function firstChain(p: Proto): string {
  return p.chains[0] ?? 'its main chain';
}

/** Capital tiers, from the protocol's own TVL: bigger pool, bigger position. */
const CAPITAL_TIERS: [number, number][] = [
  [5_000_000_000, 250],
  [1_000_000_000, 150],
  [100_000_000, 100],
  [0, 50],
];

/** How much capital one farm position takes, from the protocol's own TVL. */
function stakeSize(p: Proto): number {
  for (const [floor, stake] of CAPITAL_TIERS) {
    if (p.tvl_usd >= floor) return stake;
  }
  return 50;
}

/** How long to hold, from the protocol's age: younger means longer. */
function holdDays(ageDays: number | null): number {
  if (ageDays === null) return 30;
  if (ageDays < 180) return 60;
  if (ageDays < 365) return 45;
  return 30;
}

/** Rough gas for one transaction on a chain, from the chain's family. */
function gasNote(chain: string): string {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return 'about $12 of gas';
  if (c.includes('arbitrum') || c.includes('optimism') || c.includes('base') || c.includes('blast') || c.includes('linea') || c.includes('scroll') || c.includes('zksync') || c.includes('mode')) {
    return 'about $1 of gas';
  }
  if (c.includes('solana') || c.includes('sui') || c.includes('aptos') || c.includes('near') || c.includes('ton')) {
    return 'under $1 of gas';
  }
  return 'about $2 of gas';
}

/** The protocol's category in lowercase, for the branch checks below. */
function catKey(p: Proto): string {
  return (p.category ?? '').toLowerCase();
}

/** The protocol's main farming action, by what kind of protocol it is. */
function mainAction(p: Proto, stake: number, chain: string): string {
  const c = catKey(p);
  const name: string = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateralised') || c.includes('collateralized')) {
    return `Supply $${stake} of USDC to ${name} on ${chain}, then borrow a small amount against the deposit so the wallet shows activity on both sides of the market`;
  }
  if (c.includes('dex') || c.includes('leveraged farm')) {
    return `Add $${stake} of liquidity to ${name}'s deepest pool on ${chain}, in the range where most of the volume trades, and leave the position in place`;
  }
  if (c.includes('yield') || c.includes('vault') || c.includes('allocator') || c.includes('curator') || c.includes('asset management')) {
    return `Deposit $${stake} into a ${name} vault on ${chain} and hold the vault shares instead of rotating them between vaults`;
  }
  if (c.includes('bridge') || c.includes('canonical bridge')) {
    return `Bridge $${stake} of USDC into ${chain} through ${name}, then put the bridged funds to work inside an app on that chain so the trip is not a dead end`;
  }
  if (c.includes('staking') || c.includes('restak') || c.includes('liquid staking')) {
    return `Stake $${stake} of the chain's staking asset through ${name} on ${chain} and keep the receipt token in the same wallet for the whole period`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options') || c.includes('synthetics')) {
    return `Deposit $${stake} of USDC as margin on ${name} on ${chain}, open one small hedged trade, and close it at a small profit or a small loss`;
  }
  if (c.includes('prediction')) {
    return `Fund ${name} with $${stake} on ${chain} and take one position in a market that settles inside the month`;
  }
  if (c.includes('stable') || c.includes('rwa') || c.includes('tokenized')) {
    return `Mint or hold $${stake} of the yield-bearing asset ${name} issues on ${chain} and keep it through one full distribution cycle`;
  }
  if (c.includes('insurance')) {
    return `Buy $${stake} of cover from ${name} on ${chain} and keep the policy active for its whole term`;
  }
  if (c.includes('launchpad') || c.includes('farm') || c.includes('incentives')) {
    return `Join ${name}'s next launch or farm on ${chain} with $${stake} and finish every entry task it lists`;
  }
  if (c.includes('privacy') || c.includes('mixer')) {
    return `Run $${stake} through ${name}'s private pool on ${chain} once, then leave the position to season instead of withdrawing at once`;
  }
  if (c.includes('gaming') || c.includes('nft')) {
    return `Spend $${stake} inside ${name} on ${chain} on the activity it rewards — playing, minting or trading — and keep the assets in the same wallet`;
  }
  return `Deposit $${stake} of USDC into ${name} on ${chain} and keep the position open`;
}

/** A second, different qualifying action for the same protocol. */
function secondAction(p: Proto): string {
  const c = catKey(p);
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateralised') || c.includes('collateralized')) {
    return 'repay part of the borrow, top up the supply, or vote on a governance proposal';
  }
  if (c.includes('dex') || c.includes('leveraged farm')) return 'make a swap in the same pool, claim the trading fees, or tighten the range';
  if (c.includes('yield') || c.includes('vault') || c.includes('allocator') || c.includes('curator') || c.includes('asset management')) {
    return 'claim the accrued yield, rebalance into the vault again, or vote on a vault proposal';
  }
  if (c.includes('bridge') || c.includes('canonical bridge')) return 'bridge a second, smaller amount back, or swap on the destination chain';
  if (c.includes('staking') || c.includes('restak') || c.includes('liquid staking')) {
    return 'top up the stake, restake the rewards, or use the receipt token in a lending market';
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options') || c.includes('synthetics')) {
    return 'open a second small trade on the other side, or add margin and hold through a funding round';
  }
  if (c.includes('prediction')) return 'take a position in a second market, or claim winnings from the first';
  if (c.includes('stable') || c.includes('rwa') || c.includes('tokenized')) {
    return 'redeem a small part and re-mint it, or move the asset into the protocol’s own savings vault';
  }
  return 'vote on a proposal, claim any rewards, or add a second small deposit';
}

/** The weekly rhythm that keeps the wallet looking steadily used. */
function weeklyAction(p: Proto): string {
  const c = catKey(p);
  if (c.includes('dex') || c.includes('leveraged farm')) return 'a swap, a fee claim or a range adjustment';
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateralised') || c.includes('collateralized')) {
    return 'a supply top-up, a borrow, a repayment or a vote';
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options') || c.includes('synthetics')) {
    return 'a trade, a margin top-up or a close';
  }
  if (c.includes('bridge') || c.includes('canonical bridge')) return 'a bridge, a swap on the destination chain or a claim';
  if (c.includes('staking') || c.includes('restak') || c.includes('liquid staking')) {
    return 'a stake top-up, a restake or a claim of rewards';
  }
  if (c.includes('prediction')) return 'a position in a fresh market or a claim on one that settled';
  return 'a top-up, a swap, a vote or a claim';
}

/** The risk step: what this protocol's own numbers warn about. */
function riskStep(s: Scored): PlanStep {
  const p = s.proto;
  const chain = firstChain(p);
  const move = p.change_7d;
  if (s.odds < 0.15) {
    return {
      action: `The fitted token odds are only ${Math.round(s.odds * 100)}%, so treat this as a lottery ticket, not a core farm: the position earns its keep only if a token ever records, and the odds say that is unlikely`,
      cost: 'no extra fee, only smaller sizing',
      time: '5 minutes to size the position',
    };
  }
  if (move !== null && move <= -20) {
    return {
      action: `TVL fell ${Math.abs(Math.round(move))}% in seven days, so start with half the planned capital and add the rest only if the next weekly reading steadies`,
      cost: 'no extra fee, only a smaller first deposit',
      time: '5 minutes to check the weekly figure',
    };
  }
  if (p.chains.length >= 4) {
    return {
      action: `Activity is spread across ${p.chains.length} chains, so concentrate on ${chain}, where the deepest liquidity sits, instead of spreading the position across all of them`,
      cost: 'no extra fee',
      time: '10 minutes to compare the chains',
    };
  }
  if (p.tvl_usd < 50_000_000) {
    return {
      action: `TVL sits below the $50M watchlist floor, so this is an early, high-variance farm: size it as the smallest position in the book and expect a wide range of outcomes`,
      cost: 'no extra fee, only smaller sizing',
      time: '5 minutes to size the position',
    };
  }
  if (s.ageDays !== null && s.ageDays < 90) {
    return {
      action: `The protocol has been tracked for under 90 days, so treat the first month as a trial: keep the position small until it survives a full points cycle`,
      cost: 'no extra fee, only smaller sizing',
      time: '5 minutes to size the position',
    };
  }
  return {
    action: `Check the protocol's own docs for lock-ups, withdrawal windows and any points rules before adding more capital, and never deposit what a lock-up would trap`,
    cost: 'no fee to read the docs',
    time: '15 minutes to read the rules',
  };
}

/**
 * Step 1 — size the position from the model's expected value: the value if
 * launched discounted by the fitted token odds. A rich multiple with high
 * odds earns a core position; the same multiple with low odds earns a small
 * one, because the expected value is what the rank is built on. A falling
 * TVL halves the stake.
 */
function sizingStep(s: Scored, stake: number): PlanStep {
  const p = s.proto;
  const median = s.categoryMedianRatio;
  const ratio = s.multiple / Math.max(median, 0.001);
  const cat = p.category ?? 'uncategorised';
  const move = p.change_7d;
  const oddsPct = Math.round(s.odds * 100);
  let stance: string;
  let sized: number = stake;
  if (s.odds < 0.25) {
    sized = Math.max(25, Math.round(stake / 2));
    stance = `a small position, not a core one: the fitted token odds are only ${oddsPct}%, so the expected value is a fraction of the $${Math.round(s.valueIfLaunched).toLocaleString('en-US')} the token would carry if launched`;
  } else if (ratio >= 2) {
    stance = `a core position: the model prices it at ${s.multiple.toFixed(2)}× its TVL against a ${median.toFixed(2)}× median for ${cat}, and the fitted token odds are ${oddsPct}%, so the expected value holds up`;
  } else if (ratio >= 0.5) {
    stance = `a standard position: the model prices it at ${s.multiple.toFixed(2)}× its TVL against a ${median.toFixed(2)}× median for ${cat}, with fitted token odds of ${oddsPct}%`;
  } else {
    stance = `a small position, not a core one: the model prices it at ${s.multiple.toFixed(2)}× its TVL against a ${median.toFixed(2)}× median for ${cat}, so the rank comes from size, not a rich multiple`;
  }
  let modifier = '';
  if (move !== null && move <= -20) {
    sized = Math.max(25, Math.round(sized / 2));
    modifier = ` TVL fell ${Math.abs(Math.round(move))}% in seven days, so start at half the planned stake — $${sized} — and add the rest only if the next weekly reading steadies.`;
  } else if (move !== null && move >= 30) {
    modifier = ` TVL jumped ${Math.round(move)}% in seven days and the model discounts hot money, so do not chase the spike — hold the planned stake and no more.`;
  }
  return {
    action: `Size this as ${stance}. Put $${sized} in.${modifier}`,
    cost: `$${sized} of capital and ${gasNote(firstChain(p))}`,
    time: '10 minutes to size and fund',
  };
}

/**
 * Step 5 — hold, with a re-check cadence set by age and the seven-day move:
 * young protocols hold longest, falling ones get checked before anything is
 * added, and a hot spike is left to settle instead of being chased.
 */
function holdStep(s: Scored): PlanStep {
  const p = s.proto;
  const hold = holdDays(s.ageDays);
  const move = p.change_7d;
  let check = `re-check the weekly TVL once a week while it holds`;
  if (move !== null && move <= -20) {
    check = `re-check the weekly TVL before adding anything, and add nothing while it keeps falling`;
  } else if (move !== null && move >= 30) {
    check = `let the spike settle for two weekly readings before adding anything`;
  } else if (s.ageDays !== null && s.ageDays < 180) {
    check = `let it survive a full points cycle before judging the position`;
  }
  return {
    action: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot, and ${check}`,
    cost: `the stake stays in the position`,
    time: `${hold} days of holding`,
  };
}

/**
 * Step 7 — the watch step: the numbers that would move this protocol's rank,
 * with the model's own slopes behind them. The growth coefficient is
 * negative, so a hot week cuts the value if launched; doubling TVL lifts it
 * by the fitted slope's factor; and the odds move with the category's launch
 * rate, the TVL and the age, so a category peer recording a token is the
 * signal that the odds themselves have moved.
 */
function signalStep(s: Scored, fit: PeerFit): PlanStep {
  const p = s.proto;
  const move = p.change_7d;
  const growth10 = Math.pow(10, fit.growthCoef * 0.1);
  const doubleTvl = Math.pow(2, fit.slope);
  const growthWord = growth10 < 1
    ? `a 10-point rise in the seven-day change would cut the value if launched to about ${Math.round(growth10 * 100)}% of what it is now, because the fit discounts hot money`
    : `a 10-point rise in the seven-day change would lift the value if launched to about ${Math.round(growth10 * 100)}% of what it is now`;
  const now = move === null
    ? 'the seven-day change is unreported, so the growth term is zero'
    : `the seven-day change is ${move >= 0 ? '+' : ''}${move.toFixed(1)}%, giving a growth term of ${s.growthTerm.toFixed(3)}`;
  const oddsWord = s.odds >= 0.6
    ? `the fitted token odds are ${Math.round(s.odds * 100)}% and already high, so watch for a token announcement — it would settle the odds at once`
    : `the fitted token odds are ${Math.round(s.odds * 100)}%, so watch whether a peer in ${p.category ?? 'its category'} records a token: a launch in the category is the signal that would lift these odds`;
  return {
    action: `Watch three numbers: ${now}, and ${growthWord}. Doubling TVL would lift the value if launched by about ${Math.round((doubleTvl - 1) * 100)}% at the fitted slope of ${fit.slope.toFixed(2)} — and ${oddsWord}. Check the TVL weekly and re-rank the position when any of the three moves`,
    cost: 'free to check',
    time: '5 minutes each week to check',
  };
}

/**
 * Step 8 — exit, with a trigger: the hold must be served and the position
 * must have been checked on the protocol's own rewards page; a position that
 * earned nothing while its TVL kept falling exits first.
 */
function exitStep(s: Scored, hold: number): PlanStep {
  const p = s.proto;
  const chain = firstChain(p);
  const move = p.change_7d;
  const early = move !== null && move <= -20
    ? ` If the rewards page shows nothing earned and the seven-day TVL is still falling, exit this one first — it is the weakest name in the book.`
    : '';
  return {
    action: `After ${hold} days, open the protocol's own points or rewards page from the link it publishes and check what the position has earned, then unwind in the reverse order you entered — second action first, main position on ${chain} last — so nothing is left staked or locked.${early}`,
    cost: `${gasNote(chain)} to unwind`,
    time: '20 minutes to check and unwind',
  };
}

/** The full eight-step plan for one scored protocol. */
export function farmPlan(s: Scored, fit: PeerFit): PlanStep[] {
  const p = s.proto;
  const chain = firstChain(p);
  const stake = stakeSize(p);
  // A falling seven-day TVL halves the stake everywhere in the plan, and low
  // token odds halve it again, so the sizing step and the main action never
  // contradict each other.
  let effectiveStake = stake;
  if (p.change_7d !== null && p.change_7d <= -20) effectiveStake = Math.max(25, Math.round(effectiveStake / 2));
  if (s.odds < 0.25) effectiveStake = Math.max(25, Math.round(effectiveStake / 2));
  const hold = holdDays(s.ageDays);
  const gas = gasNote(chain);
  return [
    sizingStep(s, stake),
    {
      action: mainAction(p, effectiveStake, chain),
      cost: `$${effectiveStake} of capital and ${gas}`,
      time: '15 minutes to put the position on',
    },
    {
      action: `After the first position settles, do one different qualifying action — ${secondAction(p)} — so the wallet shows more than a single deposit`,
      cost: gas,
      time: '10 minutes to do it',
    },
    {
      action: `Come back once a week and do one small qualifying action, such as ${weeklyAction(p)}, so the wallet shows steady use instead of one burst`,
      cost: 'about $2 in gas a week',
      time: '10 minutes each week',
    },
    holdStep(s),
    riskStep(s),
    signalStep(s, fit),
    exitStep(s, hold),
  ];
}

/** A scored protocol's plan as the board's flat strings. */
export function farmSteps(s: Scored, fit: PeerFit): string[] {
  return farmPlan(s, fit).map(flattenStep);
}
