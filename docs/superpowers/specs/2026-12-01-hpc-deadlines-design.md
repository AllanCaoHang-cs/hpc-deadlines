# HPC Deadlines 站点设计规格

日期：2026-12-01
状态：已与用户确认（含两轮调整）

## 1. 目标

为浙江科技大学 HPC 小组建一个类似 ccfddl.com 的会议截稿跟踪网站，只收录组内倾向投稿的
16 个刊物（11 会议 + 5 期刊），部署到 GitHub Pages：
`https://allancaohang-cs.github.io/hpc-deadlines/`。

用户已确认的决策：

- 收录范围：严格按钉钉文档《HPC小组新人landing》的 16 个刊物，★ 标记组内重点关注，不加戏。
- 数据维护：GitHub Action 每周自动从 ccf-deadlines 上游（MIT）同步会议数据，本地 YAML 可覆盖。
- 仓库名：`AllanCaoHang-cs/hpc-deadlines`（gh 已切换到该账号）。
- 期刊：独立页签，无倒计时，展示 CCF 等级 + 中科院 2025 分区（升级版，不用新锐版）。
- 审美：使用 design-taste-frontend 技能的设计系统（palette deal、字体、动效、卡片、按钮），
  页面类型 software（学术工具站）。

## 2. 收录清单（来源：钉钉文档）

会议（11，★=重点关注）：

| 简称 | CCF | ★ | 上游文件（conference/DS/） |
|---|---|---|---|
| SC | A | ★ | sc.yml |
| PPoPP | A | ★ | ppopp.yml |
| SPAA | B | | spaa.yml |
| PACT | B | | pact.yml |
| ICPP | B | ★ | icpp.yml |
| ICS | B | ★ | ics.yml |
| IPDPS | B | ★ | ipdps.yml |
| Euro-Par | B | | europar.yml |
| HPCC | C | ★ | hpcc.yml |
| ISPA | C | | ispa.yml |
| ICA3PP | C | ★ | ica3pp.yml |

期刊（5，中科院分区为 2025 年 3 月升级版大类，已逐刊联网核实）：

| 简称 | 全称 | CCF | ★ | 中科院2025 | Top | 最新IF | 出版商 |
|---|---|---|---|---|---|---|---|
| TPDS | IEEE Transactions on Parallel and Distributed Systems | A | ★ | 计算机科学2区 | 是 | 5.9 | IEEE |
| TACO | ACM Transactions on Architecture and Code Optimization | A | | 计算机科学3区 | 否 | 2.9 | ACM |
| JPDC | Journal of Parallel and Distributed Computing | B | ★ | 计算机科学3区 | 否 | 3.4 | Elsevier |
| Parallel Computing | Parallel Computing | B | | 计算机科学3区 | 否 | 1.1 | Elsevier |
| THPC | CCF Transactions on High Performance Computing | C | ★ | 计算机科学4区 | 否 | 1.4 | Springer |

分区核实来源：iikx.com 期刊页（TPDS 13044、TACO 9689、JPDC 14609、Parallel Computing 16093，
均明确标注"2025年3月升级版"表格）；THPC 来自 fabiao.com.cn/sci/25244922（同版本表格）。
期刊官网链接以钉钉文档为准。

## 3. 架构

轻量静态站：Python 数据管线 + 原生 HTML/CSS/JS 前端 + GitHub Actions。
不 fork ccf-deadlines（Rust/WASM 构建过重），不用前端框架。

```
hpc-deadlines/
├── .github/workflows/
│   ├── sync.yml          # 每周一 08:00 北京时间 + 手动：拉上游 → 构建 → 提交数据
│   └── deploy.yml        # push main + 手动：构建 → 测试 → 部署 Pages
├── data/
│   ├── venues.yml        # 名单：会议→上游映射+★；期刊→全部元数据（含中科院分区）
│   ├── upstream/         # sync 拉取的 11 个上游 YAML（提交进仓库，部署不依赖外网）
│   └── overrides/        # 本地修正，与上游同 schema，按届次 id 深合并
├── scripts/
│   ├── sync.py           # 从 raw.githubusercontent.com 拉上游 YAML + 记录上游 commit
│   └── build.py          # venues + upstream + overrides → site/data.json，带校验
├── site/                 # Pages 发布目录
│   ├── index.html        # 单页：会议/期刊双页签
│   ├── app.js            # 渲染、倒计时、筛选、时区换算、iCal 导出
│   ├── style.css         # taste 设计系统 tokens + 页面样式
│   ├── assets/           # design-taste kit（system.css/js、motion、icons 等）
│   └── data.json         # 构建产物
├── tests/test_build.py   # 合并逻辑、校验、时区换算、名单完整性
├── docs/superpowers/specs/…（本文档）
├── README.md             # 维护说明：如何加刊物、如何覆盖、如何手动同步
└── LICENSE               # MIT（上游数据 attribution 见页脚）
```

### 数据流

1. `sync.py`：按 venues.yml 的会议清单拉 `ccfddl/ccf-deadlines@main/conference/DS/<id>.yml`，
   写入 `data/upstream/`，记录上游 commit sha 与同步时间。网络失败保留旧文件并非零退出，
   站点继续用上一份好数据。
2. `build.py`：读 venues.yml → 载入上游 YAML → 按届次 `id` 深合并 overrides（字段级覆盖，
   timeline 整段替换；可新增上游还没有的届次）→ 校验（11 会议齐全、日期可解析、时区已知、
   必填字段）→ 输出 `site/data.json`。构建不做时间相关计算，倒计时全在客户端。
3. 前端 fetch `data.json` 渲染。

### data.json 结构

```json
{
  "generated_at": "ISO8601",
  "upstream": {"repo": "ccfddl/ccf-deadlines", "commit": "sha", "synced_at": "ISO8601"},
  "conferences": [{
    "id": "sc", "title": "SC", "description": "全称", "ccf": "A", "star": true,
    "editions": [{
      "year": 2027, "id": "sc27", "link": "官网", "timezone": "AoE",
      "date": "November …, 2027", "place": "城市, 国家",
      "timeline": [{"deadline": "2027-04-… 23:59:59",
                     "abstract_deadline": "…", "comment": "Cycle 1",
                     "rebuttal_deadline": "…", "decision_deadline": "…"}]
    }]
  }],
  "journals": [{
    "id": "tpds", "title": "TPDS", "description": "全称", "ccf": "A", "star": true,
    "cas2025": {"category": "计算机科学", "zone": 2, "top": true},
    "if": 5.9, "publisher": "IEEE", "link": "官网"
  }]
}
```

## 4. 前端功能

单页双页签（会议 / 期刊），中文界面，会议名保留英文。

会议页签：
- 每个会议一张卡片，默认展示最近一个未来截稿日（摘要或全文，取最近者）；
  本届全部已截稿则显示"本届已截稿"及下一届（若数据中有）。
- 卡片字段：简称+年份、CCF 等级徽章（A/B/C 分色）、★ 重点标记、全称、
  实时倒计时（天/时/分/秒）、截稿日列表（摘要/全文，多轮次带 comment 如 ICS Cycle 1/2）、
  **AoE 原始时间 + 北京时间（UTC+8）双行显示**、会议日期与地点、官网链接。
- 展开卡片可看历届（已过期灰显）。
- 筛选：CCF 等级 chips、"只看 ★ 重点"开关、关键词搜索、"显示已截稿"开关。
- 排序：最近截稿日升序，已截稿沉底（按最近一届截稿日降序）。
- 默认展示全部 11 个会议（上游数据中多数会议下届 CFP 尚未发布，隐藏会显得空）；
  已截稿卡片灰显"本届已截稿"。筛选开关为"只看未截稿"。
- "导出日历"按钮：客户端生成 .ics，包含所有未来截稿日（摘要/全文各一条事件，
  事件时间为换算后的 UTC 瞬时，标题含会议名+届次+截稿类型）。

期刊页签：
- 5 张卡片：简称、全称、CCF 徽章、★、**中科院 2025 分区徽章（大类+区数，Top 标记）**、
  最新 IF、出版商、官网链接、"滚动投稿，无固定截稿日"说明。
- 页脚注明分区版本口径："中科院期刊分区表 2025 年 3 月升级版（大类）"。

通用：
- 页头：站点名 + 一句话说明 + 最近同步时间 + GitHub 仓库链接。
- 页脚：数据来源 ccf-deadlines（MIT）attribution、分区数据来源、钉钉文档出处。
- 倒计时每秒刷新；reduced-motion 下静态显示剩余天数。
- 时区换算：AoE = UTC-12；'YYYY-MM-DD 23:59:59' AoE = 次日 11:59:59 UTC = 次日 19:59:59 北京。
  支持上游可能出现的 UTC±N 显式时区。

## 5. 审美（design-taste-frontend）

- 页面类型 software / site-kind software；radius sharp（工具站）。
- 按技能流程 deal：hero、palette（start.mjs deal/css）、moments；kit 复制到 site/assets。
- 用 kit 的 tokens、字体、按钮、卡片、hover 微动效、hero 入场；
  数据密集的跟踪器主体作为 live UI（app-frame）呈现。
- 跑 copy-lint / consistency / check / shoot / perf / gate；
  与工具站密度冲突的检查项按技能规则在 .taste-skill/waivers.json 逐条 waive 并说明理由。
- 中文文案朴素直白，无 AI 味词。

## 6. 部署

- `gh repo create AllanCaoHang-cs/hpc-deadlines --public`，本地 git init + push。
- Pages 用 GitHub Actions workflow 方式启用（gh api 设置 build_type=workflow）。
- sync.yml：cron `0 0 * * 1`（周一 00:00 UTC = 08:00 北京）+ workflow_dispatch；
  拉上游 → build → 有 diff 才 commit+push（触发 deploy）。
- deploy.yml：push main + workflow_dispatch；build（用已提交的 upstream 数据，无外网依赖）
  → 跑 tests → upload site/ → deploy Pages。
- 无 commit 回环：deploy 不写仓库。

## 7. 验收

1. 本地 `python -m http.server` 预览，浏览器验证：
   - 11 会议 + 5 期刊齐全，★ 与钉钉文档一致；
   - ICS'27 全文截稿 2026-12-07 23:59:59 AoE 显示为北京 2026-12-08 19:59:59，倒计时正确；
   - 筛选/搜索/展开/页签切换/iCal 导出可用；
   - 期刊分区与第 2 节表格一致。
2. taste 技能检查：gate 输出 PASS/OPEN（waiver 有理由），截图人工过目。
3. tests 全绿。
4. 线上：`https://allancaohang-cs.github.io/hpc-deadlines/` 可访问，data.json 正确，
   Actions 两个 workflow 状态正常；手动触发一次 sync 验证管线。

## 8. 不做（YAGNI）

- 不做用户系统、后端、数据库、评论。
- 不做中英双语切换（界面固定中文）。
- 不收录清单外刊物；不跟踪期刊审稿周期。
- 不 fork 上游代码，只消费其 YAML 数据。