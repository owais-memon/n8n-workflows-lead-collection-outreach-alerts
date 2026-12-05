# Expressions & Code Node Reference

## Data Shape

Items flow as `[{ json: {...}, binary?: { data: { mimeType, data } } }]`. `json` always present; `binary` only for files. `pairedItem` links lineage.

## Expressions (`{{ }}` in node fields; never nest)

```
$json.field | $json["with-space"] | $json.a.b | $json.arr[0] | $json.x?.y ?? 0
$input.first()/.last()/.all()/.item .json.field
$node["Name"].json.field   $("Name").first().json.field   $("Name").all()
$workflow.id/.name  $execution.id/.mode  $runIndex  $itemIndex  $prevNode.name
$vars.x  $env.X
$now / $today (Luxon): $now.toISO(), $now.toFormat('yyyy-MM-dd'), $now.minus({days:7}).toISO(), DateTime.fromISO($json.d)
$jmespath($json, "items[?status=='active'].name")
$json.tags.join(', ')  .toUpperCase()  .toFixed(2)  Object.keys($json).length
```

## Code Node (JavaScript)

Mode: **"All Items"** (95%) iterates manually; "Each Item" only for independent per-item work.

```js
const items = $input.all();
const x = $input.first().json.body.field;     // webhook: .body
const prev = $("Node Name").first().json;
const res = await $helpers.httpRequest({ method:'GET', url, headers:{Authorization:`Bearer ${$env.TOKEN}`} });
const t = DateTime.now().toISO();
return items.map(i => ({ json: { ...i.json, added: 'x' } }));   // MUST be array of {json}
```

See [critical-gotchas.md](critical-gotchas.md) items 6-8 for Code node/Code Tool pitfalls.
