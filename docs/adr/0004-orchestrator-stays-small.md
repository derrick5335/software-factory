# Orchestrator 只拆票和排先后

## 结论
模型拆票并提议先后，代码负责放行。不约定票之间的接口，不在失败后自动改计划，也不引进多角色组织。

## 证据
- 依赖放行已实测：[票 #22](https://github.com/derrick5335/software-factory/issues/22) 等 [票 #21](https://github.com/derrick5335/software-factory/issues/21) 落地后才开工。
- 目前没有一张真实的票因为缺少这些功能而失败。

## 何时推翻
并行的票因为对接口理解不一致而失败，或失败的票反复卡住后面的票时。
