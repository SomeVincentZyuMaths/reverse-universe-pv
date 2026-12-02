import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HIRES_CODECS = new Set(['alac', 'ape', 'dts', 'flac', 'mlp', 'mp4als', 'ralf', 'shorten', 'tak', 'wavpack', 'wmalossless']);
const SOURCE_SPECS = [
  { name: 'Bilibili', repo: 'lazer-plugin-bilibili', files: ['bili/stream.lua'] },
  { name: 'Kugou', repo: 'lazer-plugin-kugou', files: ['kgm/catalog.lua'] },
  { name: 'NetEase', repo: 'lazer-plugin-netease', files: ['ncm/config.lua', 'ncm/catalog.lua'] },
  { name: 'Spotube', repo: 'lazer-plugin-spotube', files: ['spotube/services/stream.lua'] },
  { name: 'YouTube Music', repo: 'lazer-plugin-youtube', files: ['ytm/parsers/stream.lua'] },
];

const number = value => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export function assessAudioStream(stream, referenceDuration = 0) {
  const codec = String(stream.codec_name ?? '').toLowerCase();
  const sampleRate = number(stream.sample_rate);
  const channels = number(stream.channels);
  const bitDepth = Math.max(number(stream.bits_per_raw_sample), number(stream.bits_per_sample));
  const bitRate = number(stream.bit_rate);
  const duration = number(stream.duration);
  const pcm = codec.startsWith('pcm_');
  const hiresCodec = HIRES_CODECS.has(codec) || pcm;
  const hiresChecks = {
    acceptedCodec: hiresCodec,
    sampleRate48k: sampleRate >= 48_000,
    bitDepth24: bitDepth >= 24,
  };
  const eac3 = codec === 'eac3';
  const atmosMarker = /\b(joc|atmos)\b/i.test(String(stream.profile ?? ''));
  const dolbyChecks = {
    eac3,
    surroundChannels: channels === 6 || channels === 8,
    sampleRate48k: sampleRate === 48_000,
    bitrate320k: bitRate >= 320_000,
    atmosMarker,
  };
  const fullLength = referenceDuration > 0 && duration > 0
    ? Math.abs(duration - referenceDuration) <= 0.5
    : null;
  return {
    codec, profile: String(stream.profile ?? ''), sampleRate, channels,
    channelLayout: String(stream.channel_layout ?? ''), bitDepth, bitRate, duration,
    hires: { passes: Object.values(hiresChecks).every(Boolean), checks: hiresChecks },
    dolby: { passes: Object.values(dolbyChecks).every(Boolean), checks: dolbyChecks },
    fullLength,
  };
}

export function probeFile(file, ffprobe = process.env.FFPROBE || 'ffprobe') {
  if (!fs.existsSync(file)) return { file, exists: false, streams: [], formatDuration: 0 };
  const args = [
    '-v', 'error', '-show_entries',
    'stream=codec_type,codec_name,profile,sample_rate,channels,channel_layout,bits_per_sample,bits_per_raw_sample,bit_rate,duration:format=duration,format_name',
    '-of', 'json', file,
  ];
  const result = spawnSync(ffprobe, args, { encoding: 'utf8', windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  if (result.error) throw new Error(`Cannot run ffprobe (${ffprobe}): ${result.error.message}`);
  if (result.status !== 0) throw new Error(`ffprobe failed for ${file}: ${(result.stderr || '').trim()}`);
  const data = JSON.parse(result.stdout);
  const formatDuration = number(data.format?.duration);
  return {
    file, exists: true, format: String(data.format?.format_name ?? ''), formatDuration,
    streams: (data.streams ?? []).filter(stream => stream.codec_type === 'audio')
      .map(stream => assessAudioStream(stream, formatDuration)),
  };
}

function has(text, pattern) { return pattern.test(text); }

export function scanPluginSources(pluginsRoot) {
  return SOURCE_SPECS.map(spec => {
    const found = spec.files.map(relative => {
      const file = path.join(pluginsRoot, spec.repo, ...relative.split('/'));
      return { relative, exists: fs.existsSync(file), text: fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '' };
    });
    const text = found.map(item => item.text).join('\n');
    const present = found.some(item => item.exists);
    const evidence = {
      flacMention: has(text, /flac/i),
      hiresTier: has(text, /hires/i),
      dolbyOrEac3Path: has(text, /dolby|atmos|eac3|e-ac-3/i),
      playbackUrlReturn: has(text, /url\s*=\s*(playUrl|util\.https\(url\)|selected\.url|chosen\.url)/i),
      advertisesSampleDepth: has(text, /bits?_?(per_?)?sample|sample_?rate|bit_?depth/i),
    };
    let finding;
    if (!present) {
      finding = '源码目录未找到，未检查。';
    } else if (spec.repo === 'lazer-plugin-kugou') {
      finding = evidence.hiresTier && evidence.flacMention
        ? '源码有 hires → FLAC 候选请求；返回播放 URL，码率字段由代码填入，未提供实际采样率/位深证明。'
        : '未发现明确 Hi-Res 档位。';
    } else if (spec.repo === 'lazer-plugin-bilibili') {
      finding = evidence.hiresTier && evidence.flacMention
        ? '源码可请求 FLAC/Hi-Res 播放流；未见 Dolby/E-AC-3 处理，也不验证流的实际位深/采样率。'
        : '未发现可验证的 Hi-Res 路径。';
    } else if (spec.repo === 'lazer-plugin-netease') {
      finding = '源码请求 original 无损档并回退至较低码率；未发现独立 Hi-Res 规格验证。';
    } else {
      finding = '源码选择 YouTube adaptive audio（Opus/AAC 等）播放流；未发现无损母带或 Dolby Atmos 制作/导出路径。';
    }
    return {
      name: spec.name, repo: spec.repo, files: found.map(({ relative, exists }) => ({ relative, exists })),
      present, evidence, finding,
    };
  });
}

function status(value) { return value ? '符合' : '不符合'; }
function yes(value) { return value ? '是' : '否'; }
function kbps(value) { return value > 0 ? `${(value / 1000).toFixed(1)} kbps` : '未报告'; }
function hz(value) { return value > 0 ? `${(value / 1000).toFixed(value % 1000 ? 3 : 0)} kHz` : '未报告'; }

export function buildReport({ media, sources, generatedAt = new Date().toISOString() }) {
  const lines = [
    '# Hi-Res / 杜比音源探测记录', '',
    `探测时间：${generatedAt}。此报告由仓库脚本生成；源码检查为静态只读扫描，不登录、不抓取播放链接、不下载第三方音频。`, '',
    '## 判定规则', '',
    '按创作中心上传页提示，Hi-Res 检查所列无损编码、采样率至少 48 kHz、位深至少 24 bit；杜比检查 E-AC-3、5.1/7.1（6/8 声道）、48 kHz、至少 320 kbps。为避免把普通 E-AC-3 当成 Atmos，本探测器还要求 FFprobe profile 含 JOC/Atmos 字样；这是额外的保守标记，不是截图中单列的上传阈值。时长偏差 0.5 秒以内仅作为本探测器的全长匹配启发式。',
    '',
    '## 本地音频探测', '',
    '| 文件 | 音轨 | Hi-Res | 杜比 | 编码/采样率/声道/位深/码率 | 时长 |',
    '| --- | --- | --- | --- | --- | --- |',
  ];
  for (const item of media) {
    const label = path.relative(PROJECT_ROOT, item.file).replaceAll('\\', '/') || path.basename(item.file);
    if (!item.exists) {
      lines.push(`| \`${label}\` | 缺失 | 未测 | 未测 | 文件不存在 | — |`);
      continue;
    }
    if (!item.streams.length) {
      lines.push(`| \`${label}\` | 无音轨 | 不符合 | 不符合 | 未发现音频流 | — |`);
      continue;
    }
    for (let index = 0; index < item.streams.length; index++) {
      const s = item.streams[index];
      const details = `${s.codec}${s.profile ? ` (${s.profile})` : ''}, ${hz(s.sampleRate)}, ${s.channels} ch ${s.channelLayout ? `(${s.channelLayout})` : ''}, ${s.bitDepth || '位深未报告'} bit, ${kbps(s.bitRate)}`;
      const duration = s.duration ? `${s.duration.toFixed(3)} s${s.fullLength === null ? '' : `；全长匹配：${yes(s.fullLength)}`}` : '未报告';
      lines.push(`| \`${label}\` | #${index + 1} | ${status(s.hires.passes)} | ${status(s.dolby.passes)} | ${details} | ${duration} |`);
    }
  }
  lines.push('', '## 插件源码扫描', '', '| 插件 | 关键源码 | 源码证据 | 结论 |', '| --- | --- | --- | --- |');
  for (const source of sources) {
    const state = source.present ? '已扫描' : '未找到';
    const fileNames = source.files.map(file => `\`${source.repo}/${file.relative}\``).join('<br>');
    const evidence = source.present
      ? `Hi-Res 档位：${yes(source.evidence.hiresTier)}；FLAC：${yes(source.evidence.flacMention)}；Dolby/E-AC-3：${yes(source.evidence.dolbyOrEac3Path)}；真实采样率/位深读取：${yes(source.evidence.advertisesSampleDepth)}`
      : '需要通过 `--plugins-dir` 指定五个插件的父目录后重跑。';
    lines.push(`| ${source.name} (${state}) | ${fileNames} | ${evidence} | ${source.finding} |`);
  }
  lines.push(
    '', '## 结果与后续路线', '',
    '这次检查只能证明本地文件的媒体参数，以及所列插件源码中存在何种请求/播放路径；它不证明特定歌曲在某个账号下可用，也不代表会员播放链接允许导出或再次投稿。',
    '',
    '针对《リバースユニバース》逐平台请求实际播放流并用 FFprobe 检查的实时结果，见 [`docs/live-audio-probe.md`](live-audio-probe.md)。该补充报告限定于本曲公开可见候选，不代表平台全部曲库。',
    '',
    '优先路线是取得确实符合 24-bit / 48-kHz 规格且有权用于投稿的原始音源，再以 FFprobe 复核并让渲染流程接受外部音频。Kugou 的 `hires` 与 Bilibili 的 FLAC 分支是源码中的候选入口，但接口返回播放流且未返回足够的位深/采样率证据。网易云 `original` 也必须以实际文件参数判断。',
    '',
    '杜比路线需要合法的 Atmos 母带或原始分轨，由合格的空间混音流程制作并输出 E-AC-3 JOC；单声道源/立体声 MP3 转码、升采样或伪造声道数不能生成真实 Atmos。当前扫描的插件没有 Dolby Atmos 制作或导出能力。',
    '',
    '单元测试：6 项覆盖 Hi-Res / Dolby 规格边界和无插件目录情形。复跑：`node --test scripts/probe/probe.test.mjs`，然后 `node scripts/probe/probe.mjs --plugins-dir "<五个插件仓库的父目录>" --report docs/pribe-hires-dolby.md`。如媒体文件不在默认位置，可重复传入 `--media "<文件路径>"`；FFprobe 可用 `--ffprobe "<ffprobe 可执行文件>"` 指定。',
    '',
  );
  return lines.join('\n');
}

function parseArgs(argv) {
  const options = { media: [], pluginsDir: '', report: '', ffprobe: process.env.FFPROBE || 'ffprobe' };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === '--media') options.media.push(argv[++index]);
    else if (arg === '--plugins-dir') options.pluginsDir = argv[++index] ?? '';
    else if (arg === '--report') options.report = argv[++index] ?? '';
    else if (arg === '--ffprobe') options.ffprobe = argv[++index] ?? options.ffprobe;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (options.media.some(value => !value)) throw new Error('--media requires a file path.');
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const mediaPaths = options.media.length ? options.media : [
    path.join(PROJECT_ROOT, 'music', '502455386.mp3'),
    path.join(PROJECT_ROOT, 'export', '翻转宇宙 - 三语动态文字PV v2.mp4'),
  ];
  const media = mediaPaths.map(file => probeFile(path.resolve(file), options.ffprobe));
  const sources = options.pluginsDir ? scanPluginSources(path.resolve(options.pluginsDir)) : [];
  const report = buildReport({ media, sources });
  if (options.report) {
    const output = path.resolve(options.report);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, report, 'utf8');
    console.log(`Wrote ${output}`);
  } else {
    console.log(report);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
