# M01-TOP 阶段 C 产品接入报告

日期：2026-12-28。负责人批准：M01-TOP 以研究身份接入产品。

## 接入内容
- 注册中心：M01-TOP v1.0.0 注册为 ensemble / research，适配器委托
  packages/core/src/m01-top.ts 精确 Top-K；生成页经 generateWithModel 统一入口，
  组数 1/5/10 对应 Top-1/5/10，评分分项随候选展示，动画仅点击生成时播放。
- 模型档案：data/model-profiles.json 新增 M01-TOP 完整档案，研究依据含阶段 B
  锁定集结论；选择器自动出现（集成分类），状态标记「研究模型 · 未证明优势」。
- 详情页 HISTORICAL PERFORMANCE：展示阶段 B Top-5 全程/锁定集平均命中与
  Holm 结论，明示未证明具有预测优势。
- 竞技场：新增 M01-TOP 行（Top-5 口径全程平均与 2014 年前后分段），
  Challenger 分级更新，Champion 仍为无。
- 数据导出：scripts/export-web-data.ts 导出 m01TopSummary 进站点数据。

## 纪律
- M11 仍为唯一正式引擎，默认模型不变；登记簿不变。
- 评分明示为内部排序量，不是概率；不宣传预测优势。
- 未改算法逻辑与参数。

## 验证
- 全量测试 28/28 PASS（新增 M01-TOP 注册生成确定性测试）。
- 本地 export + Next build 通过。
- 真机验收 NOT RUN。
