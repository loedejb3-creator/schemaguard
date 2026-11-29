# schemaguard

Validate JSON documents against a JSON Schema (draft-07-style subset) — in the
browser or from Node. Zero dependencies, precise JSON Pointer error paths, and
clear behavior for malformed schemas.

## Run the site

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8080   # or: npx serve .
```

Paste a schema and data; errors are listed with their paths, e.g.
`/email does not match format email`.

## Run the tests

```bash
npm install
npm test
```

## Supported keywords

- `type` (single name or list, incl. `integer` vs `number`)
- `enum`, `const`
- Object: `required`, `properties`, `additionalProperties` (false or schema),
  `minProperties`, `maxProperties`
- Arrays: `items`, `minItems`, `maxItems`, `uniqueItems`
- Strings: `minLength`, `maxLength`, `pattern`, formats `email`, `date`, `time`,
  `date-time`, `uri`, `uuid`
- Numbers: `minimum`/`maximum` (+ `exclusive` variants), `multipleOf`
- Combinators: `allOf`, `anyOf`, `oneOf` (exactly-one semantics), `not`

Unknown keywords are ignored per the spec. Malformed schemas (bad types, invalid
regex patterns, non-positive `multipleOf`) throw `SchemaError` instead of
silently passing.

## Security notes

- Fully client-side: no network calls, no third-party scripts, no data collection.
- The error panel renders schema/data-derived strings with HTML escaping, so a
  hostile document can't inject markup into the result view.

## Design notes

- `src/core.js` is a pure ES module — the same validator the site uses is covered
  by 14 Node test cases, including deep path reporting and SchemaError behavior.
- Errors short-circuit per branch: a wrong `type` stops value-dependent checks
  for that subtree, so messages stay relevant.

## License

MIT
