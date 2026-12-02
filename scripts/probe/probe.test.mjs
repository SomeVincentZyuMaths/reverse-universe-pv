import test from 'node:test';
import assert from 'node:assert/strict';
import { assessAudioStream, scanPluginSources } from './probe.mjs';

test('accepts a lossless 24-bit 96 kHz stream as Hi-Res', () => {
  const result = assessAudioStream({ codec_name: 'flac', sample_rate: '96000', bits_per_raw_sample: '24', channels: 2 });
  assert.equal(result.hires.passes, true);
  assert.equal(result.dolby.passes, false);
});

test('does not treat a 44.1 kHz FLAC as meeting the upload Hi-Res threshold', () => {
  const result = assessAudioStream({ codec_name: 'flac', sample_rate: '44100', bits_per_raw_sample: '24', channels: 2 });
  assert.equal(result.hires.passes, false);
  assert.equal(result.hires.checks.acceptedCodec, true);
  assert.equal(result.hires.checks.sampleRate48k, false);
});

test('recognizes PCM codec variants when their measured bit depth and rate qualify', () => {
  const result = assessAudioStream({ codec_name: 'pcm_s24le', sample_rate: '48000', bits_per_sample: 24, channels: 2 });
  assert.equal(result.hires.passes, true);
});

test('requires E-AC-3, multichannel, 48 kHz, 320 kbps and Atmos metadata for Dolby', () => {
  const valid = assessAudioStream({ codec_name: 'eac3', profile: 'E-AC-3 JOC', sample_rate: '48000', channels: 6, bit_rate: '384000' });
  const noJoc = assessAudioStream({ codec_name: 'eac3', profile: 'E-AC-3', sample_rate: '48000', channels: 6, bit_rate: '384000' });
  assert.equal(valid.dolby.passes, true);
  assert.equal(noJoc.dolby.passes, false);
  assert.equal(noJoc.dolby.checks.eac3, true);
  assert.equal(noJoc.dolby.checks.atmosMarker, false);
});

test('rejects the current AAC stereo profile for both upload options', () => {
  const result = assessAudioStream({ codec_name: 'aac', profile: 'LC', sample_rate: '44100', channels: 2, bit_rate: '258491' });
  assert.equal(result.hires.passes, false);
  assert.equal(result.dolby.passes, false);
});

test('reports absent plugin checkouts without failing the scan', () => {
  const results = scanPluginSources('this-directory-does-not-exist');
  assert.equal(results.length, 5);
  assert.equal(results.every(result => !result.present), true);
});
