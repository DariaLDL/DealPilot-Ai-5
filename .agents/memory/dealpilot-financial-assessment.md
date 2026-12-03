---
name: DealPilot financial assessment separation
description: Keep the newer refundable-security financial model distinct from legacy economics.
---

The standalone financial assessment is intentionally separate from legacy economics. It excludes refundable bid and contract securities from expenses, counts them as temporary reserve, and includes bank-guarantee cost as an expense. Legacy economics uses different saved fields and powers the current risk analysis; do not silently merge or reinterpret the two.

**Why:** Reusing legacy values with new meanings could change existing profit estimates, saved scenarios, or risk results.

**How to apply:** Extend the financial-assessment storage and API for this model. Only merge or migrate the models if the user explicitly requests a semantics change.
