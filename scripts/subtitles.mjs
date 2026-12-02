import fs from 'node:fs';
import path from 'node:path';
import { root } from './assets.mjs';

const cueFile = path.join(root, 'pv/cues.json');
const outputDir = path.join(root, 'subtitles');

if (!fs.existsSync(cueFile)) {
  throw Error('Missing pv/cues.json. Run `node scripts/setup.mjs` first.');
}

const cues = JSON.parse(fs.readFileSync(cueFile, 'utf8').replace(/^\uFEFF/u, ''));
if (!Array.isArray(cues.lines) || cues.lines.length === 0) {
  throw Error(`${cueFile} has no timed lyric lines.`);
}

function timestamp(milliseconds) {
  if (!Number.isInteger(milliseconds) || milliseconds < 0) {
    throw Error(`Invalid subtitle timestamp: ${milliseconds}`);
  }
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor(milliseconds / 60_000) % 60;
  const seconds = Math.floor(milliseconds / 1_000) % 60;
  const millis = milliseconds % 1_000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

const tracks = {
  'reverse-universe-v2.zh-CN.srt': line => line.zh.map(part => part.text).join(''),
  'reverse-universe-v2.ja.srt': line => line.words.map(word => word.ja).join(''),
  'reverse-universe-v2.romaji.srt': line => line.words.map(word => word.ro).join(' '),
  'reverse-universe-v2.ja-romaji.srt': line => `${line.words.map(word => word.ja).join('')}\n${line.words.map(word => word.ro).join(' ')}`,
};

fs.mkdirSync(outputDir, { recursive: true });
for (const [filename, textForLine] of Object.entries(tracks)) {
  const blocks = cues.lines.map((line, index) => {
    if (!Number.isInteger(line.start) || !Number.isInteger(line.end) || line.end <= line.start) {
      throw Error(`Invalid cue range on lyric line ${index + 1}: ${line.start}–${line.end}`);
    }
    const text = textForLine(line);
    if (!text || /\r/u.test(text)) throw Error(`Empty or invalid text on lyric line ${index + 1}`);
    return `${index + 1}\r\n${timestamp(line.start)} --> ${timestamp(line.end)}\r\n${text}`;
  });
  const output = `${blocks.join('\r\n\r\n')}\r\n`;
  fs.writeFileSync(path.join(outputDir, filename), output, 'utf8');
  console.log(`${filename}: ${blocks.length} cues`);
}
