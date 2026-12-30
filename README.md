# software-factory

把一张 GitHub issue 变成 main 上一个有证据的提交。流程由代码决定，Pi 只负责改文件。

```
/justdoit   一个任务
/justdothem 多个任务：Orchestrator（代码）按依赖放行，互不相关的票并行，每张票一个 PO
  → 分类、拆票、排依赖，建票
  → checklist  PO 分析、拆任务，每项附证据，代码核对证据和文件不重叠                                （同 build）
  → approve    人只在这里确认一次：做什么，怎么做。批准后才动手                    （无模型 key）
  → build   Dev 按批准的任务并行写；检查不过，PO 带着原因重新拆，最多 3 次  （有模型 key，无 GitHub 写权限）
  → ship    排队，一次一张
      verify  在干净机器上，用最新 main 和它的检查器重判                              （无 key，无写权限）
      land    提交到 main，关闭 issue                                                 （唯一能写 main，不运行补丁里的代码）
  → next    放行在等这张票的票
  → report  任何一步失败：在 issue 里留下原因链接，main 不变

每周两次，代码自己开票，走同一条线，不用人批准：
  周一  用例重构：把上层用例移到下层
  周四  代码重构：缩减产品代码
```

## 使用

设置一次：仓库 secret `PI_API_KEY`（智谱的 key），本机登录 `gh`，本机环境变量 `PI_API_KEY`，以及一个必须由你批准的环境：

```bash
echo "{\"reviewers\":[{\"type\":\"User\",\"id\":$(gh api user --jq .id)}]}" | gh api -X PUT repos/derrick5335/software-factory/environments/approve --input -
```

没配好时流程会停下，不会放行。

```bash
pi --model glm/glm-5.3-flash      # 在仓库目录里启动，信任项目
/justdoit 时长不足十秒时显示成 1:5
/justdothem 时长不足十秒时显示成 1:5，另外希望支持小时
/justdothem #12 #13
```

也可以不用 Pi：写一张带 `## 验收` 的 issue，再打标签。
票之间的先后用 GitHub 自带的 [issue 依赖](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/creating-issue-dependencies)（blocked by）表示，要在打标签之前设好。
只有仓库所有者写的 issue、由所有者打标签才会开工。

## 开工前清单

开头是做什么（类型、验收）和怎么做（任务、文件），批准后 Dev 拿到的就是这份任务。
下面每一项都要有结论和引文，引文由代码到出处里查，查不到就打回重做，最多 3 次。结论对不对由人判断。没有引文可查的项不打勾。

| fix | feature |
|---|---|
| 复现：一条新测试在当前 main 上断言失败（代码运行） | 解决什么问题，用户价值，不做什么（引用票） |
| 根因（引用代码） | 为什么已经最简（引用代码） |
| 为什么是根因，不是表面原因（引用代码） | 最佳实践依据（引用网页） |
| 影响范围和回归风险（引用代码） | 是否改数据库（由你判断） |
| 过去的失败经验（引用提交历史或 `AGENTS.md`） | 和现有 ADR 是否冲突（引用 `docs/adr/`，没有就注明） |
| | 过去的失败经验（引用提交历史或 `AGENTS.md`） |

其他类型只有两项：影响范围和回归风险、过去的失败经验。

清单在运行页面上，点 Review deployments 批准或拒绝。分错或拆错也在这里拒绝。拒绝后改票的正文，重新打标签即可重做。批准过的清单会留在票里。

## 门禁

`## 验收` 下的每一条都会得到编号：12 号票的第 3 条是 `#12.3`。每条都必须有一条名字里带这个编号、并且真正跑过的测试，否则打回。每周自动开的票只要求带票号。此外：

| 标签 | 必须成立 | 不允许 |
|---|---|---|
| `factory:fix` | 新测试在旧代码上断言失败，在新代码上通过 | 只是跑不起来的“红” |
| `factory:feature` | 新测试在旧代码上失败，在新代码上通过 | |
| `factory:refactor` | 新测试在新旧代码上都通过；没被测出的变异不增加 | 改旧测试 |
| `factory:test-refactor` | 全部测试通过；没被测出的变异不增加 | 改产品代码 |
| `factory:chore` | 全部测试通过 | |

每周自动开的票还要达到目标：用例重构要让 `test/integration/`、`test/e2e/` 的用例变少；代码重构要让改动文件的行数和字符数都变少（不算注释和空行）。

对所有类型：不能改 `evidence.json` 里 `protected` 列出的文件。
除 `test-refactor` 外，动过旧测试就用旧版再测一次；失败要由人加 `contract-change` 标签，再重新打工厂标签。

## 文件

| 文件 | 职责 |
|---|---|
| `factory/evidence.mjs` | 检查器：补丁有没有证据 |
| `factory/ticket.mjs` | 把 GitHub 事件变成一张票，还在等别的票就先不开工；定时任务的票也在这里写 |
| `factory/checklist.mjs` | 开工前清单：有哪些项，证据是否属实 |
| `factory/factory.mjs` | 流水线：PO、Dev、打回重做 |
| `factory/plan.mjs` | 校验 PO 的拆分 |
| `factory/models.json` | 模型接口：地址、协议、模型 ID |
| `factory/tickets.mjs` | 校验模型拆出来的票 |
| `.pi/extensions/justdoit.ts` | 入口命令 `/justdoit` 和 `/justdothem` |
| `evidence.json` | 规则：测试命令、哪些是测试、哪些受保护 |
| `stryker.config.json` | 变异测试配置 |
| `.github/workflows/` | 各个 job 和各自的权限；`ship.yml` 负责重判和落地 |

`src/` 和 `test/` 是试跑用的样例项目。

## 并发

所有票共用一个模型账号，所以总并发有上限：最多 2 张票同时写代码，每张最多 2 个 Dev，合计 4 个。其余自动排队。数字在 `factory/plan.mjs`，账号额度提高后再调大。

## 已知边界

- 清单里的引文属实，不等于推理正确。根因和价值是否成立，要人来判断。
- 失败经验只查提交历史和 `AGENTS.md`，只留在运行日志里的失败查不到。
- 有依赖的票，要等前一张落地后才出清单，所以要分几次批准。
- 编号对上只证明“有这条测试”，不证明测试内容真的对应那条验收。
- 写在正文里、没写进 `## 验收` 列表的要求，不会被检查。
- 只证明“有证据”，不证明“需求理解对”。部署仍由人决定。
- main 的规则只放行部署密钥，人也不能直推。改工厂自身的文件，要由管理员临时停用规则。
- Pi 能运行 shell，也能读到模型 key，所以只给可信的 issue 打标签，key 要设额度上限。
- 前一张票失败或被手动关闭时，等它的票不会自动开工。前一张重新落地后会继续；或者删掉依赖，重新打标签。
- 依赖由模型提议，漏掉时，后一张票会因为缺代码而失败，main 不变。
- 补丁和新的 main 冲突时会停下，重新打标签即可重做。
- 分类由模型做，可能分错。`refactor`、`test-refactor`、`chore` 的新测试不必先失败，清单会单独提醒。
- `/justdothem #12` 会让模型先读那张票，再由人批准。别人写的 issue 要自己先看过再交给它。
- 重构时删掉的断言，只有让某个变异不再被测出时才会被发现。
