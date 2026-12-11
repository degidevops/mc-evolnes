// Smoke check: load the mc-evolnes extension exactly as Pi would, without
// calling any model. Verifies the extension factory runs and registers
// without errors.
import { DefaultResourceLoader, getAgentDir } from "@earendil-works/pi-coding-agent";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");

const loader = new DefaultResourceLoader({
  cwd: repo,
  agentDir: getAgentDir(),
  additionalExtensionPaths: [join(repo, "extensions/mc-evolnes/index.ts")],
});

try {
  await loader.reload();
  const result = loader.getExtensions();
  const extensions = result?.extensions ?? [];
  const errors = result?.errors ?? [];
  console.log("extensions loaded:", extensions.length);
  for (const e of extensions) {
    console.log(" -", e.path ?? e.name ?? "(loaded)");
  }
  if (errors.length > 0) {
    console.error("extension errors:", errors);
    process.exit(1);
  }
  if (extensions.length < 1) {
    console.error("extension was not loaded");
    process.exit(1);
  }
  console.log("SMOKE OK");
} catch (error) {
  console.error("SMOKE FAIL:", error);
  process.exit(1);
}
