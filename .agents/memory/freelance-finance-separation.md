---
name: Freelance finance separation
description: Keep freelance project cash flow separate from procurement economics and avoid inventing missing payment facts.
---

The freelance finance module is an operational ledger for projects, client links, planned receipts, actual receipts, expenses, commissions, and goals. Keep it separate from DealPilot's procurement calculators, scenarios, and risk assessments. Link only records from the «Фриланс-заказ» application category. A client's budget is not a confirmed contract value. When importing an application's existing paid amount, preserve it as an undated receipt if the source has no payment date; do not invent one or include it in date-based charts and goal progress.

**Why:** The user explicitly requested that freelance finances not be mixed with procurement calculations and that unknown financial facts remain unknown.

**How to apply:** Extend the freelance finance tables and API for future ledger features. Reuse application amounts only when they are present, keep provenance visible, and leave procurement financial logic unchanged.
