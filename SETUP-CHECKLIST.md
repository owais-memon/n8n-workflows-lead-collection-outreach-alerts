# Resonance BD — Credential & Deployment Checklist

This covers everything needed to get all the workflows in this folder running end to end: the CRM sheet, every third-party credential, and the env vars / workflow variables each workflow expects.

I could not create live accounts, type API keys/passwords into any form, or open your n8n instance directly in this session (no browser connector is active and the sandbox used to generate files lost network access partway through). Everything below is prepared so you can move fast — you just paste in the actual secret values yourself.

## 1. The CRM sheet

**Status: created, IDs already patched into every workflow JSON file in this folder.**

- Sheet: **Resonance BD CRM**
- ID: `<<PASTE_CONSOLIDATED_CRM_WORKBOOK_ID>>`
- Link: https://docs.google.com/spreadsheets/d/<<PASTE_CONSOLIDATED_CRM_WORKBOOK_ID>>/edit

I created this via the Google Drive connector, which only does whole-file operations (create/copy/read) — it has no Sheets-API access to add tabs or write cell ranges to an existing file. So the sheet currently exists but is empty. Folder `crm-sheet-import/` still has the 11 CSVs (one per tab, with consistent 5-lead sample data) — import each one into this exact sheet:

1. Open the link above.
2. File → Import → Upload `01_Companies_Input.csv` → Import location: **Insert new sheet(s)**.
3. Repeat for the other 10 CSVs, renaming each resulting tab to match the filename minus the number prefix (e.g. `02_Master_Leads.csv` → tab `Master_Leads`). Delete the default empty `Sheet1`.

This is one workbook with all 11 tabs rather than the 3 separate workbooks the original workflow READMEs implied (CRM / Logs / News-Leads) — simpler to manage. Every `<<PASTE_CRM_WORKBOOK_ID>>` and `<<PASTE_LOGS_WORKBOOK_ID>>` placeholder across all 15 workflow files now points to this one ID; the `leadsSheetId` workflow variable in n8n should be set to it too (§7).

Row `API_Credentials_Pool` has placeholder text like `PASTE_GEMINI_API_KEY_HERE` in the `API_Key` column for every service — replace those cells yourself once you have each key. I deliberately left them as placeholders rather than real-looking strings.

## 2. n8n instance

Your instance is live at **your-n8n-instance.example.com** (it responded to a request). To actually import these workflow JSON files, attach credentials, and activate them, I need either:
- The Claude in Chrome extension connected to this session (you stay logged into n8n; I navigate, you type any secret into the credential forms), or
- You do the import/credential/activate steps yourself using the checklist below as a reference.

## 3. n8n-native credentials to create (Settings → Credentials → Add Credential)

| Credential type | Used by | Get it from |
|---|---|---|
| Google Sheets OAuth2 (or Service Account) | Every `googleSheets` / `googleSheetsTrigger` / `googleSheetsTool` node, all workflows | Google Cloud Console → enable Sheets API → OAuth client, sign in as `your-email@example.com` |
| OpenAI | Command Center's primary chat model | platform.openai.com → API keys |
| Anthropic | Command Center's fallback chat model | console.anthropic.com → API keys |
| Google Gemini (PaLM) API | News Assistant's Gemini chat nodes, WF2 Main Commenter's Gemini chat node | aistudio.google.com → Get API key (**note:** this is a *different* slot from the Gemini key you'll also put in the `API_Credentials_Pool` sheet — the langchain chat nodes need their own n8n credential even though it can be the same key value) |
| Telegram API | Error Handler, News Assistant's Telegram nodes/trigger | Message @BotFather on Telegram → `/newbot` → bot token |
| WhatsApp Business Cloud | News Assistant's WhatsApp nodes/trigger | Meta for Developers → WhatsApp product → requires Meta Business verification + a phone number |
| Gmail OAuth2 | WF3c Weekly Digest, WF3b Reply Monitor | Google Cloud Console OAuth client, sign in as `your-email@example.com` |
| SMTP | News Assistant's "Send Summary/Lead Alert Email" nodes | Whatever mailbox you want these sent from (can reuse Gmail SMTP) |

## 4. Raw API keys for `API_Credentials_Pool` (NOT n8n credentials — pasted directly into the sheet)

WF0 (Credential Router) hands these out to WF1/WF2/WF3 on demand, so they live as plain values in the sheet, not in n8n's credential store.

| Service | Used for | Get it from |
|---|---|---|
| `gemini` | Column L/M/Q generation, reply classification | aistudio.google.com |
| `phantombuster` | LinkedIn employee scraping, profile scraping | phantombuster.com — also set `PHANTOMBUSTER_AGENT_COMPANY_EMPLOYEES` and `PHANTOMBUSTER_AGENT_PROFILE_SCRAPER` agent IDs as n8n env vars once you've built those two Phantombuster agents |
| `millionverifier` | Email guess verification | millionverifier.com |
| `apollo` | Person/email enrichment fallback | apollo.io |
| `lusha` | Phone number lookup | lusha.com |
| `apify` | Instagram profile scraping | apify.com |
| `youtube` | YouTube Data API search for ad attribution | Google Cloud Console → enable YouTube Data API v3 → API key |
| `anthropic` | Used as a pool-routed key in WF1's legacy-match step, separate from the Command Center's n8n credential | console.anthropic.com |
| `openai` | Listed in WF0 design for future use even though no current node calls it via the pool | platform.openai.com |

Suggested account email for all new signups: **your-email@example.com**. I can't create these accounts or enter the resulting keys myself — that's a hard rule on my end, not a preference.

## 5. One credential outside this pattern — flag before you set it up

`wf2-main-commenter.json` automates a LinkedIn "Follow" click via a headless browser (`BROWSERLESS_URL`, `BROWSERLESS_TOKEN` env vars) using your raw LinkedIn session cookie (`LINKEDIN_LI_AT` env var). This is materially riskier than the other integrations — automating actions on LinkedIn's own UI with a personal session cookie can trigger account restrictions under LinkedIn's terms. Worth deciding deliberately whether to enable that branch at all before wiring it up.

## 6. Environment variables (Settings → Environments, or your `.env` if self-hosted)

| Variable | Value |
|---|---|
| `WF0_BASE_URL` | `https://your-n8n-instance.example.com` (no trailing slash) |
| `TELEGRAM_BOT_TOKEN` | from BotFather |
| `TELEGRAM_OPERATOR_CHAT_ID` | your Telegram chat ID (message the bot, then check `getUpdates`) |
| `PHANTOMBUSTER_AGENT_COMPANY_EMPLOYEES` | agent ID from your Phantombuster dashboard |
| `PHANTOMBUSTER_AGENT_PROFILE_SCRAPER` | agent ID from your Phantombuster dashboard |
| `DIGEST_EMAIL_TO` | where the weekly digest goes |
| `BROWSERLESS_URL` / `BROWSERLESS_TOKEN` | only if enabling the LinkedIn follow step (see §5) |
| `LINKEDIN_LI_AT` | only if enabling the LinkedIn follow step (see §5) |

## 7. Workflow variables (Settings → Variables, n8n UI)

| Variable | Value |
|---|---|
| `leadsSheetId` | same Sheet ID as above (see §1) |
| `senderPhoneId` | WhatsApp Business phone number ID |
| `bdeNumber` | your WhatsApp number (for the news assistant to message you) |
| `telegramChatId` | same as `TELEGRAM_OPERATOR_CHAT_ID` |
| `emailFrom` / `emailTo` | for the News Assistant's SMTP sends |

## 8. Suggested order

1. Create the Google Sheet (§1), get its ID, send it to me — I'll patch all the workflow JSON files.
2. Create the Google Sheets OAuth credential first (almost every node needs it).
3. Stand up WF0 (Credential Router) and WF0 (Cycle Reset) — everything else depends on them. Fill in real keys in `API_Credentials_Pool` before activating anything that calls WF0.
4. Import + activate in this order: WF0 → Error Handler (set as every other workflow's Error Workflow) → WF1 → Command Center → News Assistant → WF2 set → WF3 set.
5. Test each with `n8n_test_workflow`-style manual runs against the sample rows already in the sheet before turning on schedules/triggers for real.
