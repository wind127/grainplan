# Grainplan · Offline sheet layout planner

**One 16-part cut list. The first layout needs 2 sheets and 20 cuts. A second search fits it on 1 sheet in 15 cuts.**

**English** · [简体中文](README.zh-CN.md) · **[Open online](https://wind127.github.io/grainplan/)** · [Benchmark](https://wind127.github.io/grainplan/Benchmark.html) · [Download ZIP](https://github.com/wind127/grainplan/archive/refs/heads/main.zip) · [Install offline](#install-offline) · [User guide](release/使用说明.txt) · [Independent comparison](docs/challenger.md)

![mode](https://img.shields.io/badge/mode-offline--first-007f72?style=flat-square) [![live](https://img.shields.io/badge/live-GitHub%20Pages-2b7a4b?style=flat-square)](https://wind127.github.io/grainplan/) ![format](https://img.shields.io/badge/format-Single--file%20HTML-3265bc?style=flat-square) ![geometry](https://img.shields.io/badge/geometry-2D%20Sheet%20Layout-536579?style=flat-square) [![license](https://img.shields.io/badge/license-MIT-536579?style=flat-square)](LICENSE)

Whether you're building cabinets for a client or a bookshelf for yourself, start with how much material to buy. Paste dimensions and quantities from a spreadsheet, then enter the saw kerf and edge trim. Check the sheet count, replay each cut across the current piece and see which offcuts you can reuse. Drawings and cut lists stay on your device.

Watch the specially constructed “Four staggered layers” example go from two sheets to one.

![The workbench switches from the default two-sheet layout to a single-sheet search, then shows an exploded view and replays each cut.](docs/single-sheet.webp)

## Install offline

**Give this prompt to a local AI assistant.**

```text
Follow “Install offline” in the README at https://github.com/wind127/grainplan. Install the complete offline edition, keep my existing projects and show me where to launch the workbench and how to save and reopen a project.
```

1. [Download the ZIP](https://github.com/wind127/grainplan/archive/refs/heads/main.zip). Place the entire `release/` folder under `Apps/grainplan/` in your home directory. Keep the workbench, benchmark page, instructions and licenses together. Back up an existing installation before updating it in place.
2. Open `release/Grainplan.html` in Edge or Chrome. Choose **导入** (Import) to paste a list. Choose **导出方案 → 项目文件** (Export layout → Project file) to save JSON. Use **打开** (Open) in the same workbench next time. The browser tries to keep only the last valid draft.
3. **Preserve a specific layout.** Opening a JSON file recalculates the layout. Save the drawing, part coordinates and cutting order too. During setup, use a separate browser profile to export and reopen a temporary list. Return the full paths to the workbench and `release/Benchmark.html`.

## Reproduce the single-sheet layout

1. Under **新建与示例** (New and examples), open **交错四层** (Four staggered layers). All 16 parts have a fixed orientation. The default layout takes **2 sheets and 20 cuts**.
2. Open **方案对比** (Compare layouts) and choose **尝试单板补搜** (Try a single-sheet search). This case fits on **1 sheet in 15 cuts** with no rectangular offcuts. Switch to the independently designed manual layout to compare the cuts.
3. Open **逐刀回放** (Cut replay). The dashed orange line indicates the next cut. Each cut must run all the way across the current piece. The layout must pass its geometry checks before you can export coordinates, a cutting sequence or a vector drawing, or print the complete job.

Switch back to the default ash sideboard to compare the [layout](docs/workbench.png), [exploded view](docs/exploded.png) and [cut replay](docs/replay.png).

## Plan your own job

- **Start with a spreadsheet.** Choose Import and paste a range with headers or select a UTF-8 CSV. Supply a name, width, height, quantity and whether the part may rotate. Use whole millimeters, up to 60 rows and 300 parts. See [file formats and examples](docs/files.md).
- **Compare stock sizes.** Open **原板试算** to compare sheet counts, area and utilization by size. Each layout uses one stock size and assumes an unlimited supply.
- **Find parts and offcuts.** Click the color marker beside a row to cycle through copies. Open **余料明细** to filter offcuts by shortest edge and locate them. Part numbers match the coordinate table.
- **Save your work.** The browser tries to retain the last validated draft. Project JSON stores stock settings and parts. Reopening it recalculates the layout. Save the drawing and result CSV separately to keep a particular solution. Moving files, clearing browser data or creating a project may make the previous draft unavailable.
- **On a narrow screen**, open **清单** to expand the editor. The [mobile preview](docs/mobile.png) uses browser emulation.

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
| `npm run accessibility` | Check five interface states automatically. Manual assistive technology testing is still needed. |

[Delivery plan](docs/plan.md) · [Verification record](docs/verification.md) · [Third-party licenses](release/THIRD-PARTY.txt)
