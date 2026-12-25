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
├── scripts/assert-release.mjs   # 发包前校验 Release tag 与包版本一致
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
npm run pack:dry      # 预览将要打进 npm 包的文件清单
```

### 发版（Release 自动发包）

1. 改 `plugins/<name>/package.json` 的 `version`，更新其 `CHANGELOG.md`，提 PR 合并到 `main`。
2. 在 GitHub 上基于 `main` 创建 Release，tag 必须是 `v<version>`（如 `v0.3.0`）。
3. Release 发布后 [publish.yml](.github/workflows/publish.yml) 自动执行：
   校验 tag 与包版本一致（`scripts/assert-release.mjs`，不一致直接失败、不发包）→
   `npm run verify` → `npm run pack:dry` → `npm publish --provenance`。

一次性准备：在仓库 *Settings → Secrets and variables → Actions* 添加 `NPM_TOKEN`
（npmjs.com → Access Tokens → Granular Access Token，读写权限）。
需要补发时可在 *Actions → publish → Run workflow* 手动触发；不带 tag 时按包内版本发布。

备用：本地手动发包 `npm publish --workspace plugins/dsh-pure-quota-dock`（需先 `npm login`）。

## 第三方声明

各插件内联的厂商图标及其许可记录在各自的 `THIRD-PARTY-NOTICES.md` 与 `icons/SOURCES.json` 中。
厂商商标归各自所有者所有，仅用于标识，不代表任何关联或背书。

## 许可证

[Apache-2.0](LICENSE)
