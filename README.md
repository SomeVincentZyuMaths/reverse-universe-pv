# 翻转宇宙 / リバースユニバース

ナユタン星人 feat. 初音ミク的三语动态文字 PV。罗马音、日文和简体中文随演唱逐词变色；中文按词义单独卡点，保留原译的语序。这个仓库收录 v1、Miku 配色的 v2、渲染器、字幕卡点和素材准备脚本。

**[下载 v2 正片、预览、封面和校验值](https://github.com/SomeVincentZyuMaths/reverse-universe-pv/releases/tag/v2.0.0)**

| 附件 | 规格 |
| --- | --- |
| [v2 正片](https://github.com/SomeVincentZyuMaths/reverse-universe-pv/releases/download/v2.0.0/reverse-universe-v2.mp4) | 1920×1080 · 60 fps · 03:09.08 · H.264 / AAC |
| [副歌预览](https://github.com/SomeVincentZyuMaths/reverse-universe-pv/releases/download/v2.0.0/reverse-universe-v2-preview.mp4) | 1280×720 · 60 fps · 27.35 秒（原曲 00:42.45–01:09.80） |
| [独立封面](https://github.com/SomeVincentZyuMaths/reverse-universe-pv/releases/download/v2.0.0/reverse-universe-v2-cover.jpg) | 1920×1080 · JPEG |

## 封面与 B 站投稿

| v1 封面 | v1 正片首帧 | v2 中文封面 |
| --- | --- | --- |
| ![v1 独立中文封面](docs/images/covers/v1-cover.jpg) | ![v1 正片首帧](docs/images/covers/v1-player-frame.png) | ![v2 独立中文封面](docs/images/covers/v2-cover-zh.jpg) |

### v2 English cover

![English cover for the Miku-themed v2 PV](docs/images/covers/v2-cover-en.jpg)

[![Bilibili 视频：BV1Mi1CzqE6L](https://img.shields.io/badge/Bilibili-观看视频-00A1D6?logo=bilibili&logoColor=white)](https://www.bilibili.com/video/BV1Mi1CzqE6L)

![Bilibili 播放页面截图](docs/images/covers/bilibili-v2-page.png)

v2 从 Miku 的公式服取青绿、银白、炭黑三色，把黑粉发饰、领带、袖套和「01」做成立体道具。00:46 起两枚发饰跟着词首翻面，镜头穿框；右上双天线旁的波形直接读取原曲音频。封面有独立排版。

## 在 Windows 上复现

需要 Windows 10/11（Direct3D 11、Direct2D、DirectWrite）、Node.js 20+、MinGW-w64 `g++`（含 Windows / DirectX 头文件及导入库）、FFmpeg、FFprobe，以及 Windows 自带的 `curl.exe` 和 `tar.exe`；这些工具需在 PATH 中。v2 的 JPEG 封面还需要 `uv`，首次使用时会准备 Python 和固定版本的 Pillow。无需 npm 安装依赖，也不用向系统安装字体。

```powershell
git clone https://github.com/SomeVincentZyuMaths/reverse-universe-pv.git
cd reverse-universe-pv
node scripts/setup.mjs
node scripts/render.mjs v2 cover
node scripts/render.mjs v2 preview
node scripts/render.mjs v2 film
```

默认使用 NVIDIA NVENC。没有 NVENC 时，使用 `node scripts/render.mjs v2 preview --encoder libx264`（正片同理）；画面渲染仍需 Windows 图形设备。导出到 `export/`，加 `--out "D:\Videos\my-preview.mp4"` 可另存。渲染时 `--work DIR` 指定专用编译、波形和中间帧目录；也可用 `PV_WORK_DIR` 设置准备和渲染的缓存根目录。有 D 盘时默认在 `D:\temp\codex\reverse-universe-pv` 下按工作副本分开，否则用系统临时目录。

`setup` 从[网易云音乐](https://music.163.com/song?id=502455386)获取指定录音及三轨 LRC，由切分和毫秒数据重建 `pv/cues.json`，再按清单下载字体。已有素材只校验，不重复下载；已有文件或上游内容的 SHA-256 不符时会报出文件名和两个哈希。网络不可用时，也可以将相同版本的素材放在清单指定的位置，再运行 `setup`。素材、工具和 Pillow 就绪后可离线渲染。改卡点的方法见[时间轴说明](docs/timing.md)。

运行 `node scripts/subtitles.mjs` 可从同一份卡点生成 `subtitles/` 下的中文、日文、罗马音及日文+罗马音 SRT。SRT 和生成脚本都纳入 Git；GitHub Linguist 原生识别 `.srt` 为 SubRip Text，仓库属性会将其计入语言统计。

在根目录运行 `node scripts/verify-exports.mjs export`，可将本地三件 v2 成品与发布附件的 SHA-256 比较。加 `--reference DIR` 可指定原版 `export/` 或下载的 Release 附件目录；对于哈希不一致的 MP4，脚本会另比 AAC 压缩数据、分辨率、帧数及全部解码画面的 PSNR。[公开克隆实测](docs/reproducibility.md)：封面逐字节一致，两份视频音轨完全一致，重渲染画面存在细微像素差异；Release 保留制作时的原件。

| 路径 | 内容 |
| --- | --- |
| [pv/](pv/) / [pv-v2/](pv-v2/) | 两版 C++ / HLSL 渲染器、字体来源与授权、成片验证报告 |
| [pv/timing.json](pv/timing.json) | 歌词分段、字音毫秒、翻译映射、节拍和强度包络；不含三轨歌词全文 |
| [scripts/](scripts/) | 下载音乐、LRC 和字体；重建时间轴、SRT 字幕；渲染正片、预览及封面 |
| [subtitles/](subtitles/) | v2 中文、日文、罗马音和双语 SRT 字幕 |
| `music/`、`lyric/*.lrc`、`pv/cues.json`、字体二进制、`export/` | 由本地准备或渲染产生，不进入 Git；成片放在 Release |

原曲《リバースユニバース》：作词、作曲 **ナユタン星人**，演唱 **初音ミク**。网易云中文翻译：**蛇骑士**，歌词贡献：**倒转的钟表**（[来源记录](lyric/credits.json)）。字体的 OFL 声明、固定来源和散列分别在 [v1 清单](pv/fonts/manifest.json) 与 [v2 清单](pv-v2/fonts/manifest.json)。
