---
title: BetterDollar
kind: app
summary: Zero-based budgeting for iPhone that keeps everything on the phone. Bring your own Plaid, and ask an on-device AI coach.
status: Open source
tags: [iPhone, SwiftUI, MIT]
started: 2026-10-11
updated: 2026-11-19
weight: 100
links:
  - { label: "Source on GitHub", href: "https://github.com/gazhenko/betterdollar" }
---

Each month gets its own plan. You list your income, then give every dollar a job until "left to
budget" reaches zero. New transactions wait in a tray at the bottom of the budget, and you drag each
one onto a budget item yourself. Nothing is assigned automatically.

Insights walks your checking balance forward 60 days, from paychecks, repeating bills, budget due
dates and credit card payments. If checking would dip below zero, it tells you when and suggests a
fix: move a bill to payday, split a big card payment, or move money from savings.

There's no BetterDollar server. Banks connect through your own free Plaid account, called straight
from the iPhone. The budgeting coach runs on the phone too, with Apple Intelligence or an open model
you download. Data stays in an on-device store, secrets stay in the Keychain, and backups are
encrypted with a passphrase you choose. No analytics, no ads, no account.
