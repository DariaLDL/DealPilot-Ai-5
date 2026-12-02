---
name: CSV provenance and explicit categories
description: Rules for honest manual procurement imports and preserving company-fit meaning.
---

Keep the original demo opportunities, explicitly fictional CSV test records, and user-imported procurement records separate in statistics. Do not populate the real section with invented records. The current scope is manual CSV import, without paid APIs or automatic site parsing.

**Why:** The user explicitly requested real procurement imports without mixing them with demos or claiming fabricated records are real.

**How to apply:** Test imports must retain an explicit test designation and must not become real merely because their URLs are well formed. An imported URL is user-supplied provenance, not proof of authenticity. Validate syntax without fetching procurement websites; explain that the source and current conditions need manual verification.

Require an explicitly supplied procurement category, either per CSV row or through the user's category selection for the whole file. Never fill it automatically from the current company profile.

**Why:** Category agreement is a critical gate in the existing fit algorithm. Copying the company's category into an unclassified procurement would manufacture a match and undermine the user's requirement to preserve the algorithm.

**How to apply:** Missing or unsupported categories need actionable import errors, not a guessed classification. Missing prices must likewise remain unknown. Future classification changes require a separately justified approach rather than silently removing a critical gate.

Repeated imports must update procurement fields identified by source and number, without resetting favorites, workflow status, or changing test/real provenance.

**Why:** The user explicitly changed the repeated-import requirement from skipping saved records to updating them, while requiring existing working functions and data to be preserved.

**How to apply:** Keep the original import timestamp and URL provenance visible. A missing publication date is unknown, not the import date. Never promote fictional test records into the real statistics through a repeated import.

«Не считай закупку подтверждённой только потому, что ссылка похожа на ЕИС. Не маркируй закупку как действующую без проверки её текущего статуса».

**Why:** The user requires a clear distinction between imported claims, syntactic source checks and authoritative verification. A future deadline or a valid EIS domain cannot prove the current procurement status.

**How to apply:** Keep personal workflow statuses separate from the notice's verification status. Receiving a CSV means receiving user-supplied data, not retrieving or authenticating information from EIS. Do not accept an imported verification claim as authoritative.

Keep foreign-currency prices in their original currency; do not compare them numerically against RUB company budgets without a verified conversion basis.

**Why:** The user requested currency support while retaining the existing fit algorithm. Treating USD or another currency as RUB would fabricate budget compatibility.

**How to apply:** Currency uncertainty must require budget review, not an invented exchange rate. Preserve the original amount and disclose the limitation in filters, sorting and procurement details.
