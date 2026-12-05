# Resonance BD n8n Rebuild — Verification Checklist (2026-07-04)

This is the master checklist for getting all 14 kept workflows from "structurally valid" to "proven to
work with real data, end to end." It supersedes nothing in `HANDOFF-CHECKLIST.md` (which stays the
detailed technical reference for *what* was changed and *why*) — this doc is the *sequencing and
verification* layer on top of it.

## The rule for every item below

**Do not start the next task until the current one is verified at ≥95% confidence — meaning an actual
observed result (a real execution, a real API response, a real message received), not just "the
validator says 0 errors."** Structural validation (`n8n_validate_workflow` returning `valid:true`)
proves the JSON is well-formed. It does **not** prove a Google Sheets write lands in the right column,
a Gmail send actually delivers, or a credential's OAuth token is actually live. Those require running
the thing and looking at the result. Where a step can't be verified without spending real API credits
or sending a real message, use the smallest, cheapest, most reversible test that still proves the
path (1 test lead, `maxResults:2-3`, a throwaway Telegram message, etc.) — never skip the check because
it "should just work."

If a gate fails: stop, fix, re-verify the same gate before moving forward. Do not stack a new task on
top of an unverified one.

---

## PART A — ✅ DONE (verified ≥95% — evidence noted per item)

| # | Task | Verification evidence |
|---|---|---|
| A1 | Flow F swapped to harvestapi people-finder | Live `n8n_validate_workflow` on `xDjZ7h4X1YSPRSGI`: `valid:true, 0 errors` (2026-07-04) |
| A2 | Command Center + BDE Agent orchestration wired to correct workflow IDs/actions | Re-fetched both workflows via raw API, confirmed tool node `workflowInputs.value` payloads match target EWT switch cases |
| A3 | `settings.errorWorkflow` set on all 13 non-Infrastructure workflows | Confirmed via `n8n_get_workflow` spot checks + this session's re-fetches |
| A4 | Gemini API key valid | Direct `curl` to `generativelanguage.googleapis.com/v1beta/models` → HTTP 200, real model list returned |
| A5 | 5 credentials populated (Telegram, OpenAI, Anthropic, Gemini, Phantombuster) | Each `n8n_manage_credentials update` call returned `success:true` with an updated `updatedAt` timestamp |
| A6 | 76 nodes across 13 workflows had credentials attached | `scan-creds.mjs` re-run after attachment: `NODES MISSING CREDENTIALS: 0` |
| A7 | All 9 `$vars.*` references eliminated (Community license doesn't support Variables) | Fresh regex sweep of all 14 workflows' node JSON: zero `$vars` matches |
| A8 | Email nodes converted `emailSend`→`gmail` with correct field names | Confirmed via `validate_node` (not guessed): `sendTo`/`subject`/`emailType`/`message` all valid for `resource:message, operation:send` |
| A9 | WhatsApp send-node fallback design preserved | Read `w.connections` directly, confirmed `main[1]` → Telegram-fallback wiring exists, restored `onError:'continueErrorOutput'` to match |
| A10 | Command Center's 4 `googleSheetsTool` nodes credentialed | Direct fetch confirmed `credentials` field populated post-fix |
| A11 | `WhatsApp Message In` trigger disabled (no Meta credential yet, would've risked blocking activation) | Confirmed `disabled:true` in fetched node, re-validated workflow: `enabledNodes` dropped 141→140, 0 new errors |
| A12 | `leadsSheetId` resolved — hardcoded to CRM workbook per user's LEGACY-vs-CRM clarification | Confirmed value `<<PASTE_CRM_WORKBOOK_ID>>` present in `documentId.value` on all 3 affected nodes |
| A13 | `bdeNumber` (`YOUR_WHATSAPP_NUMBER`) confirmed correct by user | User confirmation, no further action |
| A14 | All 14 workflows re-validated after every change above | Each: `n8n_validate_workflow` → `valid:true, errorCount:0` |

**What A14 does NOT prove:** that any node actually executes correctly against live data. That's Part B/C.

---

## PART B — 🔲 REMAINING (strict order — each gate blocks the next)

### B1. Get `TELEGRAM_CHAT_ID`
- **You:** send any message to your Telegram bot.
- **Verify:** I re-run `getUpdates` on the bot token — gate passes when it returns a non-empty
  `result[]` array containing a `message.chat.id`.
- **Do not proceed to B2 until this returns a real chat ID.**

### B2. Set the consolidated env-var block on the n8n host, restart n8n
```
N8N_SELF_API_KEY=<same value as N8N_API_KEY in ~/.mcp.json>
TELEGRAM_BOT_TOKEN=<your bot token>
TELEGRAM_CHAT_ID=<from B1>
WF0_BASE_URL=https://your-n8n-instance.example.com
N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true
```
- **Verify:** `n8n_health_check` succeeds post-restart (confirms n8n came back up cleanly). Then a
  **scoped, low-risk test**: manually execute just the Infrastructure workflow's `EH · Retry
  Execution` node path (or equivalent single-node test) and confirm `$env.N8N_SELF_API_KEY` resolves
  to a non-empty string in the request — not a 401 from n8n's own API.
- **Gate:** the env vars must be confirmed *resolved*, not just *set* — an unset or mistyped var fails
  silently as `undefined` in most expression contexts.

### B3. Complete Google OAuth (3 credentials) in the n8n UI
- **You:** paste Client ID/Secret + click "Connect my account" for `googleSheetsOAuth2Api`
  (`SDg7dl2pZyYOfRen`), `gmailOAuth2` Primary (`ghkKIghDdiuZJcRt`), `gmailOAuth2` Secondary
  (`99uy0YIntfRscVBG`).
- **Verify:** for each, run one minimal read-only test — e.g. a scoped `n8n_test_workflow` execution
  of a single Google Sheets read node (`Read Master_Leads`), and confirm it returns **real row data**,
  not an auth error. For Gmail, send one real test email to yourself and confirm receipt.
- **If "Connect" fails with `redirect_uri_mismatch`:** check Google Cloud Console has
  `https://your-n8n-instance.example.com/rest/oauth2-credential/callback` registered as an authorized redirect URI.
- **Gate:** all 3 credentials must return real data/send real messages, not just show "connected" in
  the UI (a stale/expired token can show connected but fail on first real call).

### B4. Verify sheet structure matches what every workflow expects (new — not done yet)
This was never actually checked against a live sheet. Now that B3 gives real Sheets access:
- Confirm the **"Leads" tab exists inside the CRM workbook** with headers matching what
  `Log Leads to Sheet`/`Read Leads`/`Read_News_Leads` expect to read/write.
- For every distinct `sheetName` referenced across all 14 workflows (`Master_Leads`, `Companies_Input`,
  `API_Credentials_Pool`, `Cred_Locks`, `System_Status`, `Indian_Holidays`, `Email_Sequence`,
  `Suppression_List`, `Touch_History`, `Lead_Responses`, `Email_Copy_Config`, `Commented_Posts`, `Leads`,
  etc.) — read the actual header row and diff it against the column names each node's `fieldsUi`/mapping
  config references. A mismatched header silently breaks `appendOrUpdate` matching or produces blank
  columns instead of an error.
- **Gate:** every sheet/tab referenced by a node must exist with the exact expected headers before any
  workflow touching it is activated. Log any mismatches found and fix the sheet (not the workflow,
  unless the workflow's column name is actually wrong).

### B5. Pool-sheet keys
- **You:** add Lusha, Apollo, and Phantombuster login/password rows to `API_Credentials_Pool` directly
  in the CRM sheet (no n8n access needed — this is a spreadsheet edit).
- **Verify:** run one WF0 claim/commit round trip per pooled service (e.g. trigger `WF0 Claim · Apollo`
  in isolation) and confirm it returns a claimed key rather than an empty/error result.

### B6. Sheet columns for deferred R-upgrades (not blocking base activation — can run in parallel with B7+)
- `Email_Sequence`: `Inbox_Used`, `Email2_Due_Date`, `Email3_Due_Date`, `Open_Triggered`,
  `Open_Triggered_At`, `Reschedule_Date`
- `Email_Copy_Config`: `Best_Subject_Variant`
- New tab `Inbox_Config` (LOGS workbook): `Inbox_ID`, `Gmail_Credential_Name`, `Warmup_Start_Date`,
  `Daily_Max_Cap`
- **Gate:** none — these only need to exist before the deferred R-upgrades (Part D) are built, not
  before base activation.

### B7. Delete the 5 superseded workflows — ⚠️ destructive, needs your explicit go-ahead each time
| Delete | Superseded by |
|---|---|
| `0i5Lut2mUK31OFMV` (old News Assistant) | Lead Sourcing `xDjZ7h4X1YSPRSGI` |
| `TbiWCrEcAP55KZLv` (old WF1, also corrupted) | Lead Sourcing `xDjZ7h4X1YSPRSGI` |
| `LYQzoYZafSvy3ykr` (old WF0 Router) | Infrastructure `nIpYibCEJSkuvdeP` |
| `SZ7KCiA3UyK8Z9xi` (old WF0 Cycle Reset) | Infrastructure |
| `khzxRfY9UBUu8NWC` (old Error Handler) | Infrastructure |
- **Verify before deleting:** re-confirm via `n8n_list_workflows` + a text search of all *other* live
  workflows' JSON for these 5 IDs — nothing should reference them (already true as of 2026-07-04, but
  re-check at delete time in case anything changed).
- **Verify after deleting:** `n8n_list_workflows` no longer lists them; no new validation errors appear
  on any workflow that might have referenced them.
- **I will not run this step without you explicitly saying "go ahead and delete them."**

### B8. Activate + smoke-test in strict dependency order
Each sub-step is its own 95%-confidence gate — do not activate the next workflow until the current
one's smoke test passes with a **real observed execution**, not just "activated without error."

**B8a. Infrastructure** (`nIpYibCEJSkuvdeP`)
- Activate. Test: POST to `/webhook/credential-router` with a test service name → confirm it returns a
  claimed key from a real pool row (or a clear "no key available" if the pool is empty — either is a
  pass, a silent 500 is not).
- Test the self-healing handler: intentionally trigger a failing execution in a disposable test
  workflow with `errorWorkflow` pointed at Infrastructure → confirm the error handler classifies it,
  retries if transient, and posts a real Telegram alert.
- **Gate:** both the claim/commit round trip and the error-handler alert must be observed working
  before touching Lead Sourcing.

**B8b. Lead Sourcing** (`xDjZ7h4X1YSPRSGI`)
- Activate. Test `{action:"news_leadgen"}` via the EWT with a narrow, cheap keyword set → check
  `n8n_executions` for a fully green run → confirm the brief actually lands in Gmail (check the inbox)
  and/or Telegram.
- Test `{action:"find_linkedin_leads", keywords:"...", maxResults:3}` (small `maxResults` to limit
  Apify spend) → confirm rows land in `Master_Leads` with correctly-formed `Person_ID` (md5 of the raw
  LinkedIn URL) and companies get queued to `Companies_Input`.
- Test the `Companies_Input` poll trigger with one manually-added test company → confirm it runs the
  full WF1 enrichment chain (Phantombuster → Apollo/Lusha → MillionVerifier, in that real order, not
  the plan-diagram order) and writes a complete `Master_Leads` row.
- **Gate:** all 3 sub-flows (news brief, LinkedIn people search, company enrichment) must show a real,
  correct result in the destination sheet/inbox before touching the Cold Email family.

**B8c. Cold Email family** (WF3a `vr0YPhmtFUK5gt1Z`, WF3b `Qyj747Q3e9rPcH3f`, WF3c `q9DB5Kjp56X61qAl`,
WF3e `YHOeuqnPZlXAggoi`, Open Tracker `bS1cKK3tSVzbBiDS`)
- Mark exactly one test lead in `Master_Leads` as eligible. Activate WF3a, let it draft → confirm the
  draft lands in `Email_Sequence` and a Telegram approval prompt is sent.
- Approve via the callback path → confirm a real email actually sends (check the Sent folder) and
  `Email_Sequence`/`Master_Leads` update to reflect "sent."
- Send a test reply to that thread → confirm WF3b classifies it and updates state correctly.
- Run WF3c manually → confirm the weekly digest reflects the one test send accurately.
- **Gate:** the full send→reply→digest loop must be observed correct on one real test lead before
  activating for the full lead list.

**B8d. WF2 family** (Main Commenter `AdIk7TIeYwITHrn7`, Callback `WFbXiXJ6T7kqxuEq`, Followup
`7KXvueJpyppfLURn`, Response Monitor `9tTyIYn1mQ4K7Mw1`)
- Same single-test-item discipline: one real LinkedIn activity item through comment-draft → Telegram
  approval → post → response monitoring, before activating broadly.

**B8e. Command Center + BDE Agent** (`ZQJr5wMNW2CkrcYW`, `M3Z3u4Loghqs0rv1`)
- Send a real chat message to each agent invoking every tool at least once (`Run_News_LeadGen`,
  `Find_LinkedIn_Leads`, `Add_Companies_Bulk`, `Add_Company_To_Pipeline`, the 4 BDE tools) → confirm
  each round-trips to the correct workflow ID with the correct `action` payload and returns a sane
  response to the chat.

---

## PART C — 🔬 FINAL END-TO-END VERIFICATION SUITE

Run this only after every gate in Part B has passed. This is the comprehensive, "prove the whole
system works" pass — not a repeat of the individual smoke tests above, but a check that they all hold
together under realistic concurrent conditions.

1. **Full daily cycle simulation.** Let one real scheduled cycle run start-to-finish untouched
   (News Assistant's 10AM brief → lead signal detection → Companies_Input queueing → WF1 enrichment →
   Cold Email drafting → approval → send). Watch `n8n_executions` across all workflows for the whole
   window. Pass criteria: zero unexplained failures; every expected downstream effect (sheet row,
   email, Telegram message) is observed, not just "no red X in the UI."
2. **Concurrent credential-pool stress check.** Trigger 2+ enrichment paths that both need the same
   pooled credential (e.g. two companies needing Apollo at once) and confirm WF0's claim/commit locking
   actually serializes them — no double-claim, no silent overwrite in `Cred_Locks`.
3. **Error-path check.** Deliberately break one thing (e.g. temporarily revoke a credential) and
   confirm: the workflow fails gracefully (not silently), the error routes to Infrastructure's handler,
   the handler classifies it correctly (transient vs credential_issue vs unknown), and you get a real
   alert. Then restore and confirm normal operation resumes.
4. **Data integrity spot-check.** Pick 3 random rows each in `Master_Leads`, `Email_Sequence`, and
   `Companies_Input` that were written during this verification pass. Manually confirm every column has
   the correct type/format (no `undefined`, no `[object Object]`, no wrong date format, `Person_ID` is
   a valid md5 hex string, no duplicate rows from a failed dedup).
5. **Dual-inbox / rate-limit sanity check** (if WhatsApp/pool sending is live): confirm no single
   credential exceeded its expected daily cap during the test window (check `System_Status` /
   `Cred_Locks` counters).
6. **Cost check.** Review actual API spend during this verification window against expectations (Apify,
   Gemini, Apollo, Lusha, Phantombuster) — a runaway loop or an unintended full-list run during testing
   would show up here before it becomes a production surprise.
7. **Rollback readiness.** Confirm you know how to deactivate any single workflow independently without
   affecting the others (they're loosely coupled via `executeWorkflow`/webhook calls, not hard-wired) —
   this isn't a fix, it's confirming the safety net exists.

**Final sign-off criteria:** every item in Parts A, B, and C shows a real, observed pass — not an
absence of errors, but a positive confirmation that the intended effect happened. Only then is "the
workflows run without errors" actually a true statement rather than a hopeful one.
