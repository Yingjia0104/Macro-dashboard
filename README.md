# 宏观市场每日观察

一个面向个人投研的宏观与跨资产看板，包含核心行情、市场交易主线、宏观数据和经济日历，并提供黄金定价与进阶研究页面。

在线地址：[宏观市场每日观察](https://macro-dashboard-yurichen.vercel.app/)。[原地址](https://macro-liquidity-dashboard.vercel.app/)继续可用。

## 运行与测试

项目使用 Node.js 22、静态前端和 Vercel Serverless Functions。

```bash
npm ci
vercel dev
```

运行测试：

```bash
node --test tests/*.test.js
```

## 数据与现状

- 首页黄金、白银、美元指数和 Nasdaq 100 使用 TradingView 组件展示；相关研究计算使用独立行情数据。
- 2、5、10 年期美债使用美国财政部每日平价收益率曲线，优先财政部 XML，直连失败时使用 YieldWatch 财政部数据镜像；日期为美国交易日，缺失时显示 N/A。实际利率和通胀补偿使用日频数据。
- 下一次 FOMC 加息概率来自 Polymarket，属于预测市场价格，并非美联储官方概率。
- 每日美债变化和 2s10s 利差由日频数据自动计算；美联储理事会讲话及证词的标题、时间和原文由官方 RSS 自动更新，并随每日快照保存。每日归因由单独的 Codex 定时任务研究并发布；任务同时关注特朗普 Truth Social 公开档案、X 和美联储官员讲话，来源的可用性及事件相关性以每次核验为准。每日数据快照在 00:00 UTC（北京时间 08:00）调度；运行时间可能受平台计划限制。
- 每篇归因的新闻来源中，按需展示已核实的当日政策人物发言；发言按美国东部交易日归类，发言时间和来源发布时间在页面上换算为北京时间。历史记录没有保存发言详情时不显示该项。
- 下一步重点是寻找稳定、合适的 2 年期美债盘中行情接口，并核对数据使用权限。

## 实际收益率与 Breakeven

5 年和 10 年实际收益率优先读取美国财政部每日 TIPS 平价收益率曲线；同期限 Breakeven 使用同一交易日的财政部名义收益率减实际收益率。财政部数据不可用时保留 FRED 备用数据。2 年实际收益率及 Breakeven 使用美联储工作人员拟合的零息曲线，是通常每周更新的研究产品，与财政部平价曲线口径不同。

## TradingView 官方组件

首页核心行情区的黄金、白银、DXY 和纳指图表、黄金页的交互图表，以及首页美国经济日历和市场新闻均使用 TradingView 官方嵌入组件。进阶研究页展示 BTC 和 WTI。组件由浏览器向 TradingView 加载，独立于 FRED 和其他数据接口，不参与本项目的收益率、相关性或回归计算。

黄金和白银为 OANDA 报价，DXY 与 Nasdaq 100 为 CFD 参考报价，BTC 为 Bitstamp 报价，WTI 为 TradingView 报价；具体实时或延迟状态以组件及交易所权限为准。免费组件的权限独立于用户的 TradingView 账户。测试时 TVC:US02Y、TVC:US05Y、TVC:US10Y、CBOT:ZQ1! 和 TVC:VIX 在组件中受限，页面保留既有独立数据或标记 N/A。

经济日历部分事件提供一致预期，空缺以组件为准；新闻组件内容及提供商可能变化，Reuters 覆盖未获确认。测试中新闻组件的部分标题链接指向错误页面，页面提供 TradingView 新闻入口。组件使用 TradingView 自身的涨跌配色；看板原有行情保持红涨绿跌。浏览环境限制第三方脚本、iframe 或网络连接时，可通过组件旁的 TradingView 链接打开官网。

## 项目结构

- `index.html`、`app.js`：看板首页。
- `gold.html`、`gold.js`：黄金定价研究。
- `advanced.html`、`advanced.js`：进阶研究。
- `api/`、`lib/`：数据接口与计算逻辑。
- `tests/`：计算与数据处理测试。

## 部署配置

项目部署在 Vercel，配置见 `vercel.json`。日报发布使用 `NARRATIVE_SECRET`，每日采集使用 `CRON_SECRET`。

### Cloudflare R2 私有存储

在 Cloudflare 创建默认地区、Standard 存储类型的私有桶，建议命名为 `macro-dashboard`。创建权限仅覆盖该桶的 Object Read & Write 凭据。在 Vercel 的 Production 环境保存以下四项，密钥仅供服务端使用。

| 变量 | 值 |
| --- | --- |
| `R2_ACCOUNT_ID` | Cloudflare 账户的 32 位 ID |
| `R2_BUCKET` | 存储桶名称 |
| `R2_ACCESS_KEY_ID` | R2 的 Access Key ID |
| `R2_SECRET_ACCESS_KEY` | R2 的 Secret Access Key |

四项均未配置时沿用 Vercel Blob。配置不完整时接口返回 503，避免数据分散写入两个存储。四项齐全并重新部署后，日报与快照均使用 R2。日报按交易日保存，同日发布会更新记录。快照按采集时间保存，已有文件受到写入保护。上线前在目标桶验证读写和列举权限，上线后检查 `/api/archive` 的存储名称和 `/api/narrative` 的日报日期。

### 迁移历史文件

旧存储恢复读取后，在本地受信任的终端环境里同时提供以上四项及旧存储的 `BLOB_READ_WRITE_TOKEN`。先运行 `node scripts/migrate-r2.mjs`：报告逐项列出文件名、日期、字节数、相同或冲突状态，以及不符合命名规则、需要另行检查的文件。确认预检结果后，再运行 `node scripts/migrate-r2.mjs --apply`。脚本在写入前检查所有可迁移文件的 JSON 和内部日期，并对新复制的文件逐字节回读核对。旧文件保留；同名但内容不同的 R2 文件不会被覆盖，需逐项复核。迁移后重新预检，确认无缺失、已解释每项冲突和排除项，并检查每日快照连续性。

`api/collect.js`、`api/narrative.js` 和 `scripts/publish-narrative.mjs` 中引用了当前生产域名；部署到其他地址时需要一并调整。`api/fred-snapshot.json` 是数据源不可用时的历史备用快照，并非实时行情。
