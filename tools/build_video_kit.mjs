// Builds public/video-kit.js from tools/video_kit_src.mjs (run from the repo root: node tools/build_video_kit.mjs).
import { build } from 'esbuild';
const r = await build({ entryPoints: ['tools/video_kit_src.mjs'], bundle: true, minify: true, format: 'iife', target: ['es2020'],
  outfile: 'public/video-kit.js', legalComments: 'inline', metafile: true });
console.log('video-kit.js', Object.values(r.metafile.outputs)[0].bytes, 'bytes');
