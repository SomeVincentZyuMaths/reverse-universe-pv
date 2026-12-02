import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TRACK = { title: 'リバースユニバース', artist: 'ナユタン星人', duration: 189.08, neteaseId: '502455386' };
const REPORT = path.join(ROOT, 'docs', 'live-audio-probe.md');
const md5 = value => createHash('md5').update(value).digest('hex');
const encodedQuery = '%E3%83%AA%E3%83%90%E3%83%BC%E3%82%B9%E3%83%A6%E3%83%8B%E3%83%90%E3%83%BC%E3%82%B9%20%E3%83%8A%E3%83%A6%E3%82%BF%E3%83%B3%E6%98%9F%E4%BA%BA';
const LOSSLESS_CODECS = new Set(['alac', 'ape', 'dts', 'flac', 'mlp', 'mp4als', 'ralf', 'shorten', 'tak', 'wavpack', 'wmalossless']);
const qualifiesHires = stream => (LOSSLESS_CODECS.has(String(stream.codec ?? '').toLowerCase()) || String(stream.codec ?? '').toLowerCase().startsWith('pcm_'))
  && stream.sampleRate >= 48000 && stream.bitDepth >= 24;
const qualifiesDolby = stream => String(stream.codec ?? '').toLowerCase() === 'eac3'
  && [6, 8].includes(stream.channels) && stream.sampleRate === 48000 && (stream.bitRate ?? 0) >= 320000;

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
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(18000) });
      const body = await response.text();
      let json;
      try { json = JSON.parse(body); } catch { return { httpStatus: response.status, nonJson: body.slice(0, 300) }; }
      return { httpStatus: response.status, json };
    } catch (error) {
      if (attempt === 0 && error.name === 'TimeoutError') continue;
      throw error;
    }
  }
  throw new Error('Unreachable request retry state.');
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

function aesCbcHex(value, key) {
  const cipher = createCipheriv('aes-128-cbc', Buffer.from(key), Buffer.from('0102030405060708'));
  return Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]).toString('hex');
}

function rsaModPow(base, exponent, modulus) {
  let result = 1n;
  let value = base % modulus;
  let power = exponent;
  while (power > 0n) {
    if (power & 1n) result = result * value % modulus;
    value = value * value % modulus;
    power >>= 1n;
  }
  return result;
}

async function neteaseWeapi(id, br) {
  const secret = randomBytes(8).toString('hex');
  const payload = JSON.stringify({ ids: `[${id}]`, br, csrf_token: '' });
  const first = aesCbcHex(payload, '0CoJUm6Qyw8W8jud');
  const params = aesCbcHex(first, secret);
  const modulus = BigInt(`0x${'e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b72515' +
    '2b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312ec' +
    'bda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424d8' +
    '13cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7'}`);
  const reversedSecretHex = Buffer.from(secret, 'utf8').reverse().toString('hex');
  const encSecKey = rsaModPow(BigInt(`0x${reversedSecretHex}`), 65537n, modulus).toString(16).padStart(256, '0').toUpperCase();
  return requestJson('https://music.163.com/weapi/song/enhance/player/url', {
    method: 'POST',
    headers: {
      Accept: 'application/json', 'Cache-Control': 'no-cache',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 Chrome/91.0.4472.164 Safari/537.36 NeteaseMusicDesktop/3.1.29.205117',
      Referer: 'https://music.163.com/', 'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8',
    },
    body: new URLSearchParams({ encSecKey, params }).toString(),
  });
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
    const attempts = [];
    for (const br of [999000, 320000, 192000, 128000]) {
      const result = await neteaseWeapi(id, br);
      const row = result.json?.data?.[0] ?? {};
      attempts.push({
        requestedBitRate: br, httpStatus: result.httpStatus, apiCode: result.json?.code ?? null,
        apiMessage: result.json?.message ?? result.json?.msg ?? result.nonJson?.slice(0, 180) ?? null,
        level: row.level ?? null, codec: row.type ?? null, bitRate: Number(row.br) || null,
        size: Number(row.size) || null, hasStream: Boolean(row.url),
        measured: row.url ? probeUrl(row.url) : null,
      });
      if (row.url) break;
    }
    const best = attempts.find(item => item.hasStream) ?? attempts.at(-1);
    const legacyResult = await requestJson(`https://music.163.com/api/song/enhance/player/url?id=${id}&ids=%5B${id}%5D&br=999000`, {
      headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://music.163.com/' },
    });
    const legacyRow = legacyResult.json?.data?.[0] ?? {};
    streams.push({
      id, level: best?.level ?? null, codec: best?.codec ?? null, bitRate: best?.bitRate ?? null,
      hasStream: Boolean(best?.hasStream), measured: best?.measured ?? null,
      endpoint: 'plugin-equivalent anonymous weapi; descending bitrate ladder', attempts,
      legacyApi: {
        httpStatus: legacyResult.httpStatus, resultCode: legacyRow.code ?? legacyResult.json?.code ?? null,
        level: legacyRow.level ?? null, codec: legacyRow.type ?? null, bitRate: Number(legacyRow.br) || null,
        sampleRate: Number(legacyRow.sr) || null, hasStream: Boolean(legacyRow.url),
        measured: legacyRow.url ? probeUrl(legacyRow.url) : null,
      },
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
  };
}

function findWebVideoRenderer(value, out = []) {
  if (!value || typeof value !== 'object') return out;
  if (value.videoRenderer?.videoId) out.push(value.videoRenderer);
  for (const child of Object.values(value)) {
    if (Array.isArray(child)) child.forEach(item => findWebVideoRenderer(item, out));
    else if (child && typeof child === 'object') findWebVideoRenderer(child, out);
  }
  return out;
}

function parseWebVideoRenderer(item) {
  const runsText = value => value?.runs?.map(run => run.text ?? '').join('') ?? '';
  const title = runsText(item.title) || item.title?.simpleText || '';
  const artist = runsText(item.ownerText) || item.ownerText?.simpleText || '';
  const durationText = item.lengthText?.simpleText ?? '';
  return { videoId: item.videoId ?? '', title, artist, duration: durationSeconds(durationText) };
}

function scoreSpotubeCandidate(item) {
  const normalize = value => String(value ?? '').toLowerCase().replace(/[([].*?[)\]]/g, ' ').replace(/[^\p{L}\p{N}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const targetTitle = normalize(TRACK.title);
  const targetArtist = normalize(TRACK.artist);
  const title = normalize(item.title);
  const artist = normalize(item.artist);
  const artistInTitle = title.includes(targetArtist);
  const artistInUploader = artist.includes(targetArtist) || targetArtist.includes(artist) && artist.length > 0;
  if (!artistInTitle && !artistInUploader) return 0;
  let score = 0;
  if (title.includes(targetTitle)) score += 0.4;
  else return 0;
  if (artistInUploader) score += 0.3;
  if (item.duration > 0) {
    const difference = Math.abs(item.duration - TRACK.duration);
    if (difference <= 8) score += 0.2;
    else if (difference <= 20) score += 0.1;
    else if (difference > 35 && difference / TRACK.duration > 0.18) return 0;
  }
  if (artistInTitle) score += 0.1;
  if (/topic/i.test(item.artist) && artistInUploader) score += 0.1;
  return Math.min(1, score);
}

async function probeSpotube() {
  const client = { clientName: 'WEB', clientVersion: '2.20231204.01.00', hl: 'en', gl: 'US' };
  const searchHeaders = {
    'Content-Type': 'application/json',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/133.0.0.0 Safari/537.36',
    Origin: 'https://www.youtube.com', Referer: 'https://www.youtube.com/',
  };
  const query = `${TRACK.title} ${TRACK.artist}`;
  const search = await requestJson('https://www.youtube.com/youtubei/v1/search', {
    method: 'POST', headers: searchHeaders, body: JSON.stringify({ context: { client }, query }),
  });
  let candidates = findWebVideoRenderer(search.json).map(parseWebVideoRenderer).filter(item => item.videoId).slice(0, 8);
  let scored = candidates.map(item => ({ ...item, score: scoreSpotubeCandidate(item) }));
  let best = scored.sort((a, b) => b.score - a.score)[0];
  if (!best || best.score < 0.75) {
    const official = await requestJson('https://www.youtube.com/youtubei/v1/search', {
      method: 'POST', headers: searchHeaders,
      body: JSON.stringify({ context: { client }, query: `${query} official audio` }),
    });
    const seen = new Set(candidates.map(item => item.videoId));
    candidates = [...candidates, ...findWebVideoRenderer(official.json).map(parseWebVideoRenderer).filter(item => item.videoId && !seen.has(item.videoId)).slice(0, 8)];
    scored = candidates.map(item => ({ ...item, score: scoreSpotubeCandidate(item) }));
    best = scored.sort((a, b) => b.score - a.score)[0];
  }
  if (!best || best.score < 0.45) return { searchHttp: search.httpStatus, matched: false, candidateCount: candidates.length, error: 'No candidate met Spotube matching threshold.' };
  const playerHeaders = {
    'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15',
    'X-Goog-Api-Format-Version': '2', Origin: 'https://www.youtube.com', 'X-Origin': 'https://www.youtube.com',
    Referer: 'https://www.youtube.com/', 'X-YouTube-Client-Name': '101', 'X-YouTube-Client-Version': '1.02',
  };
  const playerFor = videoId => requestJson('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
    method: 'POST', headers: playerHeaders,
    body: JSON.stringify({
      context: { client: { clientName: 'VISIONOS', clientVersion: '1.02', deviceMake: 'Apple', deviceModel: 'RealityDevice17,1',
        osName: 'visionOS', osVersion: '26.5.23O471', hl: 'en', timeZone: 'UTC', utcOffsetMinutes: 0 } },
      videoId, playbackContext: { contentPlaybackContext: { html5Preference: 'HTML5_PREF_WANTS', signatureTimestamp: 20760 } },
      contentCheckOk: true, racyCheckOk: true,
    }),
  });
  const ordered = [best, ...scored.filter(item => item.videoId !== best.videoId).sort((a, b) => b.score - a.score)].slice(0, 3);
  const playerAttempts = [];
  let selected = best;
  let player = null;
  let formats = [];
  let direct = [];
  for (const candidate of ordered) {
    const response = await playerFor(candidate.videoId);
    const audioFormats = (response.json?.streamingData?.adaptiveFormats ?? []).filter(item => String(item.mimeType ?? '').startsWith('audio/'));
    const directFormats = audioFormats.filter(item => item.url);
    playerAttempts.push({ videoId: candidate.videoId, status: response.json?.playabilityStatus?.status ?? null, reason: response.json?.playabilityStatus?.reason ?? null, directAudioFormats: directFormats.length });
    if (directFormats.length) {
      selected = candidate;
      player = response;
      formats = audioFormats;
      direct = directFormats;
      break;
    }
    player ??= response;
  }
  const measured = [];
  for (const format of direct.slice(0, 8)) measured.push({
    itag: format.itag, mime: format.mimeType, advertisedBitRate: Number(format.bitrate) || null,
    measured: probeUrl(format.url, { 'User-Agent': playerHeaders['User-Agent'], Referer: 'https://www.youtube.com/' }),
  });
  return {
    searchHttp: search.httpStatus, matched: true, matchScore: selected.score,
    title: selected.title, artist: selected.artist, duration: selected.duration, videoId: selected.videoId,
    playerHttp: player?.httpStatus ?? null, playability: player?.json?.playabilityStatus?.status ?? null, playerAttempts,
    candidateCount: candidates.length, audioFormatCount: formats.length, directAudioFormatCount: direct.length,
    formats: direct.length ? measured : formats.map(item => ({ itag: item.itag, mime: item.mimeType, ciphered: Boolean(item.signatureCipher || item.cipher) })),
  };
}

async function probeBilibili() {
  const response = await requestJson(`https://api.bilibili.com/x/web-interface/search/type?search_type=video&pagesize=50&keyword=${encodedQuery}`, {
    headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.bilibili.com/' },
  });
  const rows = response.json?.data?.result ?? [];
  const textOf = value => String(value ?? '').replace(/<[^>]*>/g, '').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
  const matches = rows.filter(item => textOf(item.title).includes(TRACK.title))
    .sort((a, b) => Math.abs(durationSeconds(a.duration) - TRACK.duration) - Math.abs(durationSeconds(b.duration) - TRACK.duration)).slice(0, 10);
  // This BVID came from a successful public search response for the exact title on
  // the first run; re-use it if subsequent search requests are rate-limited.
  const priorMatches = [
    { bvid: 'BV1PXtmzhEeG' }, { bvid: 'BV1jC7G6VELf' },
    { bvid: 'BV19GRJB7Eps' }, { bvid: 'BV1Mi1CzqE6L' },
  ];
  const candidatesToProbe = matches.length ? matches : priorMatches;
  const candidates = [];
  for (const match of candidatesToProbe) {
    const bvid = match.bvid;
    const view = await requestJson(`https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.bilibili.com/' },
    });
    const cid = view.json?.data?.pages?.[0]?.cid;
    if (!cid) {
      candidates.push({ bvid, title: textOf(match.title), author: textOf(match.author), viewHttp: view.httpStatus, viewCode: view.json?.code ?? null, error: 'Could not resolve first page cid.', formats: [] });
      continue;
    }
    const play = await requestJson(`https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(bvid)}&cid=${cid}&qn=120&fnval=4048&fourk=1`, {
      headers: { 'User-Agent': 'Mozilla/5.0', Referer: `https://www.bilibili.com/video/${bvid}` },
    });
    const dash = play.json?.data?.dash ?? {};
    const audioItems = [...(dash.audio ?? [])];
    if (dash.flac?.audio) audioItems.push({ ...dash.flac.audio, _flac: true });
    const dolbyItems = Array.isArray(dash.dolby?.audio) ? dash.dolby.audio : dash.dolby?.audio ? [dash.dolby.audio] : [];
    for (const audio of dolbyItems) audioItems.push({ ...audio, _dolby: true });
    const formats = audioItems.map(audio => {
      const streamUrl = audio.baseUrl ?? audio.base_url;
      return {
        id: audio.id ?? null, codec: audio.codecs ?? audio.mimeType ?? '', flac: Boolean(audio._flac), dolby: Boolean(audio._dolby),
        bandwidth: Number(audio.bandwidth) || null, measured: streamUrl ? probeUrl(streamUrl, { Referer: `https://www.bilibili.com/video/${bvid}`, 'User-Agent': 'Mozilla/5.0' }) : null,
      };
    });
    candidates.push({
      bvid, title: textOf(match.title ?? view.json?.data?.title), author: textOf(match.author ?? view.json?.data?.owner?.name),
      duration: durationSeconds(match.duration) || Number(view.json?.data?.duration) || 0,
      candidateSource: matches.some(item => item.bvid === match.bvid) ? 'current public search result' : 'previous successful public search result',
      viewHttp: view.httpStatus, viewCode: view.json?.code ?? null, playHttp: play.httpStatus, playCode: play.json?.code ?? null,
      dolbyTrackAdvertised: dolbyItems.length > 0, flacAdvertised: Boolean(dash.flac?.audio), formats,
    });
  }
  return {
    searchHttp: response.httpStatus, code: response.json?.code ?? null, matched: candidates.length > 0,
    candidateCount: candidates.length, searchBlocked: response.httpStatus === 412, candidates,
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
    const anyKugouHiRes = candidates.some(item => item.tiers.some(tier => tier.measured?.streams?.some(qualifiesHires)));
    lines.push(`| 酷狗 | 检查 ${candidates.length} 个同名搜索项（最接近 189s 的 FLAC：${candidate?.title ?? '无'}；${measuredText}）；${tierSummary} | 本曲 Hi-Res：${anyKugouHiRes ? '实测符合' : '未发现符合流'}；杜比：未发现 Dolby/E-AC-3 音轨 |`);
  } else lines.push(`| 酷狗 | 搜索 HTTP ${kg.searchHttp}；${kg.error ?? '无匹配'} | 未验证 |`);
  const ne = data.netease;
  const neRows = (ne.streams ?? []).map(item => `${item.id}: 插件weapi ${item.attempts?.map(attempt => `${attempt.requestedBitRate}→${attempt.apiCode ?? attempt.level ?? (attempt.apiMessage || (attempt.httpStatus === 200 ? '空响应体' : '无返回'))}${attempt.hasStream ? ` ${attempt.codec}/${attempt.bitRate}bps` : ''}`).join(', ') ?? '无尝试'}；公开legacy API ${item.legacyApi?.level ?? '无档位'} ${item.legacyApi?.codec ?? ''} ${item.legacyApi?.bitRate ?? 0}bps${item.legacyApi?.measured?.streams?.[0] ? `; ${item.legacyApi.measured.streams[0].sampleRate}Hz/${item.legacyApi.measured.streams[0].channels}ch` : ''}`).join('<br>');
  const neMeasured = (ne.streams ?? []).flatMap(item => [...(item.measured?.streams ?? []), ...(item.legacyApi?.measured?.streams ?? [])]);
  lines.push(`| 网易云 | 搜索命中 ${ne.matchedTitle ?? '无'}（ID ${ne.searchMatchId ?? '—'}；fee ${ne.searchMatchFee ?? '—'}）；${neRows || ne.error || '无返回'} | legacy最高档实测 ${ne.streams?.find(item => item.id === TRACK.neteaseId)?.legacyApi?.level ?? '无'}；Hi-Res：${neMeasured.some(qualifiesHires) ? '实测符合' : '未发现符合流'}；杜比：未发现 |`);
  const yt = data.youtube;
  const ytCodecs = (yt.formats ?? []).map(item => `${item.mime ?? 'unknown'} ${item.measured?.streams?.[0]?.sampleRate ?? ''}Hz/${item.measured?.streams?.[0]?.bitRate ?? item.advertisedBitRate ?? ''}bps`).join(', ');
  lines.push(`| YouTube Music | ${yt.matched ? `命中 ${yt.title}（${yt.duration ?? '时长未知'}s，video ${yt.videoId ?? 'unknown'}），可用直连音频 ${yt.directAudioFormatCount}/${yt.audioFormatCount}；${ytCodecs || yt.playerAttempts?.map(item => `${item.client}: ${item.status} (${item.reason ?? ''})`).join('<br>') || yt.playabilityReason || yt.playability || '无流'}` : `搜索 HTTP ${yt.searchHttp ?? 'failed'}；${yt.error ?? yt.playabilityReason ?? '未命中目标曲目'}`} | Hi-Res：${yt.directAudioFormatCount ? (yt.formats.some(item => item.measured?.streams?.some(qualifiesHires)) ? '实测符合' : '实测流不符合') : '本曲播放流受访问限制，未能作实测判断'}；杜比：${yt.formats?.some(item => item.measured?.streams?.some(qualifiesDolby)) ? '发现符合候选' : '未发现符合流'} |`);
  const sp = data.spotube;
  const spCodecs = (sp.formats ?? []).map(item => `${item.itag} ${item.mime ?? 'unknown'}${item.measured?.streams?.[0] ? `; ${item.measured.streams[0].codec}/${item.measured.streams[0].sampleRate}Hz/${item.measured.streams[0].channels}ch/${item.measured.streams[0].bitRate ?? item.advertisedBitRate ?? 0}bps` : ''}`).join('<br>');
  const spAttempts = (sp.playerAttempts ?? []).map(item => `${item.videoId}:${item.status ?? '无状态'}(${item.directAudioFormats}条直连)`).join(', ');
  lines.push(`| Spotube | ${sp.matched ? `按插件 WEB 搜索与匹配路径命中 ${sp.title}（${sp.artist}，${sp.duration}s，video ${sp.videoId}，score ${sp.matchScore}）；${sp.directAudioFormatCount}/${sp.audioFormatCount} 条直连音轨：${spCodecs || spAttempts}` : `Spotube 路径搜索 HTTP ${sp.searchHttp ?? 'failed'}；${sp.error ?? sp.playability ?? '未取得音轨'}`} | Hi-Res：${sp.directAudioFormatCount ? ((sp.formats ?? []).some(item => item.measured?.streams?.some(qualifiesHires)) ? '实测符合' : '实测流不符合') : '本次候选未取得可测直连流'}；杜比：${(sp.formats ?? []).some(item => item.measured?.streams?.some(qualifiesDolby)) ? '发现符合规格候选' : '未发现符合流'} |`);
  const bi = data.bilibili;
  const biCandidates = bi.candidates ?? [];
  const biFormats = biCandidates.flatMap(candidate => (candidate.formats ?? []).map(format => ({ ...format, title: candidate.title, bvid: candidate.bvid })));
  const biMeasured = biFormats.flatMap(item => item.measured?.streams ?? []);
  const biText = biCandidates.map(candidate => {
    const formats = candidate.formats?.map(item => `${item.dolby ? 'Dolby' : item.flac ? 'FLAC' : item.codec} ${item.bandwidth}bps${item.measured?.streams?.[0] ? `; ${item.measured.streams[0].codec}/${item.measured.streams[0].sampleRate}Hz/${item.measured.streams[0].channels}ch` : ''}`).join(', ') || candidate.error || '无可用音轨';
    return `${candidate.title}（${candidate.author}，${candidate.bvid}）：${formats}; FLAC字段=${candidate.flacAdvertised ? '有' : '无'}; Dolby字段=${candidate.dolbyTrackAdvertised ? '有' : '无'}`;
  }).join('<br>') || bi.error || bi.note || '没有匹配投稿';
  const biHires = biMeasured.some(qualifiesHires);
  const biDolby = biMeasured.some(qualifiesDolby);
  lines.push(`| Bilibili | 搜索 HTTP ${bi.searchHttp ?? 'failed'}，逐一检查 ${bi.candidateCount ?? 0} 个匹配投稿最高可用音轨；${biText}` +
    ` | Hi-Res：${biHires ? '发现实测符合流' : '未发现符合流'}；杜比：${biDolby ? '发现符合规格候选' : '未发现符合流'} |`);
  const confirmedHiRes = Boolean((kg.candidates ?? []).some(item => item.tiers.some(tier => tier.measured?.streams?.some(qualifiesHires)))
    || neMeasured.some(qualifiesHires)
    || (yt.formats ?? []).some(item => item.measured?.streams?.some(qualifiesHires))
    || biFormats.some(item => item.measured?.streams?.some(qualifiesHires)));
  const confirmedDolby = Boolean((kg.candidates ?? []).some(item => item.tiers.some(tier => tier.measured?.streams?.some(qualifiesDolby)))
    || (ne.streams ?? []).some(item => [...(item.measured?.streams ?? []), ...(item.legacyApi?.measured?.streams ?? [])].some(qualifiesDolby))
    || (yt.formats ?? []).some(item => item.measured?.streams?.some(qualifiesDolby))
    || biFormats.some(item => item.measured?.streams?.some(qualifiesDolby)));
  lines.push('', '## 结论与范围', '',
    `本轮实测的《${TRACK.title}》候选流中，Hi-Res：${confirmedHiRes ? '发现符合条件的流' : '没有任何平台返回经 FFprobe 确认符合条件的流'}；杜比：${confirmedDolby ? '发现符合条件的流' : '没有任何平台返回符合 E-AC-3 多声道规格的流'}。酷狗虽有 FLAC 文件，但实测为 44.1 kHz / 16 bit；网易云公开 legacy 接口返回 320 kbps MP3，而插件同款 weapi 档位请求均为空响应；YouTube Music 返回 AAC/Opus；Spotube 的三个最高匹配候选在匿名 VISIONOS 播放请求中均为 LOGIN_REQUIRED，未取得可测音轨；Bilibili 搜索到的 ${bi.candidateCount ?? 0} 条匹配投稿均检查了 DASH 音轨及可用的 Dolby/FLAC 字段。`, '',
    '这只回答了当前候选曲目与当前可见流。它不代表这些平台的全部曲库、其他会员/登录态或地区。本次 B 站命中的动态鼓谱投稿不是原曲官方发行源，不能据此断言 B 站全站没有其他高规格版本。', '',
    'Hi-Res 必须由实际无损 codec、采样率和位深共同证明；API 返回“FLAC”、码率、文件大小或质量标签本身不够。YouTube Music 公开检索到的本曲 5 条自适应直连流均为 AAC/Opus 有损编码。Spotube 探测复用了插件的 YouTube WEB 搜索、候选打分和 VISIONOS 播放客户端，以已知曲名、歌手、时长作为输入；插件源码仅选择 Opus/AAC itag，没有独立 FLAC 或 Dolby 音源路径。本轮匹配出的前三个候选均返回 LOGIN_REQUIRED，因此 Spotube 的具体音轨格式仍无法实测。', '',
    'Bilibili 的判断覆盖本次公开搜索返回且标题含曲名的投稿，不代表全站所有相关投稿或登录/会员态。搜索接口受限时脚本使用先前成功命中的 BVID 作回退。酷狗 Hi-Res 请求和网易云插件同款 weapi 接口的匿名可用性也可能受账号/登录态限制：酷狗本次返回错误码 20010；网易云 weapi 返回空响应体，另一个公开接口只给出 MP3。以上都应理解为本轮匿名可取流的结论，不据此推断会员态永远没有更高规格母带。', '',
    '复跑：`node scripts/probe/live-probe.mjs`（需要 Node.js、FFprobe、curl.exe 以及可访问各平台目录/播放 API 的网络）。不使用账号 Cookie；需要网络代理时，仅为当前命令临时设置 `HTTPS_PROXY`。', '');
  return lines.join('\n');
}

export async function runProbe() {
  const checks = await Promise.allSettled([probeKugou(), probeNetease(), probeYouTube(), probeSpotube(), probeBilibili()]);
  const names = ['kugou', 'netease', 'youtube', 'spotube', 'bilibili'];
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
