import { createHash } from "node:crypto";
/** sha256 hex dengan prefix, sesuai format hash repo. */
export function sha256HexPlaceholder(bytes: Buffer): string {
  return `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
}
