import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const readJSON = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
export const assets = readJSON(path.join(root, 'scripts/assets.json'));
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const isMain = url => !!process.argv[1] && url === pathToFileURL(path.resolve(process.argv[1])).href;

export function workBase() {
  const base = process.env.PV_WORK_DIR || (process.platform === 'win32' && fs.existsSync('D:/')
    ? 'D:/temp/codex/reverse-universe-pv' : path.join(os.tmpdir(), 'reverse-universe-pv'));
  return path.resolve(base, sha256(root).slice(0, 12));
}

export function verifyBytes(bytes, spec, name) {
  const hash = sha256(bytes);
  if (bytes.length !== spec.bytes || hash !== spec.sha256) {
    throw Error(`${name}: expected ${spec.bytes} bytes, SHA-256 ${spec.sha256}; got ${bytes.length} bytes, SHA-256 ${hash}`);
  }
  return bytes;
}

export function alreadyValid(file, spec) {
  if (!fs.existsSync(file)) return false;
  verifyBytes(fs.readFileSync(file), spec, file);
  return true;
}

export function addAsset(file, bytes, spec) {
  verifyBytes(bytes, spec, file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes, { flag: 'wx' });
}

export const curl = (...args) => execFileSync(process.platform === 'win32' ? 'curl.exe' : 'curl',
  ['-fsS', '--proto', '=https', '--proto-redir', '=https', '--connect-timeout', '12', '--max-time', '180', '--retry', '2', '--retry-all-errors', ...args],
  { maxBuffer: 40 * 1024 * 1024, windowsHide: true });
