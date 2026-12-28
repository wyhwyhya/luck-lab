# V3 Phase 5 数据中心与登记簿公开验证报告

日期：2026-12-28。负责人批准。

## 完成（研究中心页顶部新增两卡）
- DATA CENTER：双彩种覆盖期数与日期范围、VERIFIED 状态徽标、
  双源核验说明、官方 WAF 限制如实说明、最近更新时间、
  统一状态定义（VERIFIED/PENDING/SOURCE_MISMATCH/SOURCE_UNAVAILABLE/
  RULE_INVALID/STALE/UNKNOWN）。
- PREDICTION REGISTRY 公开验证：M11 正式登记与 M01-TOP 研究登记
  分开切换、永不混排；每条展示彩种期号、模型版本、数据截止期、
  登记时间、哈希、锁定/结算状态、候选号码与评分、结算后实际开奖；
  通俗解释开奖前锁定+哈希链+只追加。

## 未改
登记簿数据与结算逻辑、算法、数据文件不变；只读展示。
构建通过；真机验收 NOT RUN（Phase 6）。
部署解耦仍待批准（需改工作流）。
