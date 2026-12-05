# MCP Tool Reference (`mcp__n8n-mcp__*`)

**No API key needed:** `search_nodes` (find type IDs), `get_node` (schema; use `detail="standard"`), `validate_node`, `validate_workflow`, `search_templates` (2,352+), `get_template`, `tools_documentation`.

**Instance tools:** `n8n_health_check`, `n8n_list_workflows`, `n8n_get_workflow`, `n8n_generate_workflow`, `n8n_create_workflow`, `n8n_update_partial_workflow` (preferred edits, 80-90% token savings), `n8n_update_full_workflow`, `n8n_delete_workflow`, `n8n_validate_workflow`, `n8n_autofix_workflow`, `n8n_test_workflow`, `n8n_executions`, `n8n_deploy_template`, `n8n_workflow_versions`, `n8n_manage_credentials`, `n8n_manage_datatable`, `n8n_audit_instance`.

**`n8n_update_partial_workflow` operations:** `addNode`, `removeNode`, `updateNode` (key is `updates`, not `parameters`), `moveNode`, `disableNode`/`enableNode`, `patchNodeField` (regex/replaceAll), `addConnection`/`removeConnection`/`rewireConnection`, `cleanStaleConnections` (run after deleting nodes), `updateName`, `updateSettings`, `addTag`/`removeTag`, `activateWorkflow`/`deactivateWorkflow`.

**GitHub MCP** (`mcp__github__get_file_contents`, `search_code`) — fetch source from `czlonkowski/n8n-mcp`, `czlonkowski/n8n-skills` only when a skill/MCP answer is insufficient.

## nodeType format — two formats, getting this wrong is the #1 error

| Context | Format | Example |
|---------|--------|---------|
| search/validate tools | short prefix | `nodes-base.slack`, `nodes-langchain.agent` |
| workflow JSON | full prefix | `n8n-nodes-base.slack`, `@n8n/n8n-nodes-langchain.agent` |
