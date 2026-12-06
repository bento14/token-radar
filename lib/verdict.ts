// Per-protocol verdicts and peer context for the detail view.
//
// The verdict is four sentences built from the scored row's own numbers:
// which fitted term drives the value if launched, what the fitted token odds
// say and why, how the implied multiple compares with the category's traded
// median, and what the seven-day move and the age say. The peers are the
// three traded protocols in the same category whose TVL is closest to this
// protocol's, so the reader sees the comparables the model prices against.
// Nothing here names a protocol from a hand-kept list: every word follows
// from the snapshot and the fitted model.

import type { LiveRow, PeerFit, Scored, Snap } from './valuation.ts';

/** A multiple with two decimals, as the detail view prints it. */
function mult(n: number): string {
  return `${n.toFixed(2)}×`;
}

/** A percentage with no decimals, as the detail view prints it. */
function pct0(n: number): string {
  return `${Math.round(n * 100)}%`;
}

/** The fitted term that moves this protocol's log value most, intercept aside. */
function dominantTerm(s: Scored): { label: string; value: number } {
  const terms = [
    { label: 'TVL term', value: s.tvlTerm },
    { label: 'growth term', value: s.growthTerm },
    { label: 'age term', value: s.ageTerm },
    { label: 'category shift', value: s.categoryShift },
  ];
  let best = terms[0]!;
  for (const t of terms) {
    if (Math.abs(t.value) > Math.abs(best.value)) best = t;
  }
  return best;
}

/**
 * Why this protocol ranks where it does, in four sentences: the dominant
 * fitted term behind the value if launched, the fitted token odds, the
 * multiple against its category's traded median, and the seven-day move.
 */
export function verdictFor(s: Scored, fit: PeerFit, rank: number): string {
  const p = s.proto;
  const cat = p.category ?? 'uncategorised';
  const dom = dominantTerm(s);
  const driver = dom.label === 'TVL term'
    ? `Its value if launched is driven by size: the TVL term contributes ${dom.value.toFixed(3)} to log10 value, more than any other term, on a TVL of $${Math.round(p.tvl_usd).toLocaleString('en-US')}`
    : dom.label === 'growth term'
      ? `Its value if launched is driven by the seven-day move: the growth term is ${dom.value.toFixed(3)} after a ${p.change_7d === null ? 'unreported' : `${p.change_7d >= 0 ? '+' : ''}${p.change_7d.toFixed(1)}%`} week`
      : dom.label === 'age term'
        ? `Its value if launched is driven by age: the age term is ${dom.value.toFixed(3)} after ${s.ageDays === null ? 'an unreported listing date' : `${s.ageDays} days tracked`}`
        : `Its value if launched is driven by its category: the ${cat} shift adds ${dom.value >= 0 ? '+' : ''}${dom.value.toFixed(3)} on top of the fitted equation`;
  const oddsWord = s.odds >= 0.6
    ? `likely to record a token: the fitted odds are ${pct0(s.odds)}, well above the ${pct0(fit.odds.baseRate)} of protocols that record one, so most of the value if launched survives into the expected value`
    : s.odds >= 0.3
      ? `a middling launch bet: the fitted odds are ${pct0(s.odds)} against a ${pct0(fit.odds.baseRate)} base rate, so the expected value keeps only part of the value if launched`
      : `a long shot on launch: the fitted odds are ${pct0(s.odds)} against a ${pct0(fit.odds.baseRate)} base rate, so the expected value is a small fraction of the value if launched — the rank is held back by the odds, not by size`;
  const ratio = s.multiple / Math.max(s.categoryMedianRatio, 0.001);
  const peerWord = s.peers === 0
    ? `the market-wide median (no traded peer in this category)`
    : s.peers === 1 ? '1 traded peer' : `${s.peers} traded peers`;
  const standing = ratio >= 2
    ? `rich against its peers — the market would pay far more per dollar of TVL than the category's traded median`
    : ratio >= 0.5
      ? `in line with its peers — the market would pay about the category's usual rate per dollar of TVL`
      : `cheap against its peers — the rank comes from sheer size, not a rich multiple`;
  const multiple = s.peers === 0
    ? `It is priced at ${mult(s.multiple)} of its TVL against a ${mult(s.categoryMedianRatio)} market-wide median — ${cat} has no traded peer to compare with, ${standing}.`
    : `It is priced at ${mult(s.multiple)} of its TVL against a ${mult(s.categoryMedianRatio)} median for ${cat} among ${peerWord}, ${standing}.`;
  const move = p.change_7d;
  const signal = move === null
    ? `Its seven-day change is unreported, so the growth term is zero and the fitted growth coefficient of ${fit.growthCoef.toFixed(2)} never bites.`
    : move >= 30
      ? `TVL jumped ${Math.round(move)}% in seven days, and the fitted growth coefficient is ${fit.growthCoef.toFixed(2)} — the model discounts hot money, so the spike counts against it, not for it.`
      : move <= -20
        ? `TVL fell ${Math.abs(Math.round(move))}% in seven days, which the negative growth coefficient turns into a lift on the implied value — the model discounts hot money, so a cooling week counts for it, not against it; if the TVL steadies, that lift fades.`
        : `TVL moved ${move >= 0 ? '+' : ''}${move.toFixed(1)}% in seven days, a small growth term of ${s.growthTerm.toFixed(3)} that barely moves the price either way.`;
  return `Rank ${rank}: ${driver}. It is ${oddsWord}. ${multiple} ${signal}`;
}

/** The three traded protocols in the same category with the closest TVL. */
export function nearestPeers(s: Scored, snap: Snap): LiveRow[] {
  const p = s.proto;
  const logTvl = Math.log10(Math.max(1, p.tvl_usd));
  return snap.protocols
    .filter((q) => q.category === p.category && q.category !== 'CEX' && q.mcap_usd !== null && q.mcap_usd > 0)
    .map((q) => ({ q, d: Math.abs(Math.log10(Math.max(1, q.tvl_usd)) - logTvl) }))
    .sort((a, b) => a.d - b.d || (a.q.slug < b.q.slug ? -1 : 1))
    .slice(0, 3)
    .map(({ q }) => ({
      slug: q.slug,
      name: q.name,
      category: q.category,
      chains: q.chains,
      tvl_usd: q.tvl_usd,
      mcap_usd: q.mcap_usd!,
      change_7d: q.change_7d,
      ratio: q.mcap_usd! / Math.max(1, q.tvl_usd),
    }));
}
