# v2：公开源码与原始交付件的对照

**封面能按字节复现。正片和副歌预览能从头渲染，音轨也按字节吻合，但重渲染的视频并非原 MP4 的逐字节副本。** [v2.0.0 Release](https://github.com/SomeVincentZyuMaths/reverse-universe-pv/releases/tag/v2.0.0) 使用原始交付文件，指纹见 [SHA-256 清单](../release/v2.0.0.sha256)。

2026-12-02 从 GitHub 匿名克隆公开版本 [`f275edf`](https://github.com/SomeVincentZyuMaths/reverse-universe-pv/commit/f275edfd3c4f031753e00153f12b2ca6314ed1bd)。克隆中没有原录音、三份 LRC、字体文件、已生成的时间轴、编译缓存或成片。运行 `setup` 后用同一份源码实际导出 `v2 cover`、`v2 preview` 和 `v2 film`，与制作目录 `export/` 里的原件比较。测试使用 Windows、GeForce RTX 3060（596.49）、GCC 15.2.0、FFmpeg `N-120214-g019ca5f013`、NVENC；封面使用 Pillow 13.0.0，JPEG quality 96、4:4:4、优化霍夫曼表。

| 文件 | 原件 / 本次重渲染（字节） | 文件 SHA-256 | 逐帧及音轨对照 |
| --- | ---: | --- | --- |
| 1920×1080 正片 | 224,637,160 / 224,673,332 | 不同 | 11,345 帧均参与比较；31 帧解码像素完全一致，最差帧 PSNR 52.97 dB；AAC 负载完全一致 |
| 1280×720 副歌预览 | 20,081,462 / 20,089,105 | 不同 | 1,641 帧均参与比较；45 帧解码像素完全一致，最差帧 PSNR 53.33 dB；AAC 负载完全一致 |
| 1920×1080 JPEG 封面 | 497,866 / 497,866 | **完全相同** | `18cefce541386512a7c777da5f6a1e90ed6a9f2f5b886e36939532eb19af7f3e` |

两个比较中的分辨率、60 fps 帧率、帧数和时长都一致。这里的 PSNR 是 8 位 YUV 解码画面的逐帧指标，越高表示像素误差越小；它不是文件或像素相同的证明。另做了一次编码前对照：同机、同一程序两次输出副歌的未压缩 RGB，在 1,641 帧中有 545 帧的 RGB 指纹不同。因此差异在有损编码前就可能出现，不能只归因于 NVENC 或 MP4 封装。这些数字描述这次运行，不是跨机器的承诺。

重建时间轴与制作版的 SHA-256 相同（54 句 / 188 词组 / 604 字音）。在重渲染的正片上，日文、中文和罗马音分别通过全部 188 个高亮检查；四处音频对齐抽检均为 0 ms，七处译词非活动区域、八处示波器抽检也通过。

复查命令（在仓库根目录执行；`--reference` 可指向原始 `export/` 或放有三个 Release 附件的目录）：

```powershell
node scripts/setup.mjs
node scripts/render.mjs v2 cover
node scripts/render.mjs v2 preview
node scripts/render.mjs v2 film
node scripts/verify-exports.mjs export --reference D:\path\to\originals
```

以上最后一条命令以文件哈希为通过标准。只要有一件不符，就返回退出码 `1`；视频逐帧和音轨的对照信息用来解释差异，不会把不一致改判通过。
