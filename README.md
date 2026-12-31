# Grainplan · Offline cut list optimizer

**English** · [简体中文](README.zh-CN.md) · **[Plan a cut](https://wind127.github.io/grainplan/)** · [Run the example](#reproduce-the-single-sheet-layout) · [Benchmark (Chinese)](https://wind127.github.io/grainplan/Benchmark.html) · [Quick start](#quick-start) · [User guide](release/Guide.en.txt)

**Can one sheet cover all 16 parts?** Before buying plywood for a cabinet, paste in your woodworking cut list, set the saw kerf and edge trim, then replay each cut. In the constructed *Four staggered layers* example, a second search takes the plan from **2 sheets and 20 cuts to 1 sheet and 15 cuts**.

[![The workbench switches from the default two-sheet layout to a single-sheet search, then shows an exploded view and replays each cut.](docs/single-sheet.webp)](https://wind127.github.io/grainplan/)

## Quick start

**One-line setup prompt** for a local AI assistant

```text
Install https://github.com/wind127/grainplan offline in a new folder, use a separate browser profile to verify the Four staggered layers example goes from 2 sheets and 20 cuts to 1 sheet and 15 cuts, open the benchmark and return both file paths.
```

[Open the workbench](https://wind127.github.io/grainplan/). Choose **EN** in the header, then **Replay** (逐刀回放) to step through the default ash sideboard layout. The workbench starts in Simplified Chinese and remembers your choice when local storage is available. Drawings and lists stay on your device.

**To match the demo**, save any current work first. Under **New & examples**, choose **Four staggered layers**. [Try the single-sheet search](#reproduce-the-single-sheet-layout) to fit all 16 parts on **1 sheet in 15 cuts**.

The workbench, validation messages, CSV headers, SVG drawings and print labels follow your choice. Your own project and part names stay as entered. The separate benchmark dashboard and the recorded demo are in Chinese.

**Offline** · [Download the ZIP](https://github.com/wind127/grainplan/archive/refs/heads/main.zip), extract it to a new folder and open `release/Grainplan.html` in Chrome or Edge. Open `release/Benchmark.html` and choose **独立确认** (independent validation) to see the results. Keep the entire `release/` folder, including instructions and licenses. Back up before updating. [Independent comparison](docs/challenger.md)

## Reproduce the single-sheet layout

1. Under **New & examples** (新建与示例), open **Four staggered layers** (交错四层). All 16 parts have a fixed orientation. The default layout takes **2 sheets and 20 cuts**.
2. In the results bar beside the cut count, click **Compare** (方案对比), then **Try a single-sheet search** (尝试单板补搜). This case fits on **1 sheet in 15 cuts** with no rectangular offcuts. Switch to the independently designed manual layout to compare the cuts.
3. Open **Replay** (逐刀回放). The dashed orange line indicates the next cut. Each cut must run all the way across the current piece. The layout must pass its geometry checks before you can export coordinates, a cutting sequence or a vector drawing, or print the complete job.

Switch back to the default ash sideboard to compare the [layout](docs/workbench.png), [exploded view](docs/exploded.png) and [cut replay](docs/replay.png).

## Plan your own job

- **Start with a spreadsheet.** Choose **Import** (导入) and paste a range with headers or load the [English sample CSV](release/example.en.csv). Expect two side panels and four shelves. Use whole millimeters, up to 60 rows and 300 parts. **Turn** (可转) allows a 90° rotation. See [file formats and examples (Chinese)](docs/files.md).
- **Compare stock sizes.** Open **Compare sizes** (原板试算) to compare sheet counts, area and utilization by size. Each layout uses one stock size and assumes an unlimited supply.
- **Find parts and offcuts.** Click the color marker beside a row to cycle through copies. Open **Offcuts** (余料明细) to filter offcuts by shortest edge and locate them. Part numbers match the coordinate table.
- **Save your work.** The browser tries to retain the last validated draft. Project JSON stores stock settings and parts. Reopening it recalculates the layout. Save the drawing and result CSV separately to keep a particular solution. Moving files, clearing browser data or creating a project may make the previous draft unavailable.
- **If you see “Export a backup”,** download your project JSON before closing the tab. Autosave pauses if the browser blocks storage, the draft is unreadable or another tab has changed it. The current tab keeps your edits and requests a browser warning if you leave with unsaved changes. Keep both copies until you check which one to continue.
- **On a narrow screen**, open **Parts** (清单) to expand the editor. The [mobile preview](docs/mobile.png) uses browser emulation.

## How good are the layouts?

Grainplan minimizes sheet count first, then cuts. Every candidate must pass an independent replay of the cutting sequence. The totals below sum sheet counts across jobs. Jobs cannot share offcuts.

| Check | Result | Scope |
| --- | --- | --- |
| [Development iterations](docs/algorithm.md) | 2,388 → 2,240 → 2,222 → **2,221 sheets** | 380 fixed jobs, starting with first fit in descending area order |
| [Independent confirmation after freezing the algorithm](bench/results/confirm.md) | **600/600** jobs passed, 3,660 → 3,389 sheets | 580 new jobs and 20 repeated boundary cases |
| Independent exhaustive search | **180/180** jobs matched the minimum sheet count | Small integer cases of 2 to 7 parts from the confirmation set. Minimum cuts were not checked. |
| Standard holdout | **1,144 → 1,055 sheets**, down 7.78% | 160 confirmation jobs compared with simple first fit |
| [Stronger 16-strategy baseline](docs/challenger.md) | **2,691 → 2,630 sheets**, down 2.27% | 400 standard confirmation jobs. 61 used fewer sheets and 339 tied. |
| [Optional single-sheet search](docs/rescue.md) | Found **119/120** known single-sheet solutions | Separate constructed jobs of 9 to 18 parts. The default algorithm solved 21. |

**The baseline matters.** First fit stays in the candidate pool, so the default algorithm can never use more sheets than first fit on a given job. Against an independently implemented 16-strategy baseline, savings on the same 160 standard holdout jobs fall from 7.78% to 2.04%. Across all 400 standard jobs, three needed one or two more cuts than the stronger baseline for the same sheet count. Of all 600 confirmation jobs, 11 saved sheets at the cost of more cuts compared with simple first fit.

All jobs are synthetic. During early testing, a command-line parsing error ran the original holdout prematurely. The [first results](bench/results/first.md) and [rerun](bench/results/full.md) are both available. The main findings use new seeds and a confirmation set first run after freezing the algorithm. The [evaluation protocol](docs/evaluation.md) lists thresholds, generators and seeds.

![Offline benchmark report with groups, timing and filters for individual jobs](docs/benchmark.png)

Open [release/Benchmark.html](release/Benchmark.html) in a browser. Select **独立确认** (Independent confirmation) and filter by **省板但多刀** (Fewer sheets, more cuts). Download a job as JSON and open it in the workbench to inspect the layout behind the totals. Look up `Blind-044` or `Dev-138` to explore the trade-offs in sheet count and cut count.

## Limits

Each job uses rectangular sheets of one material and size, with horizontal or vertical through-cuts only. The trim allowance applies to each of the four edges. Replay and cut counts exclude preliminary trimming. Kerf extends right or down from the marked line. It may extend beyond the outer edge when the remaining margin is narrower than the kerf. See the [model definition](docs/model.md).

For up to 8 parts, the solver uses subset dynamic programming over cutting trees to minimize sheet count. Larger jobs use bounded search and can miss better layouts. The optional single-sheet search also has a budget. An unsuccessful search doesn't prove a layout is impossible. See [constructed cases](docs/adversarial.md) and [missed solutions](docs/rescue.md).

Use the drawings for material planning. The model omits clamping, machine travel, defects, edge banding and dimensional tolerances. Thickness and spacing in the exploded view are illustrative. Check the numerical dimensions. The plans haven't been trial-cut in a physical workshop.

## Local development and reproduction

Use Node.js 22.14+ and npm. Run these commands from the repository root.

~~~sh
npm ci
npm run dev
~~~

Open http://127.0.0.1:4180 to rebuild on refresh. Use `npm run build` and `npm run dashboard` to produce the distribution files.

~~~sh
npm run verify
~~~

This runs type checks, unit tests, the build, browser regressions, automated axe-core checks, summary checks for both main sample sets and the additional comparison. On Windows it uses the installed Edge by default. Elsewhere, run `npx playwright install chromium` first or set `GRAINPLAN_BROWSER` to an installed browser channel. For extra checks in PowerShell, run the following.

~~~powershell
$env:GRAINPLAN_SVG_BROWSER = 'msedge'
$env:GRAINPLAN_STRESS = '1'
npm run verify
~~~

| Command | What it does |
| --- | --- |
| `npm run replay` | Rerun the full and confirmation sets and compare SHA-256 digests after removing timing information. Leaves archived results intact. |
| `npm run bench dev` | Recompute the development set and refresh its report. |
| `npm run bench` / `npm run bench confirm` | Recompute the original or confirmation set and refresh its Markdown and JSON. |
| `npm run bench case confirm Blind-044` | Print the input, both layouts and validation results for this case. |
| `npm run challenge` | Verify the extra comparison and update its documentation. |
| `npm run e2e` | Open both HTML files offline and test interactions, printing, file round trips and report calculations. |
| `npm run accessibility` | Check four workbench states in each language and the benchmark page. Manual assistive technology testing is still needed. |

[Delivery plan](docs/plan.md) · [Verification record](docs/verification.md) · [Third-party licenses](release/THIRD-PARTY.txt)
