# Arena League — India market research and launch product direction

Research checked: 25 December 2026. This is product planning, not legal advice.

## Market signal

The Dentsu India / IWMBuzz India Gaming Report 2026 (third edition, released 29 October 2026) estimates:
- 535 million past-year pure-play gamers in India.
- 332 million current pure-play gamers (played during the previous three months).
- 109 million current paying pure-play gamers.
- A ₹14,344 crore 2026 pure-play gaming market, including ₹8,705 crore gaming advertising, ₹5,239 crore consumer-paid gaming, and ₹401 crore esports and other eligible revenues.

The report defines pure-play gaming around entertainment, creative expression, social connection, competition and cultural engagement, and excludes online money games.

Product implication: Arena League should compete on tournament operations, community, creator content, player identity, reliable results and sponsor value—not on deposits, entry-fee stakes or cash-prize loops.

## Competitive feature observations

Gamerji's public Play Store listing and website present an esports ecosystem with tournament discovery and participation, player profiles and stats, private leagues, leaderboards, video/influencer content, referrals and rewards. Its Play Store listing showed 500K+ downloads when checked; its website advertises larger self-reported platform metrics. Treat website audience figures as company marketing, not audited market share.

Arena League already has foundations for many of these product areas: games and modes, tournament slots and check-in, match schedules/results, player profiles, leaderboards, community, creator/partner video workflows, referrals, daily non-cash rewards, staff permissions, support and moderation.

## Recommended product priorities

### P0 — launch foundation
1. Free-entry competitions with transparent rules, eligibility, capacity, schedules and non-cash participation points.
2. Verified player profiles, in-game identity, tournament history and transparent match results.
3. Reliable registration, duplicate protection, slot holds, check-in windows, room-detail access controls and organiser cancellation notices.
4. Reports, dispute/support tickets, moderation queues, staff permission audit trails and appeal status.
5. Account recovery, email verification, Google sign-in verification, privacy controls and account deletion request workflow.
6. Public website with tournament discovery, policies, support contact and a direct Android download path.

### P1 — retention and community
1. Player/team pages with match history and non-cash achievement badges.
2. Season leaderboards, team/friend challenges and scheduled community events.
3. Creator videos with approval, copyright reporting, comments moderation and abuse reporting.
4. Localised English, Hindi and Kannada interface/content support.
5. Notifications with user-controlled categories and frequency limits.

### P2 — sustainable revenue not linked to gaming stakes
1. Brand-sponsored free leagues and clearly disclosed sponsor placements.
2. Advertising and creator brand campaigns with moderation and ad-category controls.
3. Optional subscriptions for non-competitive convenience, profile customisation or community features; do not sell entry advantage or cash-out value.
4. Normal merchandise commerce as a separately reviewed retail checkout, not a game wallet or tournament staking mechanism.

## India regulatory and distribution gate

The Promotion and Regulation of Online Gaming Act, 2025 prohibits offering, aiding, promoting or facilitating online money games and also addresses related payment transactions. The Promotion and Regulation of Online Gaming Rules, 2026 came into force on 1 May 2026. The Government distinguishes esports and online social games from online money games and describes safeguards such as age verification and age-gating, time restrictions, parental controls, user reporting, counselling and grievance redressal.

Google Play's India country requirements and real-money games policy also need to be checked for the exact app category and features before submission.

This migration therefore adds a central server-side market policy:
- India is the default market.
- Game-linked deposits, withdrawals, entry stakes and cash-reward tournament flows remain disabled in India even if the legacy ARENA_LIVE_MONEY_ENABLED variable is accidentally set to true.
- The public tournament API hides entry-fee, coin-stake and cash-prize events when the policy is disabled.
- Ordinary retail sales, if later required, must be designed as a separate commerce checkout and independently reviewed; this policy is not a blanket statement that all commercial payments are prohibited.

Do not change the market setting to bypass Indian restrictions. Any non-India deployment must be separately scoped for its users, data location, payment provider, legal advice and app-store rules.

## Scale and reliability approach

Registered users are not a capacity measure. Keep read-heavy discovery endpoints cacheable, paginate histories, index common filters, serve images/static assets from object storage/CDN, and move email/video processing to background workers. Keep financial or entitlement mutations transactional and idempotent.

The current CI job proves migrations and API smoke behaviour, not 5,000 concurrent users. The staging-only k6 profile in tests/load/k6-public-read.js provides a repeatable read-traffic baseline. Run ramp, sustained, spike and recovery tests against a production-like staging environment before setting any concurrency claim. For 5,000 virtual users, use distributed load generators and monitor API latency, PHP-FPM queueing, database CPU/IOPS, lock waits, connection counts, cache hit rate and error rates.

## Primary sources checked

- Dentsu India, “Dentsu India and IWMBuzz Media Launch the Third Edition of the India Gaming Report”, 29 October 2026: https://www.dentsu.com/in/en/our-news/dentsu-india-and-iwmbuzz-media-launch-the-third-edition-of-the-india-gaming-report
- Government of India / PIB, Promotion and Regulation of Online Gaming Rules, 2026: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2254606
- Government of India / PIB, Act 2025 announcement: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2241804
- India Code, Promotion and Regulation of Online Gaming Act, 2025: https://www.indiacode.nic.in/
- Gamerji public listing: https://play.google.com/store/apps/details?id=com.gamerji.sportsdraft
- Gamerji public product site: https://www.gamerji.com/
- Google Play policy centre: https://support.google.com/googleplay/android-developer/answer/9877032

Re-check legal, app-store and market sources at the time of release; these rules and policies can change.
