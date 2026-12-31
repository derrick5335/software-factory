# 设计原则

做决定时用的长期原则，不超过 10 条。只有仓库所有者能改，工厂的任何补丁碰到这个文件都会被打回。
每条都写明由谁检查。“代码”后面是执行它的检查，那条检查不见了，测试就会变红。“人”表示代码查不了，要在批准清单时判断。

## P1 流程由代码决定，模型只提议和改文件
模型不能跳步、不能自己宣布完成，做错三次就停。
检查：代码 `factory/factory.test.mjs` → `line: stops after three attempts`

## P2 没有证据就不算完成
每条验收都要有一条带编号、真正跑过的测试。
检查：代码 `factory/factory.test.mjs` → `a case has no test`

## P3 规则不能被它约束的对象修改
检查器、流程、原则和目标都不在工厂能改的范围内。
检查：代码 `factory/factory.test.mjs` → `patch that edits the principles`

## P4 动手前和合并前各由人批准一次，批准什么就做什么
检查：代码 `.github/workflows/factory.yml` → `needs.approve.result == 'success'`，`.github/workflows/factory.yml` → `needs.merge.result == 'success'`，`factory/factory.test.mjs` → `line: the approved tasks go straight to the Devs`

## P5 旧测试是契约，改变已有行为要由人批准
检查：代码 `factory/factory.test.mjs` → `fix that edits an old test to fit`

## P6 权限最小，模型拿不到能写仓库的凭据
检查：代码 `factory/factory.test.mjs` → `models must not see the GitHub token`

## P7 失败必须留下原因，下一次必须读到
检查：代码 `factory/checklist.test.mjs` → `no look at past failures`，`.github/workflows/factory.yml` → `Stopped, main is unchanged.`

## P8 做法要有官方文档或社区实践作依据
代码只核对引文真的在网页里，切不切题由人判断。
检查：代码 `factory/checklist.test.mjs` → `a practice without a link`；人

## P9 复杂度保持最低，没出现的问题不预先解决
检查：人
