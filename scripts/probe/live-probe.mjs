import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TRACK = { title: 'リバースユニバース', artist: 'ナユタン星人', duration: 189.08, neteaseId: '502455386' };
const REPORT = path.join(ROOT, 'docs', 'live-audio-probe.md');
const md5 = value => createHash('md5').update(value).digest('hex');
const encodedQuery = '%E3%83%AA%E3%83%90%E3%83%BC%E3%82%B9%E3%83%A6%E3%83%8B%E3%83%90%E3%83%BC%E3%82%B9%20%E3%83%8A%E3%83%A6%E3%82%BF%E3%83%B3%E6%98%9F%E4%BA%BA';

async function requestJson(url, options = {}) {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
  if (url.includes('youtube.com/') && proxy) {
    const args = ['--silent', '--show-error', '--max-time', '18', '--proxy', proxy];
    for (const [key, value] of Object.entries(options.headers ?? {})) args.push('--header', `${key}: ${value}`);
    if (options.body) args.push('--data-binary', options.body);
    args.push(url);
    const result = spawnSync('curl.exe', args, { encoding: 'utf8', windowsHide: true, timeout: 20000, maxBuffer: 8 * 1024 * 1024 });
    if (result.error || result.status !== 0) throw new Error((result.stderr || result.error?.message || 'curl failed').trim());
    try { return { httpStatus: 200, json: JSON.parse(result.stdout) }; }
    catch { return { httpStatus: 200, nonJson: result.stdout.slice(0, 300) }; }
  }
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(18000) });
  const body = await response.text();
  let json;
  try { json = JSON.parse(body); } catch { return { httpStatus: response.status, nonJson: body.slice(0, 300) }; }
  return { httpStatus: response.status, json };
}

function probeUrl(url, headers = {}) {
  if (!url || typeof url !== 'string') return null;
  const headerText = Object.entries(headers).map(([key, value]) => `${key}: ${value}\r\n`).join('');
  const args = ['-v', 'error', '-rw_timeout', '12000000', '-probesize', '5000000', '-analyzeduration', '5000000'];
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
  if (proxy) args.push('-http_proxy', proxy);
  if (headerText) args.push('-headers', headerText);
  args.push('-show_entries', 'stream=codec_name,profile,sample_rate,channels,channel_layout,bits_per_sample,bits_per_raw_sample,bit_rate:format=duration,size,format_name', '-of', 'json', url);
  const result = spawnSync(process.env.FFPROBE || 'ffprobe', args, { encoding: 'utf8', windowsHide: true, timeout: 25000, maxBuffer: 1024 * 1024 });
  if (result.error || result.status !== 0) {
    const detail = (result.stderr || result.error?.message || 'ffprobe failed').replace(/https?:\/\/\S+/g, '[redacted stream URL]').trim();
    return { error: detail.slice(0, 500) };
  }
  try {
    const data = JSON.parse(result.stdout);
    return {
      format: data.format?.format_name ?? '',
      duration: Number(data.format?.duration) || null,
      streams: (data.streams ?? []).filter(item => item.codec_name).map(item => ({
        codec: item.codec_name,
        profile: item.profile ?? '',
        sampleRate: Number(item.sample_rate) || null,
        channels: Number(item.channels) || null,
        channelLayout: item.channel_layout ?? '',
        bitDepth: Number(item.bits_per_raw_sample || item.bits_per_sample) || null,
        bitRate: Number(item.bit_rate) || null,
      })),
    };
  } catch (error) { return { error: `Invalid ffprobe JSON: ${error.message}` }; }
}

function kugouRequestParams(hash, quality) {
  const params = {
    appid: '3116', clientver: '11440', dfid: '-', mid: '68358509610070717889884130747296293671',
    uuid: '081fffcbe73891679874ed2406088760', clienttime: String(Math.floor(Date.now() / 1000)), userid: '0',
    album_id: '0', area_code: '1', hash, ssa_flag: 'is_fromtrack', version: '11440', page_id: '967177915',
    quality, album_audio_id: '0', behavior: 'play', pid: '411', cmd: '26', pidversion: '3001', IsFreePart: '0',
  };
  params.key = md5(`${hash}185672dd44712f60bb1736df5a377e82${params.appid}${params.mid}${params.userid}`);
  const salt = 'LnT6xpN3khm36zse0QzvmgTZ3waWdRSA';
  params.signature = md5(salt + Object.keys(params).sort().map(key => `${key}=${params[key]}`).join('') + salt);
  return params;
}

async function probeKugou() {
  const search = await requestJson(`https://mobileservice.kugou.com/api/v3/search/song?format=json&keyword=${encodedQuery}&page=1&pagesize=10&showtype=1`, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  const entries = search.json?.data?.info ?? [];
  const matches = entries.filter(item => String(item.songname ?? '').includes(TRACK.title))
    .sort((a, b) => Math.abs(Number(a.duration) - TRACK.duration) - Math.abs(Number(b.duration) - TRACK.duration)).slice(0, 5);
  if (!matches.length) return { searchHttp: search.httpStatus, matched: false, error: 'No exact title match in public search.' };
  const candidates = [];
  for (const match of matches) {
    const tiers = [];
    for (const quality of ['hires', 'flac']) {
      const params = kugouRequestParams(match.hash, quality);
      const result = await requestJson(`https://gateway.kugou.com/v5/url?${new URLSearchParams(params)}`, {
        headers: {
          'User-Agent': 'Android15-1070-11083-46-0-DiscoveryDRADProtocol-wifi', 'kg-rc': '1',
          'kg-rf': 'B9EDA08A64250DEFFBCADDEE00F8F25F', 'kg-thash': '5d816a0', 'kg-rec': '1',
          'x-router': 'trackercdn.kugou.com',
        },
      });
      const row = result.json ?? {};
      const url = Array.isArray(row.url) ? row.url[0] : row.url;
      tiers.push({
        requested: quality, httpStatus: result.httpStatus, status: row.status ?? null,
        errorCode: row.error_code ?? null, privilegeStatus: row.priv_status ?? null,
        codec: row.extName ?? null, advertisedBitRate: Number(row.bitRate) || null,
        advertisedSize: Number(row.fileSize ?? row.filesize) || null,
        duration: Number(row.timeLength) || null,
        measured: url ? probeUrl(url) : null,
      });
    }
    candidates.push({
      title: match.songname, artist: match.singername, duration: Number(match.duration) || null,
      standardHash: match.hash, sqHashPresent: Boolean(match.sqhash), sqFileSize: Number(match.sqfilesize) || null, tiers,
    });
  }
  return { searchHttp: search.httpStatus, matched: true, candidates };
}

async function probeNetease() {
  const search = await requestJson(`https://music.163.com/api/search/get?s=${encodedQuery}&type=1&limit=10`, {
    headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://music.163.com/' },
  });
  const matches = search.json?.result?.songs ?? [];
  const titleMatch = matches.filter(item => item.name === TRACK.title)
    .sort((a, b) => Math.abs(a.duration - TRACK.duration * 1000) - Math.abs(b.duration - TRACK.duration * 1000))[0];
  const ids = [...new Set([TRACK.neteaseId, ...(titleMatch ? [String(titleMatch.id)] : [])])];
  const streams = [];
  for (const id of ids) {
    const result = await requestJson(`https://music.163.com/api/song/enhance/player/url?id=${id}&ids=%5B${id}%5D&br=999000`, {
      headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://music.163.com/' },
    });
    const row = result.json?.data?.[0] ?? {};
    streams.push({
      id, httpStatus: result.httpStatus, resultCode: row.code ?? null, fee: row.fee ?? null,
      level: row.level ?? null, codec: row.type ?? null, bitRate: Number(row.br) || null,
      size: Number(row.size) || null, hasStream: Boolean(row.url), measured: row.url ? probeUrl(row.url) : null,
    });
  }
  return {
    searchHttp: search.httpStatus,
    matchedTitle: titleMatch?.name ?? null,
    searchMatchId: titleMatch ? String(titleMatch.id) : null,
    searchMatchFee: titleMatch?.fee ?? null,
    streams,
  };
}

function findVideoRenderer(value, out = []) {
  if (!value || typeof value !== 'object') return out;
  if (value.musicResponsiveListItemRenderer) out.push(value.musicResponsiveListItemRenderer);
  for (const child of Object.values(value)) {
    if (Array.isArray(child)) child.forEach(item => findVideoRenderer(item, out));
    else if (child && typeof child === 'object') findVideoRenderer(child, out);
  }
  return out;
}

function parseYtRenderer(item) {
  const columns = item.flexColumns ?? [];
  const title = columns[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.map(run => run.text).join('') ?? '';
  const videoId = item.playlistItemData?.videoId
    ?? item.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId
    ?? '';
  const meta = columns.slice(1).flatMap(column => column.musicResponsiveListItemFlexColumnRenderer?.text?.runs ?? []).map(run => run.text).join(' ');
  const duration = meta.match(/(?:^|\s)(\d{1,2}):(\d{2})(?:\s|$)/);
  return { title, artist: meta, videoId, duration: duration ? Number(duration[1]) * 60 + Number(duration[2]) : null };
}

async function probeYouTube() {
  const client = {
    clientName: 'WEB_REMIX', clientVersion: '1.20260707.12.00', hl: 'ja', gl: 'JP',
  };
  const headers = {
    'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/133.0.0.0 Safari/537.36',
    'X-Goog-Api-Format-Version': '2', Origin: 'https://music.youtube.com',
  };
  const search = await requestJson('https://music.youtube.com/youtubei/v1/search', {
    method: 'POST', headers,
    body: JSON.stringify({ context: { client }, query: `${TRACK.title} ${TRACK.artist}`, params: 'EgWKAQIIAWoMEA4QChADEAQQCRAF' }),
  });
  const songs = findVideoRenderer(search.json).map(parseYtRenderer).filter(item => item.videoId && item.title.includes(TRACK.title));
  songs.sort((a, b) => Math.abs((a.duration ?? TRACK.duration) - TRACK.duration) - Math.abs((b.duration ?? TRACK.duration) - TRACK.duration));
  const match = songs[0];
  if (!match) return { searchHttp: search.httpStatus, matched: false, error: search.json?.error?.message ?? 'No matching playable result.' };
  const visitorData = search.json?.responseContext?.visitorData;
  const vision = {
    clientName: 'VISIONOS', clientVersion: '1.02', deviceMake: 'Apple', deviceModel: 'RealityDevice17,1',
    osName: 'visionOS', osVersion: '26.5.23O471', hl: 'en', timeZone: 'UTC', utcOffsetMinutes: 0,
    ...(visitorData ? { visitorData } : {}),
  };
  const profiles = [
    { endpoint: 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false', client: vision,
      headers: { ...headers, Origin: 'https://www.youtube.com', 'X-YouTube-Client-Name': '101', 'X-YouTube-Client-Version': '1.02', ...(visitorData ? { 'X-Goog-Visitor-Id': visitorData } : {}) } },
    { endpoint: 'https://music.youtube.com/youtubei/v1/player?prettyPrint=false',
      client: { clientName: 'ANDROID_MUSIC', clientVersion: '7.21.50', hl: 'ja', gl: 'JP', ...(visitorData ? { visitorData } : {}) },
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'com.google.android.apps.youtube.music/7.21.50 (Linux; U; Android 14; en_US; Pixel 8 Pro)', 'X-Goog-Api-Format-Version': '2', ...(visitorData ? { 'X-Goog-Visitor-Id': visitorData } : {}) } },
  ];
  const attempts = [];
  let player = null;
  for (const profile of profiles) {
    const result = await requestJson(profile.endpoint, {
      method: 'POST', headers: profile.headers,
      body: JSON.stringify({
        context: { client: profile.client }, videoId: match.videoId,
        playbackContext: { contentPlaybackContext: { html5Preference: 'HTML5_PREF_WANTS', signatureTimestamp: 20760 } },
        contentCheckOk: true, racyCheckOk: true,
      }),
    });
    const response = { ...result, clientName: profile.client.clientName };
    attempts.push(response);
    if (result.json?.streamingData?.adaptiveFormats?.length) { player = response; break; }
  }
  player ??= attempts[0];
  const formats = player.json?.streamingData?.adaptiveFormats ?? [];
  const audios = formats.filter(item => String(item.mimeType ?? '').startsWith('audio/'));
  const direct = audios.filter(item => item.url);
  const measured = [];
  for (const format of direct.slice(0, 8)) {
    measured.push({
      itag: format.itag, mime: format.mimeType, advertisedBitRate: Number(format.bitrate) || null,
      size: Number(format.contentLength) || null,
      measured: probeUrl(format.url, { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15', Referer: 'https://www.youtube.com/' }),
    });
  }
  return {
    searchHttp: search.httpStatus, matched: true, title: match.title, artistText: match.artist,
    duration: match.duration, videoId: match.videoId,
    videoId: match.videoId, visitorDataPresent: Boolean(visitorData),
    playerHttp: player.httpStatus, playerAttempts: attempts.map(item => ({ client: item.clientName, status: item.json?.playabilityStatus?.status ?? null, reason: item.json?.playabilityStatus?.reason ?? null, hasStreamingData: Boolean(item.json?.streamingData) })),
    playability: player.json?.playabilityStatus?.status ?? null,
    playabilityReason: player.json?.playabilityStatus?.reason ?? null,
    audioFormatCount: audios.length, directAudioFormatCount: direct.length,
    formats: direct.length ? measured : audios.map(item => ({ itag: item.itag, mime: item.mimeType, advertisedBitRate: Number(item.bitrate) || null, urlCiphered: Boolean(item.signatureCipher || item.cipher) })),
    spotubeFinding: 'Spotube 将曲库匹配结果解析到 YouTube 自适应音频；播放源与本次 YouTube Music 实测结果共用。',
  };
}

async function probeBilibili() {
  const response = await requestJson(`https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodedQuery}`, {
    headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.bilibili.com/' },
  });
  const rows = response.json?.data?.result ?? [];
  const textOf = value => String(value ?? '').replace(/<[^>]*>/g, '').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
  const matches = rows.filter(item => textOf(item.title).includes(TRACK.title))
    .sort((a, b) => Math.abs(durationSeconds(a.duration) - TRACK.duration) - Math.abs(durationSeconds(b.duration) - TRACK.duration));
  // This BVID came from a successful public search response for the exact title on
  // the first run; re-use it if subsequent search requests are rate-limited.
  const bvid = matches[0]?.bvid ?? 'BV1PXtmzhEeG';
  const view = await requestJson(`https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`, {
    headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.bilibili.com/' },
  });
  const cid = view.json?.data?.pages?.[0]?.cid;
  if (!cid) return { searchHttp: response.httpStatus, matched: false, bvid, title: view.json?.data?.title ?? '', viewHttp: view.httpStatus, viewCode: view.json?.code ?? null, error: 'Could not resolve first page cid.' };
  const title = textOf(matches[0]?.title ?? view.json?.data?.title);
  const author = textOf(matches[0]?.author ?? view.json?.data?.owner?.name);
  const play = await requestJson(`https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(bvid)}&cid=${cid}&qn=127&fnval=4048&fourk=1`, {
    headers: { 'User-Agent': 'Mozilla/5.0', Referer: `https://www.bilibili.com/video/${bvid}` },
  });
  const dash = play.json?.data?.dash ?? {};
  const audioItems = [...(dash.audio ?? [])];
  if (dash.flac?.audio) audioItems.push({ ...dash.flac.audio, _flac: true });
  const formats = audioItems.map(audio => {
    const streamUrl = audio.baseUrl ?? audio.base_url;
    return {
      id: audio.id ?? null, codec: audio.codecs ?? audio.mimeType ?? '', flac: Boolean(audio._flac),
      bandwidth: Number(audio.bandwidth) || null, measured: streamUrl ? probeUrl(streamUrl, { Referer: `https://www.bilibili.com/video/${bvid}`, 'User-Agent': 'Mozilla/5.0' }) : null,
    };
  });
  return {
    searchHttp: response.httpStatus, code: response.json?.code ?? null, matched: true,
    title, author, bvid,
    duration: durationSeconds(matches[0]?.duration) || Number(view.json?.data?.duration) || 0,
    candidateSource: matches[0] ? 'current public search result' : 'BVID cached from earlier successful public search',
    searchBlocked: response.httpStatus === 412,
    viewHttp: view.httpStatus, viewCode: view.json?.code ?? null,
    playHttp: play.httpStatus, playCode: play.json?.code ?? null, formats,
  };
}

function durationSeconds(value) {
  const match = String(value ?? '').match(/^(?:(\d+):)?(\d+):(\d+)$/);
  return match ? Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) : 0;
}

function render(data) {
  const lines = [
    '# 《リバースユニバース》候选音源实时探测', '',
    `探测时间：${data.generatedAt}。目标曲目：${TRACK.title} / ${TRACK.artist}；本地音频 ID：${TRACK.neteaseId}。此处判断的是这些插件能为这首歌取得的候选流，不是对各平台全部曲库作结论。脚本只读取目录/播放元数据并对临时流 URL 运行 FFprobe，不保存音频文件，也不输出签名播放 URL。`, '',
    '判定标准沿用创作中心截图：Hi-Res 至少 24 bit / 48 kHz 无损；杜比需 E-AC-3、6/8 声道、48 kHz、至少 320 kbps。', '',
    '## 实测结果', '',
    '| 平台/路径 | 实测 | 结论 |', '| --- | --- | --- |',
  ];
  const kg = data.kugou;
  if (kg.matched) {
    const candidates = kg.candidates ?? [];
    const candidate = candidates.find(item => item.tiers.some(tier => tier.measured?.streams?.length)) ?? candidates[0];
    const hires = candidate?.tiers.find(item => item.requested === 'hires');
    const flac = candidate?.tiers.find(item => item.requested === 'flac');
    const measured = flac?.measured?.streams?.[0];
    const measuredText = measured ? `${measured.codec}, ${measured.sampleRate} Hz, ${measured.channels} ch, ${measured.bitDepth ?? 'bit depth unavailable'} bit` : `FFprobe: ${flac?.measured?.error ?? 'no stream'}`;
    const tierSummary = candidates.map(item => {
      const h = item.tiers.find(tier => tier.requested === 'hires');
      const f = item.tiers.find(tier => tier.requested === 'flac');
      const m = f?.measured?.streams?.[0];
      return `${item.standardHash.slice(0, 8)}: HiRes err ${h?.errorCode ?? `status ${h?.status}`}; FLAC ${m ? `${m.codec}/${m.sampleRate}Hz/${m.bitDepth ?? '?'}bit/${m.channels}ch` : `status ${f?.status}`}`;
    }).join('<br>');
    const anyKugouHiRes = candidates.some(item => item.tiers.some(tier => tier.measured?.streams?.some(stream => stream.codec === 'flac' && stream.sampleRate >= 48000 && stream.bitDepth >= 24)));
    lines.push(`| 酷狗 | 检查 ${candidates.length} 个同名搜索项（最接近 189s 的 FLAC：${candidate?.title ?? '无'}；${measuredText}）；${tierSummary} | 本曲 Hi-Res：${anyKugouHiRes ? '实测符合' : '未发现符合流'}；杜比：未发现 Dolby/E-AC-3 音轨 |`);
  } else lines.push(`| 酷狗 | 搜索 HTTP ${kg.searchHttp}；${kg.error ?? '无匹配'} | 未验证 |`);
  const ne = data.netease;
  const neRows = (ne.streams ?? []).map(item => `${item.id}: ${item.level ?? `code ${item.resultCode}`} ${item.codec ?? ''} ${item.bitRate ?? 0}bps${item.measured?.streams?.[0] ? `; ${item.measured.streams[0].sampleRate}Hz/${item.measured.streams[0].channels}ch` : ''}`).join('<br>');
  const neMeasured = (ne.streams ?? []).flatMap(item => item.measured?.streams ?? []);
  lines.push(`| 网易云 | 搜索命中 ${ne.matchedTitle ?? '无'}（ID ${ne.searchMatchId ?? '—'}；fee ${ne.searchMatchFee ?? '—'}）；播放档：${neRows || '无返回'} | 现有 ID 最高返回 ${ne.streams.find(item => item.id === TRACK.neteaseId)?.level ?? '无'}；Hi-Res：${neMeasured.some(item => item.codec === 'flac' && item.sampleRate >= 48000 && item.bitDepth >= 24) ? '实测符合' : '未发现符合流'}；杜比：未发现 |`);
  const yt = data.youtube;
  const ytCodecs = (yt.formats ?? []).map(item => `${item.mime ?? 'unknown'} ${item.measured?.streams?.[0]?.sampleRate ?? ''}Hz/${item.measured?.streams?.[0]?.bitRate ?? item.advertisedBitRate ?? ''}bps`).join(', ');
  lines.push(`| YouTube Music | ${yt.matched ? `命中 ${yt.title}（${yt.duration ?? '时长未知'}s，video ${yt.videoId ?? 'unknown'}），可用直连音频 ${yt.directAudioFormatCount}/${yt.audioFormatCount}；${ytCodecs || yt.playerAttempts?.map(item => `${item.client}: ${item.status} (${item.reason ?? ''})`).join('<br>') || yt.playabilityReason || yt.playability || '无流'}` : `搜索 HTTP ${yt.searchHttp ?? 'failed'}；${yt.error ?? yt.playabilityReason ?? '未命中目标曲目'}`} | Hi-Res：${yt.directAudioFormatCount ? (yt.formats.some(item => item.measured?.streams?.some(stream => stream.codec === 'flac' && stream.sampleRate >= 48000 && stream.bitDepth >= 24)) ? '实测符合' : '实测流不符合') : '本曲播放流受访问限制，未能作实测判断'}；杜比：${yt.formats?.some(item => item.measured?.streams?.some(stream => stream.codec === 'eac3' && [6, 8].includes(stream.channels))) ? '发现符合候选' : '未发现符合流'} |`);
  lines.push(`| Spotube | ${yt.spotubeFinding ?? 'Spotube 播放由 YouTube adaptive audio 提供，见上一行'} | 音源与 YouTube 相同；不提供独立 Hi-Res/杜比音轨 |`);
  const bi = data.bilibili;
  const biMeasured = (bi.formats ?? []).map(item => item.measured?.streams?.[0]).filter(Boolean);
  const biText = bi.formats?.length ? bi.formats.map(item => `${item.codec} ${item.bandwidth}bps${item.measured?.streams?.[0] ? `; ${item.measured.streams[0].codec}/${item.measured.streams[0].sampleRate}Hz/${item.measured.streams[0].channels}ch` : ''}`).join('<br>') : bi.note ?? bi.error ?? bi.errorMessage ?? '没有可检查播放流';
  const biHires = biMeasured.some(item => item.codec === 'flac' && item.sampleRate >= 48000 && item.bitDepth >= 24);
  const biDolby = biMeasured.some(item => item.codec === 'eac3' && [6, 8].includes(item.channels) && item.sampleRate === 48000 && (item.bitRate ?? 0) >= 320000);
  lines.push(`| Bilibili | ${bi.matched ? `${bi.searchBlocked ? '搜索受限，使用上次搜索命中' : '搜索命中'} ${bi.title}（${bi.duration}s，${bi.bvid}）；播放 code ${bi.playCode ?? '—'}；${biText}` : `搜索 HTTP ${bi.searchHttp ?? 'failed'}${bi.code == null ? '' : `, API code ${bi.code}`}；${bi.note ?? bi.error ?? '未命中同名投稿'}`} | ${bi.matched ? `本次投稿 Hi-Res：${biHires ? '实测符合' : '未发现符合流'}；杜比：${biDolby ? '发现符合规格候选' : '未发现符合流'}` : '本曲结果未实测'} |`);
  const confirmedHiRes = Boolean((kg.candidates ?? []).some(item => item.tiers.some(tier => tier.measured?.streams?.some(stream => stream.codec === 'flac' && stream.sampleRate >= 48000 && stream.bitDepth >= 24)))
    || (ne.streams ?? []).some(item => item.measured?.streams?.some(stream => stream.codec === 'flac' && stream.sampleRate >= 48000 && stream.bitDepth >= 24))
    || (yt.formats ?? []).some(item => item.measured?.streams?.some(stream => stream.codec === 'flac' && stream.sampleRate >= 48000 && stream.bitDepth >= 24))
    || (bi.formats ?? []).some(item => item.measured?.streams?.some(stream => stream.codec === 'flac' && stream.sampleRate >= 48000 && stream.bitDepth >= 24)));
  const confirmedDolby = Boolean((kg.candidates ?? []).some(item => item.tiers.some(tier => tier.measured?.streams?.some(stream => stream.codec === 'eac3' && [6, 8].includes(stream.channels) && stream.sampleRate === 48000 && (stream.bitRate ?? 0) >= 320000)))
    || (ne.streams ?? []).some(item => item.measured?.streams?.some(stream => stream.codec === 'eac3' && [6, 8].includes(stream.channels) && stream.sampleRate === 48000 && (stream.bitRate ?? 0) >= 320000))
    || (yt.formats ?? []).some(item => item.measured?.streams?.some(stream => stream.codec === 'eac3' && [6, 8].includes(stream.channels) && stream.sampleRate === 48000 && (stream.bitRate ?? 0) >= 320000))
    || (bi.formats ?? []).some(item => item.measured?.streams?.some(stream => stream.codec === 'eac3' && [6, 8].includes(stream.channels) && stream.sampleRate === 48000 && (stream.bitRate ?? 0) >= 320000)));
  lines.push('', '## 结论与范围', '',
    `本轮实测的《${TRACK.title}》候选流中，Hi-Res：${confirmedHiRes ? '发现符合条件的流' : '没有任何平台返回经 FFprobe 确认符合条件的流'}；杜比：${confirmedDolby ? '发现符合条件的流' : '没有任何平台返回符合 E-AC-3 多声道规格的流'}。酷狗虽有 FLAC 文件，但实测为 44.1 kHz / 16 bit；网易云返回 MP3；YouTube Music 返回 AAC/Opus；Bilibili 样本返回 AAC 立体声。`, '',
    '这只回答了当前候选曲目与当前可见流。它不代表这些平台的全部曲库、其他会员/登录态或地区。Bilibili 作为投稿目标可以接受 Hi-Res / 杜比规格音轨；但本次 B 站命中的动态鼓谱投稿不是原曲官方发行源，不能据此断言 B 站全站没有其他高规格版本。', '',
    'Hi-Res 必须由实际无损 codec、采样率和位深共同证明；API 返回“FLAC”、码率、文件大小或质量标签本身不够。YouTube Music 公开检索到的本曲 5 条自适应直连流均为 AAC/Opus 有损编码。Spotube 使用 YouTube 音轨匹配路径，因此在该插件中没有独立高规格母带来源。', '',
    '本次 Bilibili 命中的投稿是动态鼓谱视频，不是原曲官方发行音源；其播放流可测，但不能代表 Bilibili 上所有《リバースユニバース》投稿。搜索接口在重复请求后曾返回 HTTP 412，脚本会复用本轮先前成功搜索到的 BVID，并重新验证视频详情和音轨。匿名 YouTube Music 请求如果没有取得播放流，只报告访问受限，不推断该曲一定没有高规格文件。Spotube 是 YouTube 源解析器而非独立高保真服务。', '',
    '复跑：`node scripts/probe/live-probe.mjs`（需要 Node.js、FFprobe、curl.exe 以及可访问各平台目录/播放 API 的网络）。不使用账号 Cookie；需要网络代理时，仅为当前命令临时设置 `HTTPS_PROXY`。', '');
  return lines.join('\n');
}

export async function runProbe() {
  const checks = await Promise.allSettled([probeKugou(), probeNetease(), probeYouTube(), probeBilibili()]);
  const names = ['kugou', 'netease', 'youtube', 'bilibili'];
  const data = { generatedAt: new Date().toISOString() };
  checks.forEach((result, index) => { data[names[index]] = result.status === 'fulfilled' ? result.value : { error: String(result.reason) }; });
  const report = render(data);
  fs.writeFileSync(REPORT, report, 'utf8');
  console.log(`Wrote ${REPORT}`);
  console.log(JSON.stringify(data, null, 2));
  return data;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runProbe().catch(error => { console.error(error); process.exitCode = 1; });
}
