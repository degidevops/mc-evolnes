/**
 * Canonical JSON (RFC-8785-style, subset) + content hashing.
 * Dipakai untuk content-addressing spec/artifact — BUKAN untuk perbandingan
 * semantik verifier (itu domain src/verify/json-equal.ts).
 */
import { createHash } from "node:crypto";

export function canonicalize(value: unknown): string {
  if (value === null) return "null";
  const t = typeof value;
  if (t === "number") {
    if (!Number.isFinite(value as number)) throw new Error("canonicalize: non-finite number");
    return JSON.stringify(value);
  }
  if (t === "string" || t === "boolean") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  if (t === "object") {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`).join(",")}}`;
  }
  throw new Error(`canonicalize: unsupported type ${t}`);
}

export function sha256Hex(buf: Buffer | string): string {
  return createHash("sha256").update(buf).digest("hex");
}

/** Hash stabil untuk konten yang sedikit berbeda dari file bytes (mis. spec object). */
export function contentHashOf(value: unknown): string {
  return `sha256:${sha256Hex(canonicalize(value))}`;
}
