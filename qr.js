/* Minimal standalone QR Code generator (Byte mode, ECC Level L/M, Versions 1-6).
 * Zero dependencies — renders crisp inline SVG directly on iPad Safari offline.
 */
(function (global) {
  "use strict";

  // Galois Field GF(256) with primitive polynomial 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  }
  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
  }
  function polyMul(p, q) {
    const out = new Uint8Array(p.length + q.length - 1);
    for (let i = 0; i < p.length; i++) {
      for (let j = 0; j < q.length; j++) out[i + j] ^= gfMul(p[i], q[j]);
    }
    return out;
  }
  function rsGenerator(degree) {
    let g = new Uint8Array([1]);
    for (let i = 0; i < degree; i++) g = polyMul(g, new Uint8Array([1, EXP[i]]));
    return g;
  }
  function rsRemainder(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const buf = new Uint8Array(data.length + ecLen);
    buf.set(data, 0);
    for (let i = 0; i < data.length; i++) {
      const coef = buf[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) buf[i + j] ^= gfMul(gen[j], coef);
      }
    }
    return buf.slice(data.length);
  }

  // Version specs for ECC Level M (1 block for v1-v3, 2 blocks for v4-v6)
  // [version, size, totalDataBytes, ecBytesPerBlock, blocks, alignPositions]
  const SPECS_M = [
    null,
    [1, 21, 16, 10, 1, []],
    [2, 25, 28, 16, 1, [6, 18]],
    [3, 29, 44, 26, 1, [6, 22]],
    [4, 33, 64, 18, 2, [6, 26]],
    [5, 37, 86, 24, 2, [6, 30]],
    [6, 41, 108, 16, 4, [6, 34]],
  ];

  // Format bits for ECC M (00) + mask 0..7, precomputed with BCH(15,5) & XOR 0x5412
  const FORMAT_M = [
    0x5412, 0x5125, 0x5e7c, 0x5b4b,
    0x45f9, 0x40ce, 0x4f97, 0x4aa0,
  ];

  function pickVersion(byteLen) {
    for (let v = 1; v < SPECS_M.length; v++) {
      // Byte mode header: 4 bits mode + 8 bits len (v1-v9) = 12 bits + 4 bits terminator
      const capacity = SPECS_M[v][2] - 2; // safe margin for header+length
      if (byteLen <= capacity) return SPECS_M[v];
    }
    return SPECS_M[SPECS_M.length - 1];
  }

  function encodeBytes(str) {
    const encoder = new TextEncoder();
    return encoder.encode(str);
  }

  function buildDataCodewords(bytes, totalDataBytes) {
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, 8); // Length (v1-v9)
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
    // Terminator (up to 4 zeros)
    const maxBits = totalDataBytes * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
    // Pad to byte boundary
    while (bits.length % 8 !== 0) bits.push(0);

    const out = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      out.push(b);
    }
    const pads = [0xec, 0x11];
    let pi = 0;
    while (out.length < totalDataBytes) {
      out.push(pads[pi++ % 2]);
    }
    return new Uint8Array(out);
  }

  function interleave(data, ecPerBlock, numBlocks) {
    const baseLen = Math.floor(data.length / numBlocks);
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let b = 0; b < numBlocks; b++) {
      const len = baseLen;
      const chunk = data.slice(offset, offset + len);
      offset += len;
      dataBlocks.push(chunk);
      ecBlocks.push(rsRemainder(chunk, ecPerBlock));
    }
    const out = [];
    for (let i = 0; i < baseLen; i++) {
      for (let b = 0; b < numBlocks; b++) out.push(dataBlocks[b][i]);
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (let b = 0; b < numBlocks; b++) out.push(ecBlocks[b][i]);
    }
    return out;
  }

  function createMatrix(size) {
    const m = Array.from({ length: size }, () => new Int8Array(size)); // 0=unset, 1=white, 2=black
    const fixed = Array.from({ length: size }, () => new Uint8Array(size));
    return { m, fixed };
  }

  function setFixed(ctx, r, c, dark) {
    if (r < 0 || c < 0 || r >= ctx.m.length || c >= ctx.m.length) return;
    ctx.m[r][c] = dark ? 2 : 1;
    ctx.fixed[r][c] = 1;
  }

  function drawFinder(ctx, top, left) {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        const dark = inOuter && (onBorder || inCore);
        setFixed(ctx, top + r, left + c, dark);
      }
    }
  }

  function drawAlignment(ctx, cr, cc) {
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const dist = Math.max(Math.abs(r), Math.abs(c));
        setFixed(ctx, cr + r, cc + c, dist !== 1);
      }
    }
  }

  function drawFormatBits(ctx, maskIdx) {
    const n = ctx.m.length;
    const fmt = FORMAT_M[maskIdx];
    const bit = (i) => ((fmt >> i) & 1) === 1;

    // Around top-left finder
    for (let i = 0; i <= 5; i++) setFixed(ctx, 8, i, bit(14 - i));
    setFixed(ctx, 8, 7, bit(8));
    setFixed(ctx, 8, 8, bit(7));
    setFixed(ctx, 7, 8, bit(6));
    for (let i = 0; i <= 5; i++) setFixed(ctx, 5 - i, 8, bit(5 - i));

    // Bottom-left and top-right copies
    for (let i = 0; i <= 6; i++) setFixed(ctx, n - 1 - i, 8, bit(14 - i));
    for (let i = 0; i <= 7; i++) setFixed(ctx, 8, n - 8 + i, bit(7 - i));
  }

  function maskBit(maskIdx, r, c) {
    switch (maskIdx) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function penaltyScore(m) {
    const n = m.length;
    let score = 0;
    // Rule 1: runs of same color
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (m[r][c] === m[r][c - 1]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (m[r][c] === m[r - 1][c]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = m[r][c];
        if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
      }
    }
    // Rule 4: dark ratio balance
    let dark = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) if (m[r][c] === 2) dark++;
    }
    const pct = (dark * 100) / (n * n);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function makeQRMatrix(text) {
    const bytes = encodeBytes(text);
    const [version, size, totalData, ecPerBlock, numBlocks, align] = pickVersion(bytes.length);
    const data = buildDataCodewords(bytes, totalData);
    const stream = interleave(data, ecPerBlock, numBlocks);

    const bits = [];
    for (let i = 0; i < stream.length; i++) {
      for (let b = 7; b >= 0; b--) bits.push((stream[i] >> b) & 1);
    }

    const base = createMatrix(size);
    drawFinder(base, 0, 0);
    drawFinder(base, 0, size - 7);
    drawFinder(base, size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setFixed(base, 6, i, i % 2 === 0);
      setFixed(base, i, 6, i % 2 === 0);
    }
    // Alignment patterns
    for (const r of align) {
      for (const c of align) {
        if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
        drawAlignment(base, r, c);
      }
    }
    // Dark module
    setFixed(base, 4 * version + 9, 8, true);

    // Reserve format area
    drawFormatBits(base, 0);

    // Place data bits in zig-zag
    let bi = 0;
    let dir = -1;
    let col = size - 1;
    while (col > 0) {
      if (col === 6) col--;
      for (let i = 0; i < size; i++) {
        const r = dir === -1 ? size - 1 - i : i;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (base.fixed[r][c]) continue;
          const v = bi < bits.length ? bits[bi++] : 0;
          base.m[r][c] = v ? 2 : 1;
        }
      }
      col -= 2;
      dir = -dir;
    }

    // Choose best mask
    let bestMask = 0;
    let bestScore = Infinity;
    let bestMatrix = null;
    for (let mask = 0; mask < 8; mask++) {
      const cand = {
        m: base.m.map((row) => new Int8Array(row)),
        fixed: base.fixed,
      };
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!cand.fixed[r][c] && maskBit(mask, r, c)) {
            cand.m[r][c] = cand.m[r][c] === 2 ? 1 : 2;
          }
        }
      }
      drawFormatBits(cand, mask);
      const s = penaltyScore(cand.m);
      if (s < bestScore) {
        bestScore = s;
        bestMask = mask;
        bestMatrix = cand.m;
      }
    }
    return bestMatrix;
  }

  function renderQRSvg(text, sizePx = 220, margin = 4) {
    const m = makeQRMatrix(text);
    const n = m.length;
    const total = n + margin * 2;
    let paths = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (m[r][c] === 2) {
          paths += `M${c + margin},${r + margin}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#FFFFFF"/><path d="${paths}" fill="#0F172A"/></svg>`;
  }

  global.BoothQR = { makeQRMatrix, renderQRSvg };
})(typeof window !== "undefined" ? window : globalThis);
