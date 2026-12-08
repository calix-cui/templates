# templates 首发技术方案

已获批。依据已获批的[首发规格](spec.md)和[启动模板合集方案](../../docs/启动模板合集方案.md)。

## 一、技术选型与模块边界

| 部分 | 设计 |
| --- | --- |
| 运行环境 | CLI 采用 Node.js 24 LTS、严格 TypeScript 和 ESM。Python 模板采用 Python 3.12 与 uv。数据库模板使用 PostgreSQL 17、SQLAlchemy 2 和 Alembic。Node/npm、Python/uv、直接依赖与容器镜像的具体补丁版本在首次实现时选定并锁定 |
| 支持矩阵 | CLI 首发验证 macOS arm64、Linux x64、Windows x64。非容器模板在这三个环境验证，Linux 的 Electron 验收使用虚拟显示。数据库模板的 Compose 部署在带 Docker 的 Linux x64 环境验证。其他平台暂不列入已验证矩阵 |
| 仓库目录 | `catalog/` 维护模板目录，`templates/<id>/` 存放各自独立的项目，`packages/cli/` 存放唯一公开的 npm 包。仓库根包设为私有。每个模板自带 README、运行配置和适用的锁文件 |
| CLI 依赖方向 | 终端入口 → 下载用例 → 目录、下载和交付接口。入口负责参数和终端交互，适配器负责网络和文件系统。核心通过接口使用这些能力，禁止直接调用网络、文件系统或子进程。模板之间和模板与 CLI 之间禁止跨目录导入 |
| 交付依赖 | JavaScript 依赖用 `npm ci`，Python 应用用 `uv sync --locked`。CLI 的 JavaScript 运行依赖进入构建产物，平台适配器随同一个 npm 包交付。容器按摘要固定基础镜像，容器构建也使用模板自己的锁文件 |

Node.js 主版本、受支持的 PostgreSQL 版本与 GitHub Actions runner 按官方资料选择。首次实现应记录实际验证的小版本和 runner 标签。[Node.js 发布周期](https://nodejs.org/en/about/previous-releases) · [PostgreSQL 版本策略](https://www.postgresql.org/support/versioning/) · [GitHub 托管 runner](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) · [uv 锁定安装](https://docs.astral.sh/uv/concepts/projects/sync/)

## 二、CLI 接口与模板索引

公开包暂称 `@your-scope/create-templates`，唯一 bin 为 `create-templates`。命名空间在发布准备阶段核实。下表命令也可以通过 `npx @your-scope/create-templates@<version>` 调用。

| 命令 | 输入与可观察结果 | 规格 |
| --- | --- | --- |
| `create-templates list` | 按目录顺序将 8 个 ID、用途、前置条件、依赖安装与启动命令写到 stdout。读取随包目录，模板资产请求数为 0 | CLI-01 |
| `create-templates` | 在交互终端多选，至少选择一项，再输入目标路径并确认。取消返回退出码 130。无交互终端时提示使用 `get`，返回退出码 2 | CLI-02 |
| `create-templates get <id> [<id> ...] --out <path>` | 全程无提示。单选用 `<path>` 作为项目根目录，多选用 `<path>/<id>`。相对路径以调用目录为起点，绝对路径也可使用。目标的父目录须已存在 | CLI-03、CLI-05 |
| 固定版本下载 | 精确安装某个 npm 版本后，从该版目录解析所选模板的资产。重复下载同一版模板时，产出文件及内容摘要一致 | CLI-04 |
| 成功与失败输出 | 成功返回 0，逐项打印生成路径和下一步命令。参数错误、空选择、重复 ID 或未知 ID 返回 2。目标冲突、网络、校验或写盘失败返回 1。失败信息写到 stderr，包含相关 ID 或目标路径及原因 | CLI-05、CLI-06、CLI-07 |

| 目录字段 | 约束与用途 |
| --- | --- |
| `schemaVersion`、`releaseVersion` | 目录格式版本与 CLI 发布版本。固定 CLI 版本固定目录和资产，未知格式版本直接失败 |
| `id`、`title`、`description` | ID 全小写，由字母、数字和连字符组成。构建时检查唯一性、格式及与模板目录的一一对应。列表按目录顺序显示 |
| `prerequisites`、`install`、`start` | 前置条件、安装步骤、启动命令。命令仅供显示。容器模板的安装步骤说明由启动命令完成构建 |
| `assetName`、`sizeBytes`、`sha256` | 构建时从每个 ZIP 的实际字节生成。资产名固定为 `<id>.zip`，从同一仓库的 `v<releaseVersion>` Release 获取 |

运行时用 `id → 模板记录` 的内存映射解析选择，模板目录没有数据库。模板验收基准保存在仓库内，与构建产物中的下载摘要分别校验。

## 三、多选下载与一次性交付

1. **解析选择。** 交互模式与参数模式生成相同的下载请求。检查整个 ID 列表与输出目录，拒绝重复、未知 ID、已存在的目标或不支持的运行平台。通过后在已解析的目标父目录中建本次运行专用的同盘临时目录。
2. **逐项获取。** 按选择顺序下载，只请求所选 ID 的固定版本 Release 资产。仅 HTTPS，重定向限 GitHub 的资产域名。每个下载配置 30 秒超时，瞬态网络错误或 HTTP 5xx 最多重试一次，两次间可取消。校验错误直接失败。
3. **逐项校验并暂存。** 校验字节数、SHA-256 和 ZIP 条目。拒绝绝对路径、越界路径、链接、特殊文件和发生大小写碰撞的条目。解压限每个资产 16 MiB 压缩大小、64 MiB 解压大小和 1,024 个条目，流式计数实际字节。CI 对照打包清单检查 `.gitignore` 和锁文件原样保留。
4. **原子交付。** 所有模板完整通过后，将暂存的项目根目录一次移到目标路径。最终操作必须由操作系统保证目标存在时失败，覆盖目录为空或两个进程同时到达的情况。交付适配层通过随包的 Node-API 原生扩展调用 Linux `renameat2(RENAME_NOREPLACE)`、macOS `renamex_np(RENAME_EXCL)` 或 Windows `MoveFileExW` 的同卷无替换模式。文件系统不支持该操作时返回失败。该设计增加三平台原生构建，但 CLI 安装或下载过程无需编译器，也无需启动子进程。[Node-API](https://nodejs.org/api/n-api.html) · [Linux rename](https://man7.org/linux/man-pages/man2/rename.2.html) · [macOS rename](https://keith.github.io/xcode-man-pages/rename.2.html) · [Windows MoveFileExW](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-movefileexw)
5. **完成或清理。** 以最终移动成功作为交付完成点。此前收到取消信号或任一模板失败，终止请求并清理本次暂存，保留已有目标。成功后列出路径和安装、启动命令。在 CI 注入第二份下载失败、摘要不符、取消和并发冲突，分别核对退出码、请求记录和文件状态。并发场景另覆盖竞争方创建了空目录的情况。

## 四、八个模板的接口与运行约定

每项命令在模板根目录执行。JavaScript Web/Electron 项目先运行 `npm ci`，Python 项目先运行 `uv sync --locked`。容器模板通过同一条启动命令完成镜像构建和服务启动。

| 规格与模板 | 运行入口与接口 | 验收证据 |
| --- | --- | --- |
| TPL-01 `ts-run` | `npm start` 单次运行，`npm run dev` 用 tsx 监听，`npm run typecheck` 执行 `tsc --noEmit`。默认输出 `hello typescript` | 单次运行退出状态，修改输出后的监听日志，原样例与显式类型错误各自的检查结果 |
| TPL-02 `python-run` | `uv run --locked python main.py`，默认输出 `hello python` | 干净环境的安装结果、stdout 和退出码 0 |
| TPL-03 `react-ts` | Vite + React，`npm run dev`，浏览器访问开发服务器的 `/` | 断言初始页面内容，编辑组件后不手动刷新即看到更新，保存截图或录屏 |
| TPL-04 `vue-ts` | Vite + Vue，`npm run dev`，浏览器访问开发服务器的 `/` | 编辑 Vue 单文件组件，断言浏览器自动更新，保存截图或录屏 |
| TPL-05 `electron-basic` | `npm start` 打开唯一窗口并加载本地 HTML。启用渲染沙箱与上下文隔离，关闭 Node 集成，无外部页面导航 | 自动启动真实 Electron，断言一个窗口、本地页面和渲染层无 Node API，保存窗口截图 |
| TPL-06 `next-fullstack` | `npm run dev` 提供页面 `/` 与同源 `GET /api/hello`。API 返回 HTTP 200 和 JSON 字段 `message`，固定示例值 `hello next`。页面发出真实请求并显示响应字段 | 保存请求响应 diff，浏览器同时观察该请求和 DOM 显示的值，保存截图 |
| TPL-07 `fastapi-api` | `uv run --locked fastapi dev main.py` 启动服务。`GET /api/hello` 返回 HTTP 200，JSON 字段 `message` 为 `hello fastapi`。`/docs` 提供交互文档 | 保存接口 diff，从文档实际发起请求，保留响应截图 |
| TPL-08 `react-fastapi-postgres` | `docker compose up --build -d --wait`。页面 `/` 提交并读取示例记录，HTTP 契约见下一节 | 保存创建与读取 diff、浏览器刷新后的截图、迁移 dry run 与 schema diff、实际启动日志及健康检查 |

Web 开发服务绑定本地地址，浏览器验收按 runner 分配的端口访问。Electron 验收驱动实际运行的桌面窗口。[Electron 安全指南](https://www.electronjs.org/docs/latest/tutorial/security) · [Electron 自动化测试](https://www.electronjs.org/docs/latest/tutorial/automated-testing) · [Docker Compose 启动命令](https://docs.docker.com/reference/cli/docker/compose/up/)

## 五、数据库模板的表、索引和 API

业务表为 `public.demo_items`。迁移工具单独维护 `alembic_version`。其余模板无需数据库。

| 列 | PostgreSQL 定义 | 约束 |
| --- | --- | --- |
| `id` | `bigint GENERATED ALWAYS AS IDENTITY` | 主键。API 以十进制字符串返回，避免 JavaScript 大整数精度丢失 |
| `title` | `varchar(120)` | `NOT NULL`，检查去掉首尾空格后长度至少为 1。API 在写入前去掉首尾空白并校验长度 |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()`。API 以 UTC 的 ISO 8601 字符串返回 |

主键隐式创建唯一 B-tree 索引 `demo_items_pkey`，支撑按 `id` 查找。首发无列表排序、分页或全文查询，因而不需要 `title` 或 `created_at` 的二级索引。示例允许相同标题。[PostgreSQL 约束与主键索引](https://www.postgresql.org/docs/current/ddl-constraints.html)

| 接口 | 请求 | 响应 |
| --- | --- | --- |
| `POST /api/items` | JSON 对象，`title` 为字符串，去掉首尾空白后为 1 至 120 个字符 | 事务提交后返回 201，响应体含 `id`、`title`、`created_at`。空值、错误类型或过长返回 422 |
| `GET /api/items/{id}` | 正数十进制字符串，范围为 PostgreSQL `bigint` | 找到返回 200 与相同的记录结构，合法但不存在返回 404，格式或范围不符返回 422 |
| `GET /api/health` | 无请求体 | 数据库可连接且迁移版本与应用期望一致时返回 200，否则返回 503。响应只暴露健康状态 |

**读写时序。** 页面向同源 `POST /api/items` 提交，API 校验并在 PostgreSQL 事务内写入，提交后才返回 201。页面将返回的 ID 写进 `/?item=<id>`，从 `GET /api/items/{id}` 获取展示内容。刷新页面再次请求同一 ID。CI 用独立数据库连接核对该 ID 的持久化记录，并比对两次 HTTP 响应。前端通过同源转发访问 API，PostgreSQL 只在 Compose 内部网络提供服务。

## 六、迁移和本地部署时序

1. **迁移预演。** 将初始迁移纳入源码。CI 用 `alembic upgrade head --sql` 生成 dry-run SQL 并保留输出，确认包含预期表、主键和约束。
2. **实际迁移。** 启动每次验证专属的一次性 PostgreSQL，记录变更前后的 schema。数据库就绪后由 Compose 的单次迁移服务执行 `alembic upgrade head`。比较 schema 与批准的快照，检查迁移版本、列类型、主键索引和约束。再次启动时迁移应无变更且保留已存在记录。
3. **服务就绪。** 顺序为 PostgreSQL 健康 → 迁移服务成功退出 → API 启动并通过健康检查 → 前端通过健康检查。迁移失败时 API 和前端验收不得继续。数据库由本地命名卷保留数据，CI 每次使用独立 Compose 项目名。
4. **实际应用与取证。** CI 在隔离 runner 执行 Compose 启动命令并完成真实读写，保存迁移日志、schema diff、各服务退出或健康状态、构建到就绪的耗时和应用日志。验收后仅清理本次 CI 的项目与一次性数据卷。

Compose 的健康条件和单次容器成功退出条件用于表达先后关系。迁移预演使用 Alembic 离线 SQL，实际数据库行为以第二步为准。[Compose 启动顺序](https://docs.docker.com/compose/how-tos/startup-order/) · [Alembic 离线迁移](https://alembic.sqlalchemy.org/en/latest/offline.html)

## 七、验证和发布时序

| 渐进阶段 | 合并或发布前应通过的检查 |
| --- | --- |
| 数据层 | 目录、模板目录与锁文件一一对应，ID 无重复，归档清单保持点文件。数据库模板先过迁移预演和实际 schema diff |
| 后端核心 | 类型检查和 Lint。用导入图检查约束目录依赖，用故障注入验证下载失败、取消、多选整体交付和并发目标保护 |
| API | CLI 核对参数、stdout、stderr、退出码和下载记录，覆盖 CLI-01 至 CLI-07。HTTP 用真实服务验证状态及稳定响应字段，保留原始请求响应和 diff。动态 ID 和时间先校验格式与两次查询的一致性，再从静态快照比对中剔除 |
| 前端 | 按 TPL-01 至 TPL-08 验证输出与启动结果，所有适用的 UI 断言附截图或录屏，包括 FastAPI 交互式文档 |
| 部署与分发 | PR 把实际打包的 CLI 发布到一次性 npm registry，用本地候选资产端点和全新外部目录演练下载、锁定安装、启动及真实 Compose 部署。候选资产来源由 CI 构建注入，正式 CLI 入口保持官方来源约束。正式发布前运行完整平台矩阵 |

主分支 Ruleset 将常驻的 `verify` 汇总检查设为必过。汇总检查读取基准分支已批准的变更范围与验收要求，检查 Lint、目录依赖、锁文件及证据齐备。缺失、取消或意外跳过的必需检查使汇总失败。模板共享代码、目录或打包变更跑全量，单模板变更跑公共检查和所涉及模板，正式发布始终跑全量。CI 配置、验收基准和范围定义的变更由单独 PR 评审，发布凭据限受保护环境。[GitHub 合并规则](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)

1. **构建候选物。** 受保护版本标签 `v<version>` 触发一次构建。产出 8 个 ZIP、三平台扩展、含同一版摘要目录的 CLI tarball。保存资产摘要、构建提交与验收结果，全量验收通过后才进入公开发布。
2. **发布模板。** 上传全部 ZIP 至 GitHub Release 草稿，核对资产完整后发布不可变 Release。通过公开地址重新下载 8 个资产，核对各自摘要与同批 CLI 目录。出现不一致时停止。
3. **发布 npm 候选。** 发布已验收的同一 tarball 到 `next` 标签。npm Trusted Publishing 绑定受保护的工作流与环境，分别授权发布和管理 dist-tag。若首次创建包时尚不能配置可信发布，由具备该命名空间权限的维护者用交互式认证将候选发到 `next`，之后再绑定 OIDC。发布 CI 锁定 npm 11.21.0 或更新的 npm 11 小版本，以支持 OIDC 管理 dist-tag。
4. **公开消费者验收。** 从公共 npm 精确安装候选版本，使用其生产下载路径从 GitHub Releases 下载。验证全部 8 项在各自矩阵中的启动结果、CLI 多选的实际资产请求和数据库模板的真实部署。保留版本、资产摘要、成功数、单项耗时和发布日志，保留关键检查失败时的现场。
5. **提升或停发。** 全部通过后，才将同一版本标记为 `latest`，并验证该标签解析到预期版本。短暂停顿后恢复前先核对现有 Release、npm 版本和摘要，对匹配的候选继续后续验收。若内容需要更正，从新版本和新标签重走流程。失败时不改变原有 `latest`。

发布涉及两个注册入口，先验证公开模板，再让 npm 候选引用它们。可信发布的发布权限和 dist-tag 权限分别配置，发版准备时核实 npm scope、GitHub 仓库坐标和维护者权限。[不可变 GitHub Release](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases) · [npm 可信发布](https://docs.npmjs.com/trusted-publishers/) · [npm dist-tag](https://docs.npmjs.com/cli/v11/commands/npm-dist-tag/)
