/**
 * Redaction filter untuk trace sebelum ditulis ke disk.
 *
 * Prinsip: redact SEBELUM payload menyentuh disk (events.jsonl atau artifact store).
 * Pola berbasis prefix token terkenal + assignment generik; ini defense-in-depth,
 * bukan jaminan menangkap semua secret — jangan masukkan secret ke prompt.
 */

export const REDACTION_VERSION = "1";
const REDACTED = "[REDACTED]";

const PEM_BLOCK = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g;
const KNOWN_PREFIXES = [
  /sk-[A-Za-z0-9_-]{16,}/g,          // OpenAI/OpenRouter-style
  /sk-ant-[A-Za-z0-9_-]{16,}/g,      // Anthropic
  /gh[opsur]_[A-Za-z0-9]{20,}/g,     // GitHub tokens
  /github_pat_[A-Za-z0-9_]{20,}/g,   // GitHub fine-grained PAT
  /xox[baprs]-[A-Za-z0-9-]{10,}/g,   // Slack
  /AKIA[0-9A-Z]{16}/g,               // AWS access key id
  /AIza[0-9A-Za-z_-]{30,}/g,         // Google API key
  /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, // JWT
];
const BEARER = /Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const ASSIGNMENT =
  /(\b(?:api[_-]?key|apikey|secret|token|password|passwd|authorization|credential)s?\b\s*[:=]\s*["']?)([^\s"',;]{8,})/gi;

/** Redact a free-text string. */
export function redactText(input: string): string {
  let out = input.replace(PEM_BLOCK, REDACTED);
  for (const pattern of KNOWN_PREFIXES) out = out.replace(pattern, REDACTED);
  out = out.replace(BEARER, `Bearer ${REDACTED}`);
  out = out.replace(ASSIGNMENT, (_m, prefix: string) => `${prefix}${REDACTED}`);
  return out;
}

const SECRET_KEY_NAME = /^(api[_-]?key|apikey|secret|token|password|passwd|authorization|credential|private[_-]?key)$/i;

/** Deep-redact arbitrary JSON-serializable values. New objects are returned. */
export function redactValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return redactText(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (depth > 32) return "[truncated:max-depth]";
  if (Array.isArray(value)) return value.map((v) => redactValue(v, depth + 1));
  if (typeof value === "object") {
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(src)) {
      out[key] = SECRET_KEY_NAME.test(key) && typeof child === "string" ? REDACTED : redactValue(child, depth + 1);
    }
    return out;
  }
  return String(value);
}

/** Byte-aware truncation; returns [text, truncated]. */
export function truncateUtf8(text: string, maxBytes: number): { text: string; truncated: boolean } {
  const buf = Buffer.from(text, "utf8");
  if (buf.byteLength <= maxBytes) return { text, truncated: false };
  // Cut at a UTF-8 boundary at or below maxBytes.
  let end = maxBytes;
  for (;;) {
    const b = end > 0 ? buf[end] : undefined;
    if (b === undefined || (b & 0xc0) !== 0x80) break;
    end -= 1;
  }
  return { text: buf.subarray(0, end).toString("utf8"), truncated: true };
}

/** Bigram of (maxChars) ceiling applied before JSON.stringify for payloads. */
export const MAX_PAYLOAD_BYTES = 64 * 1024;
