# Third-Party Notices

`dsh-pure-quota-dock` is licensed under the Apache License 2.0 (see `LICENSE`).
Its own artwork — `icon.svg` and `docs/preview.svg` — is original work of this project.

To show which provider a quota pill belongs to, `client.js` (table `ICONS`) inlines the viewBox and
path data of third-party brand marks. The marks are used for identification only (nominative use).
All trademarks are the property of their respective owners; this project is not affiliated with or
endorsed by any of them.

Every inlined mark is the unmodified path data of the vendored source file listed below
(`icons/*.svg`). `npm run verify` fails if that ever stops being true or if `icons/` gains an
unreferenced file. Machine-readable form: `icons/SOURCES.json`.

## Lobe Icons — MIT

Source package [`@lobehub/icons-static-svg`](https://www.npmjs.com/package/@lobehub/icons-static-svg),
project [lobehub/lobe-icons](https://github.com/lobehub/lobe-icons), copyright (c) 2023 LobeHub.

| `ICONS` key | Brand | Upstream version | Local file |
|---|---|---|---|
| `cursor` | Cursor | 1.107.0 | `icons/cursor.svg` |
| `openai` | OpenAI | 1.107.0 | `icons/openai.svg` |
| `codex` | Codex | 1.107.0 | `icons/codex.svg` |
| `githubcopilot`, `copilot` | GitHub Copilot | 1.107.0 | `icons/githubcopilot.svg` |
| `workbuddy` | WorkBuddy | 1.107.0 | `icons/workbuddy.svg` |
| `qoder` | Qoder | 1.107.0 | `icons/qoder.svg` |
| `zai` | Z.ai (not currently selected; `zai` aliases to `zhipu`) | 1.107.0 | `icons/zai.svg` |
| `claude` | Claude | 1.107.0 | `icons/claude.svg` |
| `deepseek` | DeepSeek | 1.107.0 | `icons/deepseek.svg` |
| `zhipu` | Zhipu / BigModel | 1.107.0 | `icons/zhipu.svg` |
| `chatglm` | ChatGLM | 1.107.0 | `icons/chatglm.svg` |
| `qwen` | Qwen | 1.86.0 (earlier Qwen glyph; replaced upstream after 1.86.0) | `icons/qwen.svg` |

```
MIT License

Copyright (c) 2023 LobeHub

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Simple Icons — CC0-1.0

Source package [`simple-icons`](https://www.npmjs.com/package/simple-icons),
project [simple-icons/simple-icons](https://github.com/simple-icons/simple-icons), dedicated to the
public domain under CC0-1.0 (no attribution required; recorded here for provenance).

| `ICONS` key | Brand | Upstream version | Local file |
|---|---|---|---|
| `minimax` | MiniMax | 16.41.0 | `icons/minimax.svg` |

## ZCode logomark (Z.ai / Zhipu)

| `ICONS` key | Brand | Retrieved from | Local file |
|---|---|---|---|
| `zcode` | ZCode (Z.ai / Zhipu) | <https://zcode.z.ai/cn> — inline header `<svg viewBox="0 0 256 218">` | `icons/zcode.svg` |

`icons/zcode.svg` is the official site's inline header logo with its `class`
attribute dropped; viewBox and path data are unchanged (SHA-256 of the stored file
`e331e381e78498b6594cf63ce63314b29c915db5fc26d52b9e462494bc02e995`, retrieved 2026-12-25).
The same path data had earlier been fetched from asvg.app
(`zcode-logomark-mono.svg`, SHA-256 `f35601dc…`); both copies were compared on
2026-12-25 and are identical, so no glyph change was needed — only the recorded source.
The mark belongs to Z.ai / Zhipu and is used here solely to identify the vendor.
The official application repository, [zai-org/ZCode](https://github.com/zai-org/ZCode),
is Apache-2.0 and ships the same mark as raster app icons (`public/logo/icons/*.png`,
`public/icon_512@2x.png`); it publishes no SVG version.
