# 寸木 Grainplan · 离线板材排版

**同一份 16 件的开料单，从 2 张板、20 刀，排到 1 张板、15 刀。**

[English](README.md) · **简体中文** · **[在线打开](https://wind127.github.io/grainplan/)** · [在线基准测试](https://wind127.github.io/grainplan/Benchmark.html) · [下载工作台与示例 ZIP](https://github.com/wind127/grainplan/archive/refs/heads/main.zip) · [一键部署](#一键部署) · [使用说明](release/使用说明.txt) · [查看独立对照](docs/challenger.md)

![mode](https://img.shields.io/badge/mode-offline--first-007f72?style=flat-square) [![live](https://img.shields.io/badge/live-GitHub%20Pages-2b7a4b?style=flat-square)](https://wind127.github.io/grainplan/) ![format](https://img.shields.io/badge/format-Single--file%20HTML-3265bc?style=flat-square) ![geometry](https://img.shields.io/badge/geometry-2D%20Sheet%20Layout-536579?style=flat-square) [![license](https://img.shields.io/badge/license-MIT-536579?style=flat-square)](LICENSE)

木工师傅接到一单柜子，或是你想自己打个书架，都得先算一笔材料账。把表格里的尺寸和数量贴进来，填好锯缝与修边量。先看要买几张板，再看每一刀能否切通、边角料还剩多大。图纸和清单都留在本机。

下面是特意构造的「交错四层」示例。点开动图，看两张板如何重排为一张。

![交错四层示例实录，从两张板的默认方案切换到单板补搜，再拆开查看并逐刀回放](docs/single-sheet.webp)

## 一键部署

**一键部署 Prompt** · 复制给本机 AI 助手

```text
按 https://github.com/wind127/grainplan 的 README.zh-CN.md「一键部署」安装完整离线版，保留原项目，给我工作台入口和保存、重开方法。
```

1. [下载 ZIP](https://github.com/wind127/grainplan/archive/refs/heads/main.zip)，把整个 `release/` 文件夹放到个人主目录的 `Apps/grainplan/` 下，保留工作台、评测页、使用说明和许可文件。已有版本沿用原路径，先备份再更新。
2. 用 Edge 或 Chrome 打开 `release/Grainplan.html`，点「导入」粘贴自己的清单。点「导出方案 → 项目文件」保存 JSON，下次打开同一工作台，点「打开」载入。浏览器只尝试保留最后一份有效草稿。
3. **保留排法**　重开 JSON 会重新计算。要留住某次方案，同时保存图纸、零件坐标和切割顺序。部署时用独立浏览器配置验证临时清单能导出和重开，交付工作台与 `release/Benchmark.html` 的完整路径。

## 复现一张板的排法

1. 从「新建与示例」打开「交错四层」。16 件都锁定方向，默认排法需要 **2 张板、20 刀**。
2. 点「方案对比」再选「尝试单板补搜」。这份清单能排成 **1 张板、15 刀**，没有矩形余料。也可以切换到独立构造的手工排版，逐刀比较。
3. 打开「逐刀回放」，橙色虚线标出下一刀。每刀都要贯穿当前这块材料，几何校验通过后才能导出坐标表、切割顺序、矢量图或打印整单。

换回默认的白蜡木餐边柜，可对照查看[排版图](docs/workbench.png)、[拆件视图](docs/exploded.png)和[逐刀回放](docs/replay.png)。

## 换成自己的清单

- **从电子表格开始**　点「导入」，粘贴带表头的区域或选择 UTF-8 CSV。填写名称、宽、高、数量和允许旋转。按整数毫米计算，最多 60 行、300 件。见[文件约定与示例](docs/files.md)。
- **比较原板**　点「原板试算」，逐个规格查看用板张数、面积和利用率。每次排版只使用一种规格。原板固定供应，无库存上限。
- **找零件与余料**　点清单左侧色标可在副本之间切换。点「余料明细」可按最短边筛选并定位。板上件号和零件坐标表对应。
- **保存**　浏览器尝试记住最后一份校验通过的草稿。项目 JSON 保存原板参数和零件，重开后重新计算。保留某次排法请另存图纸与结果 CSV。文件移动、浏览器清理或新建项目可能使原草稿不可用。
- **窄屏**　点「清单」展开编辑区。[手机宽度预览](docs/mobile.png)来自浏览器模拟。

## 怎么衡量排得好不好

优先少用板，同板数时优先少切。每份候选都要通过独立逐刀回放验证。表里的板数为各订单用量之和，不允许在订单间共用余料。

| 检查 | 结果 | 范围 |
| --- | --- | --- |
| [开发迭代](docs/algorithm.md) | 2,388 → 2,240 → 2,222 → **2,221 张** | 固定 380 单，从面积降序首适配开始 |
| [定稿后的独立确认](bench/results/confirm.md) | **600/600** 单通过，3,660 → 3,389 张 | 580 份新生成订单，加上 20 份重复边界订单 |
| 独立穷举 | **180/180** 单达到最少板数 | 确认组内 2 至 7 件的小整数订单，未验证最少刀数 |
| 常规留出 | **1,144 → 1,055 张**，节省 7.78% | 确认组内 160 份，对照简单首适配 |
| [追加的 16 策略强基线](docs/challenger.md) | **2,691 → 2,630 张**，节省 2.27% | 确认组 400 份常规订单，61 单少用板，339 单相同 |
| [可选单板补搜](docs/rescue.md) | **119/120** 单找到已知存在的单板解 | 另行构造的 9 至 18 件订单，默认算法找到 21 单 |

**读数要结合对照。** 默认算法保留首适配作为候选，因此逐单不会比它多用板。换用独立实现的 16 策略参考算法，仅比较同一批 160 份常规留出，节板率由 7.78% 变为 2.04%。看全部 400 份常规样本，有 3 单在相同板数下比强基线多切 1 至 2 刀。确认组全部 600 份中有 11 单比简单基线省板却多切了几刀。

这些都是合成样本。首轮调试时命令行参数被误解析，提前运行了原留出集。[首次结果](bench/results/first.md)与[原样本复测](bench/results/full.md)都保留。主结论采用另设种子、冻结算法后才首次运行的确认组。[评测协议](docs/evaluation.md)列出门槛、生成器和随机种子。

![离线评测报告，含分组、耗时和逐单筛选](docs/benchmark.png)

用浏览器打开 [release/Benchmark.html](release/Benchmark.html)，选择「独立确认」，筛选「省板但多刀」。下载一单 JSON，再用工作台打开，就能从汇总数字回到具体排法。也可以搜索 `Blind-044` 或 `Dev-138`，分别观察板数和刀数的取舍。

## 适用边界

只支持同材质、同规格矩形原板，限水平或垂直贯通切割。单边修边从四边分别扣除，回放和刀数都不含预修边。锯缝从标注线向右或向下扣除，末端余量不足一条锯缝时允许越过外缘。见[模型定义](docs/model.md)。

8 件以内按切割树的子集动态规划求最少板数。更大订单采用有限搜索，可能错过更优排法。单板补搜也有预算上限，未找到解不能证明无解。[手工构造案例](docs/adversarial.md)和[补搜漏解](docs/rescue.md)给出了具体限制。

图纸用于备料规划。没有模拟夹持、设备行程、缺陷、封边或尺寸公差。拆件视图的厚度与间距仅为示意。请按数字标注复核，尚未经过实体工坊试切。

## 本地开发与复现

使用 Node.js 22.14 以上和 npm。在仓库根目录运行。

~~~sh
npm ci
npm run dev
~~~

打开 http://127.0.0.1:4180 ，刷新时重新打包。生成分发文件使用 `npm run build` 与 `npm run dashboard`。

~~~sh
npm run verify
~~~

这条命令依次做类型检查、单测、构建、浏览器回归、axe-core 自动检查、两批主样本摘要复核和追加对照。Windows 默认使用本机 Edge。其他系统可先执行 `npx playwright install chromium`，或设置 `GRAINPLAN_BROWSER` 为本机已安装的浏览器通道。增强检查用 PowerShell 运行。

~~~powershell
$env:GRAINPLAN_SVG_BROWSER = 'msedge'
$env:GRAINPLAN_STRESS = '1'
npm run verify
~~~

| 命令 | 用途 |
| --- | --- |
| `npm run replay` | 复跑完整样本与确认组，比较去除时间信息的 SHA-256，不改归档 |
| `npm run bench dev` | 重算开发集，刷新对应报告 |
| `npm run bench` / `npm run bench confirm` | 重算原样本或确认组，刷新对应 Markdown 与 JSON |
| `npm run bench case confirm Blind-044` | 输出指定输入、两种排法及校验 |
| `npm run challenge` | 复核附加对照并更新文档 |
| `npm run e2e` | 断网打开两个 HTML，验证交互、打印、文件往返和报告复算 |
| `npm run accessibility` | 自动检查五个界面状态，仍需人工辅助技术测试 |

[交付计划](docs/plan.md) · [验收记录](docs/verification.md) · [第三方许可](release/THIRD-PARTY.txt)
