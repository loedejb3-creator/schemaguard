// schemaguard core: a focused JSON Schema (draft-07 style subset) validator.
//
// Supported keywords: type, enum, const, required, properties,
// additionalProperties, minProperties/maxProperties, items, minItems/maxItems,
// uniqueItems, minLength/maxLength, pattern, minimum/maximum (and *Exclusive),
// multipleOf, allOf/anyOf/oneOf/not, format (email, date, time, date-time, uri, uuid).
//
// Errors carry a JSON Pointer to the offending value and a human message.
// Unknown keywords are ignored per spec; malformed schemas throw SchemaError.

export class SchemaError extends Error {}

export function validate(value, schema, opts = {}) {
  if (typeof schema !== "object" || schema === null || Array.isArray(schema)) {
    throw new SchemaError("schema must be a JSON object");
  }
  const errors = [];
  walk(value, schema, "", errors, opts);
  return { valid: errors.length === 0, errors };
}

function typeOf(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

const TYPES = ["string", "number", "integer", "boolean", "object", "array", "null"];

function checkType(v, t, errors, path) {
  const actual = typeOf(v);
  if (t === "integer") {
    if (typeof v !== "number" || !Number.isInteger(v)) {
      errors.push({ path, message: "expected integer, got " + actual });
    }
    return;
  }
  if (!TYPES.includes(t)) throw new SchemaError('unknown type "' + t + '"');
  if (actual !== t) errors.push({ path, message: "expected " + t + ", got " + actual });
}

function checkString(v, s, errors, path) {
  if (typeof v !== "string") return;
  if (s.minLength !== undefined && v.length < s.minLength) {
    errors.push({ path, message: "shorter than minLength " + s.minLength });
  }
  if (s.maxLength !== undefined && v.length > s.maxLength) {
    errors.push({ path, message: "longer than maxLength " + s.maxLength });
  }
  if (s.pattern !== undefined) {
    let re;
    try { re = new RegExp(s.pattern); } catch { throw new SchemaError("invalid pattern: " + s.pattern); }
    if (!re.test(v)) errors.push({ path, message: "does not match pattern " + s.pattern });
  }
}

function checkNumber(v, s, errors, path) {
  if (typeof v !== "number" || typeof v !== "number") return;
  if (Number.isNaN(v)) { errors.push({ path, message: "numbers must not be NaN" }); return; }
  if (s.minimum !== undefined && v < s.minimum) {
    errors.push({ path, message: "less than minimum " + s.minimum });
  }
  if (s.maximum !== undefined && v > s.maximum) {
    errors.push({ path, message: "greater than maximum " + s.maximum });
  }
  if (s.exclusiveMinimum !== undefined && v <= s.exclusiveMinimum) {
    errors.push({ path, message: "not greater than exclusiveMinimum " + s.exclusiveMinimum });
  }
  if (s.exclusiveMaximum !== undefined && v >= s.exclusiveMaximum) {
    errors.push({ path, message: "not less than exclusiveMaximum " + s.exclusiveMaximum });
  }
  if (s.multipleOf !== undefined) {
    if (typeof s.multipleOf !== "number" || s.multipleOf <= 0) {
      throw new SchemaError("multipleOf must be a positive number");
    }
    const q = v / s.multipleOf;
    if (Math.abs(q - Math.round(q)) > 1e-9) {
      errors.push({ path, message: "not a multiple of " + s.multipleOf });
    }
  }
}

const FORMAT_RES = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
  time: /^\d{2}:\d{2}(:\d{2})?$/,
  "date-time": /^\d{4}-\d{2}-\d{2}[Tt ]\d{2}:\d{2}(:\d{2})?([.,]\d+)?([Zz]|[+-]\d{2}:?\d{2})?$/,
  uri: /^[a-z][a-z0-9+.-]*:[^\s]*$/i,
  uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
};

function checkFormat(v, s, errors, path) {
  if (typeof v !== "string") return;
  if (s.format === undefined) return;
  const re = FORMAT_RES[s.format];
  if (!re) throw new SchemaError('unknown format "' + s.format + '"');
  if (!re.test(v)) errors.push({ path, message: "does not match format " + s.format });
}

function checkObject(v, s, errors, path, opts) {
  if (typeOf(v) !== "object" || Array.isArray(v)) return;
  const keys = Object.keys(v);
  if (s.minProperties !== undefined && keys.length < s.minProperties) {
    errors.push({ path, message: "has fewer than minProperties " + s.minProperties });
  }
  if (s.maxProperties !== undefined && keys.length > s.maxProperties) {
    errors.push({ path, message: "has more than maxProperties " + s.maxProperties });
  }
  for (const req of s.required || []) {
    if (!Object.prototype.hasOwnProperty.call(v, req)) {
      errors.push({ path, message: 'missing required property "' + req + '"' });
    }
  }
  const props = s.properties || {};
  for (const [k, sub] of Object.entries(props)) {
    if (Object.prototype.hasOwnProperty.call(v, k)) {
      walk(v[k], sub, path + "/" + escapePointer(k), errors, opts);
    }
  }
  const addl = s.additionalProperties;
  if (addl !== undefined) {
    for (const k of keys) {
      if (Object.prototype.hasOwnProperty.call(props, k)) continue;
      if (addl === false) {
        errors.push({ path: path + "/" + escapePointer(k), message: "additional property not allowed" });
      } else if (typeof addl === "object" && addl !== null) {
        walk(v[k], addl, path + "/" + escapePointer(k), errors, opts);
      }
    }
  }
}

function checkArray(v, s, errors, path, opts) {
  if (!Array.isArray(v)) return;
  if (s.minItems !== undefined && v.length < s.minItems) {
    errors.push({ path, message: "has fewer than minItems " + s.minItems });
  }
  if (s.maxItems !== undefined && v.length > s.maxItems) {
    errors.push({ path, message: "has more than maxItems " + s.maxItems });
  }
  if (s.uniqueItems === true) {
    const seen = new Set(v.map((x) => JSON.stringify(x)));
    if (seen.size !== v.length) errors.push({ path, message: "array items are not unique" });
  }
  if (s.items !== undefined) {
    v.forEach((item, i) => {
      walk(item, s.items, path + "/" + i, errors, opts);
    });
  }
}

function checkCombinators(v, s, errors, path, opts) {
  for (const sub of s.allOf || []) walk(v, sub, path, errors, opts);
  if (s.anyOf) {
    const fails = s.anyOf.map((sub) => {
      const es = [];
      walk(v, sub, path, es, opts);
      return es;
    });
    if (fails.some((es) => es.length === 0) === false) {
      errors.push({ path, message: "does not match any schema in anyOf" });
    }
  }
  if (s.oneOf) {
    const okCount = s.oneOf.filter((sub) => {
      const es = [];
      walk(v, sub, path, es, opts);
      return es.length === 0;
    }).length;
    if (okCount !== 1) {
      errors.push({ path, message: "matches " + okCount + " schemas in oneOf (expected exactly 1)" });
    }
  }
  if (s.not) {
    const es = [];
    walk(v, s.not, path, es, opts);
    if (es.length === 0) errors.push({ path, message: "matches a schema it must not match (not)" });
  }
}

function escapePointer(k) {
  return String(k).replace(/~/g, "~0").replace(/\//g, "~1");
}

function walk(v, s, path, errors, opts) {
  if (typeof s !== "object" || s === null || Array.isArray(s)) {
    throw new SchemaError("schema at " + (path || "/") + " must be a JSON object");
  }
  if (s.type !== undefined) {
    const list = Array.isArray(s.type) ? s.type : [s.type];
    const ok = list.some((t) => {
      const es = [];
      checkType(v, t, es, path);
      return es.length === 0;
    });
    if (!ok) {
      checkType(v, Array.isArray(s.type) ? s.type[0] : s.type, errors, path);
      return; // wrong type: skip value-dependent checks
    }
  }
  if (s.enum !== undefined) {
    if (!s.enum.some((x) => JSON.stringify(x) === JSON.stringify(v))) {
      errors.push({ path, message: "value is not one of the enum entries" });
    }
  }
  if (s.const !== undefined) {
    if (JSON.stringify(s.const) !== JSON.stringify(v)) {
      errors.push({ path, message: "value does not equal the const" });
    }
  }
  checkString(v, s, errors, path);
  checkNumber(v, s, errors, path);
  checkFormat(v, s, errors, path);
  checkObject(v, s, errors, path, opts);
  checkArray(v, s, errors, path, opts);
  checkCombinators(v, s, errors, path, opts);
}
