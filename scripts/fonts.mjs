import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { root, readJSON, workBase, curl, alreadyValid, addAsset, verifyBytes, isMain } from './assets.mjs';

function pinnedFont(spec) {
  try {
    return verifyBytes(curl('-L', spec.source), spec, spec.source);
  } catch (e) {
    // Some networks cannot reach the raw-content host. Both routes address the same commit.
    const url = new URL(spec.source);
    if (url.hostname !== 'raw.githubusercontent.com') throw e;
    const [, owner, repo, ref, ...file] = url.pathname.split('/');
    const api = `https://api.github.com/repos/${owner}/${repo}/contents/${file.join('/')}?ref=${ref}`;
    console.warn(`Trying GitHub's contents endpoint for ${spec.file}.`);
    return verifyBytes(curl('-L', '-H', 'Accept: application/vnd.github.raw+json', api), spec, spec.file);
  }
}

function releaseFont(spec) {
  const base = workBase();
  fs.mkdirSync(base, { recursive: true });
  const directory = fs.mkdtempSync(path.join(base, 'download-'));
  const zip = path.join(directory, 'font.zip');
  try {
    const archive = spec.archive;
    let failure;
    for (const url of [archive.api, spec.source]) {
      try {
        curl('-L', '-H', 'Accept: application/octet-stream', '-o', zip, url);
        verifyBytes(fs.readFileSync(zip), archive, url);
        failure = undefined;
        break;
      } catch (e) { failure = e; }
    }
    if (failure) throw failure;
    // bsdtar reads this one member to stdout; no other archive paths are extracted.
    return execFileSync(process.platform === 'win32' ? 'tar.exe' : 'bsdtar', ['-xOf', zip, archive.member],
      { maxBuffer: spec.bytes + 1024 * 1024, windowsHide: true });
  } finally {
    fs.rmSync(zip, { force: true });
    fs.rmdirSync(directory);
  }
}

export function fetchFonts() {
  let fetched = 0, checked = 0;
  for (const edition of ['pv', 'pv-v2']) {
    const dir = path.join(root, edition, 'fonts');
    for (const spec of readJSON(path.join(dir, 'manifest.json'))) {
      const file = path.join(dir, spec.file);
      if (!alreadyValid(file, spec)) {
        console.log(`Downloading ${spec.file} ...`);
        addAsset(file, spec.archive ? releaseFont(spec) : pinnedFont(spec), spec);
        fetched++;
      }
      checked++;
    }
  }
  console.log(`Fonts and OFL notices: ${checked} checked, ${fetched} downloaded.`);
}

if (isMain(import.meta.url)) fetchFonts();
