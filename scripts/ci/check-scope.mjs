import { execFileSync } from "node:child_process";

const taskList = "specs/initial-release/tasks.md";
const databaseTemplate = "templates/react-fastapi-postgres";
const commitId = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/iu;
const taskIdFormat = /^[A-Z]\d{2}[A-Z]?$/u;
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function git(...args) {
  return utf8.decode(execFileSync("git", ["--no-replace-objects", ...args], {
    maxBuffer: 8 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  }));
}

function expandPath(pattern) {
  const group = /\{([^{}]*)\}/u.exec(pattern);
  if (group) {
    return group[1].split(",").flatMap((choice) =>
      expandPath(pattern.slice(0, group.index) + choice + pattern.slice(group.index + group[0].length)),
    );
  }

  const path = pattern.replace(/^<db>\//u, databaseTemplate + "/");
  if (/[\\*?[\]{}<>:]/u.test(path) || path.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new Error("任务清单中的路径不是明确的仓库相对路径：" + JSON.stringify(pattern));
  }
  return [path];
}

function parsePaths(scope) {
  // 句号之后是外部操作说明，不构成仓库路径授权。
  const [paths] = scope.split("。", 1);
  if (paths === "无仓库文件") {
    return new Set();
  }
  if (!/^`[^`]+`(?:、`[^`]+`)*$/u.test(paths)) {
    throw new Error("无法解析任务清单的允许修改列：" + scope);
  }
  return new Set(Array.from(paths.matchAll(/`([^`]+)`/gu), (match) => match[1]).flatMap(expandPath));
}

function addUpstreamLicensePaths(tasks, markdown) {
  // 许可证例外在清单执行约定中列出，且只能落在该任务对应的模板根目录。
  const exception = /^- 在 (.+?) 中，如复用上游代码，允许额外添加本模板根目录的 `LICENSE` 和 `NOTICE`。/mu.exec(markdown);
  const ids = exception?.[1].match(/[A-Z]\d{2}[A-Z]?/gu) ?? [];

  for (const id of ids) {
    const paths = tasks.get(id);
    const roots = new Set(Array.from(paths ?? [], (path) => /^templates\/[a-z0-9-]+\//u.exec(path)?.[0]).filter(Boolean));
    if (roots.size !== 1) {
      throw new Error("无法确定许可证例外对应的模板目录：" + id);
    }
    const [root] = roots;
    paths.add(root + "LICENSE");
    paths.add(root + "NOTICE");
  }
}

function parseTasks(markdown) {
  const tasks = new Map();
  for (const line of markdown.split(/\r?\n/u)) {
    if (!/^\|\s*\[[ x]\]\s+\*\*/u.test(line)) {
      continue;
    }

    const [, heading, , scope] = line.split("|");
    const id = /^\s*\[[ x]\]\s+\*\*([A-Z]\d{2}[A-Z]?)\s/u.exec(heading)?.[1];
    if (!id || !scope?.trim()) {
      throw new Error("无法解析任务行：" + line);
    }
    if (tasks.has(id)) {
      throw new Error("基准任务清单存在重复 ID：" + id);
    }
    tasks.set(id, parsePaths(scope.trim()));
  }

  if (tasks.size === 0) {
    throw new Error("基准任务清单中没有可解析的任务");
  }
  addUpstreamLicensePaths(tasks, markdown);
  return tasks;
}

function checkScope(args) {
  const [base, head, id] = args;
  if (args.length !== 3 || !commitId.test(base) || !commitId.test(head) || !taskIdFormat.test(id)) {
    throw new Error("用法：node scripts/ci/check-scope.mjs <基准提交 SHA> <变更提交 SHA> <任务 ID>");
  }

  const tasks = parseTasks(git("cat-file", "blob", base + ":" + taskList));
  if (!tasks.has(id)) {
    console.error("基准 " + base + " 未批准任务 " + id);
    return 1;
  }

  const mergeBases = git("merge-base", "--all", base, head).trim().split(/\s+/u);
  if (mergeBases.length !== 1 || !commitId.test(mergeBases[0])) {
    throw new Error("无法唯一确定 PR 的共同祖先");
  }

  // 关闭重命名识别后，Git 分别返回原路径的删除与新路径的新增。
  const changes = git(
    "diff", "--name-only", "-z", "--no-renames", "--no-relative", "--no-ext-diff", "--no-textconv",
    mergeBases[0], head, "--",
  ).split("\0").filter(Boolean);
  const allowed = tasks.get(id);
  const outside = changes.filter((path) => !allowed.has(path));
  if (outside.length > 0) {
    console.error("任务 " + id + " 超出基准 " + base + " 的允许范围：");
    for (const path of outside) {
      console.error("  " + JSON.stringify(path));
    }
    return 1;
  }

  console.log("任务 " + id + " 通过范围检查（基准 " + base + "，" + changes.length + " 个路径）");
  return 0;
}

try {
  process.exitCode = checkScope(process.argv.slice(2));
} catch (error) {
  console.error("范围检查无法完成：" + error.message);
  process.exitCode = 2;
}
