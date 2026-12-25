# dsh-plugins

DeepSeek Harness（DSH）的插件集合。

## `dsh-pure` 系列

`dsh-pure-*` 前缀表示「纯净」：插件只增强界面与易用性（状态显示、布局、交互），
**不向智能体注入任何工具、skill、prompt 或预设**，保证对 DSH 智能体零污染。
需要注入工具或 skill 的插件不使用该前缀。

## 目录结构

```
dsh-plugins/
├── .github/workflows/           # ci.yml（校验）、publish.yml（Release 自动发包）
├── scripts/resolve-release.mjs  # 发包前把 Release tag 解析到具体插件并校验版本
├── LICENSE                     # Apache-2.0，覆盖整个仓库
├── package.json                # 仅用于 npm workspaces（private，不发布）
└── plugins/
    └── <plugin-name>/          # 每个子目录是一个独立的 npm 包，可单独发布
        ├── package.json        # name / version / files / engines.dsh / dsh.bundle …
        ├── cordis.patch.yml    # DSH bundle 补丁
        ├── index.js            # Host 侧
        ├── client.js           # Web 侧
        ├── locale/             # 插件市场的标题与描述
        ├── icon.svg            # 原创图标（36×36）
        ├── docs/               # DETAIL.md + preview.svg（详情页）
        ├── README.md / CHANGELOG.md / LICENSE
        └── THIRD-PARTY-NOTICES.md
```

## 插件

| 包名 | 说明 | 版本 |
|---|---|---|
| [`dsh-pure-quota-dock`](plugins/dsh-pure-quota-dock) | 在输入框下方显示当前会话模型供应商的额度 / 余额药丸 | 0.3.0 |

## 开发与发布

每个插件按 npm 标准独立发布；DSH 在安装时按包的 `dsh.bundle`、`files`、`engines.dsh` 校验。

```bash
npm run verify        # 各插件自检（例如核验内联图标与来源文件一致）
npm run pack:dry      # 预览各插件将要打进 npm 包的文件清单
```

### 发版（Release 自动发包）

每个插件独立发版，**一个 Release 只发一个插件**，发哪个由 tag 决定：

| tag | 含义 |
|---|---|
| `dsh-pure-quota-dock@v0.3.0` | 发布 `plugins/dsh-pure-quota-dock`；`@` 前是 `plugins/` 下的目录名，版本必须等于其 `package.json` 的 `version` |
| `v0.3.0` | 省略插件名，仅当仓库只有一个插件时可用 |

步骤：
1. 改 `plugins/<name>/package.json` 的 `version`，更新其 `CHANGELOG.md`，提 PR 合并到 `main`。
2. 在 GitHub 上基于 `main` 创建 Release，tag 填 `<name>@v<version>`（如 `dsh-pure-quota-dock@v0.3.0`）。
3. Release 发布后 [publish.yml](.github/workflows/publish.yml) 自动执行：
   解析 tag 并校验版本（[scripts/resolve-release.mjs](scripts/resolve-release.mjs)，不匹配直接失败、不发包）→
   `npm run verify` → `npm pack --dry-run --workspace plugins/<name>` → `npm publish --provenance`。

#### 发布身份：npm Trusted Publishing（OIDC，仓库里不存 npm token）

工作流用 GitHub Actions 的 OIDC 身份向 npm 换取一次性发布凭证。每个插件登记一次
（前提：**包已经存在于 npm**）——npmjs.com 上该包的 *Settings* → *Trusted publishing* → GitHub Actions，
填 `impanne` / `dsh-plugins` / `publish.yml` / Environment `npm`；或在本地执行等价命令
（npm ≥ 11.15、已 `npm login`、账号已开 2FA）：
`npm trust github <name> --file=publish.yml --repository=impanne/dsh-plugins --environment=npm --allow-publish`。

新插件的**第一个版本**还没有包可登记：临时在仓库 *Settings → Secrets and variables → Actions* 放一个
`NPM_TOKEN`（Granular Access Token，Read and write、勾选 Bypass 2FA、短有效期），
用 *Actions → publish → Run workflow* 填入 tag 并选 `auth = token` 发出去；随后登记 Trusted Publishing，
删除 `NPM_TOKEN` 并在 npm 上撤销该 token（npm 公告的目标日期 2027-02-28 起不再接受 bypass-2FA token 直接发布）。

需要补发时可在 *Actions → publish → Run workflow* 手动触发并填入 tag（只有一个插件时也可留空），默认走 Trusted Publishing。

备用：本地手动发包 `npm publish --workspace plugins/<name>`（需先 `npm login`）。

## 第三方声明

各插件内联的厂商图标及其许可记录在各自的 `THIRD-PARTY-NOTICES.md` 与 `icons/SOURCES.json` 中。
厂商商标归各自所有者所有，仅用于标识，不代表任何关联或背书。

## 许可证

[Apache-2.0](LICENSE)
