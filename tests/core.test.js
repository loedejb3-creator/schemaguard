import { test } from "node:test";
import assert from "node:assert/strict";
import { validate, SchemaError } from "../src/core.js";

const ok = (v, s) => assert.equal(validate(v, s).valid, true, JSON.stringify(validate(v, s).errors));
const bad = (v, s, n = 1) => {
  const r = validate(v, s);
  assert.equal(r.valid, false, JSON.stringify(r));
  if (n !== null) assert.ok(r.errors.length >= n, "expected >= " + n + " errors, got " + JSON.stringify(r.errors));
  return r;
};

test("type checks incl. integer vs number", () => {
  ok(5, { type: "integer" });
  bad(5.5, { type: "integer" });
  ok(5.5, { type: "number" });
  bad("x", { type: "number" });
  ok(null, { type: "null" });
  ok([1], { type: "array" });
  ok(true, { type: "boolean" });
  bad(false, { type: "string" });
  ok({}, { type: "object" });
});

test("type accepts a list of types", () => {
  ok("x", { type: ["string", "number"] });
  ok(3, { type: ["string", "number"] });
  bad(true, { type: ["string", "number"] });
});

test("error paths use JSON Pointer style", () => {
  const r = validate({ user: { tags: ["a", 5] } }, {
    type: "object",
    properties: { user: { type: "object", properties: { tags: { type: "array", items: { type: "string" } } } } },
  });
  assert.ok(r.errors.some((e) => e.path === "/user/tags/1"), JSON.stringify(r.errors));
});

test("required and additionalProperties", () => {
  const s = { type: "object", required: ["id"], properties: { id: {} }, additionalProperties: false };
  bad({ name: "x" }, s);              // missing id AND extra name
  ok({ id: 1 }, s);
  const r = bad({ id: 1, name: "x" }, s);
  assert.ok(r.errors.some((e) => e.message.includes("additional property")), JSON.stringify(r.errors));
});

test("additionalProperties as schema applies to unknown keys", () => {
  const s = { type: "object", additionalProperties: { type: "string" } };
  ok({ a: "x", b: "y" }, s);
  bad({ a: 1 }, s);
});

test("string rules", () => {
  bad("ab", { type: "string", minLength: 3 });
  bad("abcd", { type: "string", maxLength: 3 });
  bad("hello", { type: "string", pattern: "^h*llo$" });
  ok("hllo", { type: "string", pattern: "^h+llo$" });
  ok("xxx", { type: "string", pattern: "^x+$" });
  bad("yyy", { type: "string", pattern: "^x+$" });
});

test("number rules", () => {
  bad(1, { type: "number", minimum: 2 });
  ok(2, { type: "number", minimum: 2 });
  bad(3, { type: "number", exclusiveMaximum: 3 });
  bad(10, { type: "number", multipleOf: 3 });
  ok(9, { type: "number", multipleOf: 3 });
  ok(0.3, { type: "number", multipleOf: 0.1 });
});

test("array rules", () => {
  bad([1], { type: "array", minItems: 2 });
  bad([1, 2, 3], { type: "array", maxItems: 2 });
  bad([1, 1], { type: "array", uniqueItems: true });
  ok([1, 2], { type: "array", uniqueItems: true });
  bad(["a", 1], { type: "array", items: { type: "string" } });
});

test("enum and const", () => {
  bad("b", { enum: ["a", "c"] });
  ok("a", { enum: ["a", "c"] });
  ok(1, { const: 1 });
  bad(2, { const: 1 });
});

test("allOf / anyOf / oneOf / not", () => {
  ok(5, { allOf: [{ type: "number" }, { minimum: 1 }] });
  bad(0, { allOf: [{ type: "number" }, { minimum: 1 }] });
  ok("s", { anyOf: [{ type: "string" }, { type: "number" }] });
  bad(true, { anyOf: [{ type: "string" }, { type: "number" }] });
  ok(5, { oneOf: [{ type: "integer" }, { minimum: 10 }] });
  bad(15, { oneOf: [{ type: "integer" }, { minimum: 10 }] }); // matches both
  bad(5, { not: { type: "integer" } });
});

test("formats", () => {
  ok("a@b.co", { type: "string", format: "email" });
  bad("not-an-email", { type: "string", format: "email" });
  ok("2026-12-01", { type: "string", format: "date" });
  bad("01-12-2026", { type: "string", format: "date" });
  ok("123e4567-e89b-42d3-a456-426614174000", { type: "string", format: "uuid" });
  bad("123e4567-e89b-12d3-a456-42661417400", { type: "string", format: "uuid" });
  ok("https://example.com/x", { type: "string", format: "uri" });
});

test("wrong type short-circuits value checks", () => {
  const r = validate("not-a-number", { type: "number", minimum: 10 });
  assert.deepEqual(r.errors.map((e) => e.message), ["expected number, got string"]);
});

test("malformed schemas throw SchemaError", () => {
  assert.throws(() => validate(1, null), SchemaError);
  assert.throws(() => validate(1, "x"), SchemaError);
  assert.throws(() => validate(1, { type: "banana" }), SchemaError);
  assert.throws(() => validate("s", { type: "string", pattern: "(" }), SchemaError);
  assert.throws(() => validate(1, { type: "number", multipleOf: 0 }), SchemaError);
});

test("deep document example", () => {
  const schema = {
    type: "object",
    required: ["name", "email"],
    properties: {
      name: { type: "string", minLength: 1 },
      email: { type: "string", format: "email" },
      age: { type: "integer", minimum: 0 },
      role: { enum: ["admin", "user"] },
    },
    additionalProperties: false,
  };
  ok({ name: "Ada", email: "ada@example.com", role: "admin" }, schema);
  const r = bad({ name: "", email: "nope", age: -1, role: "root", extra: 1 }, schema, 5);
  assert.ok(r.errors.some((e) => e.path === "/name"));
  assert.ok(r.errors.some((e) => e.path === "/email"));
  assert.ok(r.errors.some((e) => e.path === "/age"));
});
