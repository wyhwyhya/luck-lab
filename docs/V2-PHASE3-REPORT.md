# LUCK LAB V2 Phase 3 报告：统一模型接口与注册中心

日期：2026-12-28。状态：已完成，待负责人审核。未经批准不进入 Phase 4。

## 目标
建立可长期扩展的统一模型架构：新模型按七步接入（实现接口→注册→建版本→合法性测试→倒推测试→审核发布→展示），不重构系统。

## 完成内容
- 新增 `packages/core/src/model-registry.ts`：
  - `ModelIdentity`（编号/名称/版本/分类/状态/支持彩种/实现标识）与 `ModelAdapter` 接口（identity + generate）。
  - `registerModel()` 注册时校验：编号格式、语义版本、分类合法、支持彩种非空、同版本不可重复注册。
  - **治理闸门**：只有 M11 可持有 official 状态；研究模型晋升正式引擎须预注册、严格样本外验证并经负责人审核，注册层直接拒绝违规晋升。
  - `listModels(分类/状态过滤)`、`getModel()`、`generateWithModel()` 统一入口。
  - M0–M7、M11 内置适配器委托既有 core 实现，行为与种子与注册前完全一致。
- 前端生成页已切换到 `generateWithModel` 注册中心入口；选择器/详情页继续读 `data/model-profiles.json` 档案。
- 修复 `export-web-data.ts` 核心文件复制正则（支持带连字符文件名）。
- 新模型接入流程：实现 Adapter → registerModel → 在 model-profiles.json 补档案 → 合法性/倒推测试 → 审核 → 页面自动出现，无需改页面代码。

## 测试
- 新增 `tests/model-registry.test.ts` 4 项全过：注册表清单与 M11 唯一正式、注册表与档案 JSON 一致性（版本/分类/状态）、generateWithModel 与旧入口结果逐注一致、治理闸门与重复注册拒绝。
- `npm run build` 通过。真机验收 NOT RUN（本阶段无界面变化）。

## 未完成 / 风险
- 参数调节 UI 属 Phase 4；注册中心已支持 params 透传。
- 模型版本历史与成绩按版本隔离展示属 Phase 5/6。

## 下一阶段建议
Phase 4：生成页升级（组数选择、复制、收藏完善、生成历史、参数调节、结果保存模型身份）。
