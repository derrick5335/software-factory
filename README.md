# software-factory

把一张 GitHub issue 变成 main 上一个有证据的提交。流程由代码决定，Pi 只负责改文件。

```
/justdoit 需求或票号
  → 分类、拆票，人确认一次
  → build   Pi 改文件，检查器不过就把原因喂回去，最多 3 次   （有模型 key，无 GitHub 写权限）
  → ship    排队，一次一张
      verify  在干净机器上，用最新 main 和它的检查器重判     （无 key，无写权限）
      land    提交到 main，关闭 issue                        （唯一能写 main，不运行补丁里的代码）
  → report  任何一步失败：摘掉标签，在 issue 里留下原因链接   （main 不变）
```

## 使用

设置一次：仓库 secret `PI_API_KEY`（智谱的 key），本机登录 `gh`，本机环境变量 `PI_API_KEY`。

```bash
pi --model glm/glm-5.3-flash      # 在仓库目录里启动，信任项目
/justdoit 时长不足十秒时显示成 1:5，另外希望支持小时
/justdoit #12 #13
```

模型负责分类，人在确认框里拍板。也可以不用 Pi：写一张带 `## 验收` 的 issue，再打标签。
只有仓库所有者写的 issue、由所有者打标签才会开工。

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
| `factory/tickets.mjs` | 校验模型拆出来的票 |
| `.pi/extensions/justdoit.ts` | 入口命令 |
| `evidence.json` | 规则：测试命令、哪些是测试、哪些受保护 |
| `.github/workflows/` | 各个 job 和各自的权限；`ship.yml` 负责重判和落地 |

`src/` 和 `test/` 是试跑用的样例项目。

## 已知边界

- 只证明“有证据”，不证明“需求理解对”。部署仍由人决定。
- main 的规则只放行部署密钥，人也不能直推。改工厂自身的文件，要由管理员临时停用规则。
- Pi 能运行 shell，也能读到模型 key，所以只给可信的 issue 打标签，key 要设额度上限。
- 补丁和新的 main 冲突时会停下，重新打标签即可重做。
- 分类由模型做，可能分错。`refactor`、`test-refactor`、`chore` 不要求新测试，确认框会单独提醒。
- 发现不了 `test-refactor` 里悄悄删掉的断言。
