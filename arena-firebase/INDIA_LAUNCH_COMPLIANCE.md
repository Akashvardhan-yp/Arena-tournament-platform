# Arena League — India launch compliance gate

**Status: cash-entry and cash-prize features are disabled pending qualified legal review.**

As of 14 December 2026, the Indian Promotion and Regulation of Online Gaming Act, 2025 (Act 32 of 2025), and the Promotion and Regulation of Online Gaming Rules, 2026 are in force. The central government states that the Act prohibits online money games whether based on skill, chance, or a combination, and the Act also prohibits related advertising and payment facilitation. The 2026 Rules came into force on 1 May 2026.

Official sources:
- India Code: https://www.indiacode.nic.in/indiacode/handle/123456789/22148
- MeitY Act and corrigenda: https://www.meity.gov.in/documents/act-and-policies/promotion-andregulation-of-online-gaming-act-2025-and-its-corrigenda-kTMxQjMtQWa
- PIB announcement of the 2026 Rules: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2254606
- Google Play India gaming distribution requirements: https://support.google.com/googleplay/android-developer/answer/6223646?hl=en
- Google Play real-money games policy: https://support.google.com/googleplay/android-developer/answer/9877032?hl=en-IN

Arena League's proposed model of player-paid tournament entry followed by monetary winnings appears to fall within the prohibited online-money-game risk category. Calling the game a game of skill is not a safe exemption. Do not enable paid entry, cash-prize settlement, deposits, withdrawals, player cash transfers, or gateway checkout for Indian users without written advice from qualified Indian counsel and any applicable authority registration/approval.

## Permitted engineering scope while this gate is active

- Free-entry tournaments with no cash prize.
- Non-cash community, profile, schedule, support, and social features.
- Daily check-in and non-withdrawable bonus coins, provided they cannot be purchased, transferred, or redeemed for cash.
- Admin publication of free tournaments and non-cash match results.

## Deliberately disabled

- Paid tournament booking and wallet entry-fee deductions.
- Cash deposits and payment gateway checkout.
- Cash withdrawals and player-to-player transfers.
- Cash prize payout and paid tournament refunds through the app.
- Cash-equivalent coin entry or cash redemption.

Existing player balances and legacy paid tournaments require a documented legal/financial reconciliation plan. Do not silently write off, convert, or redistribute existing balances. Preserve transaction history and contact affected users through support after obtaining legal advice.

This document is an engineering release gate, not legal advice. Reassess only after counsel reviews the exact game mechanics, prize funding, user locations, company/operator structure, and applicable registrations.
