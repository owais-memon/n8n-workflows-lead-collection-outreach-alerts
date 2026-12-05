# n8n Workflows for Lead Data Collection, AI Research & News Intelligence, Email Outreach, Follow-Ups, Alerts & Self-Healing Automation

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![n8n](https://img.shields.io/badge/n8n-v2.62.0-EA4B71.svg)]()
[![JSON Validated](https://img.shields.io/badge/Workflow%20JSONs-28%2F28%20Valid-brightgreen.svg)]()
[![Security Scanned](https://img.shields.io/badge/Secrets%20Audit-0%20Exposed%20Keys-blue.svg)]()

A self-hosted suite of interconnected **n8n automation workflows**, **Apps Script Google Sheets initializers**, and **CRM schema templates** covering B2B lead data collection, multi-provider contact enrichment, daily AI news digests and Q&A bots, LinkedIn social monitoring and commenting, human-in-the-loop cold email sequences and follow-ups, reply/bounce classification, Telegram/WhatsApp alerts, chat-driven AI agent orchestration, dynamic API quota routing, and self-healing workflow retry alerts.

> **Background & Project Scope:** Built independently on weekends as a personal R&D initiative while working as a Business Development Executive at Resonance Digital, designed to run on a self-hosted PC n8n instance with a custom domain. All workflows have been sanitized for public reference (no API keys, credentials, private emails, phone numbers, or live sheet IDs) and represent an independent personal engineering portfolio rather than official company software or production client data.

---

## System Architecture

```text
                       ┌──────────────────────────────────────┐
                       │    Resonance Command Center / BDE    │
                       │    (LangChain Agent + Chat Trigger)  │
                       └──────────────────┬───────────────────┘
                                          │ triggers / queues
        ┌─────────────────────────────────┼─────────────────────────────────┐
        ▼                                 ▼                                 ▼
┌───────────────────┐          ┌─────────────────────┐          ┌────────────────────────┐
│ WF1 Lead Sourcing │          │   WF2 Engagement    │          │  WF3 Email Outreach &  │
│ & Enrichment      │          │  & Telegram Bot     │          │  Reply/Revival Stack   │
│ (149 nodes)       │          │  Callback Handler   │          │  (WF3a / WF3b / WF3c)  │
└────────┬──────────┘          └──────────┬──────────┘          └───────────┬────────────┘
         │ claim / commit API key         │                                 │
         └────────────────────────────────┼─────────────────────────────────┘
                                          ▼
                       ┌──────────────────────────────────────┐
                       │   Infrastructure (39 nodes)          │
                       │   • WF0 Credential Pool Router       │
                       │   • Daily Quota Cycle Reset          │
                       │   • Self-Healing Retry & Alerts      │
                       └──────────────────┬───────────────────┘
                                          ▼
                       [ Google Sheets Workbooks (CRM + Logs) ]
```

---

## Canonical Top-Level Workflows

Import top-level `*.json` exports first (note: `resonance-bd/` retains historical single-module exports, build scripts, and Apps Script workbook setup helpers—see [CLAUDE.md](CLAUDE.md)):

| Workflow File | n8n Workflow Name | Nodes | Trigger / Role |
| :--- | :--- | :--- | :--- |
| [`infrastructure.json`](infrastructure.json) | `Infrastructure (Resonance BD)` | `39` | Webhook credential claim/commit router (`WF0`), daily quota reset, self-healing error workflow |
| [`lead-sourcing-and-enrichment.json`](lead-sourcing-and-enrichment.json) | `Lead Sourcing & Enrichment (Resonance BD)` | `149` | Companies Sheet trigger + daily RSS news brief (`Gemini`), WhatsApp/Telegram Q&A, multi-stage enrichment (`Phantombuster`, `MillionVerifier`, `Apollo`, `Lusha`, `Apify`, `YouTube`, `Gemini`, `Claude`) |
| [`wf3a-outreach-sender.json`](wf3a-outreach-sender.json) | `WF3a — Outreach Sender (Resonance BD)` | `47` | Scheduled outreach sender (`OpenAI` email drafting + `Telegram` human approval + `Gmail` send + sequence tracking) |
| [`wf2-telegram-callback-handler.json`](wf2-telegram-callback-handler.json) | `WF2 — Telegram Callback Handler (Resonance BD)` | `23` | Webhook handler for Telegram inline buttons (`post`, `skip`, `edit`) synced to Google Sheets |
| [`resonance-news-assistant.json`](resonance-news-assistant.json) | `Resonance News & Lead-Signal Assistant` | `41` | Daily ad/industry news digest + WhatsApp/Telegram Gemini Q&A assistant |
| [`resonance-command-center.json`](resonance-command-center.json) | `Resonance Command Center` | `14` | Chat-triggered `OpenAI` orchestrator with Google Sheets & web research tools |
| [`gmail-multi-inbox-sender.json`](gmail-multi-inbox-sender.json) | `Gmail Multi-Inbox Sender (Resonance BD)` | `10` | Sub-workflow routing sends/replies across configured Gmail OAuth2 inboxes |
| [`resonance-error-handler.json`](resonance-error-handler.json) | `Resonance Error Handler` | `4` | Lightweight standalone Telegram error alerting template |

Additional archived single-purpose modules, Google Apps Script initializers ([`setup_crm_workbook.gs`](resonance-bd/setup_crm_workbook.gs), [`setup_logs_workbook.gs`](resonance-bd/setup_logs_workbook.gs)), and workflow generator [`_build-wf2.js`](resonance-bd/_build-wf2.js) live under [`resonance-bd/`](resonance-bd/).

---

## Security & Credential Architecture

All workflows are sanitized for public version control:

- **Zero Hardcoded Vendor API Keys:** External HTTP calls (`Gemini`, `OpenAI`, `Anthropic`, `Apollo`, `Lusha`, `Phantombuster`, `Apify`, `MillionVerifier`, `YouTube`) obtain credentials dynamically via the **WF0 Credential Router** (`{{ $json.api_key }}`), **n8n environment variables** (`{{ $env.* }}`), or **n8n UI credential bindings** (whose secrets stay inside your hosted n8n database).
- **Redacted Sensitive Identifiers:** OAuth client IDs, personal phone/WhatsApp numbers, real email addresses, private instance domains, and live Google Spreadsheet IDs have been replaced across exports and checklists with clean placeholders (`<<PASTE_CRM_WORKBOOK_ID>>`, `<<PASTE_LOGS_WORKBOOK_ID>>`, `your-n8n-instance.example.com`, `your-email@example.com`, `YOUR_WHATSAPP_NUMBER`).
- **Template Seed CSVs ([`crm-sheet-import/`](crm-sheet-import/)):** [`03_API_Credentials_Pool.csv`](crm-sheet-import/03_API_Credentials_Pool.csv) contains `PASTE_*_API_KEY_HERE` placeholders only; sample leads are synthetic mock records.

---

## Setup & Deployment Instructions

1. **Create Google Sheets Workbooks:**
   - Either import the 11 starter templates under [`crm-sheet-import/`](crm-sheet-import/), or run [`resonance-bd/setup_crm_workbook.gs`](resonance-bd/setup_crm_workbook.gs) and [`resonance-bd/setup_logs_workbook.gs`](resonance-bd/setup_logs_workbook.gs) in Google Apps Script to initialize all tabs and data validations.
   - Replace `<<PASTE_CRM_WORKBOOK_ID>>`, `<<PASTE_LOGS_WORKBOOK_ID>>`, `<<PASTE_LEGACY_BDE_WORKBOOK_ID>>`, and `<<PASTE_CONSOLIDATED_CRM_WORKBOOK_ID>>` in imported workflows with your Google Sheet IDs (or select them from the n8n UI picker).
2. **Configure Environment Variables:**
   - Review [`.env.example`](.env.example) and configure variables on your n8n server (`WF0_BASE_URL`, `N8N_SELF_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_OPERATOR_CHAT_ID`, and Phantombuster agent IDs if used).
3. **Attach n8n Credentials in UI:**
   - In n8n **Settings → Credentials**, configure `googleSheetsOAuth2Api`, `gmailOAuth2`, `googlePalmApi` (Gemini), `openAiApi`, `anthropicApi`, `telegramApi`, and optionally `whatsAppApi`.
4. **Add Pooled API Keys in Your Sheet:**
   - Paste live keys directly into the private Google Sheet tab `API_Credentials_Pool` (`gemini`, `openai`, `anthropic`, `apollo`, `lusha`, `phantombuster`, `millionverifier`, `apify`, `youtube`) — never commit filled sheets to Git.
5. **Import & Activate:**
   - Import [`infrastructure.json`](infrastructure.json) first and set it as the **Error Workflow** for downstream workflows. See [`HANDOFF-CHECKLIST.md`](HANDOFF-CHECKLIST.md) and [`VERIFICATION-CHECKLIST.md`](VERIFICATION-CHECKLIST.md) for full verification gates.

---

## Validation & Notes

Post-sanitization verification across the WF0–WF3 system (`28` JSON files across root + `resonance-bd/`, `2` `.gs` Apps Scripts, `1` `.js` builder, and `11` `.csv` templates):
- **JSON Validity:** `28 / 28` system `.json` files parse cleanly (`25` full importable `nodes`+`connections` workflows + `3` non-importable metadata summary exports in `resonance-bd/`: `wf0-infrastructure.json`, `wf1-lead-sourcing.json`, and `legacy/0i5Lut2mUK31OFMV-news-lead-signal-assistant.json`).
- **JavaScript / Apps Script Syntax (`node --check`):** `120 / 120` embedded n8n Code-node scripts, `_build-wf2.js`, and `.gs` scripts pass syntax checks (`0` errors).
- **CSV Schema Alignment:** `11 / 11` CSV files in `crm-sheet-import/` have uniform column widths (fixed row 2 column alignment in `07_Email_Sequence.csv`).
- **Community Edition Compatibility:** All `$vars.*` references were migrated to `$env.*` or workbook/contact placeholders, and the legacy backtick template expression inside `wf1-agency-org-chart-builder.json` was replaced with n8n-compatible string concatenation.
- **Security Audit:** `0` hardcoded vendor API keys, OAuth client IDs, phone numbers, owner emails, private hostnames, or live Spreadsheet IDs remain across tracked files. *(Unrelated standalone files `simple-webhook-echo.json` and `.claude/` are excluded via `.gitignore`.)*

---

## License

Licensed under the **MIT License** — see [LICENSE](LICENSE).

