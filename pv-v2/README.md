# 翻转宇宙 · Miku v2

ナユタン星人 × 初音ミク《リバースユニバース》三语动态文字 PV。[v2.0.0 Release](https://github.com/SomeVincentZyuMaths/reverse-universe-pv/releases/tag/v2.0.0) 提供正片（1920×1080、60 fps、03:09.08）、副歌预览（1280×720、60 fps，原曲 00:42.45 到 01:09.80）和独立排版的 1920×1080 JPEG 封面。原版仍用 `../pv/` 渲染。

## 画面与卡点

- Miku 青 `#39C5BB`、炭黑与银白构成主画面。银白场景改用深青高亮，黑粉双发饰保留粉色嵌边。主歌用青领带、带键盘和推子的袖套、上臂「01」、带麦杆的耳机；每种立体配件都由实体网格绘制。
- 第一次副歌两枚发饰在 00:46.04、00:46.69 分别翻面；00:47.56 镜头越过近框，银光沿边扫过。同一调度也跟随两次重唱的实际词首。物件在歌词之后绘制成背景层，穿孔时收敛到歌词外侧。
- 中文主歌为未来荧黑 SC 标准宽 Bold，副歌为无界黑，尾声（02:29.30 起）的四句为 Noto Serif SC SemiBold。英文字词用 Space Grotesk；日文维持 Zen Kaku Gothic New、Dela Gothic One 和 Shippori Mincho B1。变色继续使用 `../pv/cues.json` 的原始日文词组与中文词义对应关系，不要求翻译顺序与演唱顺序一致。
- 右上角双天线使用作者头像的天蓝 `#3DBEF0`。波形取自原音轨的 12 kHz 单声道 PCM，而非节拍能量。片头两个灯依次接通，01:03.14 触发流星回波，片尾熄灯。

## 工程和重新导出

Windows，使用 Node.js、MinGW-w64 `g++`、FFmpeg / FFprobe。默认 H.264 NVENC，也可用 `--encoder libx264`。v2 读取 `../music/502455386.mp3`、`../pv/cues.json` 和 `../pv/fonts/`。v2 新增的三个字库由清单按需下载至 `fonts/`，同目录保留授权；渲染时私有加载，无需系统安装。请保留两个工程目录的相对位置。

首次在仓库根目录运行 `node scripts/setup.mjs`，再运行 `node scripts/render.mjs v2 cover`、`node scripts/render.mjs v2 preview` 或 `node scripts/render.mjs v2 film` 即可导出。以下为需要自定义参数时的底层命令。

在本目录执行：

```powershell
node export.mjs film --out "..\export\翻转宇宙 - 三语动态文字PV v2.mp4"
node export.mjs film --start 42.45 --duration 27.35 --width 1280 --height 720 --fps 60 --out "..\export\翻转宇宙 - 副歌预览 v2.mp4"
node export.mjs stills --times -0.001 --out "D:\temp\codex\reverse-universe-miku-v2\cover"
uv run --no-project --with pillow==13.0.0 python -B ..\scripts\cover.py "D:\temp\codex\reverse-universe-miku-v2\cover\frame--00001.bmp" "..\export\翻转宇宙 - 封面 v2.jpg"
```

`art.hpp` 包含场次、色版与文字调度；`props.hpp` 和 `direction.inl` 控制配件与运镜；`film.hlsl` 绘制材质和光；`type-signal.inl` 控制译词和天线波形。编译产物及 PCM 默认写入 `D:\temp\codex\reverse-universe-miku-v2`，可以用 `--work` 指向其他专用工作目录。

## 成片验证

`verified.json` 为交付成片的实际结果。`verify.py` 会解码 H.264，按 188 个词组检查三轨高亮，并核验字体覆盖、四处音频互相关、抽查译词非活动部分与八帧实际波形。运行示例：

```powershell
uv run --with numpy --with pillow --with fonttools python -B verify.py "..\export\翻转宇宙 - 三语动态文字PV v2.mp4" "..\music\502455386.mp3" --report verified.json
```
