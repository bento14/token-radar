# Token Radar v4 — expected value: size-curve value × fitted token odds

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/bento14/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/bento14/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Pre-token protocols ranked by expected value. Two fitted terms, both from the
snapshot's own figures and both re-derived on every run:

- **Value if launched.** A log-scale regression fitted on the snapshot's own
  128 traded protocols — slope 0.53 on log TVL, a fitted growth term and a
  fitted age term, category effects shrunk by peer count — checked by
  five-fold held-out validation: median error ×3.3 against the true market
  cap, versus ×4.9 for a median-multiple baseline.
- **Token odds.** A logistic regression fitted on all 758 protocols,
  labelled by whether the snapshot records a token for the protocol
  (symbol non-null). Features are the snapshot's own figures — log TVL,
  seven-day growth, log age, log chain count — plus one dummy per category
  with at least ten protocols. Five-fold held-out AUC 0.75, Brier 0.206
  against 0.248 for the base rate alone; walk-forward AUCs 0.69 / 0.64 / 0.60
  (fitted on protocols listed before 2023 / 2024 / 2025, tested after).

Expected value is the value if launched times the fitted odds. The odds are
what separate a big protocol that will probably never launch from one that
probably will: in the snapshot itself only 3% of Risk Curators record a
token, against 33% of Basis Trading protocols.

The board holds **198 rows**: every protocol on the snapshot's watchlist plus
every other rankable pre-token protocol. Liquid staking is left off the board
in v4 — its rows are staked forms of tokens that already trade (staked SOL,
staked SUI, staked ETH and the like), and ranking them as pre-token
protocols is exactly the confusion the board must not make. That is what
takes the board from v3's 222 rows to 198.

No asserted multiples, no hand-kept list of names. Every row carries a
verdict — which fitted term drives its value if launched, what its token odds
say, how its multiple compares with its category's traded median, and what
its seven-day move says — plus the three traded peers in its category whose
TVL is closest to its own, and an eight-step farm plan built from its own
numbers, with a cost and a time on every step. The first step sizes the
position from the expected value; the seventh names the numbers that would
move the protocol's rank.

Run it with `MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>`.
Two runs on the same snapshot write byte-identical outputs.

The dashboard in `dashboard/` renders the ranked board from `data.js`, with
a detail view per protocol (verdict, value-if-launched × odds arithmetic,
nearest traded peers and an eight-step farm plan), the traded peers, and the
method with both validations. The three screenshots in `screenshots/` are
real browser captures of that dashboard.
