import { fetchAssets } from './fetch.mjs';
import { fetchFonts } from './fonts.mjs';
import { rebuildTimeline } from './timeline.mjs';

try {
  fetchAssets();
  rebuildTimeline();
  fetchFonts();
  console.log('Ready. Try: node scripts/render.mjs v2 cover');
} catch (e) {
  console.error(`Setup failed: ${e.message}`);
  process.exitCode = 1;
}
