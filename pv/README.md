# 翻转宇宙 / REVERSE UNIVERSE

ナユタン星人 × 初音ミク《リバースユニバース》三语文字 PV。本目录是 v1 渲染工程，也提供两版共享的时间轴和六种字体。新克隆请先在仓库根目录运行 `node scripts/setup.mjs`；素材校验通过后即可离线导出。

## 成品与镜头

正片 1920 × 1080、60 fps，H.264 / AAC 立体声，曲长 03:09。另附 12.6 秒副歌预览及一张独立排版的 1920 × 1080 中文封面。

- 00:14.95 起进入三语唱词。罗马音、日文、中文按同一演唱时钟变色；中文保持原译顺序，按词义关联，部分意译使用整个短语。日文活动词下方的线跟随字内进度。
- 00:46.04 第一次副歌，镜头绕扭带翻转；两次「リバース」逐个点亮，再落到「ユニバース」。01:03.14 的流星雨、01:13.73 的换面间奏和 02:29.30 起的明朝体尾声分别有独立调度。最后一个唱词于 02:43.55 收束，保留完整器乐尾奏。
- 镜头、透视深度、立体带、光泽、刻线、流星与全部排字均由本工程绘制。没有预录背景或需要联网的渲染环节。

## 字体

| 用途 | 字体 |
| --- | --- |
| 主歌日文 | Zen Kaku Gothic New Bold |
| 歌名与重复副歌大字 | Dela Gothic One |
| 尾声四句日文 | Shippori Mincho B1 ExtraBold |
| 罗马音、小号拉丁标记 | Space Grotesk |
| 中文译词及封面汉字 | Noto Sans SC / 思源黑体风格的简体中文字形 |
| 英文海报标题 | Barlow Condensed Black |

`fonts/` 中提交了各家 OFL 授权、固定来源及 SHA-256 清单。`setup` 按需把字体下载至同一目录，渲染器私有加载，无需系统安装。

## 改歌词或卡点

`cues.json` 是渲染器直接使用的时间轴。每个日文词组有 `start` / `end`（原曲起点起算的毫秒）、`ja`、`ro` 与字内 `units`。每个中文片段的 `on` 是本行日文词组的下标，从 0 开始；可对多个词组生效。`breakBefore` 控制日文海报换行。

版本控制中保存的是 `timing.json` 的位置、时码和映射。它与下载的三份 LRC 可以逐字节复原 `cues.json`；原始手工词表和完整 YRC 不随仓库发布。复唱的几处时码已按原音频的重复旋律校正。格式见[时间轴说明](../docs/timing.md)。在仓库根目录可以运行：

```powershell
node scripts/timeline.mjs
node scripts/render.mjs v1 preview
```

## 导出

Windows 10/11、Node.js、MinGW-w64 的 `g++`、FFmpeg 和 FFprobe 需位于 PATH。默认用 NVENC，可以传 `--encoder libx264` 改用 CPU 编码。源文件相对于本工程定位；以下命令在本目录执行。默认临时编译目录为 `D:\temp\codex\reverse-universe-render`，可用 `--work` 改写。

```powershell
node export.mjs film --out "..\export\翻转宇宙 - 自调版.mp4"
node export.mjs film --start 42.4 --duration 12.6 --width 1280 --height 720 --fps 30 --out "..\export\副歌试片.mp4"
node export.mjs stills --times 15.5,47.1,160.16 --out "D:\temp\codex\reverse-universe-render\stills"
node export.mjs stills --times -0.001 --out "D:\temp\codex\reverse-universe-render\cover"
```

`art.hpp` 控制场次、镜头与三语排字，`film.hlsl` 控制立体图形和材质，`render.cpp` 控制片头、片尾及封面。`verified.json` 记录交付版的码流、三语高亮与音频对齐抽检；如需要再次验证，可用 `uv run --with numpy --with scipy --with pillow python verify.py <成片.mp4> <原音频.mp3>`。
