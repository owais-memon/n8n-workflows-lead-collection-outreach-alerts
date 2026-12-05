# Resonance BD n8n Rebuild — Handoff Checklist (updated 2026-07-04)

This session took the **functional-first** path (your choice): the constituent workflows are kept
intact and orchestrated by the AI agents, rather than physically merged. Everything under "DONE" is
validated (`valid: true`, 0 errors) and deployed **inactive**.

**The `$vars` bug is now fully resolved.** This n8n instance is on the **Community license**, which
doesn't support n8n Variables at all — 9 `{{ $vars.X }}` references across 3 workflows would have
hard-failed at runtime. All 9 are now fixed (swapped to `$env.*` or hardcoded known values). A full
node-type audit also caught 2 more real credential gaps (Command Center's Sheets-tool nodes, an
uncredentialed WhatsApp trigger) — both fixed. **Only 1 data point remains: `TELEGRAM_CHAT_ID`**
(section C) — everything else is done.

---

## ✅ DONE this session (deployed + validated, 0 errors)

| # | What | Workflow | ID |
|---|------|----------|----|
| 1 | **Flow F swapped** from old company-finder → **harvestapi people-finder** (11-node flow: claim→people-search→commit→dedup→write people to Master_Leads→queue their companies to Companies_Input). Old `Apify: LinkedIn Company Search` chain removed. Patched **in place** (same ID). | Lead Sourcing & Enrichment | `xDjZ7h4X1YSPRSGI` |
| 2 | **Command Center rewired:** `Run_News_LeadGen` now points to Lead Sourcing (was old News Assistant) and passes `action=news_leadgen`; **added** `Find_LinkedIn_Leads` tool → Lead Sourcing with `action=find_linkedin_leads`. Both pass `keywords`/`maxResults` via `$fromAI`. | Resonance Command Center | `ZQJr5wMNW2CkrcYW` |
| 3 | **BDE Agent** — confirmed its 4 tools already point to WF3a/b/c/e correctly. | BDE Control Agent | `M3Z3u4Loghqs0rv1` |
| 4 | **WF3e schedule** changed Mon 02:00 → **Mon 11:00 IST** (cron `0 11 * * 1`). | WF3e Lapsed Revival | `YHOeuqnPZlXAggoi` |
| 5 | **`settings.errorWorkflow = nIpYibCEJSkuvdeP`** set on all 12 kept workflows (Command Center, BDE Agent, WF3a/b/c/e, Open Tracker, WF2 Main/Callback/Followup/Response, Bulk Add). Lead Sourcing + Infrastructure already had it. | — | — |
| 6 | **Gemini key verified live** — direct API call returned 200 with the model list. Confirmed working despite the non-standard `AQ.` prefix. | — | — |
| 7 | **5 credentials populated with real values**: Telegram, OpenAI, Anthropic, Gemini, Phantombuster (IDs in section B). | — | — |
| 8 | **76 nodes across 13 workflows had credentials attached** (they had none at all before). Re-validated: all clean, 0 errors. | — | — |
| 9 | **Infrastructure's self-healing handler fixed** — its `$vars.n8nApiKey` (Community license doesn't support Variables — see section C) swapped to `$env.N8N_SELF_API_KEY`. Re-validated clean. | Infrastructure | `nIpYibCEJSkuvdeP` |

Local exports refreshed: `lead-sourcing-and-enrichment.json`, `resonance-bd/resonance-command-center.json`,
`resonance-bd/bde-control-agent.json`, `resonance-bd/wf3e-lapsed-revival.json`.

**The running system (functional-first):**
```
Command Center (chat) ──Run_News_LeadGen──► Lead Sourcing (action=news_leadgen)
                      ──Find_LinkedIn_Leads─► Lead Sourcing (action=find_linkedin_leads → harvestapi)
                      ──Add_Companies_Bulk──► Bulk Add (8lgtWbwkLGluOwe6)
                      ──Add_Company_To_Pipeline / Read_* ─► Google Sheets
BDE Agent (chat) ─────Tool: WF3a/b/c/e────► each constituent workflow's "When Called by Agent" EWT
All workflows ────────errorWorkflow───────► Infrastructure (self-healing handler)
```

---

## 🔴 GATED — you must do these interactively (in order)

### A. Gemini key — ✅ DONE, verified live. Nothing to do.

### B. Credentials — mostly DONE, one part needs you
5 credential objects on the instance now hold your real values (updated via API, values never
written to disk): `telegramApi` (`Foj9sx4Kjfi03pw9`), `openAiApi` (`DoKhlWXQIOBd6cq8`),
`anthropicApi` (`4Nelm8ht3J6ZT5d3`), `googlePalmApi`/Gemini (`s40jCT8mKCp1JM7G`), `phantombusterApi`
(`oz5LRyuPv4EejlZd`). All 76 nodes that needed them now have them attached.

**Still needs you** — 3 Google OAuth-type credentials exist but I could not set them via the API (the
n8n API rejects the fields needed to satisfy its own validation on update — a real API quirk, not
something you're missing). Open the n8n UI and for each of these: paste in the Client ID
(`YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com`) + your Client Secret,
then click **Connect my account** to complete Google's consent screen:
- `googleSheetsOAuth2Api` — "Google Sheets (Resonance BD)" (`SDg7dl2pZyYOfRen`)
- `gmailOAuth2` — "Gmail Primary (Resonance BD)" (`ghkKIghDdiuZJcRt`)
- `gmailOAuth2` — "Gmail Secondary (Resonance BD)" (`99uy0YIntfRscVBG`)

⚠️ Verify your Google Cloud Console OAuth client has `https://your-n8n-instance.example.com/rest/oauth2-credential/callback`
registered as an authorized redirect URI — if it's missing, the "Connect" step will fail with a
redirect_uri_mismatch error.

**Pool-sheet keys** (rows in `API_Credentials_Pool` sheet, NOT n8n credential objects — you can type
these directly into the spreadsheet yourself, no n8n access needed): Lusha, Apollo, Phantombuster
login/password.

**Not set up yet, deferred by your choice:** WhatsApp Business Platform (Meta access token +
business account ID) — see section C.

### C. ✅ `$vars` bug — RESOLVED. 2 data points still needed for full function.
This instance is **Community edition** — n8n Variables (`{{ $vars.X }}`) isn't available at all
(confirmed via `GET /api/v1/variables` → 403). All **9** references found (7 in the first sweep + 2
more found in the News Q&A flow on a second pass) are now fixed — swapped to `$env.*` or hardcoded:

| Workflow | Node(s) | Was | Now |
|---|---|---|---|
| Infrastructure | `EH · Retry Execution` | `$vars.n8nApiKey` | `$env.N8N_SELF_API_KEY` |
| Lead Sourcing | `Send Summary/Lead Alert WhatsApp`, `WhatsApp Reply`, `Allowed Sender?` | `$vars.senderPhoneId` | `$env.WHATSAPP_SENDER_PHONE_ID` (unset — WhatsApp deferred) |
| Lead Sourcing | same nodes + `Allowed Sender?` | `$vars.bdeNumber` | hardcoded `YOUR_WHATSAPP_NUMBER` (+91 assumed — **confirm this**) |
| Lead Sourcing | `Send Summary/Lead Alert Email` | `$vars.emailFrom` | removed (Gmail node sends as authenticated account) |
| Lead Sourcing | same 2 nodes | `$vars.emailTo` | hardcoded `your-email@example.com` |
| Lead Sourcing | `Telegram Summary/Alert (fallback)`, `Allowed Sender?` | `$vars.telegramChatId` | `$env.TELEGRAM_CHAT_ID` (**only remaining gap — see below**) |
| Lead Sourcing | `Log Leads to Sheet`, `Read Leads` | `$vars.leadsSheetId` | hardcoded to CRM workbook ID |
| Command Center | `Read_News_Leads` | `$vars.leadsSheetId` | hardcoded to CRM workbook ID |

`Send Summary Email` + `Send Lead Alert Email` were also converted from the raw-SMTP `emailSend` node
type to the `gmail` node type (credential `ghkKIghDdiuZJcRt` attached) — no separate SMTP credential
needed. Both WhatsApp send nodes keep their **pre-existing, correct** `onError: 'continueErrorOutput'`
wiring, which already falls back to Telegram if WhatsApp fails (I nearly broke this by blindly
overwriting it — caught and reverted before deploying).

Confirmed via a fresh sweep of all 14 workflows: **zero `$vars` references remain anywhere.**
Re-validated: Lead Sourcing + Command Center both `valid:true, 0 errors`.

**`leadsSheetId` is resolved** — you clarified LEGACY holds pre-existing data and CRM holds data these
workflows generate; since "Leads" is workflow-generated, it's hardcoded to the CRM workbook ID
directly in the 3 affected nodes (no env var needed). ⚠️ One thing to verify once Google Sheets OAuth
is connected: **make sure a "Leads" tab actually exists inside the CRM spreadsheet** with the expected
headers — I can't check this yet (no Sheets access until OAuth is connected).

**`bdeNumber` confirmed** — `YOUR_WHATSAPP_NUMBER` (<YOUR_WHATSAPP_NUMBER>) is correct, no change needed.

**Only 1 data gap remains — `TELEGRAM_CHAT_ID`.** You said you'll message the bot later; once you do,
tell me and I'll fetch it via `getUpdates`. Then add this env block to n8n's Docker/host config +
restart:
```
N8N_SELF_API_KEY=<same value as N8N_API_KEY in your ~/.mcp.json>
TELEGRAM_BOT_TOKEN=<your Telegram bot token — Infrastructure's raw-HTTP alert nodes need this separately
                     from the telegramApi n8n credential>
TELEGRAM_CHAT_ID=<once you've messaged the bot and I've fetched it>
WF0_BASE_URL=https://your-n8n-instance.example.com
N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true
```
`WHATSAPP_SENDER_PHONE_ID` intentionally left unset — see the WhatsApp note below.

### C-continued. Full node-type audit (caught 2 more real gaps)
Went back and inventoried every node type across all 14 workflows, not just the ones my first
credential scan checked for — found 2 more:
- **Command Center's 4 `googleSheetsTool` nodes** (`Add_Company_To_Pipeline`, `Read_Pipeline_Queue`,
  `Read_Master_Leads`, `Read_News_Leads`) had zero credentials — my first scan's type-list missed this
  AI-tool variant of the Sheets node. **Fixed**, attached `googleSheetsOAuth2Api`.
- **`WhatsApp Message In` trigger** (Lead Sourcing) had zero credentials. As a trigger, this risked
  blocking the entire workflow's activation (all 5 triggers activate together). **Disabled it**
  (reversible — just re-enable once you set up Meta WhatsApp Business Platform and attach a
  credential). Nothing downstream was orphaned by this.
- Full audit confirms no other credential-less nodes remain among types that need them.

### D. One optional env var
- **`APIFY_LINKEDIN_ACTOR`** (optional) — defaults to `harvestapi~linkedin-profile-search`, only set
  this if you want to override the actor. Everything else needed is in the block under section C.

### E. Add sheet columns / tabs (needed BEFORE activating Cold Email upgrades — see the deferred R-upgrades section)
Not required for the base system, but required before the R-upgrades in F are safe.
- **Email_Sequence** (LOGS wb `<<PASTE_LOGS_WORKBOOK_ID>>`): `Inbox_Used`,
  `Email2_Due_Date`, `Email3_Due_Date`, `Open_Triggered`, `Open_Triggered_At`, `Reschedule_Date`
- **Email_Copy_Config** (CRM wb `<<PASTE_CRM_WORKBOOK_ID>>`): `Best_Subject_Variant`
- **New tab `Inbox_Config`** (LOGS wb): columns `Inbox_ID`, `Gmail_Credential_Name`,
  `Warmup_Start_Date`, `Daily_Max_Cap` — one row per inbox (`inbox_a`, `inbox_b`).

### E-pre. ⚠️ DELETE superseded workflows BEFORE activating any keeper
Their functionality now lives inside the keepers. They're all **inactive today (no collision yet)**,
but activating a keeper alongside them causes silent double-fires and path clashes — the insidious
kind that don't error. Deactivate + delete these **first**:

| Delete | Why (now lives in) | Collision if left active |
|---|---|---|
| `0i5Lut2mUK31OFMV` old News Assistant | → Lead Sourcing `xDjZ7h4` | duplicate daily 10AM brief + Q&A webhook-path clash |
| `TbiWCrEcAP55KZLv` old WF1 (⚠️ also corrupted — holds a stray News+WF1 merge) | → Lead Sourcing `xDjZ7h4` | double Companies_Input poll → **double API spend** (Gemini £) |
| `LYQzoYZafSvy3ykr` old WF0 Router | → Infrastructure `nIpYibCEJSkuvdeP` | **same `/webhook/credential-router` path** → activation error / wrong responder |
| `SZ7KCiA3UyK8Z9xi` old WF0 Cycle Reset | → Infrastructure | duplicate daily quota reset |
| `khzxRfY9UBUu8NWC` old Error Handler | → Infrastructure | dead/duplicate handler |

Nothing references these IDs anymore (Command Center's `Run_News_LeadGen` was repointed off old News;
all `errorWorkflow` refs point to Infrastructure). Then delete the rest of the legacy 17 per plan
step 10 once the keepers are smoke-tested. **Keep** `Simple Webhook Echo` (`VA4veZYbYN8T6khU`).

### E. Activate + smoke-test (after E-pre + B–C)
Activate inactive, in this order, testing each:
1. **Infrastructure** (`nIpYibCEJSkuvdeP`) — activate first (webhooks: credential-router, commit,
   telegram-callback forward). Test: POST `/webhook/credential-router` → returns a claimed key.
2. **Lead Sourcing** (`xDjZ7h4X1YSPRSGI`) — test `Companies_Input` poll + call EWT with
   `{action:"news_leadgen"}` and `{action:"find_linkedin_leads", keywords:"VFX producer India"}`.
3. **Cold Email constituents** (WF3a/b/c/e, Open Tracker) + **WF2 family** — activate as needed.
4. **Command Center / BDE Agent** — send a chat, confirm a tool call round-trips.
Monitor `n8n_executions` after the first scheduled run of each.

---

## 🟡 DEFERRED — R-upgrades + physical merge (not built this session; each needs D + live testing)

These were intentionally **not** built blind — they read/write columns from D that don't exist yet, and
can't be smoke-tested without credentials. Build them once D is in place and you can test:

- **R1** Lead-score feedback loop (Lead Sourcing Flow E, Mon 09:00 IST) — needs Email_Sequence +
  Commented_Posts schemas.
- **R3** Inbox warmup ramp (10→20→35→50) + **dual-inbox** send split — needs `Inbox_Config`, `Inbox_Used`.
- **R4** Subject-line learning (WF3c writes `Best_Subject_Variant` → WF3a 70/30 promote).
- **R5** Competitor-win branch in News Assistant (add competitor RSS + `is_competitor_client_win` to
  Gemini brief prompt **and** the Brief Output Schema parser + branch → Companies_Input, Signal=80).
- **R7** OOO smart reschedule (WF3b Gemini return-date extractor → `Reschedule_Date`).
- **R8** Open-triggered Email 2 (Open Tracker sets `Open_Triggered` → WF3a fast-tracks).
- **R9** Full-funnel WF3c dashboard (replaces flat stats).
- **R10** Auto LinkedIn-connect when Opens == 2 (Open Tracker → Touch_Queue / WF2 endpoint).
- **WF1 smart gates** — field-specific API skips. ⚠️ Real order is **MillionVerifier BEFORE
  Apollo/Lusha** (the plan diagram had it reversed — wire off the real live chain).
- **Working-day follow-ups** — 14/28 calendar → 5 working days (uses `Indian_Holidays` sheet).
- **Physical 17→5 merge** — deferred by your call; do it after live-testing, renaming the ~10 colliding
  node names per group and rewriting their `$('Node')` expression refs (validator catches misses).

---

## 🚩 Known issues carried over (verbatim, zero regression)

1. **Dead webhook hop** — WF1's `Research Company Work (Sub-WF)` POSTs to
   `/webhook/company-work-research`, which no workflow registers → silent 404 (branch-attribution
   always empty; downstream defaults absorb it). Options: build the sub-flow, or delete the node.
2. **WF1 bug fixed in the merge** — `Legacy: Already Complete?` previously fanned both targets to the
   true branch, dead-ending non-legacy leads. Now true→loop, false→enrich. **Improves** behavior but
   changes it.
3. **harvestapi field names are best-guess** — Flow F's `Normalize + Dedup People` maps many possible
   key names (`linkedinUrl`/`profileUrl`/`email`/`emails[0]`/…) and every HTTP node is
   `onError: continueRegularOutput`, so a wrong actor won't break the run. Confirm the real field
   mapping against one live harvestapi run and tighten if needed.

---

## Validation floor reference (what "clean" looks like)
`valid: true, errorCount: 0`. Expected residual **warnings only**: community-node-as-AI-tool env
reminders (fixed by `N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true`), `cachedResultName`-missing UI-
display notes on Google Sheets nodes, `$vars.leadsSheetId` reminder, and pre-existing IF/loop-branch
advisories in News Assistant + WF1. Do **not** add a `range` to header-based Google Sheets read nodes —
it breaks header reads (confirmed 2026-06-22).
