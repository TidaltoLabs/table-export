import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const rootDir = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "table-export-pack-"));

try {
  execFileSync("pnpm", ["run", "build"], { cwd: rootDir, stdio: "inherit" });
  execFileSync("pnpm", ["pack", "--pack-destination", tmpDir], { cwd: rootDir, stdio: "inherit" });
  const tgz = fs.readdirSync(tmpDir).find((f) => f.endsWith(".tgz"));
  assert.ok(tgz, "Missing tarball");
  const tgzPath = path.join(tmpDir, tgz);
  const entries = execFileSync("tar", ["-tf", tgzPath], { encoding: "utf8" }).split(/\r?\n/).filter(Boolean);
  for (const required of [
    "package/package.json",
    "package/dist/index.js",
    "package/dist/index.d.ts",
    "package/README.md",
    "package/LICENSE",
    "package/NOTICE"
  ]) {
    assert.ok(entries.includes(required), `Missing ${required} in tarball`);
  }

  const consumerDir = path.join(tmpDir, "consumer");
  fs.mkdirSync(consumerDir, { recursive: true });
  fs.writeFileSync(
    path.join(consumerDir, "package.json"),
    JSON.stringify({ name: "smoke", private: true, type: "module" })
  );
  execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", tgzPath], {
    cwd: consumerDir,
    stdio: "inherit"
  });
  execFileSync(
    "node",
    [
      "--input-type=module",
      "-e",
      `import assert from "node:assert/strict";
       import { buildCsvContent, buildXlsxBytes, buildMultiSheetXlsxBytes } from "@tidaltolabs/table-export";
       assert.ok(buildCsvContent(["a"], [["=1+1"]]).includes("'=1+1"));
       const single = buildXlsxBytes(["a"], [[42]], "Sheet1");
       assert.equal(single[0], 0x50);
       assert.equal(single[1], 0x4b);
       const multi = buildMultiSheetXlsxBytes([{ name: "S1", headers: ["a"], rows: [[1]] }, { name: "S2", headers: ["b"], rows: [["ok"]] }]);
       assert.equal(multi[0], 0x50);
       console.log("table-export tarball smoke OK");`
    ],
    { cwd: consumerDir, stdio: "inherit" }
  );
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
