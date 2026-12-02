# 《リバースユニバース》候选音源实时探测

探测时间：2026-12-02T08:21:03.509Z。目标曲目：リバースユニバース / ナユタン星人；本地音频 ID：502455386。此处判断的是这些插件能为这首歌取得的候选流，不是对各平台全部曲库作结论。脚本只读取目录/播放元数据并对临时流 URL 运行 FFprobe，不保存音频文件，也不输出签名播放 URL。

判定标准沿用创作中心截图：Hi-Res 至少 24 bit / 48 kHz 无损；杜比需 E-AC-3、6/8 声道、48 kHz、至少 320 kbps。

## 实测结果

| 平台/路径 | 实测 | 结论 |
| --- | --- | --- |
| 酷狗 | 检查 4 个同名搜索项（最接近 189s 的 FLAC：リバースユニバース (Reverse Universe)；flac, 44100 Hz, 2 ch, 16 bit）；789b1295: HiRes err 20010; FLAC status 3<br>adba4a14: HiRes err 20010; FLAC status 2<br>c4b34208: HiRes err 20010; FLAC flac/44100Hz/16bit/2ch<br>8f1fb756: HiRes err 20010; FLAC status 3 | 本曲 Hi-Res：未发现符合流；杜比：未发现 Dolby/E-AC-3 音轨 |
| 网易云 | 搜索命中 リバースユニバース（ID 502455386；fee 0）；502455386: 插件weapi 999000→空响应体, 320000→空响应体, 192000→空响应体, 128000→空响应体；公开legacy API exhigh mp3 320002bps; 44100Hz/2ch | legacy最高档实测 exhigh；Hi-Res：未发现符合流；杜比：未发现 |
| YouTube Music | 命中 リバースユニバース（190s，video OLba3xrhcTM），可用直连音频 5/5；audio/mp4; codecs="mp4a.40.5" 44100Hz/48454bps, audio/mp4; codecs="mp4a.40.2" 44100Hz/128220bps, audio/webm; codecs="opus" 48000Hz/66768bps, audio/webm; codecs="opus" 48000Hz/86324bps, audio/webm; codecs="opus" 48000Hz/164911bps | Hi-Res：实测流不符合；杜比：未发现符合流 |
| Spotube | 按插件 WEB 搜索与匹配路径命中 ナユタン星人 - リバースユニバース (ft.初音ミク) OFFICIAL MUSIC VIDEO（NayutalieN Official / Nayutan Seijin，190s，video VyRrUt_lTGo，score 0.7000000000000001）；0/0 条直连音轨：VyRrUt_lTGo:LOGIN_REQUIRED(0条直连), HZ37eLNDCsE:LOGIN_REQUIRED(0条直连), f51IXkpasmE:LOGIN_REQUIRED(0条直连) | Hi-Res：本次候选未取得可测直连流；杜比：未发现符合流 |
| Bilibili | 搜索 HTTP 412，逐一检查 4 个匹配投稿最高可用音轨；リバースユニバース（反转宇宙）【初音ミク & ナユタン星人】动态鼓谱（看哦爱随风原创鼓谱，BV1PXtmzhEeG）：mp4a.40.2 97317bps; aac/48000Hz/2ch, mp4a.40.2 65709bps; aac/48000Hz/2ch, mp4a.40.2 199361bps; aac/48000Hz/2ch; FLAC字段=无; Dolby字段=无<br>【吉他/贝斯/TAB谱】リバースユニバース - ナユタン星人（中贰の拽魔女，BV1jC7G6VELf）：mp4a.40.2 91090bps; aac/48000Hz/2ch, mp4a.40.2 186465bps; aac/48000Hz/2ch, mp4a.40.2 65711bps; aac/48000Hz/2ch; FLAC字段=无; Dolby字段=无<br>【ニコカラ】リバースユニバース(feat.初音ミク)-ナユタン星人【on/off vocal】（ようら秋也，BV19GRJB7Eps）：mp4a.40.2 103860bps; aac/44100Hz/2ch, mp4a.40.2 174186bps; aac/44100Hz/2ch, mp4a.40.2 66169bps; aac/44100Hz/2ch; FLAC字段=无; Dolby字段=无<br>【gpt-6.2-astra】翻转宇宙 / リバースユニバース - ナユタン星人 / 奶油糖星人 (feat. 初音ミク / 初音未来) · 日文+罗马音+中文（拨无因果_，BV1Mi1CzqE6L）：mp4a.40.2 92026bps; aac/44100Hz/2ch, mp4a.40.2 65587bps; aac/44100Hz/2ch, mp4a.40.2 171797bps; aac/44100Hz/2ch; FLAC字段=无; Dolby字段=无 | Hi-Res：未发现符合流；杜比：未发现符合流 |

## 结论与范围

本轮实测的《リバースユニバース》候选流中，Hi-Res：没有任何平台返回经 FFprobe 确认符合条件的流；杜比：没有任何平台返回符合 E-AC-3 多声道规格的流。酷狗虽有 FLAC 文件，但实测为 44.1 kHz / 16 bit；网易云公开 legacy 接口返回 320 kbps MP3，而插件同款 weapi 档位请求均为空响应；YouTube Music 返回 AAC/Opus；Spotube 的三个最高匹配候选在匿名 VISIONOS 播放请求中均为 LOGIN_REQUIRED，未取得可测音轨；Bilibili 搜索到的 4 条匹配投稿均检查了 DASH 音轨及可用的 Dolby/FLAC 字段。

这只回答了当前候选曲目与当前可见流。它不代表这些平台的全部曲库、其他会员/登录态或地区。本次 B 站命中的动态鼓谱投稿不是原曲官方发行源，不能据此断言 B 站全站没有其他高规格版本。

Hi-Res 必须由实际无损 codec、采样率和位深共同证明；API 返回“FLAC”、码率、文件大小或质量标签本身不够。YouTube Music 公开检索到的本曲 5 条自适应直连流均为 AAC/Opus 有损编码。Spotube 探测复用了插件的 YouTube WEB 搜索、候选打分和 VISIONOS 播放客户端，以已知曲名、歌手、时长作为输入；插件源码仅选择 Opus/AAC itag，没有独立 FLAC 或 Dolby 音源路径。本轮匹配出的前三个候选均返回 LOGIN_REQUIRED，因此 Spotube 的具体音轨格式仍无法实测。

Bilibili 的判断覆盖本次公开搜索返回且标题含曲名的投稿，不代表全站所有相关投稿或登录/会员态。搜索接口受限时脚本使用先前成功命中的 BVID 作回退。酷狗 Hi-Res 请求和网易云插件同款 weapi 接口的匿名可用性也可能受账号/登录态限制：酷狗本次返回错误码 20010；网易云 weapi 返回空响应体，另一个公开接口只给出 MP3。以上都应理解为本轮匿名可取流的结论，不据此推断会员态永远没有更高规格母带。

复跑：`node scripts/probe/live-probe.mjs`（需要 Node.js、FFprobe、curl.exe 以及可访问各平台目录/播放 API 的网络）。不使用账号 Cookie；需要网络代理时，仅为当前命令临时设置 `HTTPS_PROXY`。
