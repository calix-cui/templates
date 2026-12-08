const cliPath = "^packages/cli/";
const templatePath = "^templates/";
const cliCorePath = "^packages/cli/src/(?:core|catalog)/";
const outputDirectories = "(?:^|/)(?:\\.git|\\.next|\\.venv|coverage|dist|playwright-report|test-results)(?:/|$)";

module.exports = {
  forbidden: [
    {
      name: "cli-core-dependencies",
      severity: "error",
      from: { path: cliCorePath },
      to: {
        pathNot: [
          cliCorePath,
          "^(?:node:)?(?:path(?:/(?:posix|win32))?|url)$",
        ],
      },
    },
    {
      name: "no-cli-to-template",
      severity: "error",
      from: { path: cliPath },
      to: { path: templatePath },
    },
    {
      name: "no-template-to-cli",
      severity: "error",
      from: { path: templatePath },
      to: { path: cliPath },
    },
    {
      name: "no-cross-template-imports",
      severity: "error",
      from: { path: "^templates/([a-z0-9-]+)/" },
      to: { path: templatePath, pathNot: "^templates/$1/" },
    },
  ],
  options: {
    exclude: { path: outputDirectories },
    doNotFollow: { path: "(?:^|/)node_modules/" },
    tsPreCompilationDeps: true,
  },
};
