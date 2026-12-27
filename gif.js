/* Tiny standalone zero-dependency GIF89a animated encoder (pure JS).
 * Uses a fast 6×6×6 uniform RGB palette (216 colors) + standard LZW encoder.
 * Works 100% offline in Safari iPad, Chrome, Edge, Firefox, and Node.
 */
(function (global) {
  "use strict";

  // Build 256-entry RGB palette (first 216 = 6x6x6 cube, rest = grayscale ramp)
  function buildPalette() {
    const pal = new Uint8Array(256 * 3);
    let idx = 0;
    const levels = [0, 51, 102, 153, 204, 255];
    for (let r = 0; r < 6; r++) {
      for (let g = 0; g < 6; g++) {
        for (let b = 0; b < 6; b++) {
          pal[idx++] = levels[r];
          pal[idx++] = levels[g];
          pal[idx++] = levels[b];
        }
      }
    }
    for (let i = 0; i < 40; i++) {
      const v = Math.round((i / 39) * 255);
      pal[idx++] = v;
      pal[idx++] = v;
      pal[idx++] = v;
    }
    return pal;
  }

  const PALETTE = buildPalette();

  // Fast ordered quantization (slight Bayer 2x2 dither for smoother gradients)
  const BAYER = [0, 2, 3, 1];
  function rgbaToIndexed(rgba, width, height) {
    const out = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      const by = (y & 1) << 1;
      for (let x = 0; x < width; x++) {
        const pi = (rowOff + x) << 2;
        const d = (BAYER[by | (x & 1)] - 1.5) * 10;
        let r = rgba[pi] + d;
        let g = rgba[pi + 1] + d;
        let b = rgba[pi + 2] + d;
        r = r < 0 ? 0 : r > 255 ? 255 : r;
        g = g < 0 ? 0 : g > 255 ? 255 : g;
        b = b < 0 ? 0 : b > 255 ? 255 : b;
        const ri = Math.round((r / 255) * 5);
        const gi = Math.round((g / 255) * 5);
        const bi = Math.round((b / 255) * 5);
        out[rowOff + x] = ri * 36 + gi * 6 + bi;
      }
    }
    return out;
  }

  // Standard GIF LZW compressor (minCodeSize = 8)
  function lzwEncode(indexed, minCodeSize) {
    const clearCode = 1 << minCodeSize;
    const endCode = clearCode + 1;
    const out = [];

    let curByte = 0;
    let curBits = 0;
    let codeSize = minCodeSize + 1;
    let nextCode = endCode + 1;

    function writeBits(code, size) {
      curByte |= code << curBits;
      curBits += size;
      while (curBits >= 8) {
        out.push(curByte & 0xff);
        curByte >>= 8;
        curBits -= 8;
      }
    }

    let dict = new Int32Array(4096 * 256);
    function resetDict() {
      dict.fill(-1);
      codeSize = minCodeSize + 1;
      nextCode = endCode + 1;
    }

    // Use a fast Map for sparse transitions (smaller RAM footprint on iPad!)
    let table = new Map();
    function resetTable() {
      table.clear();
      codeSize = minCodeSize + 1;
      nextCode = endCode + 1;
    }
    // Unused Int32Array reference removed
    dict = null;

    writeBits(clearCode, codeSize);
    if (indexed.length > 0) {
      let prefix = indexed[0];
      for (let i = 1; i < indexed.length; i++) {
        const k = indexed[i];
        const key = (prefix << 8) | k;
        const found = table.get(key);
        if (found !== undefined) {
          prefix = found;
        } else {
          writeBits(prefix, codeSize);
          if (nextCode < 4096) {
            table.set(key, nextCode++);
            if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
          } else {
            writeBits(clearCode, codeSize);
            resetTable();
          }
          prefix = k;
        }
      }
      writeBits(prefix, codeSize);
    }
    writeBits(endCode, codeSize);
    if (curBits > 0) out.push(curByte & 0xff);
    return out;
  }

  function encodeGIF(frames, width, height, delayMs = 220) {
    const bytes = [];
    const pushStr = (s) => { for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i)); };
    const pushU16 = (v) => { bytes.push(v & 0xff, (v >> 8) & 0xff); };

    // Header
    pushStr("GIF89a");
    // Logical Screen Descriptor
    pushU16(width);
    pushU16(height);
    bytes.push(0xf7, 0x00, 0x00); // GCT flag=1, color res=7, sort=0, size=7 (256 colors)
    // Global Color Table
    for (let i = 0; i < PALETTE.length; i++) bytes.push(PALETTE[i]);

    // Netscape 2.0 Application Extension (infinite loop)
    bytes.push(0x21, 0xff, 0x0b);
    pushStr("NETSCAPE2.0");
    bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

    const delayCs = Math.max(2, Math.round(delayMs / 10));

    for (let fi = 0; fi < frames.length; fi++) {
      const rgba = frames[fi];
      const indexed = rgbaToIndexed(rgba, width, height);

      // Graphic Control Extension
      bytes.push(0x21, 0xf9, 0x04, 0x04); // dispose=1 (do not dispose)
      pushU16(delayCs);
      bytes.push(0x00, 0x00);

      // Image Descriptor
      bytes.push(0x2c);
      pushU16(0); pushU16(0);
      pushU16(width); pushU16(height);
      bytes.push(0x00); // no local color table

      // LZW Image Data
      const minCodeSize = 8;
      bytes.push(minCodeSize);
      const lzw = lzwEncode(indexed, minCodeSize);
      for (let i = 0; i < lzw.length; i += 255) {
        const chunkLen = Math.min(255, lzw.length - i);
        bytes.push(chunkLen);
        for (let j = 0; j < chunkLen; j++) bytes.push(lzw[i + j]);
      }
      bytes.push(0x00); // block terminator
    }

    bytes.push(0x3b); // Trailer
    return new Uint8Array(bytes);
  }

  function encodeCanvasesToBlob(canvases, delayMs = 220) {
    if (!canvases || !canvases.length) throw new Error("No frames for GIF");
    const w = canvases[0].width;
    const h = canvases[0].height;
    const frames = canvases.map((c) => c.getContext("2d").getImageData(0, 0, w, h).data);
    const data = encodeGIF(frames, w, h, delayMs);
    return new Blob([data], { type: "image/gif" });
  }

  global.BoothGIF = { encodeGIF, encodeCanvasesToBlob };
})(typeof window !== "undefined" ? window : globalThis);
