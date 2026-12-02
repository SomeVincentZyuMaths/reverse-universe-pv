# 《リバースユニバース》候选音源实时探测

探测时间：2026-12-02T07:49:29.877Z。目标曲目：リバースユニバース / ナユタン星人；本地音频 ID：502455386。此处判断的是这些插件能为这首歌取得的候选流，不是对各平台全部曲库作结论。脚本只读取目录/播放元数据并对临时流 URL 运行 FFprobe，不保存音频文件，也不输出签名播放 URL。

判定标准沿用创作中心截图：Hi-Res 至少 24 bit / 48 kHz 无损；杜比需 E-AC-3、6/8 声道、48 kHz、至少 320 kbps。

## 实测结果

| 平台/路径 | 实测 | 结论 |
| --- | --- | --- |
| 酷狗 | 检查 4 个同名搜索项（最接近 189s 的 FLAC：リバースユニバース (Reverse Universe)；flac, 44100 Hz, 2 ch, 16 bit）；789b1295: HiRes err 20010; FLAC status 3<br>adba4a14: HiRes err 20010; FLAC status 2<br>c4b34208: HiRes err 20010; FLAC flac/44100Hz/16bit/2ch<br>8f1fb756: HiRes err 20010; FLAC status 3 | 本曲 Hi-Res：未发现符合流；杜比：未发现 Dolby/E-AC-3 音轨 |
| 网易云 | 搜索命中 リバースユニバース（ID 502455386；fee 0）；播放档：502455386: exhigh mp3 320002bps; 44100Hz/2ch | 现有 ID 最高返回 exhigh；Hi-Res：未发现符合流；杜比：未发现 |
| YouTube Music | 命中 リバースユニバース（190s，video OLba3xrhcTM），可用直连音频 5/5；audio/mp4; codecs="mp4a.40.5" 44100Hz/48454bps, audio/mp4; codecs="mp4a.40.2" 44100Hz/128220bps, audio/webm; codecs="opus" 48000Hz/66768bps, audio/webm; codecs="opus" 48000Hz/86324bps, audio/webm; codecs="opus" 48000Hz/164911bps | Hi-Res：实测流不符合；杜比：未发现符合流 |
| Spotube | Spotube 将曲库匹配结果解析到 YouTube 自适应音频；播放源与本次 YouTube Music 实测结果共用。 | 音源与 YouTube 相同；不提供独立 Hi-Res/杜比音轨 |
| Bilibili | 搜索命中 リバースユニバース（反转宇宙）【初音ミク & ナユタン星人】动态鼓谱（190s，BV1PXtmzhEeG）；播放 code 0；mp4a.40.2 97317bps; aac/48000Hz/2ch<br>mp4a.40.2 199361bps; aac/48000Hz/2ch<br>mp4a.40.2 65709bps; aac/48000Hz/2ch | 本次投稿 Hi-Res：未发现符合流；杜比：未发现符合流 |

## 结论与范围

本轮实测的《リバースユニバース》候选流中，Hi-Res：没有任何平台返回经 FFprobe 确认符合条件的流；杜比：没有任何平台返回符合 E-AC-3 多声道规格的流。酷狗虽有 FLAC 文件，但实测为 44.1 kHz / 16 bit；网易云返回 MP3；YouTube Music 返回 AAC/Opus；Bilibili 样本返回 AAC 立体声。

这只回答了当前候选曲目与当前可见流。它不代表这些平台的全部曲库、其他会员/登录态或地区。Bilibili 作为投稿目标可以接受 Hi-Res / 杜比规格音轨；但本次 B 站命中的动态鼓谱投稿不是原曲官方发行源，不能据此断言 B 站全站没有其他高规格版本。

Hi-Res 必须由实际无损 codec、采样率和位深共同证明；API 返回“FLAC”、码率、文件大小或质量标签本身不够。YouTube Music 公开检索到的本曲 5 条自适应直连流均为 AAC/Opus 有损编码。Spotube 使用 YouTube 音轨匹配路径，因此在该插件中没有独立高规格母带来源。

本次 Bilibili 命中的投稿是动态鼓谱视频，不是原曲官方发行音源；其播放流可测，但不能代表 Bilibili 上所有《リバースユニバース》投稿。搜索接口在重复请求后曾返回 HTTP 412，脚本会复用本轮先前成功搜索到的 BVID，并重新验证视频详情和音轨。匿名 YouTube Music 请求如果没有取得播放流，只报告访问受限，不推断该曲一定没有高规格文件。Spotube 是 YouTube 源解析器而非独立高保真服务。

复跑：`node scripts/probe/live-probe.mjs`（需要 Node.js、FFprobe、curl.exe 以及可访问各平台目录/播放 API 的网络）。不使用账号 Cookie；需要网络代理时，仅为当前命令临时设置 `HTTPS_PROXY`。
