import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const listPath = "specs/initial-release/tasks.md";
const approvedList = readFileSync(new URL("../../" + listPath, import.meta.url), "utf8");
const checker = fileURLToPath(new URL("../../scripts/ci/check-scope.mjs", import.meta.url));
const scriptPath = "scripts/ci/check-scope.mjs";
const testPath = "tests/ci/check-scope.test.mjs";
const outsidePath = "docs/outside scope.md";

function createRepository(context, initialFiles = {}, taskList = approvedList) {
  const repo = mkdtempSync(join(tmpdir(), "templates-check-scope-"));
  context.after(() => rmSync(repo, { recursive: true, force: true }));

  function git(...args) {
    return execFileSync("git", [
      "-c", "user.name=范围验证",
      "-c", "user.email=scope-test@example.invalid",
      "-c", "commit.gpgSign=false",
      "-c", "core.hooksPath=" + join(repo, "disabled-hooks"),
      ...args,
    ], { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  }

  function write(path, contents) {
    const destination = join(repo, path);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, contents);
  }

  function commit(message) {
    git("add", "--all");
    git("commit", "--allow-empty", "-m", message);
    return git("rev-parse", "HEAD");
  }

  git("init", "--initial-branch=main", "--template=");
  write(listPath, taskList);
  for (const [path, contents] of Object.entries(initialFiles)) {
    write(path, contents);
  }
  const base = commit("建立测试基准");

  function verify(head, task, code, expected, approvedBase = base) {
    const result = spawnSync(process.execPath, [checker, approvedBase, head, task], { cwd: repo, encoding: "utf8" });
    assert.ifError(result.error);
    const output = result.stdout + result.stderr;
    context.diagnostic("基准 " + approvedBase + "，变更 " + head + "，任务 " + task + "，退出码 " + result.status);
    assert.equal(result.status, code, output);
    for (const message of expected) {
      assert.ok(output.includes(message), output);
    }
  }

  return { base, repo, git, write, commit, verify };
}

function listWithExpandedScope() {
  const original = "`" + scriptPath + "`、`" + testPath + "`";
  assert.ok(approvedList.includes(original));
  return approvedList.replace(original, original + "、`" + outsidePath + "`");
}

test("批准范围内的新增与修改通过，工作区中的改动不参与检查", (context) => {
  const fixture = createRepository(context, { [scriptPath]: "旧文件\n" });
  fixture.write(scriptPath, "新文件\n");
  fixture.write(testPath, "测试文件\n");
  const head = fixture.commit("修改允许的路径");
  fixture.write(listPath, "未提交的工作区内容\n");
  fixture.write(outsidePath, "未提交的无关文件\n");
  fixture.verify(head, "G03", 0, ["通过范围检查", "2 个路径"]);
});

test("未知 ID 退出失败", (context) => {
  const fixture = createRepository(context);
  const head = fixture.commit("空提交");
  fixture.verify(head, "Z99", 1, ["未批准任务 Z99"]);
});

test("基准清单的重复任务 ID 退出失败", (context) => {
  const row = approvedList.split("\n").find((line) => line.startsWith("| [ ] **G03 "));
  const fixture = createRepository(context, {}, approvedList + "\n" + row + "\n");
  const head = fixture.commit("空提交");
  fixture.verify(head, "G03", 2, ["重复 ID：G03"]);
});

test("越界新增、修改和删除均被报告", (context) => {
  const fixture = createRepository(context, {
    "docs/old.md": "旧文档\n",
    "docs/changed.md": "旧文档\n",
  });
  fixture.write(scriptPath, "合法新增\n");
  fixture.write(outsidePath, "越界新增\n");
  fixture.write("docs/changed.md", "越界修改\n");
  fixture.git("rm", "--", "docs/old.md");
  const head = fixture.commit("混合允许和越界路径");
  fixture.verify(head, "G03", 1, ["超出基准", outsidePath, "docs/changed.md", "docs/old.md"]);
});

test("范围内重命名通过", (context) => {
  const fixture = createRepository(context, { [scriptPath]: "可移动的内容\n" });
  mkdirSync(join(fixture.repo, "tests/ci"), { recursive: true });
  renameSync(join(fixture.repo, scriptPath), join(fixture.repo, testPath));
  const head = fixture.commit("移动到范围内路径");
  fixture.verify(head, "G03", 0, ["2 个路径"]);
});

for (const [direction, source, destination] of [
  ["从范围内移出", scriptPath, outsidePath],
  ["从范围外移入", outsidePath, scriptPath],
]) {
  test("跨范围重命名被拒绝：" + direction, (context) => {
    const fixture = createRepository(context, { [source]: "可移动的内容\n" });
    mkdirSync(dirname(join(fixture.repo, destination)), { recursive: true });
    renameSync(join(fixture.repo, source), join(fixture.repo, destination));
    const head = fixture.commit("跨界移动文件");
    assert.match(fixture.git("diff", "--find-renames", "--name-status", fixture.base, head), /^R100\s/u);
    fixture.verify(head, "G03", 1, ["超出基准", outsidePath]);
  });
}

test("同 PR 编辑任务清单无法扩展原有任务的修改权限", (context) => {
  const fixture = createRepository(context);
  fixture.write(listPath, listWithExpandedScope());
  fixture.write(outsidePath, "试图借任务清单扩权\n");
  const head = fixture.commit("在同一变更中扩大允许路径");
  fixture.verify(head, "G03", 1, ["超出基准", listPath, outsidePath]);
});

test("同 PR 新增任务行无法批准未知 ID", (context) => {
  const fixture = createRepository(context);
  fixture.write(listPath, approvedList + "\n| [ ] **Z99 临时任务** | 无 | `" + outsidePath + "` | 示例 | 示例 |\n");
  fixture.write(outsidePath, "试图增加获批任务\n");
  const head = fixture.commit("在同一变更中追加任务");
  fixture.verify(head, "Z99", 1, ["未批准任务 Z99"]);
});

test("读取最新基准的授权并忽略基准分支独有的修改", (context) => {
  const fixture = createRepository(context);
  fixture.git("switch", "-c", "pull-request");
  fixture.write(outsidePath, "在变更分支新增文档\n");
  const head = fixture.commit("扩展后的合法变更");
  fixture.git("switch", "main");
  fixture.write(listPath, listWithExpandedScope());
  fixture.write("docs/base-only.md", "基准分支独有的修改\n");
  const newBase = fixture.commit("独立批准新路径");
  fixture.verify(head, "G03", 0, ["1 个路径"], newBase);
});

test("清单支持嵌套花括号和空后缀选项", (context) => {
  const fixture = createRepository(context);
  fixture.write("templates/vue-ts/src/App.vue", "<template><p>示例</p></template>\n");
  fixture.write("templates/vue-ts/package.json", "{}\n");
  const vueHead = fixture.commit("新增 Vue 范围内文件");
  fixture.verify(vueHead, "T04A", 0, ["2 个路径"]);

  fixture.git("switch", "-c", "lock-test", fixture.base);
  fixture.write("package.json", "{}\n");
  fixture.write("package-lock.json", "{}\n");
  const packageHead = fixture.commit("新增两种包文件");
  fixture.verify(packageHead, "C02", 0, ["2 个路径"]);
});

test("数据库目录别名和许可证例外只允许对应模板的路径", (context) => {
  const fixture = createRepository(context);
  fixture.write("templates/react-fastapi-postgres/README.md", "数据库模板\n");
  fixture.write("templates/react-fastapi-postgres/LICENSE", "许可证\n");
  const head = fixture.commit("记录数据库模板与许可证");
  fixture.verify(head, "D11", 0, ["2 个路径"]);

  fixture.write("templates/ts-run/NOTICE", "其他模板的来源声明\n");
  const wrongHead = fixture.commit("增加其他模板的来源声明");
  fixture.verify(wrongHead, "D11", 1, ["templates/ts-run/NOTICE"]);
});

test("无仓库文件权限的任务不能修改仓库", (context) => {
  const fixture = createRepository(context);
  fixture.write("next", "标签不是文件权限\n");
  const head = fixture.commit("创建同名标签文件");
  fixture.verify(head, "R06", 1, ["超出基准", '"next"']);
});

test("无效的基准提交使检查失败", (context) => {
  const fixture = createRepository(context);
  const head = fixture.commit("空提交");
  fixture.verify(head, "G03", 2, ["范围检查无法完成"], "1".repeat(40));
});
