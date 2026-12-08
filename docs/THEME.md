# Mivo Nocturne 配色主题

从 `mivo-web/apps/web` 实际使用的颜色中提取（`src/theme/settings.ts` 的 `themeColor` 加上全部 `.vue/.scss/.css` 中的硬编码色值频次统计），再做收敛和优化。Token 定义在 `src/index.css` 的 `@theme` 中。

## 提取结论（mivo-web 现状）

| 类别 | mivo-web 现状 | 问题 |
| --- | --- | --- |
| 主色 | `#745EF5`（283 处）+ `#745DF5`（12 处，settings 里的值） | 同一主色两个写法 |
| 主色浅阶 | `#8268f6 #8670f6 #8978ff #8b7bf8 #8c7cff #8f7cff #9c7cf7 #9d8cff #ac98ff`… | 约 10 个近似紫色，没有色阶 |
| 深色中性 | `#0e0f0f #1a1a1a #1c1f1f #1f1f1f #202020 #262626` | 6 个相差很小的灰，冷暖不一 |
| 文字 | 白色透明度 `.04 … .92` 约 17 档 | 层级不清，叠在不同底色上对比度会漂 |
| 危险色 | `#ff4d4f #ff7875 #ff6b6b #f5222d #e60023` | 5 个红 |
| 辅助色 | `#58e0d1`（青）、`#6fd39a / #70e7a2`（绿）、`#ffbe72 / #ffe37d`（暖） | 可以保留，但需要收敛 |
| 字体 | Source Han Sans CN | — |

## 优化后的 Token

| Token | 值 | 来源 / 说明 |
| --- | --- | --- |
| `canvas` | `#0d0d10` | ← `#0e0f0f`，带极轻的紫调，与主色更融洽 |
| `surface` | `#16161a` | ← `#1a1a1a` 卡片 |
| `rail` | `#1e1e23` | ← `#1f1f1f / #202020` chip、输入底 |
| `surface-hover` | `#27272d` | ← `#262626` 悬停 / 抬升 |
| `ink` | `#f2f1f7` | 主文字 ← `#fff`、`.9x` |
| `ink-secondary` | `#a5a4b0` | 次文字 ← `rgba(255,255,255,.6)` |
| `ink-muted` | `#6d6c78` | 弱文字 ← `#6e6f6f`、`.4` |
| `line` / `line-strong` | 白 `.07` / `.13` | 合并原来的 `.05 – .15` |
| `primary` | `#745ef5` | 统一主色 |
| `primary-hover` | `#8670f6` | 合并 400 阶的近似紫 |
| `primary-strong` | `#5f48e0` | ← `#6852e8`，用于渐变暗端与按下态 |
| `lavender` | `#ac98ff` | 300 阶，用于深色底上的高亮文字 |
| `primary-deep` | `#2a2452` | 选中背景 ← `#362f6b` |
| `aqua` | `#58e0d1` | 辅助强调（渐变 / 流光） |
| `sun` | `#ffbe72` | 暖色点缀（Pin、进度） |
| `mint` | `#6fd39a` | 成功 |
| `warn` | `#f5b13d` | ← `#faad14` |
| `danger` | `#ff6b6b` | 合并 5 个红 |
| 圆角 | `8 / 12 / 20px` | 沿用 cindy-panel 的 inner 8、container 12 |

## 使用原则

- **主色克制**：紫色只用在主要操作（生成按钮、选中模式、用户消息气泡）和状态（运行中）上，其余由灰阶承担层级。
- **品牌渐变**：`primary → lavender → aqua`，用于输入框光环、Logo 光球、流程连线流光，以及标题强调词。
- **CTA**：沿用 mivo cindy-panel 的思路，次级操作在深色底上用白底黑字（如“新创作”）。
- 作品缩略图（`inspirations.ts`、bridge 预览配色）属于“内容”而不是 UI，不受主题约束。
