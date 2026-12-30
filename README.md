# software-factory

把一张 GitHub issue 变成 main 上一个有证据的提交。流程由代码决定，Pi 只负责改文件。

```
issue + factory:fix 标签
  → build   Pi 改文件，检查器不过就把原因喂回去，最多 3 次   （有模型 key，无 GitHub 写权限）
  → verify  在干净机器上，用 main 的检查器重判               （无 key，无写权限）
  → land    提交到 main，关闭 issue                          （唯一有写权限，不运行补丁里的代码）
  → report  任何一步失败：摘掉标签，在 issue 里留下原因链接   （main 不变）
```

## 使用

1. 设置一次：仓库 secret `PI_API_KEY`（智谱的 key）。模型写在 workflow 的 `PI_MODEL`，接口地址写在 `factory/models.json`。
2. 写 issue，正文必须有 `## 验收` 一节。
3. 打一个标签，等于确认验收用例并开工。只有仓库所有者写的 issue、由所有者打标签才会开工。

| 标签 | 必须成立 | 不允许 |
|---|---|---|
| `factory:fix` | 新测试在旧代码上断言失败，在新代码上通过 | 只是跑不起来的“红” |
| `factory:feature` | 新测试在旧代码上失败，在新代码上通过 | 没带测试 |
| `factory:refactor` | 全部测试通过 | 改测试 |
| `factory:test-refactor` | 全部测试通过 | 改产品代码 |
| `factory:chore` | 全部测试通过 | |

对所有类型：不能改 `factory/`、`.github/`、`.pi/`、`evidence.json`、`AGENTS.md`。
除 `test-refactor` 外，动过旧测试就用旧版再测一次；失败要由人加 `contract-change` 标签，再重新打工厂标签。

## 文件

| 文件 | 职责 |
|---|---|
| `factory/evidence.mjs` | 检查器：补丁有没有证据 |
| `factory/factory.mjs` | 流水线：取票、调 Pi、打回重做 |
| `factory/models.json` | 模型接口：地址、协议、模型 ID |
| `evidence.json` | 规则：测试命令、哪些是测试、哪些受保护 |
| `.github/workflows/factory.yml` | 四个 job 和各自的权限 |

`src/` 和 `test/` 是试跑用的样例项目。`formatDuration(65)` 现在返回 `1:5`，是特意留的 bug。

## 已知边界

- 只证明“有证据”，不证明“需求理解对”。部署仍由人决定。
- 直接推送 main 的人不受检查器约束；工厂只约束 Pi。
- Pi 能运行 shell，也能读到模型 key，所以只给可信的 issue 打标签，key 要设额度上限。
- 检查期间 main 有新提交时，推送会被拒绝，重新打标签即可。
- 发现不了 `test-refactor` 里悄悄删掉的断言。
