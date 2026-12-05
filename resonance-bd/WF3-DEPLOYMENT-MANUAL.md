# WF3 Cold-Email Outreach — Deployment & Config Manual

This is the operator manual for the WF3 cold-email system. It plugs into the existing
`resonance-bd` stack (WF0 credential router, WF1 enrichment → `Master_Leads`, WF2 commenting,
shared `Touch_History`, `System_Status` STOP switch, Indian_Holidays, Telegram alerts).

## 0. The workflows

| Workflow | n8n ID | Trigger(s) | Status |
|---|---|---|---|
| **WF3a Outreach Sender** | `vr0YPhmtFUK5gt1Z` | Schedule 10:00 Tue–Fri + Execute-Workflow | Deployed inactive |
| **WF3b Reply & Bounce Monitor** | `Qyj747Q3e9rPcH3f` | Schedule every 3h + Execute-Workflow | Deployed inactive |
| **WF3c Weekly Digest** | `q9DB5Kjp56X61qAl` | Schedule Mon 09:00 + Execute-Workflow | Deployed inactive |
| **WF3e Lapsed Revival** | `YHOeuqnPZlXAggoi` | Schedule Mon 02:00 + Execute-Workflow | Deployed inactive |
| **Email Open Tracker** | `bS1cKK3tSVzbBiDS` | Webhook `/email-open` | Deployed inactive |
| **WF2 Callback Handler** | `WFbXiXJ6T7kqxuEq` | Webhook `/telegram-callback` | Extended for ✅/✏️ (done) |
| **BDE Control Agent** | `M3Z3u4Loghqs0rv1` | Chat (n8n web chat) | Deployed — attach Anthropic cred |
| Error Workflow | `khzxRfY9UBUu8NWC` | (set as each WF's Error Workflow) | existing |

**Control Agent:** Claude Sonnet 4.6 agent with WF3a/b/c/e wired as tools (each via its Execute Workflow
Trigger, force-run by default). Operate in natural language via the n8n chat panel — "send today's batch",
"check replies now", "weekly numbers", "revive cold leads". **To use:** attach an Anthropic credential to
the `Claude (Anthropic)` node. Telegram-in-front can be added later by forwarding the WF2 handler's
`other_message` path here. WF1/WF2 become tools once they get Execute Workflow Triggers.

**Orchestration:** every scheduled WF3 has an `Execute Workflow Trigger` ("When Called by Agent",
passthrough input) alongside its schedule, plus a `Respond to Caller` node returning
`{ok, workflow, ...}`. Agent/manual runs bypass the day/time gate (still respect `STOP`) when the caller
passes `force_run` (default true on the agent path). A future central BDE AI-Agent can call each as a tool.

## 1. Google Sheets to create (before activating)

**LOGS workbook:**
- **`Email_Sequence`** (one row per lead, keyed by `Person_ID`). Headers:
  `Person_ID | Person_Name | Company | To_Email | Gmail_Thread_Id | Gmail_Msg_Id |
  Email1_Subject | Email1_SubjectVariant | Email1_Body | Email1_Status | Email1_Sent_At |
  Email2_Body | Email2_Status | Email2_Sent_At | Email3_Body | Email3_Status | Email3_Sent_At |
  Opens | Last_Open_At | Clicks | Tracking_Id | Reply_Detected_At | Reply_Text | Reply_Tag |
  Bounce_Status | Verify_Status | Lead_Stage | Last_Updated`
- **`Suppression_List`**: `Email | Person_ID | Reason | Added_At`

**CRM workbook:**
- **`Lead_Responses`**: leave headers empty OR pre-create columns mirroring `Master_Leads` plus
  `Reply_Text | Reply_Tag | Responded_At | Email_Thread_Id | Recontact_Date`. (WF3b appends via
  auto-map, so it copies whatever columns the incoming lead row has.)
- **`Email_Copy_Config`** (single config row — see §4).
- Add column **`Email_Stage`** to **`Master_Leads`** (header name exactly `Email_Stage`).

`Touch_History` and `Companies_Input` already exist (from WF1/WF2) and are reused as-is.

## 2. Conditional formatting — red row on `no_interest`

In `Master_Leads`: Format → Conditional formatting → Apply to range `A2:Z` →
"Custom formula is" → `=$<col>2="no_interest"` where `<col>` is the `Email_Stage` column letter →
fill red. (One-time UI step; n8n writes the value, Sheets colours the row.)

## 3. Environment variables (Settings → Variables, or n8n env)

`WF0_BASE_URL` (e.g. https://your-n8n-instance.example.com) · `TELEGRAM_BOT_TOKEN` · `TELEGRAM_OPERATOR_CHAT_ID`
(all already set for WF2) · **`DIGEST_EMAIL_TO`** (new — where the weekly digest goes).

## 4. `Email_Copy_Config` keys (this is where you paste your email formats)

Create one row with these columns. **Paste your three email formats/prompts into the `*_Prompt` cells —
this is the only place the copy is defined.**

| Column | Example value | Purpose |
|---|---|---|
| `Send_Mode` | `review` | `review` = Telegram approve before send; `auto` = send directly |
| `Warmup_Enabled` | `true` | ramp 10→20→35→50/day during first 30 days (review only) |
| `Workflow_Go_Live_Date` | `2026-06-20` | start date for warmup ramp |
| `LLM_Model` | `gpt-4o` | OpenAI model (swap to `gpt-4.1`, etc.) |
| `Signature` | `Owais M\nResonance Digital\nGoregaon, Mumbai` | appended to every email |
| `Opt_Out_Line` | `No worries if the timing's off, just let me know and I'll keep out of your inbox.` | subtle opt-out |
| `Banned_Words` | `stunning,amazing,loved,...` | anti-AI gate (comma-separated) |
| **`Email1_Prompt`** | *(your email 1 format)* | first email |
| **`Email2_Prompt`** | *(your email 2 format)* | follow-up @ +14d |
| **`Email3_Prompt`** | *(your email 3 format)* | final follow-up @ +28d |

The LLM is told to return `{subjectA, subjectB, body, ps}` JSON and to reference one specific
named project/campaign; the signature + opt-out are appended automatically (do not put them in the prompt).

## 5. WF0 credential pool — add OpenAI

Add a row to `API_Credentials_Pool`: `Service=openai`, `Login_Email=<acct>`, `API_Key=<sk-...>`,
quota fields as per other services, `Status=active`. WF3a claims/commits `openai` exactly like
`gemini`. (WF3b's reply classifier uses the existing `gemini` service.)

## 6. Extend the WF2 Callback Handler for email approvals (review mode)

Telegram allows one webhook per bot, and WF2 owns `/telegram-callback`. The WF3a approval buttons send
`callback_data` = `emailsend:<Person_ID>` / `emailedit:<Person_ID>`. Add to `wf2-callback-handler`:
- In **Route by Action** switch: add outputs `emailsend` and `emailedit`.
- `emailsend` → read the draft row from `Email_Sequence` by `Person_ID` → **Gmail send** (To_Email,
  Email1_Subject, Email1_Body + open pixel) → update `Email_Sequence` (Gmail_Thread_Id, Gmail_Msg_Id,
  Email1_Status=sent, Email1_Sent_At) + `Master_Leads` Email_Stage=contacted → answerCallbackQuery.
- `emailedit` → force_reply asking for new copy; on the text reply (matched by Person_ID), update the
  draft body then send as above.
*(This will be applied live via `n8n_update_partial_workflow` once the instance is reachable, so it can
be validated against the running WF2.)*

## 7. Deploy order

1. Create the sheets (§1) + conditional format (§2) + env vars (§3) + config row (§4) + OpenAI pool (§5).
2. Import each `wf3-*.json` (n8n → Import from File), or they get created via MCP.
3. In **every** Google Sheets node, replace `<<PASTE_CRM_WORKBOOK_ID>>` / `<<PASTE_LOGS_WORKBOOK_ID>>`
   with the real workbook IDs, and attach the Google Sheets credential.
4. Attach **Gmail OAuth** credential to all Gmail nodes (WF3a, WF3c, and the WF2 handler send node).
5. Set each workflow's **Error Workflow = `resonance-error-handler`** (Settings).
6. Activate the **Open Tracker** first (so the pixel URL is live), then WF3b, WF3c, WF3e, then WF3a last.
7. Telegram `setWebhook` is already pointed at `/telegram-callback` for the bot (from WF2) — no change.

## 8. Deliverability prerequisites (required before real sends)

- **SPF, DKIM, DMARC** on the sending domain. Strongly consider a dedicated sending subdomain so a spam
  hit never burns the primary domain.
- **Warm up** the mailbox: keep `Warmup_Enabled=true` + `Send_Mode=review` for the first month
  (ramp 10→50/day), then flip `Send_Mode=auto` and the cap becomes a flat 50.

## 9. Testing (end-to-end)

- Put 1–2 test rows in `Master_Leads` with your own addresses + a `Person_ID` + filled name/role/
  company/work + `Email_Stage` blank. Manually execute WF3a (or wait for 10:00 Tue–Fri): confirm the
  email sends, threads, and `Email_Sequence`/`Email_Stage`/`Touch_History` update. Check `n8n_executions`.
- **Reply path:** reply from the test address → WF3b sets `response_pause`, Gemini tags it, routes to
  `Lead_Responses` (interested) or red `no_interest`, fires Telegram, halts the sequence.
- **Bounce/OOO:** send to an invalid address + an OOO autoresponder → confirm `bounced` (suppressed) vs
  ignored.
- **Follow-up timing:** in a test copy, shorten the +14d checks (the `D14` constant in WF3a's Build
  Queue) to minutes to confirm follow-up 2/3 send in-thread and lapse fires.
- **Empty columns:** test rows missing email / name / work → confirm `no_email` / `enrich_failed` and no send.

## 10. Known validator note

`n8n_validate_workflow` reports "Range/Values required" on every Google Sheets `update` node. This is a
**false positive** — `validate_node` shows the live v4.7 schema uses the `columns` mapping (which these
nodes use, identical to the working WF2 nodes); `range`/`values` are legacy fields not even exposed.
Safe to ignore. The `onError: continueErrorOutput` warnings on IF/Switch/loop nodes are also false
positives (those are normal second-branch outputs, not error outputs).
