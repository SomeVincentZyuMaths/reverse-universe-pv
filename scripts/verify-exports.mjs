import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { root } from './assets.mjs';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { reference: { type: 'string' } } });
if (positionals.length > 1) throw Error('Usage: node scripts/verify-exports.mjs [rendered-dir] [--reference original-dir]');
const rendered = path.resolve(positionals[0] || path.join(root, 'export'));
const local = { 'reverse-universe-v2.mp4': '翻转宇宙 - 三语动态文字PV v2.mp4',
  'reverse-universe-v2-preview.mp4': '翻转宇宙 - 副歌预览 v2.mp4', 'reverse-universe-v2-cover.jpg': '翻转宇宙 - 封面 v2.jpg' };
const sums = fs.readFileSync(path.join(root, 'release/v2.0.0.sha256'), 'utf8').trim().split(/\r?\n/);
const locate = (dir, name) => [local[name], name].map(s => path.join(dir, s)).find(p => fs.existsSync(p));
async function hash(file) {
  const h = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) h.update(chunk);
  return h.digest('hex');
}
const run = (tool, args) => execFileSync(tool, args, { encoding: 'utf8', maxBuffer: 12 * 1024 * 1024, windowsHide: true }).trim();
const probe = f => JSON.parse(run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
  'stream=codec_name,width,height,pix_fmt,r_frame_rate,nb_frames,duration', '-of', 'json', f])).streams[0];
const audioHash = f => run('ffmpeg', ['-nostdin', '-v', 'error', '-i', f, '-map', '0:a:0', '-c', 'copy', '-f', 'hash', '-hash', 'sha256', '-']);

for (const entry of sums) {
  const [expected, name] = entry.split(/\s+/);
  const target = locate(rendered, name);
  if (!target) { console.error(`${name}: missing`); process.exitCode = 1; continue; }
  const actual = await hash(target);
  const equal = actual === expected;
  console.log(`${name}: ${equal ? 'EXACT' : 'DIFFERENT'} ${actual}`);
  if (equal) continue;
  process.exitCode = 1;
  if (!values.reference || !name.endsWith('.mp4')) continue;
  const ref = locate(path.resolve(values.reference), name);
  if (!ref || await hash(ref) !== expected) throw Error(`Reference is missing or not the published file: ${name}`);
  const a = probe(ref), b = probe(target);
  const sameShape = JSON.stringify(a) === JSON.stringify(b);
  console.log('  video format/timing equal:', sameShape, 'reference:', a, 'rendered:', b);
  const origAudio = audioHash(ref), newAudio = audioHash(target);
  console.log('  AAC packet payloads equal:', origAudio === newAudio, origAudio, newAudio);
  if (!sameShape) continue;
  const rows = run('ffmpeg', ['-nostdin', '-v', 'error', '-i', ref, '-i', target, '-filter_complex_threads', '2',
    '-lavfi', '[0:v:0][1:v:0]psnr=stats_file=-:stats_version=2', '-an', '-f', 'null', '-']).split(/\r?\n/).filter(l => /^n:\d+/.test(l));
  if (rows.length !== +a.nb_frames) throw Error(`Only ${rows.length} of ${a.nb_frames} frames compared`);
  const field = (row, name) => row.match(new RegExp(`(?:^|\\s)${name}:([^\\s]+)`))[1];
  const exactFrames = rows.filter(row => field(row, 'psnr_avg') === 'inf').length;
  const minimum = Math.min(...rows.map(row => field(row, 'psnr_avg') === 'inf' ? Infinity : Number(field(row, 'psnr_avg'))));
  console.log(`  decoded YUV: ${exactFrames}/${rows.length} frames identical; lowest frame PSNR: ${minimum} dB`);
}
