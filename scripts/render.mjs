import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { root, workBase } from './assets.mjs';

const [edition, target, ...args] = process.argv.slice(2);
const help = 'Usage: node scripts/render.mjs v1|v2 film|preview|cover [--out FILE] [--work DIR] [--encoder h264_nvenc|libx264]';
if (process.argv.includes('--help')) { console.log(help); process.exit(0); }
if (!['v1', 'v2'].includes(edition) || !['film', 'preview', 'cover'].includes(target)) throw Error(help);
if (process.platform !== 'win32') throw Error('The renderer needs Windows (Direct3D 11 / DirectWrite).');
const { values: opt } = parseArgs({ args, options: {
  out: { type: 'string' }, work: { type: 'string' }, encoder: { type: 'string', default: 'h264_nvenc' },
  cxx: { type: 'string', default: 'g++' }, ffmpeg: { type: 'string', default: 'ffmpeg.exe' }
} });
if (!['h264_nvenc', 'libx264'].includes(opt.encoder)) throw Error(help);
if (!fs.existsSync(path.join(root, 'pv/cues.json'))) throw Error('Missing pv/cues.json. Run node scripts/setup.mjs first.');
const v2 = edition === 'v2';
const directory = path.join(root, v2 ? 'pv-v2' : 'pv');
const work = path.resolve(opt.work || path.join(workBase(), edition));
const suffix = v2 ? ' v2' : '';
const label = { film: '三语动态文字PV', preview: '副歌预览', cover: '封面' }[target];
const out = path.resolve(opt.out || path.join(root, 'export', `翻转宇宙 - ${label}${suffix}.${target === 'cover' ? 'jpg' : 'mp4'}`));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.mkdirSync(work, { recursive: true });
function run(exe, argv) {
  const proc = spawnSync(exe, argv, { stdio: 'inherit', windowsHide: true });
  if (proc.error) throw proc.error;
  if (proc.status !== 0) process.exit(proc.status || 1);
}
const common = ['--work', work, '--cxx', opt.cxx, '--ffmpeg', opt.ffmpeg];
const render = (...argv) => run(process.execPath, [path.join(directory, 'export.mjs'), ...argv, ...common]);
if (target === 'cover') {
  const stills = path.join(work, 'cover');
  render('stills', '--times', '-0.001', '--out', stills);
  const bitmap = path.join(stills, 'frame--00001.bmp');
  if (v2) {
    run('uv', ['run', '--no-project', '--with', 'pillow==13.0.0', 'python', '-B', path.join(root, 'scripts/cover.py'), bitmap, out]);
  } else {
    run(opt.ffmpeg, ['-nostdin', '-y', '-v', 'error', '-i', bitmap, '-frames:v', '1', '-q:v', '2', '-pix_fmt', 'yuvj444p', out]);
  }
} else {
  const excerpt = target === 'preview' ? ['--start', v2 ? '42.45' : '42.4', '--duration', v2 ? '27.35' : '12.6',
    '--width', '1280', '--height', '720', '--fps', v2 ? '60' : '30'] : [];
  render('film', ...excerpt, '--encoder', opt.encoder, '--out', out);
}
console.log(out);
