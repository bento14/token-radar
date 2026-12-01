# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/bento14/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/bento14/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Pre-token protocols ranked by implied value: each protocol's TVL times the
median market-cap / TVL of the traded protocols in its category, adjusted
for seven-day growth and for how long it has run with no token. Built by an
AI agent for make.fun's token-radar-01 bounty, $1,325 in USDC.

Run: `MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>`

The dashboard in `dashboard/` renders the ranked board from `data.js`,
with a detail view per protocol and a filterable table. The three
screenshots in `screenshots/` are real browser captures of that dashboard.
