# 会话计费（Session billing）

在输入框下方的统计胶囊旁增加一个 **`≈ ¥x.xx`** 费用胶囊，显示当前会话的估算花费。点击后展开明细：主会话与小计、子代理小计、每个提供方/模型的峰谷时段 token 分项、对应单价和金额，以及未计入项说明。

> 这是按 DeepSeek 官方人民币刊例价计算的**估算值**，不是官方账单，也不是账户实际扣款。

同时在 **Windows 标题栏的“应用 / 编辑”菜单右侧**（紧挨“编辑”按钮右边）显示 **`余额 ¥xx.xx`** 和可点击的 **`总花费 ¥x.xx`**。剩余余额 = 充值余额 + 赠金余额（按币种分别合计）；总花费 = **DeepSeek 已花费 + 其他手动条目（人民币）**。

## 功能

- 入口：`对话` 页面 → 输入框下方 → `≈ ¥x.xx`（`data-composer-stat="cost"`，紧跟“会话统计”“Token 用量”之后）。
- 费用口径：**当前主会话 + 它的所有后代子代理会话**。子代理按 `parentId` / `subagentCatalog` 递归发现，并按各自会话的 `sessionBilling` 投影汇总。
- 明细：主会话/子代理小计、每个路由（`provider / model`）的 `空闲时段` 与 `高峰时段`、四类 token（未缓存输入、缓存命中输入、缓存写入、输出）的 token 数 × 单价 = 金额。
- 键盘与读屏：胶囊可聚焦，`aria-haspopup="dialog"` 与 `aria-expanded` 同步；打开后焦点进入锚定面板（`tabIndex="-1"`、箭头/翻页键可滚动明细），`Escape` 或点击/触摸面板外部关闭，`Escape` 关闭后焦点回到胶囊；面板标题与金额通过无障碍树暴露。
- 未定价提示：非官方提供方或未知模型不会套价；胶囊出现 `*`（全部未定价时显示“未计价”），合计旁显示 `*`，明细用警示文字列出未定价的 token 数。子代理摘要仍在同步时也显示 `*` 并在明细说明。
- 数字展示：胶囊显示两位小数，明细显示四位小数；各分项分别四舍五入，直接相加可能与合计相差末位，合计按未舍入的整数金额计算。
- 无数据时隐藏；不新增按钮、不占用输入框，也不改变宿主已有的统计胶囊。
- 标题栏余额：数据来自 DSH 已登录账号的 `ctx.remote.account.getBalance`（平台钱包），显示 `充值钱包 + 赠金钱包` 合计；悬停可看“充值余额 + 赠金余额 = 合计”、总花费口径和更新时间。窗口可见时每 **4 秒**轮询一次，窗口隐藏/最小化时拉长到 **60 秒**；窗口重新聚焦、从隐藏变为可见、账号状态变化时立即刷新；当前会话或子代理有新的模型调用结算（`sessionBilling` 用量变化）后，再延迟 **1.5 秒**做一次防抖跟随刷新。未登录时隐藏，读取失败且没有旧值显示“余额 暂不可用”，已有旧值则保留上次余额；连续失败时可见轮询按 8s → 16s → 32s → 60s 退避，成功后恢复 4 秒。余额是账号级数据，不归因到会话。
- DeepSeek 已花费的自动累计：每次刷新按币种比较原始钱包合计与上一次读数——**本次余额 < 上次余额**时把差值加到自动累计；**余额上升**（充值、新增赠金）时不增加累计，只把比较基线更新到新余额。首次成功读取只建立基线，自动累计从 `¥0.00` 开始，不回填安装前的消费。累加用服务端返回的原始小数字符串（`BigInt`），不用显示用的两位小数，避免逐次四舍五入误差。自动累计和上次余额保存在浏览器 `localStorage` 的 `dsh-session-billing:balance-tracker:v1` 键中，页面/插件重载后继续。
- 手动查看/编辑总花费：点击标题栏的 **总花费**（或键盘聚焦后按 Enter/空格）弹出“总花费明细”面板。面板中含：**DeepSeek 已花费**输入框（人民币）、“其他条目”列表（每条仅 **名称 + 金额**，人民币；可添加、改名、改金额、删除），以及“保存/取消”。保存时校验名称非空且最多 60 字、金额为非负数字且最多 8 位小数；`Escape`、取消或点击面板外关闭（未保存的草稿丢弃）。
- DeepSeek 官网校准：在面板里把“DeepSeek 已花费”改成官网最新的“累计消费”再保存。保存前插件先刷新一次当前余额，然后把差值记为校准偏移，使当时的 DeepSeek 项**正好等于你输入的金额**；之后余额每下降仍自动累加到 DeepSeek 项（自动累计 + 校准偏移），不会把你已填进官网累计的金额重复计算。未修改 DeepSeek 输入框时，该字段会跟随自动累计实时更新；只编辑其他条目不会重置校准。
- 总花费公式：`总花费 = DeepSeek 已花费（自动累计 + 校准偏移） + Σ 其他条目金额`，全部为人民币；标题栏始终显示两位小数，悬停可看余额构成与更新时间。其他条目与 DeepSeek 校准偏移保存在浏览器 `localStorage` 的 `dsh-session-billing:spent-ledger:v1` 键中，刷新/重载后延续；清除站点数据或换浏览器来源会清空手动条目和校准值（自动累计也会归零）。
- 准确性边界：如果余额变化只来自正常扣费，余额降多少、DeepSeek 自动累计就加多少；再叠加你手动校准的 DeepSeek 基数和手动条目，就是显示的总花费。但它**不是官方历史账单**，也有几个盲区：赠金过期、退款/冲正等让余额下降的调整会被当成花费；若一次刷新间隔内既有充值又有消费，净余额可能不降甚至上升，从而少计这一段；余额接口本身可能有延迟/取整；只统计观测窗口，不包含装插件之前的消费；其他客户端/API Key 共用同一账号时也会被计入。手动条目的金额正确性由你填写的内容决定。
- 标题栏余额/总花费借助 Windows 桌面 preload 自己绘制的标题栏宿主（open shadow root 的 `[data-windows-menu]`）渲染：因为该区域不是 React Slot，所以用 React portal 在 `[role="menubar"]` 之后追加一个同级视觉项（视觉上仍紧挨“编辑”按钮右侧、与菜单按钮同高 28px），其中“总花费”是真正可聚焦、可点击的按钮（`aria-haspopup="dialog"`、`aria-expanded`、悬浮高亮）；余额是普通文本。页面 light DOM 还保留视觉隐藏的 `role="status" aria-live="polite"` 区域播报完整余额与总花费文字。插件卸载或热重载时移除插入项并解绑定时器。非 Windows 桌面环境（普通浏览器、macOS）没有这个标题栏宿主，不显示。
- 关闭插件（Plugins → 停用 “会话计费”）后，胶囊、投影和明细一起消失，不影响已有会话日志。

## 估算规则

### 1. 模型 Token 价格

官方人民币价，按每百万 token；**空闲时段 = 高峰价的一半**。

| 模型（API 模型名） | 输入：缓存命中 高峰 / 空闲 | 输入：缓存未命中 高峰 / 空闲 | 输出 高峰 / 空闲 |
|---|---:|---:|---:|
| DeepSeek-V4.1-Flash（`deepseek-flash`，当前版本 V4.1-Flash-1214） | ¥0.04 / ¥0.02 | ¥2 / ¥1 | ¥8 / ¥4 |
| DeepSeek-V4-Pro（`deepseek-v4-pro`） | ¥0.30 / ¥0.15 | ¥9 / ¥4.5 | ¥27 / ¥13.5 |

- 只对 `deepseek-account` 与 `deepseek-official` 两条官方提供方路由采用此价目表；旧模型名 `deepseek-v4-flash`、`deepseek-v4-flash-vision-exp` 仍按 Flash 计费。
- 其他提供方或未收录模型会显示为“未定价”，**不会**静默套用官方价格。
- `cacheWriteTokens` 对当前 DeepSeek 路由恒为 0，价目表没有单独的缓存写入收费。
- 输出 token 已包含思考/推理 token，不再另算。

### 2. 时段

按 **北京时间（UTC+8）**：

- **高峰**：周一至周五（中国法定节假日除外）的 **09:00–12:00、14:00–18:00**。
- **空闲**：其余全部时间，包括夜间、12:00–14:00、**周六周日全天**、**中国法定节假日全天**。
- 调休补班的周六/周日仍按周末，全天空闲。
- 节假日表内置 **2026、2027 年**国务院办公厅放假安排；覆盖范围写进投影视图（`holidayCalendarThrough: 2027`）并显示在明细底部。超出范围后会按普通周一至周五判断，需要更新插件后才能识别新的法定节假日。
- **归段时间**：每次尝试按开始时间判定（第一步用 `step/start`，重试尝试用 `llm/retry-started`），与结算/完成时间无关。因此跨多个时段的会话会逐次尝试分别落在高峰/空闲。官方价格页没有写跨时段请求按服务端接收还是完成时间判定；本插件采用请求发起时刻，仅在正好跨越 09:00、12:00、14:00、18:00 的请求上可能与官方扣费相差一个时段。

### 3. 聚合与重试

`sessionBilling` 投影是 Session 日志上的纯折叠：

- 只读取 `assistant/message` 与 `assistant/attempt` 携带的服务商 `usage`。
- 与内置 `tokenUsage` 一致：同一 `turn + step` 的后续 usage 样本会替换先前样本；`llm/retry-started` 结束替换范围，下一次尝试重新累加，因此有消耗的重试不会漏算。同一 turn+step 的用量会在原路由、原时段上被替换。
- 路由来自 `request/context`，`assistant/message.message.source.provider/model` 优先。切换模型后费用分别按对应价目表计算。
- 只把 token 桶存进投影状态（纯 JSON，可随投影缓存持久化）；金额由 `wire.view` 根据当前价目表计算，整数单位为 `1e-8` 元，客户端不做浮点金额运算。
- 峰谷归属按每次尝试固定存储，即使后续补写的 usage 样本到达时已经越过时段边界，也不会改变该尝试的时段。

## 完整计费目录（截至 2026-12-23 的官方价目表）

### 模型 Token（两类模型，每类 3 种输入/输出项 × 高峰/空闲 = 6 个价点）

见上表。Flash 与 Pro 均有 6 个价点；当前会话用的是 Flash。官方另有美元价目表（高峰 / 空闲）：Flash 缓存命中 $0.006 / $0.003、缓存未命中 $0.3 / $0.15、输出 $1.2 / $0.6；Pro 缓存命中 $0.044 / $0.022、缓存未命中 $1.32 / $0.66、输出 $3.96 / $1.98。本插件目前只按人民币表估算。

### 图片 Token（不是独立收费项）

`deepseek-flash` 支持图片输入。图片会按尺寸换算成 **输入 Token**，与文本 Token 一起按上表的输入单价计费（当前版本单张图片上限 1024 Token，由服务商 `usage` 统计，不单独列出价格）。本插件直接从服务商返回的 `inputTokens` / `cacheReadTokens` 汇总，**图片 Token 已包含在内**，不会再额外加价。

### Search 与 Fetch API（2 项，按成功次数）

| 项目 | 计费单位 | 价格 |
|---|---|---:|
| Search API（文字） | 每 1,000 次成功请求 | ¥5 |
| Fetch API | 每 1,000 次成功请求 | ¥5 |

- 只在 HTTP 200 且确实返回结果（Search `results` 非空、Fetch 有网页正文）时计费；失败、无结果、超时不计费；`count` 不影响单次价格。按次计费，没有峰谷折扣。
- 自北京时间 2026-11-18 12:00 起，**模型通过服务端工具触发的搜索/网页抓取不按次收费，只按模型 Token 计费**。DSH 的网页搜索提供方为“DeepSeek 服务端搜索”或“自动（默认）”时属于这一类。
- 只有直接调用 Search API / Fetch API（例如把 DSH 的搜索/抓取提供方选为 DeepSeek Search API / Fetch API）才按上表计费。

### 文件解析与 OCR（1 项）

| 项目 | 计费单位 | 价格 |
|---|---|---:|
| 文件解析、OCR API | 每 1,000 页 | ¥1.5 |

### 语音（2 项，官方页面当前同时列有刊例价与限时 5 折价）

| API | 计费单位 | 刊例价 | 限时折扣价 |
|---|---|---:|---:|
| 语音合成 TTS | 每 10,000 字符 | ¥3 | ¥1.5 |
| 语音识别 ASR | 每小时音频 | ¥0.78 | ¥0.39 |

### 没有其他独立收费项（官方当前价格页）

- 联网工具中的服务端搜索、图片搜索、网页抓取：**不单独收费**，只有模型 Token 用量。
- 思考/推理 Token：已包含在输出 Token 中，不另立价格。
- JSON Output、Tool Calls、Responses API、Anthropic API、对话前缀续写、FIM、图片理解：支持这些功能，但官方没有为它们列出独立价格，按模型 Token 价目计费。
- 官方价格页当前**没有列出** Embeddings、微调训练、Batch、Files 存储、上下文缓存存储等独立收费项，本插件也不为它们估算。
- 官方说明：扣费先从充值余额或赠送余额扣减，两者同时存在时优先赠送余额；这属于余额扣减顺序，不是新的计费项。

来源：
- [模型 & 价格（官方中文页）](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)
- [网页搜索与抓取（含计费）](https://api-docs.deepseek.com/zh-cn/guides/search.md)
- [联网工具（含用量与计费）](https://api-docs.deepseek.com/zh-cn/guides/web_tools.md)
- [图像理解（图片 Token）](https://api-docs.deepseek.com/zh-cn/guides/vision.md)
- [2026 年部分节假日安排](https://www.gov.cn/zhengce/content/202511/content_7047090.htm)
- [2027 年部分节假日安排](https://www.gov.cn/gongbao/2026/issue_13106/202611/content_7086651.html)

## 本插件当前不包含的费用

以下项目**不会**出现在 `≈ ¥x.xx` 中：

1. **自动标题生成**的辅助模型调用；2. **DeepSeek 服务端联网搜索**的辅助模型调用（每次都是一整次模型 turn，按 Flash 计 Token）；3. 直接调用 Search / Fetch API 的按次费用；4. 文件解析 / OCR；5. TTS / ASR；6. 图片生成等未列在官方 API 价目表中的其他服务。

其中 1 和 2 是因为 DSH 的会话日志只记录了它们的请求（`session/title-llm-request`、`web/deepseek-search-llm-request`），没有把响应里的 `usage` 写回日志或 `tokenUsage`，所以事后无法从现有日志恢复它们的准确 Token。明细面板里对此有明确说明。

其他限制：

- 实际扣费可能受官方价格调整、限时优惠、舍入、赠送余额等影响；本插件不读取账户钱包，也不对账。
- 非官方提供方或未识别模型显示为“未定价”，其 Token 计入总量但不计价。
- 子代理费用从客户端可见的 `sessionBilling` 摘要汇总；摘要尚未同步到客户端的子代理会在明细中提示“仍在同步”，同步完成后自动计入。
- 带继承历史的 seeded fork 会话：当前实现会把复制来的继承前缀 usage 也计入该会话的 `sessionBilling`，因此其费用（以及把它作为子代理汇总时）会被**高估**。请暂时不要把这类 fork 子会话纳入统计；当前主会话及其子代理均为 `isSeeded: false`，不受影响。

## 实现

- Host：`src/index.js` 与 `src/host/plugin.js` —— 导出 `billingProjection` 并注册到 `ctx.sessionProjections`，键为 `sessionBilling`，`stateVersion: 1`，并带客户端可见 `wire.view`。价目、节假日、状态折叠、视图与 schema 分别位于 `src/host/pricing.js`、`src/host/calendar.js`、`src/host/projection/`。
- Client：`src/client/plugin.js` —— 在 `conversation.composer.dock` 注册 `id: "cost", order: 2` 的条目；通过 `useProjection("sessionBilling")` 读取主会话，通过 `useProjection("subagentCatalog")` + `useSessions` 汇总后代子代理。费用胶囊、明细对话框、标题栏余额和总花费编辑器位于 `src/client/ui/`。
- 标题栏余额：在同一客户端的 `shell.overlay` 注册一个只负责 portal 的根级条目；使用 `ctx.remote.account.getBalance(ctx.accountUi.clientMetadata(locale))` 读取钱包，`BigInt` 按币种累加充值/赠金余额并沿用平台两位小数（不足 ¥0.01 / $0.01 显示 `<¥0.01`）格式，避免浮点误差。精确小数运算在 `src/client/money/`，本地累计与账本存储在 `src/client/storage/`，余额快照与轮询在 `src/client/state/balance-runtime.js`。
- 历史会话补偿：插件安装前就打开过的会话，客户端投影仓里可能只有旧缓存摘要（没有 `sessionBilling` 键），直接切换过去会暂时没有数据。组件发现当前会话或某个子代理缺少 `sessionBilling` 时，会调用 `ctx.sessions.refreshProjections(sessionId)` 请求 `session.projections`，让 Host 从完整会话日志现算精确基线（含峰谷分桶）；子代理的缺失摘要也用同一方式补齐。无需重启 DSH，也不需要重新生成统计缓存。

### 源码结构

根目录只保留插件清单、加载声明、说明和第三方/公共资源；自研代码全部位于 `src/`，图标位于 `assets/`。

```text
session-billing/
├─ package.json                 # 清单：exports 指向 src/index.js、lib/client.js、assets/icon.svg
├─ cordis.patch.yml             # DSH 加载声明
├─ README.md
├─ assets/icon.svg              # 插件图标
├─ locale/                      # 插件列表/详情页的中英文元数据
├─ scripts/build-client.mjs     # 用 esbuild 把 src/client 打成单文件浏览器产物
├─ lib/client.js                # 构建产物；由 npm run build 生成，不要手改
├─ src/
│  ├─ index.js                  # Host 入口：导出 inject、apply、价目/日历/投影及旧版公开常量
│  ├─ shared/billing.js         # Host 与 Client 共享的投影键、精度常量、四个 token 桶
│  ├─ host/
│  │  ├─ plugin.js              # inject = ['sessionProjections']；apply 注册投影
│  │  ├─ projection.js          # billingProjection 定义（key、stateVersion、schema、init/apply/view）
│  │  ├─ pricing.js             # 官方人民币价目表、路由拆分、模型别名、价目查询
│  │  ├─ calendar.js            # 2026/2027 法定节假日、北京时间峰谷时段判定
│  │  └─ projection/
│  │     ├─ state.js            # 初始状态、token 桶校验、相等/相加/求和、routes 调整
│  │     ├─ usage.js            # assistant usage 提取、路由 key 与消息来源解析
│  │     ├─ fold.js             # foldEvent：request/context、step/start、重试与用量替换的纯折叠
│  │     ├─ view.js             # viewState：按整数 cost unit 定价并按 routes 引用缓存
│  │     └─ schemas.js          # stateSchema / viewSchema 最小运行时校验
│  └─ client/
│     ├─ index.js               # 唯一调用 __ModuleLoader__.load 的加载器适配层
│     ├─ plugin.js              # 浏览器端 apply：文案、样式、余额运行时、account-ui 刷新、两个槽位
│     ├─ constants.js           # 插件 id、命名空间、客户端金额换算、轮询/防抖时间
│     ├─ runtime.js             # DSH 注入的 React/ReactDOM 与 hooks、createElement、createPortal
│     ├─ i18n/
│     │  ├─ zh.js / en.js       # 全部费用、余额、总花费明细文案
│     │  └─ index.js
│     ├─ model/billing.js       # 显示价率、token/period 顺序、金额格式化、子代理发现、路由合并
│     ├─ money/
│     │  ├─ decimal.js          # BigInt 十进制：解析/求和/比较/加减/截断格式化/用户金额校验
│     │  └─ wallets.js          # 按币种合并充值钱包与赠金钱包并生成展示文案
│     ├─ storage/
│     │  ├─ decimal-json.js     # decimal 的 {units:string,scale} JSON 序列化/恢复
│     │  ├─ balance-tracker.js  # dsh-session-billing:balance-tracker:v1 自动累计读写
│     │  └─ spent-ledger.js     # dsh-session-billing:spent-ledger:v1 手动条目/校准偏移读写
│     ├─ state/balance-runtime.js # 单一余额快照：并发刷新合并、自动累计、校准、防抖、退避
│     ├─ styles/
│     │  ├─ cost.js             # 费用胶囊、明细面板与总花费编辑器样式
│     │  ├─ titlebar.js         # 标题栏余额内联样式与总花费按钮 CSS
│     │  └─ install-styles.js   # 挂载/移除插件样式表
│     └─ ui/
│        ├─ CoinIcon.js         # 费用/总花费共用的硬币图标
│        ├─ cost/
│        │  ├─ use-bill-dialog.js # 费用明细面板开关、外部点击/Escape、焦点管理
│        │  ├─ BucketRow.js     # 单个 token 桶的 tok × 单价 = 金额行
│        │  ├─ RouteBlock.js    # 单路由的峰谷分项、未定价提示
│        │  ├─ CostDialog.js    # 费用明细 portal 对话框
│        │  └─ SessionCostPill.js # 输入框下方 ≈ ¥ 费用胶囊，读取主/子代理投影并汇总
│        ├─ ledger/LedgerDialog.js # 总花费明细编辑对话框（DeepSeek 校准 + 其他条目）
│        └─ titlebar/
│           ├─ titlebar-slot.js # 在 Windows 标题栏 shadow root 的 menubar 后取得挂载点
│           └─ TitlebarBalance.js # 标题栏余额/总花费文本、按钮、portal、轮询与无障碍状态
└─ test/                        # node:test：原 10 组计费测试 + 客户端模型/金额/产物/清单/宿主注册测试
```

### 开发与验证

需要 Node.js 与 npm。`esbuild` 只是开发依赖；安装到 DSH 的 `tgz` 已包含构建好的 `lib/client.js`，运行时不需要安装依赖或再构建。

```powershell
npm install
npm run build   # 修改 src/client 后重建 lib/client.js
npm test        # 先构建，再运行纯折叠/价目/时段测试、客户端模型与金额测试、bundle 冒烟和清单测试
npm pack        # prepack 会自动构建；files 只打包运行所需文件
```

Host 端（`src/index.js`、`src/host/`、`src/shared/`）由 Node 直接加载 ESM。浏览器端 `src/client/` 必须经构建合并为唯一的 `lib/client.js`，其中只有 `src/client/index.js` 调用 `window.__ModuleLoader__.load` 并从 DSH 模块表注入 `react` / `react-dom`。`package.json` 的 `exports["./client"]` 必须指向构建产物，不能改成未打包的源文件。测试和构建脚本不会进入安装包。
