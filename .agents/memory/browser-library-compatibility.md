---
name: Browser library compatibility
description: Verification needed when introducing local text-processing dependencies.
---

Prefer browser-compatible ESM language-processing modules and confirm the Vite preview after introducing a dependency; Node algorithm tests and a successful production build alone are insufficient.

**Why:** A legacy UMD stemmer passed the scoring tests and production bundling but its default export was undefined in the Vite development browser. An ESM Russian-only implementation worked in both environments.

**How to apply:** Verify scoring tests, type checking, production bundling and a browser screenshot as one coherent pass after changing a scoring dependency. Keep the algorithm local and deterministic.
