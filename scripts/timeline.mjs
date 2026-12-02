import fs from 'node:fs';
import path from 'node:path';
import { root, assets, verifyBytes, sha256, readJSON, isMain } from './assets.mjs';

function assert(ok, message) { if (!ok) throw Error(message); }
const compact = s => s.replace(/\s+/gu, '');
function lyricLines(lang) {
  const key = `lyric/${lang}.lrc`;
  const text = verifyBytes(fs.readFileSync(path.join(root, key)), assets.files[key], key).toString('utf8');
  return text.split(/\r?\n/).map(line => line.match(/^\[(\d+):(\d+\.\d+)\](.*)$/u))
    .filter(m => m && (+m[1] * 60 + +m[2]) >= 14 && m[3].trim()).map(m => m[3].trim());
}

// All lengths/positions are Unicode code points. Each cursor must exhaust its source line.
function cursor(source, label) {
  const chars = Array.from(source);
  let at = 0;
  return {
    take(n) {
      assert(Number.isInteger(n) && n > 0 && at + n <= chars.length, `${label}: invalid slice at ${at} + ${n}`);
      at += n;
      return chars.slice(at - n, at).join('');
    },
    done() { assert(at === chars.length, `${label}: ${chars.length - at} characters unused`); }
  };
}

function spaced(input, [length, ...spaces]) {
  const chars = Array.from(input.take(length));
  for (const pos of spaces) {
    assert(Number.isInteger(pos) && pos >= 0 && pos <= chars.length, `Invalid space position: ${pos}`);
    chars.splice(pos, 0, ' ');
  }
  return chars.join('');
}

function romanSource(raw, edits) {
  const vowels = { aa: 'ā', ii: 'ī', uu: 'ū', ou: 'ō', oo: 'ō' };
  const chars = Array.from(compact(raw.normalize('NFKC').toLowerCase()).replaceAll('、', ',').replaceAll('。', '.')
    .replace(/aa|ii|uu|ou|oo/g, k => vowels[k]));
  let limit = chars.length;
  for (const [at, remove, insert] of [...edits].reverse()) {
    assert(Number.isInteger(at) && Number.isInteger(remove) && at >= 0 && remove >= 0 && at + remove <= limit, 'Invalid romaji edit');
    chars.splice(at, remove, ...Array.from(insert));
    limit = at;
  }
  return chars.join('');
}

export function rebuildTimeline({ edited = false } = {}) {
  const timing = readJSON(path.join(root, 'pv/timing.json'));
  const tracks = ['ja', 'zh', 'roma'].map(lyricLines);
  assert(timing.schema === 1 && tracks.every(t => t.length === timing.rows.length), 'Timing/LRC row count or schema mismatch');
  const lines = timing.rows.map((r, i) => {
    const line = i + 1, sourceRomaji = tracks[2][i];
    const jp = cursor(compact(tracks[0][i]), `ja ${line}`), cn = cursor(compact(tracks[1][i]), `zh ${line}`);
    const ro = cursor(romanSource(sourceRomaji, r.roEdits), `romaji ${line}`);
    assert(r.ro.length === r.units.length && r.units.length, `Word count on line ${line}`);
    const words = r.units.map((group, j) => {
      const units = group.map(([start, end, n]) => {
        assert(Number.isInteger(start) && Number.isInteger(end) && end >= start, `Invalid time on line ${line}`);
        return [start, end, jp.take(n)];
      });
      return { ja: units.map(u => u[2]).join(''), ro: spaced(ro, r.ro[j]), start: units[0][0], end: units.at(-1)[1], units };
    });
    const zh = r.zh.map(([slice, on]) => {
      assert(on.length && on.every(k => Number.isInteger(k) && k >= 0 && k < words.length), `Invalid Chinese mapping on line ${line}`);
      return { text: spaced(cn, slice), on };
    });
    assert(words.every((_, j) => zh.some(z => z.on.includes(j))), `Missing Chinese highlight on line ${line}`);
    jp.done(); cn.done(); ro.done();
    return { line, start: words[0].start, end: words.at(-1).end, breakBefore: r.breakBefore, words, zh, sourceRomaji };
  });
  assert(lines.every((l, i) => !i || lines[i - 1].end <= l.start), 'Overlapping vocal lines');
  const bytes = Buffer.from(JSON.stringify({ ...timing.score, lines }, null, 2) + '\n');
  const digest = sha256(bytes), dest = path.join(root, 'pv/cues.json');
  if (!edited) assert(digest === assets.cuesSha256, `Rebuilt timeline: expected ${assets.cuesSha256}, got ${digest}`);
  const previous = fs.existsSync(dest) ? fs.readFileSync(dest) : null;
  if (!previous?.equals(bytes)) {
    assert(edited || !previous, `Existing ${dest} differs; move it aside first or intentionally regenerate with --edited.`);
    fs.writeFileSync(dest, bytes);
  }
  const words = lines.flatMap(l => l.words);
  console.log(`Timeline: ${lines.length} lines / ${words.length} words / ${words.flatMap(w => w.units).length} units; SHA-256 ${digest}`);
}

if (isMain(import.meta.url)) {
  if (process.argv.slice(2).some(x => x !== '--edited')) throw Error('Usage: node scripts/timeline.mjs [--edited]');
  rebuildTimeline({ edited: process.argv.includes('--edited') });
}
