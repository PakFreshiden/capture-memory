/* High-Resolution 300 DPI Canvas Template Renderer (1200×1800 px = 4×6" Canon SELPHY CP800).
 * Strip templates (2×6") automatically duplicate left & right with a subtle cut line on the 4×6" print sheet,
 * AND also provide a crisp 600×1800 single-strip soft-file export for customer phones / IG Stories.
 */
(function (global) {
  "use strict";

  const FILTERS = [
    { id: "original", name: "Original", css: "none", tint: null },
    { id: "soft-film", name: "Soft Film", css: "contrast(0.95) brightness(1.04) saturate(1.12) sepia(0.14)", tint: "rgba(255, 224, 178, 0.08)" },
    { id: "y2k-cool", name: "Y2K Cool", css: "contrast(1.06) brightness(1.05) saturate(0.92) hue-rotate(-6deg)", tint: "rgba(120, 190, 255, 0.11)" },
    { id: "bw", name: "Classic B&W", css: "grayscale(1) contrast(1.18) brightness(1.03)", tint: null },
    { id: "vintage-green", name: "Nokia Green", css: "grayscale(0.75) sepia(0.35) hue-rotate(48deg) saturate(1.35) contrast(1.08)", tint: "rgba(122, 220, 82, 0.12)" },
    { id: "high-glow", name: "Bright Glow", css: "brightness(1.10) contrast(0.94) saturate(1.08)", tint: "rgba(255, 255, 255, 0.08)" },
  ];

  // Preload exact PNG overlays from f:\Project\Photobooth\ica (100% original artwork fidelity!)
  const OVERLAY_CACHE = {};
  const OVERLAY_READY_CBS = [];
  function loadOverlay(url) {
    if (OVERLAY_CACHE[url]) return OVERLAY_CACHE[url];
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      OVERLAY_READY_CBS.forEach((cb) => { try { cb(); } catch (e) {} });
    };
    img.src = url;
    OVERLAY_CACHE[url] = img;
    return img;
  }
  function onOverlayReady(cb) { OVERLAY_READY_CBS.push(cb); }

  const OVERLAY_URLS = {
    guts: "./assets/ica_guts_overlay.png",
    lace: "./assets/ica_lace_overlay.png",
    sour: "./assets/ica_sour_overlay.png",
  };
  Object.values(OVERLAY_URLS).forEach(loadOverlay);

  const TEMPLATES = [
    {
      id: "ica-guts-strip",
      name: "Annisa GUTS White",
      subtitle: "2×6 Original Artwork • 4 Foto",
      shots: 4,
      isStrip: true,
      accent: "#7c3aed",
      previewBg: "#f5f3ff",
      render: drawIcaGutsOverlay,
    },
    {
      id: "ica-sour-strip",
      name: "Annisa SOUR Scrapbook",
      subtitle: "2×6 Original Artwork • 4 Foto",
      shots: 4,
      isStrip: true,
      accent: "#a855f7",
      previewBg: "#b79fd6",
      render: drawIcaSourOverlay,
    },
    {
      id: "ica-lace-strip",
      name: "Annisa Purple Lace",
      subtitle: "2×6 Original Artwork • 4 Foto",
      shots: 4,
      isStrip: true,
      accent: "#d8b4fe",
      previewBg: "#7c5c9c",
      render: drawIcaLaceOverlay,
    },
    {
      id: "y2k-strip",
      name: "Y2K Cyber Blue",
      subtitle: "2×6 Strip • 4 Foto",
      shots: 4,
      isStrip: true,
      accent: "#60a5fa",
      previewBg: "linear-gradient(160deg, #98bddb 0%, #6b9ac4 50%, #8cb5d8 100%)",
      render: drawY2KStrip,
    },
    {
      id: "y2k-card",
      name: "Y2K Cyber Card",
      subtitle: "4×6 Postcard • 3 Foto",
      shots: 3,
      isStrip: false,
      accent: "#38bdf8",
      previewBg: "linear-gradient(160deg, #a7cbe6 0%, #5c8db8 60%, #92badb 100%)",
      render: drawY2KCard,
    },
    {
      id: "signal-strip",
      name: "Signal Bliss Hill",
      subtitle: "2×6 Strip • 3 Foto",
      shots: 3,
      isStrip: true,
      accent: "#84cc16",
      previewBg: "linear-gradient(180deg, #5d97e5 0%, #a5ccf6 45%, #659626 48%, #2c4a18 100%)",
      render: drawSignalStrip,
    },
    {
      id: "nokia-strip",
      name: "Retro Nokia LCD",
      subtitle: "2×6 Strip • 3 Foto",
      shots: 3,
      isStrip: true,
      accent: "#98e858",
      previewBg: "linear-gradient(180deg, #0d0d0d 0%, #0d0d0d 8%, #98e858 10%, #7ad342 90%, #0d0d0d 92%)",
      render: drawNokiaStrip,
    },
    {
      id: "terminal-card",
      name: "Retro Terminal",
      subtitle: "4×6 Postcard • 3 Foto",
      shots: 3,
      isStrip: false,
      accent: "#facc15",
      previewBg: "linear-gradient(180deg, #111111 0%, #111111 16%, #f6f5f0 17%, #eae7de 100%)",
      render: drawTerminalCard,
    },
  ];

  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawImageCover(ctx, img, x, y, w, h, filterObj, radius = 0, mirror = false) {
    ctx.save();
    if (radius > 0) {
      roundRect(ctx, x, y, w, h, radius);
      ctx.clip();
    } else {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
    }

    if (!img) {
      const g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, "#dbe4ee");
      g.addColorStop(1, "#b8c8d8");
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#475569";
      ctx.font = "bold 20px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("PHOTO SLOT", x + w / 2, y + h / 2);
      ctx.restore();
      return;
    }

    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const scale = Math.max(w / iw, h / ih);
    const sw = w / scale;
    const sh = h / scale;
    const sx = (iw - sw) / 2;
    const sy = (ih - sh) / 2;

    if (filterObj && filterObj.css && filterObj.css !== "none") {
      try {
        ctx.filter = filterObj.css;
      } catch (e) {}
    }

    if (mirror) {
      ctx.translate(x + w, y);
      ctx.scale(-1, 1);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    } else {
      ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    }

    ctx.filter = "none";
    if (filterObj && filterObj.tint) {
      ctx.fillStyle = filterObj.tint;
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
  }

  function drawBarcode(ctx, x, y, w, h, codeText, bg = "#ffffff", fg = "#0f172a") {
    ctx.save();
    ctx.fillStyle = bg;
    roundRect(ctx, x, y, w, h, 4);
    ctx.fill();
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const pattern = [2,1,3,1,2,4,1,2,3,1,2,2,3,1,1,3,2,1,4,2,1,2,3,1];
    const barAreaW = w - 18;
    const totalUnits = pattern.reduce((a, b) => a + b + 1, 0);
    const unit = barAreaW / totalUnits;
    let bx = x + 9;
    ctx.fillStyle = fg;
    for (let i = 0; i < pattern.length; i++) {
      const bw = pattern[i] * unit;
      ctx.fillRect(bx, y + 6, Math.max(1.5, bw), h - 24);
      bx += bw + unit;
    }
    ctx.font = "bold 12px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(codeText, x + w / 2, y + h - 4);
    ctx.restore();
  }

  function drawZebra(ctx, x, y, w, h) {
    ctx.save();
    roundRect(ctx, x, y, w, h, 4);
    ctx.clip();
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#1e293b";
    for (let i = -h; i < w + h; i += 16) {
      ctx.beginPath();
      ctx.moveTo(x + i, y);
      ctx.lineTo(x + i + 8, y);
      ctx.lineTo(x + i - h + 8, y + h);
      ctx.lineTo(x + i - h, y + h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 4);
    ctx.stroke();
    ctx.restore();
  }

  function drawBubble(ctx, cx, cy, r) {
    ctx.save();
    const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.08, cx, cy, r);
    g.addColorStop(0, "rgba(255,255,255,0.92)");
    g.addColorStop(0.55, "rgba(255,255,255,0.12)");
    g.addColorStop(1, "rgba(125,180,235,0.42)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function drawWireGlobe(ctx, cx, cy, r, stroke = "#475569") {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.5;
    ctx.fillStyle = "rgba(226,235,244,0.8)";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.45, r, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx - r * 0.85, cy - r * 0.48);
    ctx.lineTo(cx + r * 0.85, cy - r * 0.48);
    ctx.moveTo(cx - r * 0.85, cy + r * 0.48);
    ctx.lineTo(cx + r * 0.85, cy + r * 0.48);
    ctx.stroke();
    ctx.restore();
  }

  function drawY2KTitle(ctx, text, x, y, size, align = "center", maxWidth = null) {
    ctx.save();
    ctx.font = `italic 800 ${size}px "Segoe UI", "Trebuchet MS", Arial, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(15,23,42,0.4)";
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;
    ctx.lineWidth = Math.max(3, size * 0.08);
    ctx.strokeStyle = "#2c4a6e";
    if (maxWidth) ctx.strokeText(text, x, y, maxWidth);
    else ctx.strokeText(text, x, y);
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "#f8fafc";
    if (maxWidth) ctx.fillText(text, x, y, maxWidth);
    else ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawAeroFrame(ctx, x, y, w, h, img, labelNum, filterObj, mirror, showZebra) {
    ctx.save();
    // Outer metallic bevel shadow
    ctx.shadowColor = "rgba(15,23,42,0.28)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    const fg = ctx.createLinearGradient(x, y, x + w, y + h);
    fg.addColorStop(0, "#f8fafc");
    fg.addColorStop(0.5, "#d4e1ee");
    fg.addColorStop(1, "#a4bdd6");
    ctx.fillStyle = fg;
    roundRect(ctx, x, y, w, h, 26);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Inner photo slot
    const sx = x + 16;
    const sy = y + 16;
    const sw = w - 32;
    const sh = h - 52;
    drawImageCover(ctx, img, sx, sy, sw, sh, filterObj, 14, mirror);

    ctx.strokeStyle = "#4f6f91";
    ctx.lineWidth = 2.5;
    roundRect(ctx, sx, sy, sw, sh, 14);
    ctx.stroke();

    // REC dot & label
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(sx + 20, sy + 20, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 17px 'Courier New', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("REC", sx + 34, sy + 21);

    // Corner badge number
    ctx.fillStyle = "rgba(255,255,255,0.82)";
    roundRect(ctx, sx + sw - 46, sy + 9, 36, 24, 5);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 16px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText(labelNum, sx + sw - 28, sy + 22);

    // 4 metallic dots bottom-right
    for (let i = 0; i < 4; i++) {
      const dx = x + w - 28 - i * 20;
      const dy = y + h - 18;
      const dg = ctx.createLinearGradient(dx, dy - 6, dx, dy + 6);
      dg.addColorStop(0, "#ffffff");
      dg.addColorStop(1, "#7d96b0");
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(dx, dy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    if (showZebra) {
      drawZebra(ctx, x + w - 16, y + h / 2 - 54, 26, 108);
    }
    ctx.restore();
  }

  function drawGridOverlay(ctx, x, y, w, h, step = 48, color = "rgba(255,255,255,0.22)") {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    for (let gx = x; gx <= x + w; gx += step) {
      ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); ctx.stroke();
    }
    for (let gy = y; gy <= y + h; gy += step) {
      ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke();
    }
    ctx.restore();
  }

  // 1) Y2K Cyber Blue 2x6 Strip (600x1800)
  function drawY2KStrip(ctx, photos, opts) {
    const W = 600, H = 1800;
    const { filterObj, cfg, mirror } = opts;

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#98bddb");
    bg.addColorStop(0.5, "#6b9ac4");
    bg.addColorStop(1, "#8cb5d8");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    drawGridOverlay(ctx, 0, 0, W, H, 56, "rgba(255,255,255,0.24)");

    // Top chrome bar
    const cb = ctx.createLinearGradient(0, 0, 0, 62);
    cb.addColorStop(0, "#f8fafc");
    cb.addColorStop(0.55, "#cfdbe7");
    cb.addColorStop(1, "#a8bfd5");
    ctx.fillStyle = cb;
    ctx.fillRect(0, 0, W, 62);
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, 62); ctx.lineTo(W, 62); ctx.stroke();

    for (let i = 0; i < 3; i++) {
      const cx = 30 + i * 32;
      const dg = ctx.createLinearGradient(cx, 20, cx, 42);
      dg.addColorStop(0, "#ffffff"); dg.addColorStop(1, "#94a3b8");
      ctx.fillStyle = dg;
      ctx.beginPath(); ctx.arc(cx, 31, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#475569"; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.fillStyle = "#334155";
    ctx.font = "bold 17px 'Courier New', monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText("UI://STRIP_01", W - 24, 31);

    // Header title
    const tg = ctx.createLinearGradient(0, 62, 0, 190);
    tg.addColorStop(0, "rgba(255,255,255,0.5)");
    tg.addColorStop(1, "rgba(125,165,205,0.1)");
    ctx.fillStyle = tg;
    ctx.fillRect(0, 62, W, 128);
    drawY2KTitle(ctx, cfg.eventTitle || "PHOTOBOOTH", W / 2, 128, 64, "center", W - 40);

    // Meta pill row
    ctx.fillStyle = "#eaf2fb";
    roundRect(ctx, 28, 198, 224, 46, 23);
    ctx.fill();
    ctx.strokeStyle = "#4f6f91"; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 19px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText(cfg.openTime || "08.00–22.00", 140, 222);

    ctx.fillStyle = "rgba(255,255,255,0.68)";
    roundRect(ctx, 280, 202, 290, 38, 8);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 17px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText(cfg.eventSubtitle || "VOL. 01 // 2026", 425, 222);

    // 4 Photo frames
    const slotYs = [268, 608, 978, 1318];
    const slotH = 312;
    for (let i = 0; i < 4; i++) {
      drawAeroFrame(ctx, 32, slotYs[i], 536, slotH, photos[i], `0${i + 1}`, filterObj, mirror, i === 0 || i === 2);
    }

    // Overlapping pill between slot 2 & 3
    const pg = ctx.createLinearGradient(0, 906, 0, 996);
    pg.addColorStop(0, "#b8d3ea"); pg.addColorStop(0.6, "#6f9bc4"); pg.addColorStop(1, "#4d78a3");
    ctx.save();
    ctx.shadowColor = "rgba(15,23,42,0.35)"; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
    ctx.fillStyle = pg;
    roundRect(ctx, 136, 916, 328, 72, 36);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "#f8fafc"; ctx.lineWidth = 4; ctx.stroke();
    ctx.restore();
    drawY2KTitle(ctx, cfg.pillText || "RANDOM THINGY", W / 2, 953, 30, "center", 290);

    // Footer bar
    const ft = ctx.createLinearGradient(0, 1656, 0, H);
    ft.addColorStop(0, "rgba(255,255,255,0.16)");
    ft.addColorStop(1, "rgba(255,255,255,0.62)");
    ctx.fillStyle = ft;
    ctx.fillRect(0, 1656, W, H - 1656);
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 1656); ctx.lineTo(W, 1656); ctx.stroke();

    drawBubble(ctx, 355, 1664, 34);
    drawWireGlobe(ctx, 472, 1650, 28, "#ffffff");

    const footerLines = (cfg.footerText || "MEMORIES // NEXT IS NOW").split("//").map((s) => s.trim());
    drawY2KTitle(ctx, footerLines[0] + (footerLines.length > 1 ? " //" : ""), 28, 1708, 29, "left", 320);
    if (footerLines[1]) drawY2KTitle(ctx, footerLines[1], 28, 1748, 29, "left", 320);

    drawBarcode(ctx, 368, 1698, 206, 76, "5 051403 610883");
  }

  // 2) Y2K Cyber Blue 4x6 Postcard (1200x1800)
  function drawY2KCard(ctx, photos, opts) {
    const W = 1200, H = 1800;
    const { filterObj, cfg, mirror } = opts;

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#a7cbe6");
    bg.addColorStop(0.5, "#6b9ac4");
    bg.addColorStop(1, "#92badb");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    drawGridOverlay(ctx, 0, 0, W, H, 68, "rgba(255,255,255,0.22)");

    // Top chrome bar
    const cb = ctx.createLinearGradient(0, 0, 0, 74);
    cb.addColorStop(0, "#f8fafc"); cb.addColorStop(0.55, "#cfdbe7"); cb.addColorStop(1, "#a8bfd5");
    ctx.fillStyle = cb;
    ctx.fillRect(0, 0, W, 74);
    ctx.strokeStyle = "#64748b"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 74); ctx.lineTo(W, 74); ctx.stroke();

    for (let i = 0; i < 3; i++) {
      const cx = 42 + i * 38;
      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath(); ctx.arc(cx, 37, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#475569"; ctx.lineWidth = 2; ctx.stroke();
    }
    const winIcons = ["_", "□", "×"];
    for (let i = 0; i < 3; i++) {
      const bx = W - 154 + i * 44;
      ctx.fillStyle = "#e2e8f0";
      roundRect(ctx, bx, 19, 34, 34, 4);
      ctx.fill();
      ctx.strokeStyle = "#475569"; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = "#1e293b";
      ctx.font = "bold 20px monospace";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(winIcons[i], bx + 17, 36);
    }

    // Header
    drawY2KTitle(ctx, `${cfg.eventTitle || "PHOTOBOOTH"} // MEMORIES`, 46, 148, 60, "left", 880);
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    roundRect(ctx, W - 246, 122, 200, 50, 10);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 22px 'Courier New', monospace";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(cfg.eventSubtitle || "VOL. 01", W - 146, 148);

    // Open Time pill
    ctx.fillStyle = "#eaf2fb";
    roundRect(ctx, 46, 204, 370, 52, 26);
    ctx.fill();
    ctx.strokeStyle = "#4f6f91"; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 21px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText(`OPEN TIME ${cfg.openTime || "08.00–22.00"}`, 231, 231);

    // 2x2 Grid
    const gap = 36;
    const cw = (W - 92 - gap) / 2;
    const ch = 694;
    drawAeroFrame(ctx, 46, 290, cw, ch, photos[0], "01", filterObj, mirror, false);
    drawAeroFrame(ctx, 46 + cw + gap, 290, cw, ch, photos[1], "02", filterObj, mirror, true);
    drawAeroFrame(ctx, 46, 290 + ch + gap, cw, ch, photos[2], "03", filterObj, mirror, false);

    // Info Panel (bottom-right)
    const px = 46 + cw + gap;
    const py = 290 + ch + gap;
    ctx.save();
    ctx.shadowColor = "rgba(15,23,42,0.24)"; ctx.shadowBlur = 22; ctx.shadowOffsetY = 10;
    const ig = ctx.createLinearGradient(px, py, px, py + ch);
    ig.addColorStop(0, "#f8fafc"); ig.addColorStop(1, "#e2ebf4");
    ctx.fillStyle = ig;
    roundRect(ctx, px, py, cw, ch, 26);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 4; ctx.stroke();
    ctx.restore();

    // Rules Pill
    ctx.fillStyle = "#dce6f1";
    roundRect(ctx, px + 34, py + 34, cw - 68, 56, 28);
    ctx.fill();
    ctx.strokeStyle = "#4f6f91"; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = "#1e293b";
    ctx.font = "bold 22px 'Courier New', monospace";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(cfg.rulesTitle || "ABOUT US // RULES", px + cw / 2, py + 63);

    // Globe + Copy
    drawWireGlobe(ctx, px + 110, py + 210, 62, "#475569");
    ctx.fillStyle = "#1e293b";
    ctx.font = "bold 20px 'Courier New', monospace";
    ctx.textAlign = "left";
    const words = (cfg.rulesBody || "Strike a pose, capture the moment & scan the QR to save!").split(" ");
    let line = "";
    let ly = py + 158;
    for (const w of words) {
      const test = line + w + " ";
      if (ctx.measureText(test).width > cw - 230) {
        ctx.fillText(line.trim(), px + 196, ly);
        line = w + " ";
        ly += 28;
      } else {
        line = test;
      }
    }
    if (line.trim()) ctx.fillText(line.trim(), px + 196, ly);

    // Big tagline
    drawY2KTitle(ctx, "NEXT IS NOW", px + cw / 2, py + 410, 58, "center", cw - 60);

    // Bottom barcode + buttons
    drawBarcode(ctx, px + 36, py + 520, 290, 120, "0 065405 038651");
    ["ME", "OK"].forEach((lbl, idx) => {
      const by = py + 526 + idx * 62;
      const bgBtn = ctx.createLinearGradient(0, by, 0, by + 48);
      bgBtn.addColorStop(0, "#ffffff"); bgBtn.addColorStop(1, "#b8cde0");
      ctx.fillStyle = bgBtn;
      roundRect(ctx, px + 348, by, 140, 48, 24);
      ctx.fill();
      ctx.strokeStyle = "#4f6f91"; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = "#334155";
      ctx.font = "italic bold 22px 'Segoe UI', Arial, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(lbl, px + 418, by + 25);
    });

    drawBubble(ctx, 42, 860, 56);
    drawBubble(ctx, W - 54, 240, 34);
  }

  // 3) Signal Graphics / Bliss Hill 2x6 Strip (600x1800)
  function drawSignalStrip(ctx, photos, opts) {
    const W = 600, H = 1800;
    const { filterObj, cfg, mirror } = opts;

    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, 860);
    sky.addColorStop(0, "#5d97e5");
    sky.addColorStop(0.75, "#9ac3f2");
    sky.addColorStop(1, "#cfe4fb");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, 860);

    // Clouds
    ctx.fillStyle = "rgba(255,255,255,0.68)";
    [[140, 220, 180, 55], [450, 160, 160, 45], [300, 420, 240, 62]].forEach(([cx, cy, rx, ry]) => {
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    });

    // Rolling Bliss green hill
    const grass = ctx.createRadialGradient(210, 920, 80, 300, 1180, 980);
    grass.addColorStop(0, "#87bd36");
    grass.addColorStop(0.55, "#5c8a22");
    grass.addColorStop(1, "#274214");
    ctx.fillStyle = grass;
    ctx.beginPath();
    ctx.moveTo(0, 830);
    ctx.quadraticCurveTo(220, 740, W, 860);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    // Subtle CRT scanlines + pixel grid
    ctx.fillStyle = "rgba(0,0,0,0.065)";
    for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2);
    drawGridOverlay(ctx, 0, 0, W, H, 18, "rgba(255,255,255,0.08)");

    // Staggered photo slots
    const slots = [
      { x: 44, y: 152, w: 504, h: 420, tag: "IMG_01" },
      { x: 64, y: 690, w: 496, h: 420, tag: "IMG_02" },
      { x: 36, y: 1218, w: 492, h: 386, tag: "IMG_03" },
    ];
    slots.forEach((s, i) => {
      ctx.save();
      ctx.fillStyle = "rgba(17,24,39,0.72)";
      ctx.fillRect(s.x + 12, s.y + 12, s.w, s.h);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = 4;
      ctx.strokeRect(s.x, s.y, s.w, s.h);
      drawImageCover(ctx, photos[i], s.x + 10, s.y + 10, s.w - 20, s.h - 20, filterObj, 0, mirror);
      ctx.fillStyle = "#111111";
      ctx.fillRect(s.x + 18, s.y + 18, 92, 30);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 16px 'Courier New', monospace";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(s.tag, s.x + 64, s.y + 34);
      ctx.restore();
    });

    // Giant chaotic white bitmap words
    ctx.save();
    ctx.font = "bold 126px 'Courier New', monospace";
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "rgba(17,24,39,0.42)";
    ctx.shadowOffsetX = 4; ctx.shadowOffsetY = 4;
    ctx.textAlign = "right";
    ctx.fillText("sorry", W + 16, 118);
    ctx.textAlign = "left";
    ctx.fillText("lost", -12, 668);
    ctx.textAlign = "right";
    ctx.fillText("my", W + 8, 1200);
    ctx.textAlign = "left";
    ctx.fillText("smile", -12, 1690);
    ctx.restore();

    // Pixel speech bubble
    ctx.save();
    ctx.fillStyle = "#111111";
    ctx.fillRect(422, 540, 144, 54);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(416, 534, 144, 54);
    ctx.strokeStyle = "#111111"; ctx.lineWidth = 4;
    ctx.strokeRect(416, 534, 144, 54);
    ctx.fillStyle = "#111111";
    ctx.font = "bold 22px 'Courier New', monospace";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("CLICK!", 488, 562);
    ctx.restore();

    // Pixel cursor arrow
    ctx.save();
    ctx.translate(38, 1068);
    ctx.scale(3.6, 3.6);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, 13); ctx.lineTo(3.4, 9.8);
    ctx.lineTo(5.8, 14.8); ctx.lineTo(8, 13.7); ctx.lineTo(5.6, 8.8);
    ctx.lineTo(10.5, 8.8); ctx.closePath();
    ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.strokeStyle = "#111111"; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();

    // Micro copy
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 17px 'Courier New', monospace";
    ctx.textAlign = "left";
    ctx.fillText(`${cfg.eventTitle || "PHOTOBOOTH"} // ${cfg.eventSubtitle || "2026"}`, 32, 1738);
    ctx.font = "16px 'Courier New', monospace";
    ctx.fillText(cfg.footerText || "RETRO DIGITAL MEMORY", 32, 1766);

    // Outer white border
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, W - 8, H - 8);
  }

  // 4) Retro Nokia LCD 2x6 Strip (600x1800)
  function drawNokiaStrip(ctx, photos, opts) {
    const W = 600, H = 1800;
    const { filterObj, cfg, mirror } = opts;

    // Matte black bezel
    ctx.fillStyle = "#0d0d0d";
    ctx.fillRect(0, 0, W, H);

    // Glowing lime-green LCD screen
    ctx.fillStyle = "#98e858";
    roundRect(ctx, 28, 28, W - 56, H - 56, 42);
    ctx.fill();

    // Dot-matrix LCD grid
    drawGridOverlay(ctx, 28, 28, W - 56, H - 56, 14, "rgba(40, 88, 16, 0.14)");

    // Top status bar: signal, envelope, time, battery
    ctx.fillStyle = "#111111";
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(58 + i * 11, 86 - i * 8, 8, 10 + i * 8);
    }
    ctx.strokeStyle = "#111111"; ctx.lineWidth = 3;
    ctx.strokeRect(114, 70, 32, 22);
    ctx.beginPath(); ctx.moveTo(114, 70); ctx.lineTo(130, 83); ctx.lineTo(146, 70); ctx.stroke();

    ctx.font = "bold 24px 'Courier New', monospace";
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    ctx.fillText(cfg.openTime ? cfg.openTime.slice(0, 5) : "10:24", W - 122, 81);
    ctx.strokeRect(W - 108, 69, 44, 24);
    ctx.fillRect(W - 64, 75, 6, 12);
    for (let i = 0; i < 3; i++) ctx.fillRect(W - 102 + i * 12, 74, 8, 14);

    // Title
    ctx.textAlign = "center";
    ctx.font = "bold 36px 'Courier New', monospace";
    ctx.fillText(cfg.eventTitle || "PHOTOBOOTH", W / 2, 152, W - 100);
    ctx.font = "bold 19px 'Courier New', monospace";
    ctx.fillText(cfg.eventSubtitle || "VOL. 01 // 2026", W / 2, 190, W - 100);

    // 3 crisp pixel-framed photo slots
    const slotYs = [228, 684, 1140];
    const slotH = 420;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = "#111111";
      ctx.fillRect(58, slotYs[i], 484, slotH);
      drawImageCover(ctx, photos[i], 68, slotYs[i] + 10, 464, slotH - 20, filterObj, 0, mirror);
    }

    // Pixel heart footer
    const hx = W / 2 - 21, hy = 1612, p = 6;
    const heart = [
      ".##.##.",
      "#######",
      "#######",
      ".#####.",
      "..###..",
      "...#...",
    ];
    ctx.fillStyle = "#111111";
    heart.forEach((row, ri) => {
      for (let ci = 0; ci < row.length; ci++) {
        if (row[ci] === "#") ctx.fillRect(hx + ci * p, hy + ri * p, p, p);
      }
    });

    ctx.font = "bold 28px 'Courier New', monospace";
    ctx.textAlign = "left"; ctx.fillText("Menu", 62, 1712);
    ctx.textAlign = "right"; ctx.fillText("Options", W - 62, 1712);
  }

  // 5) Retro Terminal / Receipt 4x6 Postcard (1200x1800)
  function drawTerminalCard(ctx, photos, opts) {
    const W = 1200, H = 1800;
    const { filterObj, cfg, mirror } = opts;

    ctx.fillStyle = "#f6f5f0";
    ctx.fillRect(0, 0, W, H);
    drawGridOverlay(ctx, 0, 0, W, H, 40, "rgba(17,17,17,0.06)");

    // Outer frame
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = 8;
    ctx.strokeRect(36, 36, W - 72, H - 72);

    // Header bar
    ctx.fillStyle = "#111111";
    ctx.fillRect(36, 36, W - 72, 124);
    ctx.fillStyle = "#ffd84d";
    ctx.fillRect(1038, 76, 42, 42);
    ctx.fillStyle = "#4ade80";
    ctx.fillRect(1094, 76, 42, 42);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 46px 'Courier New', monospace";
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(`${cfg.eventTitle || "PHOTOBOOTH"}_LOG // 2026`, 78, 99, 920);

    // Asymmetric 3 slots
    const drawSlot = (x, y, w, h, img, label) => {
      ctx.fillStyle = "#111111";
      ctx.fillRect(x, y, w, h);
      drawImageCover(ctx, img, x + 8, y + 8, w - 16, h - 16, filterObj, 0, mirror);
      ctx.fillStyle = "#111111";
      ctx.fillRect(x + 20, y + 20, 108, 34);
      ctx.fillStyle = "#ffd84d";
      ctx.font = "bold 18px 'Courier New', monospace";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(label, x + 74, y + 38);
    };

    drawSlot(72, 200, 1056, 680, photos[0], "IMG_01");
    drawSlot(72, 916, 510, 606, photos[1], "IMG_02");
    drawSlot(618, 916, 510, 606, photos[2], "IMG_03");

    // Divider & footer
    ctx.fillStyle = "#111111";
    ctx.fillRect(72, 1564, 1056, 8);
    ctx.font = "bold 30px 'Courier New', monospace";
    ctx.textAlign = "left";
    ctx.fillText(`REC ● ${cfg.openTime || "12:34"}`, 78, 1628);
    ctx.font = "22px 'Courier New', monospace";
    ctx.fillStyle = "#334155";
    ctx.fillText(cfg.footerText || "SAVE_TO_DISK // MEMORIES", 78, 1676);

    drawBarcode(ctx, 840, 1598, 286, 114, "2026 0406 8891", "#f6f5f0", "#111111");
  }

  // 6) Annisa Level Up 25 — SOUR & GUTS Pop-Punk Scrapbook 2x6 Strip (600x1800)
  function drawIcaSourStrip(ctx, photos, opts) {
    const W = 600, H = 1800;
    const { filterObj, mirror } = opts;

    // Lilac vertical stripes
    for (let x = 0; x < W; x += 48) {
      ctx.fillStyle = Math.floor(x / 48) % 2 === 0 ? "#b79fd6" : "#a184c9";
      ctx.fillRect(x, 0, 48, H);
    }

    // Subtle paper grain border
    ctx.strokeStyle = "#f5efff";
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, W - 6, H - 6);

    // Ransom-note tile helper
    const drawRansomRow = (items, cy) => {
      const tileW = 54, tileH = 60, gap = 8;
      const totalW = items.length * tileW + (items.length - 1) * gap;
      let sx = (W - totalW) / 2;
      items.forEach(([ch, style, rot]) => {
        if (ch === " ") { sx += 24; return; }
        ctx.save();
        ctx.translate(sx + tileW / 2, cy);
        ctx.rotate((rot * Math.PI) / 180);
        ctx.fillStyle = "rgba(25,10,45,0.48)";
        ctx.fillRect(-tileW / 2 + 4, -tileH / 2 + 5, tileW, tileH);
        ctx.fillStyle = style === "d" ? "#1d1030" : style === "l" ? "#f8f5ff" : "#d6c3f0";
        ctx.fillRect(-tileW / 2, -tileH / 2, tileW, tileH);
        ctx.fillStyle = style === "d" ? "#ffffff" : "#1d1030";
        ctx.font = "900 42px Impact, 'Arial Black', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ch, 0, 2);
        ctx.restore();
        sx += tileW + gap;
      });
    };

    drawRansomRow([["H","d",-5],["A","l",3],["P","d",-3],["P","l",4],["Y","d",-4]], 78);
    drawRansomRow([["L","l",-3],["E","d",2],["V","p",-4],["E","d",3],["L","l",-2],[" ","d",0],["U","d",4],["P","p",-5],["!","l",5]], 152);

    // Purple name tag
    ctx.save();
    ctx.translate(W / 2, 224);
    ctx.rotate(-0.025);
    ctx.fillStyle = "rgba(29,16,48,0.45)";
    ctx.fillRect(-156, -28, 320, 64);
    ctx.fillStyle = "#5b3b8c";
    ctx.fillRect(-162, -34, 320, 64);
    ctx.strokeStyle = "#f5efff";
    ctx.lineWidth = 3;
    ctx.strokeRect(-162, -34, 320, 64);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 21px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("ANNISA FITRI", -2, -11);
    ctx.fillText("KHOIRIYAH", -2, 14);
    ctx.restore();

    // Washi tape helper
    const drawTape = (tx, ty, tw, th, deg) => {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.fillStyle = "rgba(216,180,254,0.72)";
      ctx.fillRect(-tw / 2, -th / 2, tw, th);
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-tw / 2, -th / 2, tw, th);
      ctx.restore();
    };

    // 4 Photo frames [01]–[04]
    const slotYs = [286, 632, 978, 1324];
    const slotH = 318;
    slotYs.forEach((sy, i) => {
      ctx.save();
      ctx.fillStyle = "rgba(29,16,48,0.3)";
      ctx.fillRect(40, sy + 8, 528, slotH);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(32, sy, 536, slotH);
      drawImageCover(ctx, photos[i], 46, sy + 14, 508, slotH - 28, filterObj, 0, mirror);

      // [01]..[04] badge
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fillRect(56, sy + 24, 52, 26);
      ctx.fillStyle = "#2b1447";
      ctx.font = "bold 17px 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`[0${i + 1}]`, 82, sy + 38);
      ctx.restore();

      if (i === 0) drawTape(48, sy + 8, 96, 26, -26);
      if (i === 1) drawTape(552, sy + 8, 96, 26, 24);
      if (i === 2) drawTape(48, sy + 8, 96, 26, -22);
      if (i === 3) drawTape(550, sy + slotH - 8, 96, 26, -24);
    });

    // Simple crisp vector stars & stickers
    const drawStar = (cx, cy, r, fill = "#ffffff") => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * 0.45;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = "#2b1447";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    };
    drawStar(54, 48, 22, "#e9d5ff");
    drawStar(548, 128, 18, "#ffffff");
    drawStar(28, 860, 20, "#f3e8ff");
    drawStar(566, 1180, 22, "#e9d5ff");
    drawStar(58, 1712, 20, "#d8b4fe");
    drawStar(544, 1700, 16, "#ffffff");

    // Decorative corner stickers
    ctx.save();
    ctx.font = "44px 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("🦋", 536, 56);
    ctx.fillText("💜", 554, 212);
    ctx.fillText("📼", 548, 276);
    ctx.fillText("💋", 56, 250);
    ctx.restore();

    // Footer
    ctx.save();
    ctx.font = "900 48px Impact, 'Arial Black', sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = 6; ctx.strokeStyle = "#2b1447";
    ctx.strokeText("LEVEL UP 25", W / 2, 1706);
    ctx.fillStyle = "#ffffff";
    ctx.fillText("LEVEL UP 25", W / 2, 1706);
    ctx.font = "bold 24px 'Courier New', monospace";
    ctx.fillStyle = "#f5efff";
    ctx.fillText("2026", W / 2, 1754);
    ctx.restore();
  }

  // 7) Annisa Purple Lace — Vintage Coquette 2x6 Strip (600x1800)
  function drawIcaLaceStrip(ctx, photos, opts) {
    const W = 600, H = 1800;
    const { filterObj, mirror } = opts;

    // Deep plum vertical stripes
    for (let x = 0; x < W; x += 44) {
      ctx.fillStyle = Math.floor(x / 44) % 2 === 0 ? "#7c5c9c" : "#6a4c8a";
      ctx.fillRect(x, 0, 44, H);
    }

    // Scalloped white lace borders left & right
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    for (let y = 0; y <= H; y += 38) {
      ctx.beginPath(); ctx.arc(10, y, 18, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(W - 10, y, 18, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "#7c5c9c";
    for (let y = 19; y <= H; y += 38) {
      ctx.beginPath(); ctx.arc(4, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(W - 4, y, 7, 0, Math.PI * 2); ctx.fill();
    }

    // Elegant serif italic headline
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "rgba(29,16,48,0.45)";
    ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
    ctx.font = "italic 800 58px Georgia, 'Times New Roman', serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("HAPPY", W / 2, 86);
    ctx.fillText("LEVEL UP!", W / 2, 148);
    ctx.restore();

    // Ribbon banner
    ctx.save();
    ctx.translate(W / 2, 212);
    ctx.rotate(-0.02);
    ctx.fillStyle = "rgba(29,16,48,0.3)";
    ctx.fillRect(-204, -18, 412, 44);
    ctx.fillStyle = "#ede9fe";
    ctx.fillRect(-208, -22, 412, 44);
    ctx.fillStyle = "#4c1d95";
    ctx.font = "bold 20px Georgia, 'Times New Roman', serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("ANNISA FITRI KHOIRIYAH", -2, 1);
    ctx.restore();

    // 4 Photo frames with translucent purple tape
    const drawTape = (tx, ty, tw, th, deg) => {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.fillStyle = "rgba(233,213,255,0.72)";
      ctx.fillRect(-tw / 2, -th / 2, tw, th);
      ctx.restore();
    };
    const slotYs = [276, 622, 968, 1314];
    const slotH = 318;
    slotYs.forEach((sy, i) => {
      ctx.fillStyle = "rgba(29,16,48,0.35)";
      ctx.fillRect(62, sy + 8, 484, slotH);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(54, sy, 492, slotH);
      drawImageCover(ctx, photos[i], 68, sy + 14, 464, slotH - 28, filterObj, 0, mirror);
      if (i % 2 === 0) drawTape(74, sy + 8, 92, 24, -24);
      else drawTape(526, sy + 8, 92, 24, 24);
    });

    // Sparkles & footer
    ctx.fillStyle = "#ffffff";
    ctx.font = "italic bold 24px Georgia, 'Times New Roman', serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("SIMPLY THANKFUL • 25 • 2026", W / 2, 1694);
    ctx.font = "36px 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif";
    ctx.fillText("🎀", W / 2, 1744);
  }

  function drawOverlayTemplate(ctx, overlayUrl, slots, photos, opts) {
    const W = 600, H = 1800;
    const { filterObj, mirror } = opts;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    // Draw live customer photos UNDERNEATH transparent slot holes
    slots.forEach(([x, y, w, h], i) => {
      drawImageCover(ctx, photos[i], x, y, w, h, filterObj, 0, mirror);
    });
    // Draw exact original artwork PNG overlay ON TOP
    const ov = loadOverlay(overlayUrl);
    if (ov && ov.complete && ov.naturalWidth > 0) {
      ctx.drawImage(ov, 0, 0, W, H);
    }
  }

  function drawIcaGutsOverlay(ctx, photos, opts) {
    drawOverlayTemplate(ctx, OVERLAY_URLS.guts, [
      [82, 356, 436, 311],
      [82, 685, 436, 311],
      [82, 1013, 436, 311],
      [82, 1341, 436, 311],
    ], photos, opts);
  }

  function drawIcaLaceOverlay(ctx, photos, opts) {
    drawOverlayTemplate(ctx, OVERLAY_URLS.lace, [
      [90, 352, 420, 270],
      [90, 670, 420, 270],
      [90, 988, 420, 270],
      [90, 1306, 420, 270],
    ], photos, opts);
  }

  function drawIcaSourOverlay(ctx, photos, opts) {
    drawOverlayTemplate(ctx, OVERLAY_URLS.sour, [
      [58, 414, 484, 280],
      [58, 712, 484, 280],
      [58, 1010, 484, 280],
      [58, 1308, 484, 280],
    ], photos, opts);
  }

  function renderComposite(templateId, photos, options) {
    const tpl = TEMPLATES.find((t) => t.id === templateId) || TEMPLATES[0];
    const filterObj = FILTERS.find((f) => f.id === options.filterId) || FILTERS[0];
    const opts = { filterObj, cfg: options.config || {}, mirror: !!options.mirror };

    if (tpl.isStrip) {
      // 1) Crisp 600×1800 single strip for customer soft file (IG Story friendly!)
      const softCanvas = document.createElement("canvas");
      softCanvas.width = 600;
      softCanvas.height = 1800;
      const sctx = softCanvas.getContext("2d");
      tpl.render(sctx, photos, opts);

      // 2) Full 1200×1800 4×6" sheet for Canon SELPHY CP800 (2 strips side-by-side + cut line!)
      const printCanvas = document.createElement("canvas");
      printCanvas.width = 1200;
      printCanvas.height = 1800;
      const pctx = printCanvas.getContext("2d");
      pctx.fillStyle = "#ffffff";
      pctx.fillRect(0, 0, 1200, 1800);
      pctx.drawImage(softCanvas, 0, 0);
      pctx.drawImage(softCanvas, 600, 0);

      // Subtle dashed cut line at x=600
      pctx.save();
      pctx.strokeStyle = "rgba(15,23,42,0.35)";
      pctx.lineWidth = 2;
      pctx.setLineDash([16, 12]);
      pctx.beginPath();
      pctx.moveTo(600, 0);
      pctx.lineTo(600, 1800);
      pctx.stroke();
      pctx.restore();

      return { printCanvas, softCanvas, template: tpl, filter: filterObj };
    } else {
      const printCanvas = document.createElement("canvas");
      printCanvas.width = 1200;
      printCanvas.height = 1800;
      const pctx = printCanvas.getContext("2d");
      tpl.render(pctx, photos, opts);
      return { printCanvas, softCanvas: printCanvas, template: tpl, filter: filterObj };
    }
  }

  global.BoothTemplates = { TEMPLATES, FILTERS, renderComposite, onOverlayReady };
})(typeof window !== "undefined" ? window : globalThis);
