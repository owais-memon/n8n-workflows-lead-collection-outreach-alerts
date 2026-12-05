# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## n8n Workflow Builder — Project Guide

Build production-grade n8n workflows on a live instance. Every workflow must run without errors and meet industry standards for reliability and maintainability.

---

## Source of Truth & Escalation Policy

**Primary (always use these first):**
1. **n8n-mcp tools** (`mcp__n8n-mcp__*`) — live node schemas, validation, templates, deployment. This is authoritative; it reads the live instance.
2. **n8n-skills** (auto-activating plugin: expression-syntax, mcp-tools-expert, workflow-patterns, validation-expert, node-configuration, code-javascript, code-python, code-tool) — encode the patterns and gotchas in the reference docs below.

**Escalate to web docs ONLY on persistent failure:**
- Build normally with MCP + skills + this guide.
- If a node/workflow errors, fix and retry using `n8n_autofix_workflow`, `validate_node`, `get_node`, and `n8n_validate_workflow`.
- **Only after 3 failed fix attempts on the same error**, `WebFetch` the official docs:
  `https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.<nodename>/`
  (expressions: `/code/expressions/`, data: `/data/data-structure/`, errors: `/flow-logic/error-handling/`)
- Do NOT WebFetch docs preemptively or for routine building — it wastes tokens. `get_node` is faster and live.

When `get_node` and any doc disagree, trust `get_node`.

---

## Build Process

1. `n8n_health_check` → confirm instance up
2. `search_templates` → reuse if one fits (`n8n_deploy_template`)
3. `search_nodes` → get exact type IDs
4. `get_node detail="standard"` → exact params + current `typeVersion`
5. Build JSON — configure **every** param explicitly (defaults are the #1 runtime-failure cause); node `id` must be **UUID v4**
6. `n8n_validate_workflow` (profile `runtime`; `ai-friendly` for LangChain) → expect 2-3 validate→fix cycles
7. On error: `n8n_autofix_workflow` → fix → re-validate. After 3 failures on same error, escalate to web docs.
8. `n8n_create_workflow` → deploy **inactive** → set credentials → activate
9. `n8n_test_workflow` with realistic data → check `n8n_executions` for shape/errors

---

## Reference Docs

Deep technical reference lives in `docs/` and is **not** loaded automatically — open the relevant file when the task actually touches that topic, don't read all of them up front.

| File | When to use it | Contains |
|---|---|---|
| [docs/mcp-tools-reference.md](docs/mcp-tools-reference.md) | Any time you're picking which `mcp__n8n-mcp__*` tool to call, or building/editing workflow JSON and need the short-vs-full `nodeType` format. | Full tool list (no-API-key tools vs instance tools), all `n8n_update_partial_workflow` operation names, the nodeType format table (search/validate vs workflow JSON). |
| [docs/critical-gotchas.md](docs/critical-gotchas.md) | Before writing/editing nodes, and whenever a workflow fails silently (wrong data, no error, unexpected behavior). | 16 numbered gotchas that cause silent failures — webhook `.body` nesting, nodeType format, UUID ids, credential handling, typeVersion, Code node return shape, `$vars` license gotcha, `onError`/connection safety, credential-update schema quirks. |
| [docs/expressions-code-reference.md](docs/expressions-code-reference.md) | Writing `{{ }}` expressions in node fields, or writing a Code node's JavaScript body. | Item data shape (`json`/`binary`/`pairedItem`), expression syntax cheatsheet (`$json`, `$node`, `$now`, `$jmespath`, etc.), Code node JS patterns and the "All Items" vs "Each Item" mode rule. |
| [docs/patterns-and-skeleton.md](docs/patterns-and-skeleton.md) | Designing a new workflow's structure — which node type to reach for, how to wire HTTP/pagination/webhook/error-handling/sub-workflow/AI-Agent patterns, or assembling the raw workflow JSON. | Core node type-ID list, per-pattern guidance (HTTP API, pagination, transform, webhook, error handling, sub-workflows, AI Agent connection types), the full workflow JSON skeleton with smart connection params. |

---

## Quality Bar
Descriptive node names (never "HTTP Request1") · UUID v4 ids · Sticky Notes for non-obvious logic · real credential IDs or omit · external API ⇒ error handling · production ⇒ Error Workflow set · Set node for normalization over long inline expressions · all params explicit · test with realistic data · prefer built-in integration nodes over raw HTTP · `n8n_update_partial_workflow` for edits · templates before scratch.

---

## Files & Project State

- **Top-level `*.json`** — current canonical exports, kebab-case, one workflow per file. Save/refresh these here whenever you deploy or edit the corresponding live workflow.
- **`resonance-bd/`** — historical/legacy workflow exports and build scripts from earlier iterations of this project (the original 17-workflow BD pipeline before consolidation). Some are superseded by files at the top level (e.g. `resonance-bd/wf1-agency-org-chart-builder.json` is superseded by the merged `lead-sourcing-and-enrichment.json`) — check `HANDOFF-CHECKLIST.md` before assuming anything in here is still live or authoritative.
- **`crm-sheet-import/`** — CSV templates for seeding the CRM Google Sheet tabs. Reflects an earlier single-workbook design; current live sheet structure may have since split into separate CRM/LOGS/LEGACY workbooks — verify current IDs against `HANDOFF-CHECKLIST.md`, not this folder.
- **`HANDOFF-CHECKLIST.md`** — the **live, current** project status doc: what's deployed, what's validated, what's still gated on user action (credentials, OAuth, env vars). Always check this first before starting new work — it reflects actual current state, including workflow/credential IDs on the live n8n instance.
- **`VERIFICATION-CHECKLIST.md`** — the sequencing/verification layer on top of `HANDOFF-CHECKLIST.md`: strict-order gates from "structurally valid" to "proven working with real data," each requiring an observed result, not just validator-green.
- **`SETUP-CHECKLIST.md`** — an earlier iteration's setup doc (references a different single-workbook CRM sheet ID than what's currently live). Historical only; don't trust its specific IDs/values without cross-checking `HANDOFF-CHECKLIST.md`.
- **`.claude/agents/n8n-workflow-architect.md`** — a custom Opus-model subagent scoped to designing/building/validating/deploying complex multi-workflow n8n architectures (owns this project's WF0/WF1-scale builds). Delegate large structural builds to it rather than doing the full discovery→build→validate→deploy cycle inline.
