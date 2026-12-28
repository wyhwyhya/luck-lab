# 回测分片入仓

日期：2026-12-28

逐期回测原始结果已入仓，不再只依赖本地文件：

- `data/backtest/{ssq,dlt}-{0..3}.json`：M0–M7 分片聚合，含逐期 `periodAvgMainHits`。
- `data/backtest/m01-top/{ssq,dlt}-{1..4}.json`：M01-TOP 紧凑逐期 Top-50 记录，格式 `[idx, issue, date, actualMain, actualSpecial, [[main, special, score], ...]]`，双色球 3046 期、大乐透 2466 期。
- `data/backtest/manifest.json`：16 个分片的字节数与 SHA-256。
- `scripts/verify-backtest-shards.ts`：校验哈希，并从分片复算 M0–M7 窗口成绩与 M01-TOP 锁定集 Top-1/5/10/50 平均主区命中，与已发布汇总逐项一致。

运行：`node scripts/verify-backtest-shards.ts`
