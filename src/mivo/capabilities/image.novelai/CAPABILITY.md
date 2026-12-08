<!-- 由 async-exec build 从能力定义生成，请勿手改；改定义后重新运行 async-exec build -->

# image.novelai

版本 `1` · 状态 `experimental` · 标签 `mivo` `image` `generate` `message-create` `novelai`

NovelAI（Mivo 平台）：NovelAI V4.5/V5 Curated/Full 动漫与 Furry 文生图/图生图，支持独立角色提示词与位置控制；V5 最多 32 个角色并支持透明背景，V4.5 最多 6 个角色并支持 Variety+ 与精确参考（Precise Reference）。

## 入参

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `chatSessionId` | string |  | 可选：显式指定 Mivo 会话 ID；不传时由 x-mivo driver 自动创建/复用或从父消息继承。 |
| `version` | enum: "nai-diffusion-4-5-curated" \| "nai-diffusion-4-5-full" \| "nai-diffusion-5-curated" \| "nai-diffusion-5-full" |  | 显式固定的 NovelAI 供应商模型 ID。 |
| `prompt` | string |  |  |
| `images` | array |  |  |
| `imgRatio` | enum: "1:1" \| "2:3" \| "3:2" \| "3:4" \| "4:3" \| "9:16" \| "16:9" \| "21:9" \| "custom" |  | 仅 1:1 / 2:3 / 3:2 可仅靠 resolution 预设生成；选择 3:4 / 4:3 / 9:16 / 16:9 / 21:9 / custom 时必须同时提供 64 倍数的 width 和 height（如 16:9 用 1344×768、9:16 用 768×1344）。 |
| `resolution` | enum: "small" \| "normal" \| "large" |  |  |
| `n` | integer |  |  |
| `credentialSource` | string |  |  |
| `preciseReferenceImages` | array |  | V4.5 精确参考图 fileId，最多 10 张；可与 images 底图同时使用 |
| `preciseReferenceSettings` | array |  | 按图片顺序设置每张精确参考图；省略时全部使用默认值 |
| `mode` | enum: "anime" \| "furry" |  |  |
| `effort` | enum: "medium" \| "high" |  |  |
| `transparentBackground` | boolean |  |  |
| `varietyPlus` | boolean |  |  |
| `positionMode` | enum: "auto" \| "custom" |  |  |
| `ratioLocked` | boolean |  |  |
| `negativePrompt` | string |  |  |
| `width` | integer |  |  |
| `height` | integer |  |  |
| `seed` | integer |  |  |
| `steps` | integer |  |  |
| `scale` | number |  |  |
| `sampler` | enum: "k_euler" \| "k_euler_ancestral" \| "k_dpmpp_2s_ancestral" \| "k_dpmpp_2m" \| "k_dpmpp_sde" \| "ddim_v3" |  |  |
| `qualityToggle` | boolean |  |  |
| `strength` | number |  |  |
| `noise` | number |  |  |
| `characterPrompts` | array |  |  |

## 密钥

值永远不在定义里，只在发请求时从 SecretProvider 取。

| 名称 | 必填 | 说明 |
|---|---|---|
| `MIVO_API_KEY` | 是 | Mivo 平台 API Key（mivo_ 开头；由 x-mivo driver 自动通过 POST /state/token 换取并续期 JWT session）。 |

## 部署配置

| 名称 | 类型 | 缺省 | 说明 |
|---|---|---|---|
| `BASE_URL` | string | **必填** | Mivo API 基础地址（包含 /api/v1，不含尾部斜杠，例如 https://<your-mivo-host>/api/v1）。 |

## 规则

| 规则 | 范围 | 谁保证 | 验证 |
|---|---|---|---|
| 默认 V5 Full；通过 modelFormat.version 显式选择四个模型。 | 全部 | 上游（可能计费） |  |
| effort 仅 V5 Full 生效，medium 使用蒸馏模型并忽略主、角色负面提示词。 | 全部 | 上游（可能计费） |  |
| transparentBackground 仅 V5；varietyPlus 仅 V4.5；不适用参数不保存。 | 全部 | 上游（可能计费） |  |
| positionMode=auto 不提交坐标；角色 id、name、gender 与顺序保存在任务快照。 | 全部 | 上游（可能计费） |  |
| images 最多一张，作为图生图底图；省略时使用文生图。 | 全部 | 上游（可能计费） |  |
| V4.5 preciseReferenceImages 最多 10 张精确参考图，可与 images 同时使用。 | 全部 | 上游（可能计费） |  |
| preciseReferenceSettings 按图片顺序设置 type（character&style/character/style）、strength/fidelity（0~1，默认 1）；省略设置时使用默认值。 | 全部 | 上游（可能计费） |  |
| 多个角色参考会融合外观，不能当作多个独立角色的绑定。 | 全部 | 上游（可能计费） |  |
| 精确参考不支持 V5，不能与 Vibe Transfer 混用；参考图等比缩放并填充到 1024×1536、1472×1472 或 1536×1024。 | 全部 | 上游（可能计费） |  |
| 精确参考产生额外供应商费用，不属于免费生成。 | 全部 | 上游（可能计费） |  |
| 参考图为 JPEG/PNG、小于 20MB；仅图生图的比例支持 1:1、2:3、3:2、3:4、4:3、9:16、16:9、21:9、5:4、4:5；允许 3% 像素取整误差。 | 全部 | 上游（可能计费） |  |
| 仅 1:1 / 2:3 / 3:2 支持不传 width/height；当 imgRatio 为 3:4 / 4:3 / 9:16 / 16:9 / 21:9 / custom 时，必须同时提供 64 倍数的 width 与 height（例如 16:9 可用 1344×768 或 1472×832），且 width/height 必须成对提供。 | 字段 imgRatio、width、height | SDK（提交时校验） |  |
| 自定义尺寸为 64 的倍数，单边 64~2048，总像素最多 3145728。 | 全部 | 上游（可能计费） |  |
| 总像素不超过 409600 时最多 6 张，其余尺寸最多 4 张。 | 全部 | 上游（可能计费） |  |
| V4.5 最多 6 个角色，V5 最多 32 个；省略 position 时由模型选择位置。 | 全部 | 上游（可能计费） |  |
| V4.5 角色位置使用 0.1、0.3、0.5、0.7、0.9 网格坐标。 | 全部 | 上游（可能计费） |  |
| 各模型版本数量上限不同：nai-diffusion-4-5-curated 最多 6 项；nai-diffusion-4-5-full 最多 6 项；nai-diffusion-5-curated 最多 32 项；nai-diffusion-5-full 最多 32 项 | 字段 characterPrompts | 上游（可能计费） |  |

## 错误目录

错误目录只做说明，不改变错误码、状态与重试逻辑。按声明顺序匹配，第一个命中的生效。

| id | 匹配 | 范围 | 建议动作 | 说明 |
|---|---|---|---|---|
| `mivo-bad-request` | status 400 | 全部 | `fix_input` | 请求参数未通过 Mivo 服务端校验（如模型版本、比例、数量或素材约束不满足）。 |
| `mivo-unauthorized` | status 401 | 全部 | `ask_user` | Mivo API Key 无效、已过期或已撤销，请检查环境变量 MIVO_API_KEY。 |
| `mivo-forbidden` | status 403 | 全部 | `abort` | 当前 Mivo 账号无权限执行该操作或访问目标资源（消息/文件）。 |
| `mivo-rate-limited` | status 429 | 全部 | `wait` | 触发 Mivo 提交频率限制（如同一用户短时间内连续发送消息），请稍后重试。 |
| `mivo-server-error` | status 500/502/503/504 | 全部 | `ask_user` | Mivo 服务端或上游模型网关暂时异常；若提交阶段出现 5xx 请先核对 Mivo 消息记录确认是否已入队，避免重复计费。 |

## 自定义字段（`x-`）

由开发者自行定义，SDK 原样保留、不解释。

- `x-mivo`：`{"sourceId":"image.novelai","name":"NovelAI","kind":"generate","mediaType":"image","outputMediaType":"image","execution":"message.create","models":[{"modelType":"NOVELAI","enabledVersions":["nai-diffusion-4-5-curated","nai-diffusion-4-5-full","nai-diffusion-5-curated","nai-diffusion-5-full"]}]}`
