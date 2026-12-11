import { test } from "node:test";
import assert from "node:assert/strict";
import { redactText, redactValue, truncateUtf8, REDACTION_VERSION } from "../src/trace/redact.js";

test("redacts known token prefixes", () => {
  assert.equal(redactText("key sk-abcdefghijklmnopqrstuvwxyz123456"), "key [REDACTED]");
  assert.equal(redactText("ghp_abcdefghijklmnopqrstuvwxyz1234"), "[REDACTED]");
  assert.equal(redactText("auth AKIAIOSFODNN7EXAMPLE ok"), "auth [REDACTED] ok");
  assert.equal(redactText("Bearer abcdefghijklmnop123456"), "Bearer [REDACTED]");
});

test("redacts PEM private key blocks", () => {
  const pem = "-----BEGIN PRIVATE KEY-----\nABCDEF123456\n+/=\n-----END PRIVATE KEY-----";
  assert.equal(redactText(`before\n${pem}\nafter`), "before\n[REDACTED]\nafter");
});

test("redacts JWTs", () => {
  const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJVadQss5c";
  assert.equal(redactText(jwt), "[REDACTED]");
});

test("redacts assignment-style secrets but keeps the key name", () => {
  assert.equal(redactText('api_key = "supersecretvalue123"'), 'api_key = "[REDACTED]"');
  assert.match(redactText("password: hunter2hunter2"), /password: \[REDACTED\]/);
});

test("redactValue walks nested structures and secret-named keys", () => {
  const out = redactValue({
    safe: "hello",
    nested: { token: "abcdefgh12345678", list: ["sk-abcdefghijklmnopqrstuvwxyz123456", 42, true] },
    apiKey: "whatever-value-here",
  }) as Record<string, unknown>;
  assert.equal(out["safe"], "hello");
  const nested = out["nested"] as Record<string, unknown>;
  assert.equal(nested["token"], "[REDACTED]");
  assert.deepEqual(nested["list"], ["[REDACTED]", 42, true]);
  assert.equal(out["apiKey"], "[REDACTED]");
});

test("benign text passes through unchanged", () => {
  const text = "The quick brown fox jumps over the lazy dog. token usage: see docs.";
  assert.equal(redactText(text), text);
});

test("truncateUtf8 respects multibyte boundaries", () => {
  const { text, truncated } = truncateUtf8("héllo wörld, this is a longer sentence", 5);
  assert.equal(truncated, true);
  assert.equal(Buffer.byteLength(text), 5);
});

test("redaction version is stable", () => {
  assert.equal(REDACTION_VERSION, "1");
});
