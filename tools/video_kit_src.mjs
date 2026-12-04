// Kabati video kit: trims a seller's video to the chosen 15 seconds and shrinks it, on the seller's phone.
// Built into public/video-kit.js by `node tools/build_video_kit.mjs`; the app loads it only when a seller adds a video.
// Uses the phone's own video encoder (WebCodecs) through the Mediabunny library (MPL-2.0, unmodified).
import { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, MP4, QTFF, WEBM, MATROSKA, canEncodeVideo } from 'mediabunny';

// l = light viewing copy, s = sharp viewing copy, i = Instagram-size copy. max = longest side in pixels.
const KINDS = { l: { max: 640, br: 560000 }, s: { max: 960, br: 1040000 }, i: { max: 1920, br: 3600000 } };
const even = n => Math.max(2, Math.round(n / 2) * 2);

async function can() {
  try {
    if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined') return false;
    return !!(await canEncodeVideo('avc', { width: 360, height: 640, bitrate: 560000 }));
  } catch (e) { return false; }
}

// Makes one copy. Resolves with { blob, w, h } or throws an Error whose .code is 'format' when this phone can't read the video.
async function make(file, start, end, kind, onProgress) {
  const K = KINDS[kind];
  const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF, WEBM, MATROSKA] });
  try {
    const vt = await input.getPrimaryVideoTrack();
    if (!vt || !(await vt.canDecode())) { const e = new Error('This phone can’t read that video.'); e.code = 'format'; throw e; }
    const sw = vt.displayWidth, sh = vt.displayHeight;
    const sc = Math.min(1, K.max / Math.max(sw, sh));
    const w = even(sw * sc), h = even(sh * sc);
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    const conv = await Conversion.init({
      input, output, trim: { start, end }, showWarnings: false,
      video: { codec: 'avc', width: w, height: h, fit: 'fill', bitrate: K.br, frameRate: 30, keyFrameInterval: 2 },
      audio: { discard: true },
    });
    if (!conv.isValid) { const e = new Error('This phone can’t prepare that video.'); e.code = 'format'; throw e; }
    if (onProgress) conv.onProgress = p => { try { onProgress(p); } catch (e) {} };
    await conv.execute();
    return { blob: new Blob([output.target.buffer], { type: 'video/mp4' }), w, h };
  } finally { try { input.dispose(); } catch (e) {} }
}

window.KBV = { can, make, v: 1 };
