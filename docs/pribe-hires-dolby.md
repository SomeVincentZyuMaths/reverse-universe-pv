# Hi-Res / 杜比音源探测记录

探测时间：2026-12-02T07:50:08.422Z。此报告由仓库脚本生成；源码检查为静态只读扫描，不登录、不抓取播放链接、不下载第三方音频。

## 判定规则

按创作中心上传页提示，Hi-Res 检查所列无损编码、采样率至少 48 kHz、位深至少 24 bit；杜比检查 E-AC-3、5.1/7.1（6/8 声道）、48 kHz、至少 320 kbps。为避免把普通 E-AC-3 当成 Atmos，本探测器还要求 FFprobe profile 含 JOC/Atmos 字样；这是额外的保守标记，不是截图中单列的上传阈值。时长偏差 0.5 秒以内仅作为本探测器的全长匹配启发式。

## 本地音频探测

| 文件 | 音轨 | Hi-Res | 杜比 | 编码/采样率/声道/位深/码率 | 时长 |
| --- | --- | --- | --- | --- | --- |
| `music/502455386.mp3` | #1 | 不符合 | 不符合 | mp3, 44.100 kHz, 2 ch (stereo), 位深未报告 bit, 128.0 kbps | 189.081 s；全长匹配：是 |
| `export/翻转宇宙 - 三语动态文字PV v2.mp4` | #1 | 不符合 | 不符合 | aac (LC), 44.100 kHz, 2 ch (stereo), 位深未报告 bit, 258.5 kbps | 189.080 s；全长匹配：是 |

## 插件源码扫描

| 插件 | 关键源码 | 源码证据 | 结论 |
| --- | --- | --- | --- |
| Bilibili (已扫描) | `lazer-plugin-bilibili/bili/stream.lua` | Hi-Res 档位：是；FLAC：是；Dolby/E-AC-3：否；真实采样率/位深读取：否 | 源码可请求 FLAC/Hi-Res 播放流；未见 Dolby/E-AC-3 处理，也不验证流的实际位深/采样率。 |
| Kugou (已扫描) | `lazer-plugin-kugou/kgm/catalog.lua` | Hi-Res 档位：是；FLAC：是；Dolby/E-AC-3：否；真实采样率/位深读取：否 | 源码有 hires → FLAC 候选请求；返回播放 URL，码率字段由代码填入，未提供实际采样率/位深证明。 |
| NetEase (已扫描) | `lazer-plugin-netease/ncm/config.lua`<br>`lazer-plugin-netease/ncm/catalog.lua` | Hi-Res 档位：否；FLAC：是；Dolby/E-AC-3：否；真实采样率/位深读取：否 | 源码请求 original 无损档并回退至较低码率；未发现独立 Hi-Res 规格验证。 |
| Spotube (已扫描) | `lazer-plugin-spotube/spotube/services/stream.lua` | Hi-Res 档位：否；FLAC：否；Dolby/E-AC-3：否；真实采样率/位深读取：否 | 源码选择 YouTube adaptive audio（Opus/AAC 等）播放流；未发现无损母带或 Dolby Atmos 制作/导出路径。 |
| YouTube Music (已扫描) | `lazer-plugin-youtube/ytm/parsers/stream.lua` | Hi-Res 档位：否；FLAC：否；Dolby/E-AC-3：否；真实采样率/位深读取：否 | 源码选择 YouTube adaptive audio（Opus/AAC 等）播放流；未发现无损母带或 Dolby Atmos 制作/导出路径。 |

## 结果与后续路线

这次检查只能证明本地文件的媒体参数，以及所列插件源码中存在何种请求/播放路径；它不证明特定歌曲在某个账号下可用，也不代表会员播放链接允许导出或再次投稿。

针对《リバースユニバース》逐平台请求实际播放流并用 FFprobe 检查的实时结果，见 [`docs/live-audio-probe.md`](live-audio-probe.md)。该补充报告限定于本曲公开可见候选，不代表平台全部曲库。

优先路线是取得确实符合 24-bit / 48-kHz 规格且有权用于投稿的原始音源，再以 FFprobe 复核并让渲染流程接受外部音频。Kugou 的 `hires` 与 Bilibili 的 FLAC 分支是源码中的候选入口，但接口返回播放流且未返回足够的位深/采样率证据。网易云 `original` 也必须以实际文件参数判断。

杜比路线需要合法的 Atmos 母带或原始分轨，由合格的空间混音流程制作并输出 E-AC-3 JOC；单声道源/立体声 MP3 转码、升采样或伪造声道数不能生成真实 Atmos。当前扫描的插件没有 Dolby Atmos 制作或导出能力。

单元测试：6 项覆盖 Hi-Res / Dolby 规格边界和无插件目录情形。复跑：`node --test scripts/probe/probe.test.mjs`，然后 `node scripts/probe/probe.mjs --plugins-dir "<五个插件仓库的父目录>" --report docs/pribe-hires-dolby.md`。如媒体文件不在默认位置，可重复传入 `--media "<文件路径>"`；FFprobe 可用 `--ffprobe "<ffprobe 可执行文件>"` 指定。
