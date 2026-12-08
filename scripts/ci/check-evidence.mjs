import { lstatSync } from "node:fs";
import { join } from "node:path";

const requiredEvidence = [
  "scope.log",
  "install.log",
  "lint.log",
  "dependencies.log",
  "scope-tests.log",
];

const [directory] = process.argv.slice(2);
if (!directory) {
  console.error("用法：node scripts/ci/check-evidence.mjs <证据目录>");
  process.exitCode = 2;
} else {
  const missing = requiredEvidence.filter((name) => {
    const file = lstatSync(join(directory, name), { throwIfNoEntry: false });
    return !file?.isFile() || file.size === 0;
  });

  if (missing.length > 0) {
    console.error("缺少或存在空的必需证据：" + missing.join("、"));
    process.exitCode = 1;
  } else {
    console.log("所有必需证据齐备（" + requiredEvidence.length + " 项）");
  }
}
