---
name: Preview verification boundaries
description: Evidence needed before attributing embedded Preview failures to application routing.
---

A successful app URL response or standalone browser download does not prove that a user's actual editor Preview handles the same action correctly. Label simulated iframe checks as simulations, and do not claim an editor-specific root cause without observing it.

**Why:** The user reported CSV download navigation ending at blocked replit.com, while the same app-origin file returned HTTP 200 without redirects and downloaded correctly in both a standalone browser and a simulated sandboxed iframe. The actual editor-specific failure could not be reproduced.

**How to apply:** Inspect the file request, redirects, actual browser download bytes and subsequent import separately. Avoid changing healthy server routing based only on an embedded-browser error. State what was confirmed and what remains unobserved.
