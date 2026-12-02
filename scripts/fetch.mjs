// Fetch the pinned NetEase recording and the three LRC tracks; no account required.
import path from 'node:path';
import { root, assets, curl, alreadyValid, addAsset, verifyBytes, isMain } from './assets.mjs';

const referer = 'https://music.163.com/';
const audioKey = `music/${assets.id}.mp3`;

export function fetchAssets(mode = 'all') {
  if (!['all', 'music', 'lyric'].includes(mode)) throw Error('Usage: node scripts/fetch.mjs [all|music|lyric]');
  if (mode !== 'music') {
    const tracks = Object.entries({ ja: 'lrc', zh: 'tlyric', roma: 'romalrc' }).map(([lang, field]) => {
      const key = `lyric/${lang}.lrc`, file = path.join(root, key), spec = assets.files[key];
      return { field, key, file, spec, present: alreadyValid(file, spec) };
    });
    if (tracks.some(t => !t.present)) {
      const api = `${referer}api/song/lyric?id=${assets.id}&lv=-1&tv=-1&rv=-1&kv=-1`;
      const data = JSON.parse(curl('-L', '-e', referer, api).toString('utf8'));
      if (data.code !== 200) throw Error(`Lyric provider returned code ${data.code}`);
      // Validate the entire response before writing any missing track.
      for (const t of tracks) {
        if (typeof data[t.field]?.lyric !== 'string') throw Error(`Missing ${t.field} in the lyric response`);
        t.bytes = verifyBytes(Buffer.from(data[t.field].lyric), t.spec, t.key);
      }
      for (const t of tracks.filter(t => !t.present)) addAsset(t.file, t.bytes, t.spec);
    }
    console.log('Lyrics: ja / zh / roma match the release sources.');
  }
  if (mode !== 'lyric') {
    const file = path.join(root, audioKey), spec = assets.files[audioKey];
    if (!alreadyValid(file, spec)) {
      const entry = `${referer}song/media/outer/url?id=${assets.id}.mp3`;
      const location = curl('-e', referer, '-I', '-o', process.platform === 'win32' ? 'NUL' : '/dev/null',
        '-w', '%{redirect_url}', entry).toString('utf8').trim();
      const dest = new URL(location || entry, entry);
      if (!['http:', 'https:'].includes(dest.protocol) || !/(^|\.)(music\.163\.com|music\.126\.net)$/.test(dest.hostname))
        throw Error('Unexpected recording redirect: ' + dest.hostname);
      dest.protocol = 'https:';
      addAsset(file, curl('-L', '-e', referer, dest.href), spec);
    }
    console.log(`Audio: ${audioKey} matches the release recording.`);
  }
}

if (isMain(import.meta.url)) fetchAssets(process.argv[2]);
