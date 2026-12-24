import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const targets = ["chromium", "firefox"];

for (const target of targets) {
  const outDir = join(root, "dist", target);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  cpSync(join(root, "src"), outDir, { recursive: true });
  cpSync(join(root, "icons"), join(outDir, "icons"), { recursive: true });
  cpSync(
    join(root, "manifests", `${target}.json`),
    join(outDir, "manifest.json"),
  );
}
