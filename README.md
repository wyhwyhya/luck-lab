# LUCK LAB — 个人彩票数据研究实验室

双色球与大乐透历史数据、统计、候选生成与滚动回测的个人研究系统。

核心结论（滚动回测，逐期时间隔离）：七个统计模型与纯随机无显著差异；
大乐透综合模型的表面优势全部来自 2014 年前早期偏差期，2014 年后无优势。
历史统计不能转化为下一期中奖优势；评分是相对排序，不是中奖概率。

- `packages/core` 统计/模型/回测纯函数
- `collector` 双源采集与自动更新（双源一致才入库）
- `data/exports` 历史开奖 CSV（canonical），`data/state.json` 候选与回测状态
- `apps/web` Next.js 静态站点
- `docs` 各阶段报告

自动更新：GitHub Actions 每日 22:40（Asia/Shanghai）抓取双源校验、
比对候选、生成下一期候选并重新部署 GitHub Pages。
