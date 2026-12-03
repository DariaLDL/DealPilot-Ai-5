---
name: DealPilot AI sales
description: Provider and safe-use rules for AI-assisted client sales.
---

DealPilot AI sales uses OpenAI through Replit AI Integrations on the server; provider credentials must never be exposed to the browser. Generated messages remain drafts and are saved to a client record only after the user explicitly chooses to save them. No message is sent automatically.

**Why:** the user requires real AI generation, secure credential handling, explicit draft saving, and no automatic outreach.

**How to apply:** use the server-side managed integration for generation; keep user review and save actions separate from any future delivery integration.
