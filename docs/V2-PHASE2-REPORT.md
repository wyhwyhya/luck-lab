# LUCK LAB V2 Phase 2 报告：模型选择器与 MODEL PROFILE

日期：2026-12-28。状态：已完成，待负责人审核。未经批准不进入 Phase 3。

## 目标
按 V2 方案 Phase 2：模型选择器（搜索/分类/状态/成绩摘要）与 MODEL PROFILE 详情页，模型档案结构化。

## 完成内容
- 新增 `data/model-profiles.json`：M0–M7、M11 共 9 个模型的结构化档案（model_id/name/version/type/description/research_basis/inference_logic/parameter_schema/supported_lottery_types/implementation_identifier/status/created_at/updated_at），六大分类（随机/统计/概率/机器学习/集成/自定义）全部预留，空分类显示真实空状态。
- 研究依据按四分法如实编写：已有理论 / 历史观察 / 模型假设 / 未验证推测，不伪造学术依据；M6 锁定集、M7 大乐透分段等关键结论写入档案。
- 生成页策略 chips 升级为模型选择器：当前模型按钮 → 底部抽屉（桌面居中弹窗），支持搜索、分类筛选、状态标签（正式引擎/随机基准/研究模型·未证明优势）、双色球倒推成绩摘要（真实回测数据）、查看详情/使用模型。
- MODEL PROFILE 详情：基本信息、RESEARCH FOUNDATION、INFERENCE LOGIC 步骤、参数、数据使用、HISTORICAL PERFORMANCE（双色球+大乐透真实倒推期数/注数/平均命中/随机基准百分位/结论）、优势与局限、使用按钮。M11 明示以登记簿前瞻验证为准、不做倒推宣传；无回测数据显示「暂无历史倒推成绩」。
- 全部 9 个模型均可直接生成（复用 core generateCandidates），M11 仍为默认正式引擎，登记簿与未证明优势标记保留。
- `scripts/export-web-data.ts` 将 modelProfiles 导出进站点数据。

## 测试
- `npm run build` 通过。
- 无头浏览器 390×844 实测：选择器抽屉、M7 详情页截图验收（docs/v2-phase2-picker.png、v2-phase2-profile.png，本地）。
- 真机验收：NOT RUN（部署后负责人手机确认；注意 Safari 缓存，可用 ?v= 参数绕过）。

## 未完成 / 风险
- 逐期倒推明细、窗口成绩（近 30/50/100/300 期）、置信区间展示属 Phase 5，本阶段只展示聚合成绩。
- 模型对比、版本变化入口属 Phase 6 竞技场。
- 生成页组数/复制/历史/参数调节属 Phase 4。

## 下一阶段建议
Phase 3：统一模型接口与注册中心（Model Registry/Adapter，档案与实现解耦，新模型七步接入）。
