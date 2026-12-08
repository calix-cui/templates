# templates 首发任务清单

已获批。本清单依据已批准的[首发规格](spec.md)和[首发技术方案](plan.md)，文件路径均相对仓库根目录。

## 执行约定

- 每次只执行一个已获准的 ID。依赖列列出直接前置任务，所有前置任务须已验收。跨分支验证时，以包含已验收前置任务的基准分支为准。
- “允许修改”对新增、编辑、删除均生效。表中路径是范围上限。生成的临时环境、日志、截图、归档和测试数据留在运行目录或 CI artifacts。需要扩大范围或改变已批准的接口、验收结果时，停止当前任务并报告，先评审上游文档。
- 默认使用验证命令实际执行任务，保留命令、退出状态及表中具体证据。D 系列在隔离的 Linux x64 PostgreSQL 环境运行。其他模板和 CLI 的完整平台矩阵见 V02。
- 每个模板在其最后一项模板任务中注册目录条目。注册前，CI 只允许本清单明确列出的在建模板路径，候选归档只包含已注册条目。V02 和 R06 强制要求 8 个首发条目与 8 个模板目录一一对应。任务引用使用 ID，验收引用使用 spec 的 CLI-xx、TPL-xx。
- 在 T01B、T02、T03B、T04B、T05B、T06B、T07B 和 D11 中，如复用上游代码，允许额外添加本模板根目录的 `LICENSE` 和 `NOTICE`。涉及复用的任务须核对两份文件中的适用许可和来源声明。其余任务无此路径权限。

## 一、建立可执行的合并约束

现有仓库还没有首个提交。先把经评审的方案、spec、plan 与本清单作为基线。主分支存在后，通过审阅的配置变更接入合并约束。引导配置以独立审阅和同款验证留证，业务任务从必过检查启用之后开始。

| 任务 | 依赖 | 允许修改 | 验收标准 | 验证 |
| --- | --- | --- | --- | --- |
| [x] **G01 规格基线** | 无 | `docs/启动模板合集方案.md`、`specs/initial-release/{spec,plan,tasks}.md` | 批准的三份文档和任务清单可在基准提交中读取。没有运行时代码 | 核对基线提交的文件列表、文档版本与链接 |
| [ ] **G02 锁定根工具链** | G01 | `.node-version`、`package.json`、`package-lock.json`、`eslint.config.mjs`、`dependency-cruiser.cjs` | 根包为私有，Node/npm、Lint、依赖图与浏览器验收工具版本锁定。Lint 和依赖图拒绝 CLI 核心直接引入文件系统、网络、子进程，拒绝模板间以及模板与 CLI 的跨层导入 | 在干净目录运行 `npm ci`、`npm run lint`、`npm run check:deps`。用临时合法与违规样例分别验证通过和失败 |
| [ ] **G03 校验任务修改范围** | G02 | `scripts/ci/check-scope.mjs`、`tests/ci/check-scope.test.mjs` | 工具从 PR 基准提交读取获批清单，校验唯一任务 ID 与变更路径。能够拒绝未知 ID、越界、跨范围重命名，以及在同一 PR 修改本清单来扩大范围 | 运行范围检查测试，保留基准提交与每个通过、拒绝场景的退出结果 |
| [ ] **G04 启用必过检查** | G03 | `.github/workflows/verify.yml`、`.github/CODEOWNERS`、`scripts/ci/check-evidence.mjs`。GitHub 侧仅限主分支 Ruleset 和验证配置的审阅约束 | `verify` 汇总范围、锁定安装、Lint、导入图与适用证据。它在失败、取消或缺失时失败。主分支要求 PR 和必过检查，门禁与基准定义的变更需要单独审阅 | 用合规 PR 和含门禁失败的验证 PR 证明合并结果。分别注入缺失证据与取消的作业，确认 `verify` 失败，留存作业和 Ruleset 证据 |

## 二、目录、分发和原生适配器

| 任务 | 依赖 | 允许修改 | 验收标准 | 验证 |
| --- | --- | --- | --- | --- |
| [ ] **C01 校验模板目录** | G04 | `catalog/{schema.json,order.json}`、`packages/cli/src/catalog/index.ts`、`tests/cli/catalog.test.ts` | 已注册的模板可按既定顺序显示、按 ID 查询。拒绝重复 ID、未知格式版本、格式不合规和条目找不到对应目录。仅分批阶段允许基准清单中的在建目录 | 用临时目录检验排序、查找、已注册目录缺失和意外多出的目录。完整模式下验证少于 8 个模板会失败 |
| [ ] **C02 生成版本资产** | C01 | `scripts/release/package-templates.mjs`、`tests/release/package-templates.test.mjs`、`package{,-lock}.json` | 从独立模板生成 `<id>.zip` 和目录摘要。每个 ZIP 只含自身模板；字节数、SHA-256 与归档匹配，`.gitignore` 和锁文件原样保留 | 打包两个临时模板，解包核对文件清单，对实际 ZIP 重新计算大小和摘要 |
| [ ] **C03 下载固定版本资产** | C01 | `packages/cli/src/adapters/download.ts`、`tests/cli/download.test.ts` | 仅允许对应 Release 的 HTTPS 请求与 GitHub 资产域名重定向。30 秒超时，瞬态错误或 5xx 最多重试一次，取消立即终止，其他失败直接返回 | 使用受控传输和虚拟计时器，检查目标 URL、请求次数、超时和取消结果 |
| [ ] **C04 校验 ZIP 及解压** | C02 | `packages/cli/src/adapters/archive.ts`、`tests/cli/archive.test.ts`、`packages/cli/package{,-lock}.json` | 大小和 SHA-256 匹配后才解压。拒绝绝对路径、越界、链接、特殊文件、大小写碰撞及超过 plan 中任一限制的归档 | 用实际 ZIP 验证内容与点文件，逐个注入错误摘要、危险条目和超限样本，核对暂存目录之外无改动 |
| [ ] **N01 固定原生接口** | G04 | `packages/cli/native/{addon.c,commit.h,binding.gyp}`、`tests/native/{contract.test.mjs,stub.c}` | Node-API 暴露目录提交入口。统一返回成功、目标已存在、文件系统不支持或其他失败。测试替身只用于验证参数和错误映射 | 编译测试替身，执行接口测试并核对参数、错误和路径编码 |
| [ ] **N02 Linux x64 无替换提交** | N01 | `packages/cli/native/{linux.c,binding.gyp}`、`tests/native/linux.test.mjs` | `renameat2(RENAME_NOREPLACE)` 在目标存在时拒绝替换。文件系统不支持时返回失败 | 在 Linux x64 构建，验证同盘提交成功，空目录与非空目录均保留，并核对不支持的错误映射 |
| [ ] **N03 macOS arm64 无替换提交** | N01 | `packages/cli/native/{macos.c,binding.gyp}`、`tests/native/macos.test.mjs` | `renamex_np(RENAME_EXCL)` 执行同一接口契约 | 在 macOS arm64 构建，验证成功、空目录与非空目录冲突，并覆盖含中文或空格的路径 |
| [ ] **N04 Windows x64 无替换提交** | N01 | `packages/cli/native/{windows.c,binding.gyp}`、`tests/native/windows.test.mjs` | `MoveFileExW` 使用同卷无替换模式，目标存在和跨卷错误均作为失败返回 | 在 Windows x64 构建，验证正常移动、冲突和 Unicode 路径。用两个卷或受控系统调用验证跨卷错误映射 |
| [ ] **N05 构建并装载三平台扩展** | N02、N03、N04 | `.github/workflows/native.yml`、`scripts/release/collect-native.mjs`、`packages/cli/src/adapters/native.ts`、`tests/native/load.test.mjs` | 三类二进制可由同一 CLI 按平台装载。缺失、错误架构或不支持的平台明确失败 | 在三平台 runner 编译、汇总并重新装载产物。分别移除二进制和交换架构，验证失败结果 |
| [ ] **C05 暂存与目标预检** | G04 | `packages/cli/src/adapters/staging.ts`、`tests/cli/staging.test.ts` | 以调用目录解析相对路径，检查目标父目录和已有目标，为每次运行建立独享的同盘暂存目录 | 用独立临时目录检查相对路径、绝对路径、父目录缺失、已有目录与两次并行暂存；完成后核对清理结果 |
| [ ] **C06 下载整批并交付** | C01、C03、C04、C05、N05 | `packages/cli/src/core/{ports,download-batch}.ts`、`packages/cli/src/adapters/commit.ts`、`tests/cli/{download-batch,concurrent-commit}.test.ts` | 全部资产通过才提交一次。取消、第二项失败或目标冲突时整批不交付且清理暂存。并发时至多一方成功，另一方保留先出现的目标 | 注入第二次下载失败、摘要错误和取消。三平台启动两个独立进程竞争同一目标，再测试外部进程抢先创建空目录。核对退出结果与文件状态 |
| [ ] **C07 列表与非交互入口** | C06 | `packages/cli/src/entry/{main,args,output}.ts`、`tests/cli/commands.test.ts`、`packages/cli/package.json` | `list` 无资产请求。`get` 支持单选、多选和指定输出目录，无需应答。stdout、stderr、路径和 0/1/2/130 退出码符合 plan | 在临时目录调用入口，覆盖有效及无效参数、已存在目标与中断。核对单选目录形状、多选目录形状、输出和请求记录 |
| [ ] **C08 交互式多选入口** | C07 | `packages/cli/src/entry/{main,prompt}.ts`、`packages/cli/package{,-lock}.json`、`tests/cli/prompt.test.ts` | 终端可勾选、确认和输入目标。交互与非交互共用请求契约。取消为 130，无 TTY 时退出 2 并提示 `get` | 用终端会话模拟按键选择两个 ID，与参数模式比较生成目录。测试取消和无 TTY 时无资产请求 |

## 三、第一个可运行模板和分发闭环

| 任务 | 依赖 | 允许修改 | 验收标准 | 验证 |
| --- | --- | --- | --- | --- |
| [ ] **T01A 运行 TypeScript 脚本** | C01 | `templates/ts-run/{package.json,package-lock.json,README.md,.gitignore,src/main.ts}` | 在模板独立目录下锁定安装，`npm start` 输出 `hello typescript` 并成功退出 | 从仓库外的干净副本执行 `npm ci` 和 `npm start`，保留终端输出与退出码 |
| [ ] **T01B 验证监听和类型检查** | T01A | `templates/ts-run/{package.json,tsconfig.json,README.md}`、`catalog/ts-run.json`、`tests/templates/ts-run.test.mjs` | 完成 TPL-01。监听到编辑后自动重跑，原示例类型检查通过，注入类型错误时失败。目录条目与 README 对齐 | 在仓库外运行 `npm run dev`，修改一次输出并保存日志。分别运行有、无类型错误的 `npm run typecheck` |
| [ ] **P01 组装 CLI npm 包** | C02、C08、N05、T01B | `scripts/release/pack-cli.mjs`、`packages/cli/package{,-lock}.json`、`packages/cli/tsconfig.json`、`tests/release/pack-cli.test.mjs` | tarball 含一个 bin、构建后的 CLI、版本目录和三平台扩展。模板源码仍为独立资产。打包后的 CLI 无需编译器或仓库文件 | 检查实际 `npm pack` 的 tarball 清单与目录摘要，从外部干净目录安装并运行 `create-templates list` |
| [ ] **P02 在候选 registry 拉取并启动** | P01 | `scripts/ci/consumer-smoke.mjs`、`tests/release/consumer.test.mjs`、`.github/workflows/consumer.yml` | 实际把候选发到一次性 npm registry。在仓库外安装该版本，从隔离资产端点拉取 `ts-run` 并启动。测试端点只在 CI 候选构建注入 | 保留临时 registry 发布、CLI 安装、资产请求、解包清单、`npm ci` 和启动日志。对比正式构建配置，确认来源固定为官方 Release |

**评审检查点。** P02 通过后，先核对单模板从打包到启动的真实证据，再扩展其余模板。交互多选和故障分支已有 C06–C08 的独立测试，完整的双模板消费者验收在 V02 执行。

## 四、其余非数据库模板

所有模板先在仓库外按自带说明验证。每个模板所需的独立浏览器或桌面验证文件与模板同批交付。

| 任务 | 依赖 | 允许修改 | 验收标准 | 验证 |
| --- | --- | --- | --- | --- |
| [ ] **T02 Python 脚本** | P02 | `templates/python-run/{pyproject.toml,uv.lock,.python-version,main.py,README.md}`、`catalog/python-run.json` | TPL-02。独立 Python 环境按锁安装，脚本输出 `hello python` 并成功退出 | 执行 `uv sync --locked` 和 `uv run --locked python main.py`，保留输出与退出码 |
| [ ] **T03A React 开发页面** | P02 | `templates/react-ts/{package.json,package-lock.json,vite.config.ts,tsconfig.json,index.html,src/main.tsx}` | `npm run dev` 可以在锁定安装后启动，浏览器打开 `/` 并显示模板内容 | 在干净副本执行 `npm ci`、`npm run dev`，访问实际页面并保留截图 |
| [ ] **T03B React 自动更新证据** | T03A | `templates/react-ts/{README.md,.gitignore}`、`catalog/react-ts.json`、`tests/templates/react-ts.test.mjs` | TPL-03。保持服务和页面运行，修改示例组件后页面自动更新 | 用真实浏览器检查修改前后内容，保留截图或录屏 |
| [ ] **T04A Vue 开发页面** | P02 | `templates/vue-ts/{package.json,package-lock.json,vite.config.ts,tsconfig.json,index.html,src/{main.ts,App.vue}}` | `npm run dev` 可以在锁定安装后启动，浏览器打开 `/` 并显示 Vue 组件 | 在干净副本执行 `npm ci`、`npm run dev`，访问实际页面并保留截图 |
| [ ] **T04B Vue 单文件组件自动更新证据** | T04A | `templates/vue-ts/{README.md,.gitignore}`、`catalog/vue-ts.json`、`tests/templates/vue-ts.test.mjs` | TPL-04。修改单文件组件后页面自动更新 | 用真实浏览器检查修改前后内容，保留截图或录屏 |
| [ ] **T05A Electron 本地窗口** | P02 | `templates/electron-basic/{package.json,package-lock.json,main.cjs,index.html}` | 锁定安装后 `npm start` 打开单窗口，加载本地 HTML。渲染沙箱及上下文隔离开启，Node 集成关闭，外部导航被阻止 | 启动真实 Electron，核对窗口数、页面来源、渲染层 Node API 不可用，保存窗口截图 |
| [ ] **T05B Electron 三平台窗口证据** | T05A | `templates/electron-basic/{README.md,.gitignore}`、`catalog/electron-basic.json`、`tests/templates/electron-basic.test.mjs` | TPL-05。三平台均能按 README 启动并满足窗口约束，Linux 在虚拟显示下运行 | 用同一验收脚本在三平台启动并观察真实窗口，保存三份截图与安装日志 |
| [ ] **T06A Next.js 示例 API** | P02 | `templates/next-fullstack/{package.json,package-lock.json,tsconfig.json,app/api/hello/route.ts}`、`tests/templates/next-api.test.mjs` | `GET /api/hello` 返回 200，JSON 字段 `message` 为 `hello next`。无数据库或密钥前置条件 | 用实际开发服务保存 HTTP 请求、响应与预期 diff |
| [ ] **T06B Next.js 页面读取 API** | T06A | `templates/next-fullstack/{app/layout.tsx,app/page.tsx,README.md,.gitignore}`、`catalog/next-fullstack.json`、`tests/templates/next-page.test.mjs` | TPL-06。同一服务提供页面与 API。页面显示本次实际返回的值 | 浏览器观察真实同源请求并比对响应与 DOM，留存截图 |
| [ ] **T07A FastAPI 示例 API** | P02 | `templates/fastapi-api/{pyproject.toml,uv.lock,.python-version,main.py}`、`tests/templates/fastapi-api.test.mjs` | `uv run --locked fastapi dev main.py` 启动。`GET /api/hello` 返回 200，JSON 字段 `message` 为 `hello fastapi`，无需数据库 | 在锁定环境实际请求接口，保存请求、响应和 diff |
| [ ] **T07B FastAPI 交互文档** | T07A | `templates/fastapi-api/{README.md,.gitignore}`、`catalog/fastapi-api.json`、`tests/templates/fastapi-docs.test.mjs` | TPL-07。访问 `/docs`，可从文档发起同一请求并看到响应 | 在真实浏览器通过接口文档发送请求，保留响应截图 |

## 五、React + FastAPI + PostgreSQL

路径中的 `<db>` 固定指 `templates/react-fastapi-postgres`，范围检查按这个常量展开。所有任务均覆盖 TPL-08 的一部分，最终整体验收由 D11 和 V02 执行。

| 任务 | 依赖 | 允许修改 | 验收标准 | 验证 |
| --- | --- | --- | --- | --- |
| [ ] **D01 锁定迁移环境** | P02 | `<db>/backend/{pyproject.toml,uv.lock,.python-version,alembic.ini,migrations/env.py}`、`<db>/compose.yaml` | Python 后端可按锁安装，Alembic 可启动。Compose 的 PostgreSQL 17 镜像按摘要锁定并仅在内部网络提供服务 | 用干净环境运行 `uv sync --locked`、`uv run --locked alembic heads`。启动隔离 PostgreSQL 服务，核对版本、健康状态及无宿主机数据库端口 |
| [ ] **D02 初始表和迁移验证** | D01 | `<db>/backend/migrations/versions/0001_demo_items.py`、`tests/postgres/{migration.test.mjs,expected-schema.txt}` | 表含 identity 主键、标题约束和带默认值的时间戳，只有所需主键索引。迁移可从空库应用，重复升级保留数据 | 保存 `alembic upgrade head --sql` 的 SQL，对一次性数据库实际升级并比较 schema。插入验收记录，再升级并核对迁移版本和同一记录 |
| [ ] **D03 后端核心写入** | D02 | `<db>/backend/app/{db,models,items_write}.py`、`tests/postgres/write.test.mjs` | 标题符合 plan 约束，创建返回事务已提交的记录。失败写入不会留下记录 | 在真实测试数据库执行合法与非法写入，从独立连接核对行、生成 ID、时间与事务结果 |
| [ ] **D04 后端核心读取** | D03 | `<db>/backend/app/items_read.py`、`tests/postgres/read.test.mjs` | 能按主键读取已提交记录，并区分不存在的 ID | 在新数据库连接读取 D03 创建的验收记录和一个不存在的 ID，核对返回结果 |
| [ ] **D05 HTTP 创建接口** | D03 | `<db>/backend/app/{main,schemas,items_create_api}.py`、`tests/postgres/http-create.test.mjs` | `POST /api/items` 提交后返回 201。ID 是十进制字符串，时间为 UTC，非法标题返回 422 | 启动真实 API，对有效、空、过长和错误类型的标题保留请求响应 diff，并核对写入行 |
| [ ] **D06 HTTP 读取接口** | D04、D05 | `<db>/backend/app/{main,items_read_api}.py`、`tests/postgres/http-read.test.mjs` | `GET /api/items/{id}` 按 plan 返回 200、404、422，读取结构与创建结果一致 | 对真实 API 检查存在、不存在、非法及越过 bigint 范围的 ID，保留请求响应 diff |
| [ ] **D07 HTTP 健康接口** | D02、D05 | `<db>/backend/app/{main,health}.py`、`tests/postgres/http-health.test.mjs` | `GET /api/health` 在数据库可连接且迁移版本正确时返回 200，否则返回 503。响应无连接凭据 | 分别使用迁移后的库、未迁移的库和不可用的连接启动 API，保存三种探针结果 |
| [ ] **D08 前端独立启动** | D06 | `<db>/frontend/{package.json,package-lock.json,tsconfig.json,vite.config.ts,index.html,src/main.tsx}` | 锁定安装后浏览器可打开 React 页面。前端通过同源地址转发 API | 从仓库外实际启动前端，验证页面加载及通过该地址访问已启动的 API，保存截图 |
| [ ] **D09 页面创建与刷新读取** | D08 | `<db>/frontend/src/{main.tsx,App.tsx,items-api.ts}`、`tests/postgres/browser-items.test.mjs` | 页面通过 API 创建记录，URL 保留 ID，刷新后重新读取同一条记录 | 真实浏览器提交唯一测试值，保存创建和读取 diff、刷新后截图，用独立数据库连接核对同一行 |
| [ ] **D10 Compose 服务编排** | D07、D09 | `<db>/compose.yaml`、`<db>/{backend,frontend}/Dockerfile`、`<db>/{backend,frontend}/.dockerignore`、`tests/postgres/compose-health.test.mjs` | PostgreSQL 健康后执行一次性迁移，迁移成功后才启 API，API 健康后再启前端。镜像按摘要固定，重启保留数据 | 使用隔离 Compose 项目实际启动，记录各服务状态、日志及启动耗时。注入迁移失败，并确认 API 和前端都没有就绪 |
| [ ] **D11 仓库外 Compose 验收** | D10 | `<db>/{README.md,.gitignore}`、`catalog/react-fastapi-postgres.json`、`tests/postgres/consumer-compose.test.mjs` | 完成 TPL-08。下载项目后按 README 用一条命令启动，真实读写并保留全部迁移、API、UI 和部署证据 | 在 Linux x64 从仓库外对候选模板实际执行 `docker compose up --build -d --wait`。保留迁移 dry run、实际 schema diff、读写证据、健康状态和启动耗时 |

## 六、完整矩阵和发布验收

| 任务 | 依赖 | 允许修改 | 验收标准 | 验证 |
| --- | --- | --- | --- | --- |
| [ ] **V01 注册各模板的验收入口** | T02、T03B、T04B、T05B、T06B、T07B、D11 | `scripts/ci/template-evidence.json`、`scripts/ci/run-template-checks.mjs`、`package{,-lock}.json`、`tests/ci/template-evidence.test.mjs` | 8 个 ID 各有机器可调用的安装、启动、证据类型与平台定义。动态 HTTP 字段先核对格式和一致性，再比对稳定快照 | 验证 8 个 ID 无漏项或重复。逐项运行一次对应验收入口，检查输出与必需证据 |
| [ ] **V02 接入完整消费者矩阵** | V01、P02、G04 | `.github/workflows/{consumer,verify}.yml`、`scripts/ci/{consumer-smoke,check-evidence}.mjs`、`tests/release/matrix.test.mjs` | macOS arm64、Linux x64、Windows x64 实跑 CLI 及非容器模板，容器模板在 Linux x64 实跑。候选 registry 验证交互和非交互多选、只下载两份资产、两项目独立启动。共享变更全量、单模板变更公共检查加该模板，缺证据阻断合并 | 做一次全矩阵消费者演练，再分别模拟单模板变更和证据缺失，核对作业选择、下载记录及 `verify` 结果 |
| [ ] **R01 绑定同批发布产物** | V02 | `.github/workflows/release.yml`、`scripts/release/verify-bundle.mjs`、`tests/release/bundle.test.mjs`。GitHub 侧仅限版本标签 Ruleset 与发布环境 | 受保护标签触发一次构建，同一提交关联 8 个 ZIP、三平台扩展和 CLI tarball。保存摘要、版本和全量验收结果，校验失败不得进入发布 | 用模拟标签运行候选验收。故意替换一个资产或 tarball，确认拒绝进入发布环境 |
| [ ] **R02 校验公开 Release 资产** | R01 | `.github/workflows/release.yml`、`scripts/release/publish-assets.mjs`、`tests/release/assets.test.mjs`。GitHub 侧仅限本仓库不可变 Release 设置 | 全部资产齐备才发布 Release。公开回读资产与构建摘要一致才允许发布 npm。重试时可复核已发布的同版资产 | 在隔离发布边界模拟缺件、摘要不一致和同批重试。以请求记录证明失败时没有进入 npm 阶段 |
| [ ] **R03 发布 npm 候选包** | R02 | `.github/workflows/release.yml`、`scripts/release/publish-next.mjs`、`tests/release/npm-next.test.mjs`、`docs/发布手册.md`。npm 侧仅限确定 scope、该包的 Trusted Publishing 及权限绑定 | 只将已验收 tarball 发布到 `next`。保留首次建包的维护者流程，发布和 dist-tag 按 plan 授权。未通过 Release 摘要检查时停止 | 对临时 npm registry 验证 tarball 摘要与 `next` 指向，不改稳定标签。验证无发布权限及摘要失败的分支 |
| [ ] **R04 公开渠道消费者验证** | R03、V02 | `.github/workflows/{release,consumer}.yml`、`scripts/release/public-smoke.mjs`、`tests/release/public-smoke.test.mjs` | 使用精确 npm 版本和 CLI 正式来源执行完整矩阵。记录版本、摘要、成功数、各项耗时及失败现场 | 先用隔离发布边界演练完整报告，注入一个模板启动失败并证明没有通过信号。R06 实际从公开地址复验 |
| [ ] **R05 提升并复核默认版本** | R04 | `.github/workflows/release.yml`、`scripts/release/promote.mjs`、`tests/release/promote.test.mjs` | 仅 8 项同版消费者验收全部通过时提升 `latest`。恢复前比对既有资产、包版本和摘要，内容变更需新版本 | 在一次性 registry 演练成功、失败、摘要不一致和同版恢复。核对每种情形的 `latest` |
| [ ] **R06 执行首发并归档** | R05 | 无仓库文件。外部变更限经批准的版本标签、8 个 Release 资产、npm 同版包及 `next` / `latest` 标签 | 待用户单独批准实际发布后，由受保护流程发版。公开的精确版本通过全部检查才提升默认版本，留存可追溯的发布证据 | 核对真正的公开 npm 和 GitHub Releases，从外部空目录跑完整消费者验收及 Compose 部署。发布后查询 `latest`，归档结果和耗时 |

## 规格覆盖

| 规格 | 验收任务 |
| --- | --- |
| CLI-01、CLI-03、CLI-07 | C07、V02 |
| CLI-02 | C08、V02 |
| CLI-04 | C02、C03、C04、V02、R04 |
| CLI-05、CLI-06 | N02–N05、C05–C08、V02 |
| TPL-01 至 TPL-05 | T01A–T05B 对应模板的本地验收，P02 验收首个消费者流程，V02 验收完整矩阵 |
| TPL-06、TPL-07 | T06A–T07B、V02 |
| TPL-08 | D01–D11、V02 |
| 合并门槛与公开发布 | G03、G04、V02、R01–R06 |
