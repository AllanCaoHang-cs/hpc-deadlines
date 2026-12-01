# HPC Deadlines

浙江科技大学 HPC 小组的投稿日历：跟踪组内倾向投稿的 **11 个会议 + 5 个期刊**，类似 [ccfddl.com](https://ccfddl.com/)，但只收录我们自己的清单。

**线上地址**：<https://allancaohang-cs.github.io/hpc-deadlines/>

## 功能

- 会议卡片：CCF 等级徽章、★ 组内重点关注、实时倒计时、摘要/全文/Rebuttal 截稿日、**AoE + 北京时间双显示**、会议日期地点、官网链接、历届展开。
- 筛选：CCF 等级、★ 重点、只看未截稿、关键词搜索；按最近截稿日排序。
- 期刊页签：CCF 等级 + **中科院 2025 年 3 月升级版大类分区**（含 Top 标记）+ 最新 IF + 出版商 + 官网；滚动投稿无固定截稿日。
- 一键导出 iCal（.ics），订阅全部未来截稿日。
- 数据每周一 08:00（北京）自动同步自 [ccf-deadlines](https://github.com/ccfddl/ccf-deadlines)（MIT）。

## 收录清单

来源：钉钉文档《HPC小组新人landing》。★ = 组内重点关注。

- 会议：SC★、PPoPP★（A）；SPAA、PACT、ICPP★、ICS★、IPDPS★、Euro-Par（B）；HPCC★、ISPA、ICA3PP★（C）
- 期刊：TPDS★（A，中科院 2 区 Top）、TACO（A，3 区）、JPDC★（B，3 区）、Parallel Computing（B，3 区）、THPC★（C，4 区）

## 维护

### 数据流

```
ccf-deadlines 上游 YAML ──sync.py──▶ data/upstream/ ──build.py──▶ site/data.json ──▶ 前端
                                        ▲
                          data/overrides/（本地修正，按届次 id 深合并）
```

- `data/venues.yml`：名单、★ 标记、期刊元数据（含中科院分区）。加/减刊物改这里（会议需上游有对应 YAML）。
- `data/overrides/<id>.yml`：本地修正，与上游同 schema。按届次 `id` 合并，`timeline` 整段替换；可新增上游还没收录的届次。上游数据有误或滞后时用它覆盖。
- `data/upstream/`：sync 拉取的上游快照，提交进仓库，部署不依赖外网。

### 常用命令

```bash
pip install pyyaml
python3 scripts/sync.py     # 拉上游最新数据
python3 scripts/build.py    # 合并 + 校验 → site/data.json
python3 -m unittest discover -s tests -v   # 后端测试
node tests/test_logic.mjs   # 前端逻辑测试（时区/筛选/iCal）
python3 -m http.server 8765 --directory site   # 本地预览 http://localhost:8765
```

### 更新机制

- `.github/workflows/sync.yml`：每周一 cron + 手动触发，拉上游 → 构建 → 测试 → 有变化才 commit+push。
- `.github/workflows/deploy.yml`：push main 触发，构建 → 测试 → 部署 GitHub Pages。
- 手动立即同步：Actions 页跑 "Sync upstream deadlines"，或本地 sync+build 后提交。

## 时区口径

截稿时间按上游时区（多为 AoE = UTC-12）换算：`YYYY-MM-DD 23:59:59 AoE` = 次日 11:59:59 UTC = **次日 19:59:59 北京时间**。前端同时显示 AoE 原始值与北京时间。

## 致谢与许可

- 会议数据：[ccfddl/ccf-deadlines](https://github.com/ccfddl/ccf-deadlines)，MIT License。
- 期刊分区：中科院期刊分区表 2025 年 3 月升级版（大类），逐刊联网核实。
- 前端设计系统：design-taste-frontend（graphite-safety-orange 配色 / Geist 字体）。
- 本项目：MIT License。