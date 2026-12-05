# Node Types, Patterns & Workflow JSON Skeleton

## Core Nodes (type IDs for workflow JSON)

`manualTrigger` `scheduleTrigger` `webhook` `errorTrigger` `httpRequest` `code` `set` (Edit Fields) `if` `switch` `filter` `merge` `splitOut` `splitInBatches` (Loop) `wait` `stopAndError` `noOp` `executeWorkflow` `respondToWebhook` `sendEmail` `stickyNote` — all prefixed `n8n-nodes-base.`

## Patterns

**HTTP API:** named credential · timeout (≥30s) · IF on status code · handle 4xx/5xx · check built-in pagination/retry in `get_node`.

**Pagination:** prefer HTTP Request built-in pagination (Response-Contains-Next-URL / By-Offset). Else manual: fetch → IF more-pages → SplitInBatches → increment counter → loop.

**Transform:** simple map → Set; complex/array/string → Code; drop items → Filter; array→items → Split Out; combine branches → Merge (Index/Key/Append).

**Webhook:** unique path · method matches caller · data under `.body` · validate payload with IF/Switch · `respondToWebhook` for sync, else 200-then-process.

**Error handling (production):**
- Dedicated Error Handler workflow with `errorTrigger` → Slack/Email alert with `{{ $execution.id }}`; set as the workflow's Error Workflow in settings.
- `stopAndError` after IF checks for explicit halts.
- Code try/catch → `return [{ json: { error: e.message, failed: true } }]` → IF on `json.failed`.

**Sub-workflows:** `executeWorkflow` node; sub starts with Execute Workflow Trigger (prod) / Manual (test); return structured output.

**AI Agent** (`@n8n/n8n-nodes-langchain.agent`): connection types `ai_languageModel` (required), `ai_memory`, `ai_tool`, `ai_document`, `ai_textSplitter`, `ai_vectorStore`, `ai_embedding`, `ai_outputParser`. Validate with profile `ai-friendly`.

## Workflow JSON skeleton

```json
{
  "name": "Descriptive Name",
  "nodes": [{
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "Descriptive Node Name",
    "type": "n8n-nodes-base.httpRequest",
    "typeVersion": 4,
    "position": [250, 300],
    "parameters": {}
  }],
  "connections": {},
  "settings": { "errorWorkflow": "error-handler-id" }
}
```

Connections use smart params: IF → `sourcePort:"branch:true"/"branch:false"`; Switch → `sourcePort:"case:0"/"case:1"`.
