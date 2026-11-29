import { validate, SchemaError } from "./core.js";

const $schema = document.getElementById("schema");
const $data = document.getElementById("data");
const $result = document.getElementById("result");

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function update() {
  let schema, data;
  try {
    schema = JSON.parse($schema.value);
  } catch (e) {
    $result.innerHTML = '<div class="err-head">Schema is not valid JSON</div><div class="err-line">' + esc(e.message) + "</div>";
    return;
  }
  if ($data.value.trim() === "") {
    $result.innerHTML = '<div class="ok">Paste JSON data to validate.</div>';
    return;
  }
  try {
    data = JSON.parse($data.value);
  } catch (e) {
    $result.innerHTML = '<div class="err-head">Data is not valid JSON</div><div class="err-line">' + esc(e.message) + "</div>";
    return;
  }

  let r;
  try {
    r = validate(data, schema);
  } catch (e) {
    if (e instanceof SchemaError) {
      $result.innerHTML = '<div class="err-head">Schema error</div><div class="err-line">' + esc(e.message) + "</div>";
      return;
    }
    throw e;
  }

  if (r.valid) {
    $result.innerHTML = '<div class="ok">✓ Valid — data matches the schema.</div>';
    return;
  }
  const lines = r.errors.map((e) =>
    '<div class="err-line"><code>' + esc(e.path || "/") + "</code> " + esc(e.message) + "</div>"
  );
  $result.innerHTML =
    '<div class="err-head">✗ ' + r.errors.length + " error(s)</div>" + lines.join("");
}

$schema.addEventListener("input", update);
$data.addEventListener("input", update);

document.getElementById("sampleBtn").addEventListener("click", () => {
  $schema.value = SAMPLE_SCHEMA;
  update();
});
document.getElementById("sampleDataBtn").addEventListener("click", () => {
  $data.value = SAMPLE_DATA;
  update();
});

const SAMPLE_SCHEMA = `{
  "type": "object",
  "required": ["name", "email"],
  "properties": {
    "name": { "type": "string", "minLength": 1 },
    "email": { "type": "string", "format": "email" },
    "age": { "type": "integer", "minimum": 0 },
    "role": { "enum": ["admin", "user"] },
    "tags": { "type": "array", "items": { "type": "string" }, "uniqueItems": true }
  },
  "additionalProperties": false
}`;

const SAMPLE_DATA = `{
  "name": "",
  "email": "not-an-email",
  "age": -1,
  "role": "root",
  "tags": ["a", "a"],
  "extra": 1
}`;

$schema.value = SAMPLE_SCHEMA;
$data.value = SAMPLE_DATA;
update();
