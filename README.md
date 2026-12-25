# dsh-plugins

DeepSeek Harness（DSH）的插件集合。

## `dsh-pure` 系列

`dsh-pure-*` 前缀表示「纯净」：插件只增强界面与易用性（状态显示、布局、交互），
**不向智能体注入任何工具、skill、prompt 或预设**，保证对 DSH 智能体零污染。
需要注入工具或 skill 的插件不使用该前缀。

## 目录结构

```
dsh-plugins/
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
npm publish --workspace plugins/dsh-pure-quota-dock   # 首次需 npm login；publishConfig 已固定官方源
```

发版步骤：改 `plugins/<name>/package.json` 的 `version` 并更新其 `CHANGELOG.md` → `npm run verify` →
`npm run pack:dry` 核对文件清单 → `npm publish`。

## 第三方声明

各插件内联的厂商图标及其许可记录在各自的 `THIRD-PARTY-NOTICES.md` 与 `icons/SOURCES.json` 中。
厂商商标归各自所有者所有，仅用于标识，不代表任何关联或背书。

## 许可证

[Apache-2.0](LICENSE)
