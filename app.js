/* Photobooth Kiosk App — iPad Camera + Filter + Canon SELPHY CP800 Print + QR Soft File */
(function () {
  "use strict";

  const { TEMPLATES, FILTERS, renderComposite, onOverlayReady } = window.BoothTemplates;
  const { renderQRSvg } = window.BoothQR;
  const { encodeCanvasesToBlob } = window.BoothGIF;

  // Free Supabase Cloud Storage (public read, anon insert-only for bucket "photos")
  const SUPABASE_URL = "https://booogttmjhbbjyciipsb.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_g_s_JMrFBSYyTQdWTVQq4g_p66wzg5w";
  const SUPABASE_BUCKET = "photos";
  const CLOUD_DL_BASE = "https://pakfreshiden.github.io/capture-memory/dl.html?f=";

  const state = {
    screen: "welcome",
    serverInfo: null,
    config: {
      eventTitle: "CAPTURE MEMORY",
      eventSubtitle: "VOL. 01 // 2026",
      openTime: "08.00–22.00",
      footerText: "MEMORIES // NEXT IS NOW",
      pillText: "RANDOM THINGY",
      rulesTitle: "ABOUT US // RULES",
      rulesBody: "Strike a pose, smile bright & scan the QR code to save your digital memories!",
      printerName: "",
      copies: 1,
      countdownSec: 5,
      mirrorCamera: true,
      autoPrint: false,
    },
    templateId: TEMPLATES[0].id,
    filterId: FILTERS[0].id,
    facingMode: "user",
    stream: null,
    shots: [], // Array of Image elements or null
    liveFrames: [], // Array of arrays of burst Image frames per slot
    liveGifBlob: null,
    liveGifUrl: null,
    activeSlot: 0,
    isCapturing: false,
    viewMode: "soft", // "soft", "gif", or "sheet"
    lastComposite: null,
    currentSession: null,
    uploadToken: 0,
    printCopies: 1,
  };

  const $ = (id) => document.getElementById(id);

  // Toast helper
  let toastTimer = null;
  function showToast(msg, isError = false) {
    const el = $("toast");
    el.textContent = msg;
    el.className = "toast" + (isError ? " error" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 3200);
  }

  // Web Audio shutter beep & click (no external audio files needed)
  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  }
  function playBeep(freq = 880, dur = 0.09) {
    try {
      ensureAudio();
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + dur);
    } catch (e) {}
  }
  function playShutter() {
    try {
      ensureAudio();
      if (!audioCtx) return;
      const bufSize = Math.floor(audioCtx.sampleRate * 0.09);
      const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.25));
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const gain = audioCtx.createGain();
      gain.gain.value = 0.35;
      src.connect(gain); gain.connect(audioCtx.destination);
      src.start();
    } catch (e) {}
  }
  function triggerFlash() {
    const f = $("flash-overlay");
    f.classList.add("flash");
    requestAnimationFrame(() => setTimeout(() => f.classList.remove("flash"), 60));
  }

  function getSelectedTemplate() {
    return TEMPLATES.find((t) => t.id === state.templateId) || TEMPLATES[0];
  }
  function getSelectedFilter() {
    return FILTERS.find((f) => f.id === state.filterId) || FILTERS[0];
  }

  // Screen navigation
  function go(screenName) {
    state.screen = screenName;
    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
    const el = $(`screen-${screenName}`);
    if (el) el.classList.add("active");

    if (screenName === "template") {
      renderTemplateGrid();
    } else if (screenName === "camera") {
      initSlotsForTemplate();
      startCamera();
      renderCameraFilterChips();
      renderThumbs();
      updateCameraActionState();
    } else if (screenName === "result") {
      renderResultFilterChips();
      renderFinalComposite(true);
    }
  }

  // Server API
  async function loadServerInfo() {
    try {
      const res = await fetch("/api/info");
      const data = await res.json();
      if (!data.ok) return;
      state.serverInfo = data;
      state.config = { ...state.config, ...(data.config || {}) };
      state.printCopies = state.config.copies || 1;
      applyConfigToUI();
      updatePrinterUI(data.printers || []);
    } catch (err) {
      $("printer-status-pill").textContent = "⚠ Offline mode";
      $("printer-status-pill").className = "status-pill warn";
    }
  }

  function applyConfigToUI() {
    $("topbar-title").textContent = state.config.eventTitle || "CAPTURE MEMORY";
    $("welcome-title").textContent = state.config.eventTitle || "CAPTURE MEMORY";
    $("welcome-subtitle").textContent = state.config.eventSubtitle || "VOL. 01 // 2026";
    $("welcome-time").textContent = state.config.openTime || "08.00–22.00";
    $("print-copies").textContent = String(state.printCopies);
    $("print-target-label").textContent = state.config.printerName
      ? `Printer: ${state.config.printerName}`
      : "Printer: Belum dipilih";
    $("btn-mirror-toggle").textContent = `↔ Mirror: ${state.config.mirrorCamera ? "ON" : "OFF"}`;
    $("camera-video").classList.toggle("mirror", !!state.config.mirrorCamera);
  }

  function updatePrinterUI(printers) {
    const pill = $("printer-status-pill");
    const chosen = state.config.printerName;
    if (chosen) {
      const isSelphy = chosen.toLowerCase().includes("selphy") || chosen.toLowerCase().includes("cp800");
      pill.textContent = isSelphy ? `🖨 ${chosen}` : `🖨 ${chosen}`;
      pill.className = "status-pill " + (isSelphy ? "ok" : "warn");
    } else if (printers.some((p) => p.isSelphy)) {
      const sp = printers.find((p) => p.isSelphy);
      state.config.printerName = sp.name;
      pill.textContent = `🖨 ${sp.name}`;
      pill.className = "status-pill ok";
    } else {
      pill.textContent = "🖨 CP800 belum dipilih";
      pill.className = "status-pill warn";
    }
    $("print-target-label").textContent = state.config.printerName
      ? `Printer: ${state.config.printerName}`
      : "Printer: Pilih di ⚙";
  }

  // Template Picker
  function renderTemplateGrid() {
    const grid = $("template-grid");
    grid.innerHTML = "";
    TEMPLATES.forEach((tpl) => {
      const card = document.createElement("div");
      card.className = "tpl-card" + (tpl.id === state.templateId ? " selected" : "");
      card.onclick = () => {
        state.templateId = tpl.id;
        renderTemplateGrid();
      };

      const prevWrap = document.createElement("div");
      prevWrap.className = "tpl-preview";
      const previewCanvas = document.createElement("canvas");
      const out = renderComposite(tpl.id, [], {
        filterId: "original",
        config: state.config,
        mirror: false,
      });
      const src = tpl.isStrip ? out.softCanvas : out.printCanvas;
      const scale = 0.25;
      previewCanvas.width = Math.round(src.width * scale);
      previewCanvas.height = Math.round(src.height * scale);
      previewCanvas.getContext("2d").drawImage(src, 0, 0, previewCanvas.width, previewCanvas.height);
      prevWrap.appendChild(previewCanvas);

      const name = document.createElement("div");
      name.className = "tpl-name";
      name.textContent = tpl.name;
      const sub = document.createElement("div");
      sub.className = "tpl-sub";
      sub.textContent = tpl.subtitle;

      card.appendChild(prevWrap);
      card.appendChild(name);
      card.appendChild(sub);
      grid.appendChild(card);
    });
  }

  // Camera
  function initSlotsForTemplate() {
    const needed = getSelectedTemplate().shots;
    if (state.shots.length !== needed) {
      state.shots = new Array(needed).fill(null);
      state.liveFrames = Array.from({ length: needed }, () => []);
      state.activeSlot = 0;
    }
  }

  async function startCamera() {
    const video = $("camera-video");
    const fallback = $("camera-fallback");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      fallback.classList.remove("hidden");
      $("camera-error-text").textContent =
        "Browser memblokir kamera. Pastikan buka lewat HTTPS (port 8443) di iPad Safari, atau gunakan Upload Foto.";
      return;
    }
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: state.facingMode,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      state.stream = stream;
      video.srcObject = stream;
      video.classList.toggle("mirror", !!state.config.mirrorCamera && state.facingMode === "user");
      video.style.filter = getSelectedFilter().css;
      fallback.classList.add("hidden");
    } catch (err) {
      fallback.classList.remove("hidden");
      $("camera-error-text").textContent = `Gagal akses kamera: ${err.message}. Izinkan kamera di Safari atau pakai Upload Foto.`;
    }
  }

  function stopCamera() {
    if (state.stream) {
      state.stream.getTracks().forEach((t) => t.stop());
      state.stream = null;
    }
  }

  function renderCameraFilterChips() {
    const wrap = $("cam-filter-chips");
    wrap.innerHTML = "";
    FILTERS.forEach((f) => {
      const b = document.createElement("button");
      b.className = "chip" + (f.id === state.filterId ? " active" : "");
      b.textContent = f.name;
      b.onclick = () => {
        state.filterId = f.id;
        $("camera-video").style.filter = f.css;
        renderCameraFilterChips();
      };
      wrap.appendChild(b);
    });
  }

  function renderThumbs() {
    const grid = $("shot-thumbs");
    grid.innerHTML = "";
    state.shots.forEach((img, idx) => {
      const el = document.createElement("div");
      el.className = "thumb" + (idx === state.activeSlot ? " active-slot" : "");
      el.onclick = () => {
        state.activeSlot = idx;
        renderThumbs();
        updateCameraActionState();
      };
      if (img) {
        const iel = document.createElement("img");
        iel.src = img.src;
        el.appendChild(iel);
      } else {
        el.textContent = `Slot 0${idx + 1}`;
      }
      const badge = document.createElement("span");
      badge.className = "thumb-badge";
      badge.textContent = `0${idx + 1}`;
      el.appendChild(badge);
      grid.appendChild(el);
    });
  }

  function updateCameraActionState() {
    const total = state.shots.length;
    const filled = state.shots.filter(Boolean).length;
    $("shot-progress").textContent = `Foto ${Math.min(filled + 1, total)} / ${total}`;
    $("btn-to-result").classList.toggle("hidden", filled < total);
    $("btn-capture").disabled = state.isCapturing;
    $("btn-single-capture").disabled = state.isCapturing;
  }

  function captureVideoFrame(maxDim = 0, quality = 0.92) {
    const video = $("camera-video");
    if (!video || !video.videoWidth) return null;
    let cw = video.videoWidth;
    let ch = video.videoHeight;
    if (maxDim > 0 && Math.max(cw, ch) > maxDim) {
      const r = maxDim / Math.max(cw, ch);
      cw = Math.round(cw * r);
      ch = Math.round(ch * r);
    }
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext("2d");
    const shouldMirror = !!state.config.mirrorCamera && state.facingMode === "user";
    if (shouldMirror) {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, c.width, c.height);
    const img = new Image();
    img.src = c.toDataURL("image/jpeg", quality);
    return img;
  }

  async function runCountdownAndShoot(slotIdx) {
    const overlay = $("countdown-overlay");
    const secs = Math.max(1, Number(state.config.countdownSec) || 5);
    const burst = [];
    let burstTimer = null;

    const grabBurst = () => {
      if (burst.length >= 6) return;
      const bf = captureVideoFrame(480, 0.72);
      if (bf) burst.push(bf);
    };

    overlay.classList.remove("hidden");
    for (let s = secs; s >= 1; s--) {
      overlay.textContent = String(s);
      playBeep(s === 1 ? 1100 : 760, 0.08);
      // Start Live burst capture during the last ~1.8 seconds before shutter!
      if (s === 2 && !burstTimer) {
        grabBurst();
        burstTimer = setInterval(grabBurst, 260);
      }
      await new Promise((r) => setTimeout(r, 900));
    }
    // Capture final shutter frame + clear burst timer
    if (burstTimer) clearInterval(burstTimer);
    overlay.classList.add("hidden");
    triggerFlash();
    playShutter();

    const frame = captureVideoFrame(0, 0.92);
    if (!frame) {
      showToast("Kamera belum siap — gunakan Upload Foto atau Demo.", true);
      return false;
    }
    await new Promise((r) => { frame.onload = r; setTimeout(r, 180); });
    // Ensure final crisp shot is also appended as last Live frame
    const finalSmall = captureVideoFrame(480, 0.75) || frame;
    burst.push(finalSmall);

    state.shots[slotIdx] = frame;
    state.liveFrames[slotIdx] = burst;
    renderThumbs();
    updateCameraActionState();
    return true;
  }

  async function captureAllSequence() {
    if (state.isCapturing) return;
    if (!state.stream) {
      showToast("Kamera tidak aktif — klik Upload Foto atau Isi Demo.", true);
      return;
    }
    ensureAudio();
    state.isCapturing = true;
    updateCameraActionState();
    for (let i = 0; i < state.shots.length; i++) {
      if (state.shots[i]) continue;
      state.activeSlot = i;
      renderThumbs();
      const ok = await runCountdownAndShoot(i);
      if (!ok) break;
      if (i < state.shots.length - 1) await new Promise((r) => setTimeout(r, 650));
    }
    state.isCapturing = false;
    updateCameraActionState();
    if (state.shots.every(Boolean)) {
      showToast("Semua foto selesai! Lanjut pilih filter & cetak.");
      setTimeout(() => go("result"), 450);
    }
  }

  async function captureSingleShot() {
    if (state.isCapturing || !state.stream) {
      showToast("Kamera tidak aktif.", true);
      return;
    }
    ensureAudio();
    state.isCapturing = true;
    updateCameraActionState();
    await runCountdownAndShoot(state.activeSlot);
    const nextEmpty = state.shots.findIndex((s) => !s);
    if (nextEmpty !== -1) state.activeSlot = nextEmpty;
    state.isCapturing = false;
    renderThumbs();
    updateCameraActionState();
  }

  function makeDemoShots() {
    const palettes = [
      ["#60a5fa", "#2563eb", "POSE 01 ✨"],
      ["#38bdf8", "#0ea5e9", "POSE 02 ✌️"],
      ["#818cf8", "#4f46e5", "POSE 03 😎"],
      ["#34d399", "#059669", "POSE 04 🎉"],
    ];
    state.shots = state.shots.map((_, i) => {
      const [c1, c2, lbl] = palettes[i % palettes.length];
      const c = document.createElement("canvas");
      c.width = 960; c.height = 720;
      const ctx = c.getContext("2d");
      const g = ctx.createLinearGradient(0, 0, c.width, c.height);
      g.addColorStop(0, c1); g.addColorStop(1, c2);
      ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.beginPath(); ctx.arc(240, 220, 180, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(760, 560, 220, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 72px 'Segoe UI', Arial, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(lbl, c.width / 2, c.height / 2);
      const img = new Image();
      img.src = c.toDataURL("image/jpeg", 0.9);
      return img;
    });
    setTimeout(() => {
      renderThumbs();
      updateCameraActionState();
      showToast("Foto demo siap! Klik 'Lihat Hasil & Print'.");
    }, 100);
  }

  function handleUploadedFiles(files) {
    if (!files || !files.length) return;
    Array.from(files).forEach((file) => {
      const targetIdx = state.shots.findIndex((s) => !s);
      const idx = targetIdx !== -1 ? targetIdx : state.activeSlot;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          state.shots[idx] = img;
          const next = state.shots.findIndex((s) => !s);
          if (next !== -1) state.activeSlot = next;
          renderThumbs();
          updateCameraActionState();
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // Result / Composite / Save / Print / QR
  function renderResultFilterChips() {
    const wrap = $("result-filter-chips");
    wrap.innerHTML = "";
    FILTERS.forEach((f) => {
      const b = document.createElement("button");
      b.className = "chip" + (f.id === state.filterId ? " active" : "");
      b.textContent = f.name;
      b.onclick = () => {
        state.filterId = f.id;
        renderResultFilterChips();
        renderFinalComposite(false);
        $("btn-refresh-qr").classList.remove("hidden");
        $("qr-status").textContent = "Filter diubah — klik Perbarui QR agar QR ikut terupdate.";
      };
      wrap.appendChild(b);
    });
  }

  function renderFinalComposite(triggerSave = false) {
    // Images already mirrored during capture if needed; pass mirror=false here
    const out = renderComposite(state.templateId, state.shots, {
      filterId: state.filterId,
      config: state.config,
      mirror: false,
    });
    state.lastComposite = out;

    const src = state.viewMode === "sheet" ? out.printCanvas : out.softCanvas;
    const target = $("result-canvas");
    const gifImg = $("result-gif-preview");
    target.width = src.width;
    target.height = src.height;
    target.getContext("2d").drawImage(src, 0, 0);

    if (state.viewMode === "gif" && state.liveGifUrl) {
      target.classList.add("hidden");
      gifImg.src = state.liveGifUrl;
      gifImg.classList.remove("hidden");
    } else {
      gifImg.classList.add("hidden");
      target.classList.remove("hidden");
    }

    if (triggerSave) {
      $("btn-refresh-qr").classList.add("hidden");
      saveSessionAndQr(out);
    }
  }

  async function buildLiveGif(out) {
    // Generate compact boomerang Live GIF strip using captured burst frames per slot
    const tpl = out.template;
    const slotCount = tpl.shots;
    const frameCount = Math.max(
      1,
      ...state.liveFrames.slice(0, slotCount).map((arr) => (arr && arr.length ? arr.length : 1))
    );
    // Boomerang sequence: 0,1,2..n-1,n-2..1 (or single subtle pulse if only static uploaded photos)
    let indices = [];
    if (frameCount > 1) {
      for (let i = 0; i < frameCount; i++) indices.push(i);
      for (let i = frameCount - 2; i >= 1; i--) indices.push(i);
    } else {
      indices = [0];
    }

    const scale = tpl.isStrip ? 0.45 : 0.34; // 270x810 strip or 408x612 card (fast & compact!)
    const canvases = [];
    for (const fi of indices) {
      const frameShots = [];
      for (let s = 0; s < slotCount; s++) {
        const arr = state.liveFrames[s];
        if (arr && arr.length > 0) {
          const picked = arr[Math.min(fi, arr.length - 1)];
          frameShots.push(picked && picked.complete && picked.naturalWidth ? picked : state.shots[s]);
        } else {
          frameShots.push(state.shots[s]);
        }
      }
      const comp = renderComposite(tpl.id, frameShots, {
        filterId: out.filter.id,
        config: state.config,
        mirror: false,
      });
      const small = document.createElement("canvas");
      small.width = Math.round(comp.softCanvas.width * scale);
      small.height = Math.round(comp.softCanvas.height * scale);
      small.getContext("2d").drawImage(comp.softCanvas, 0, 0, small.width, small.height);
      canvases.push(small);
    }
    // Wait briefly so UI stays responsive on iPad
    await new Promise((r) => setTimeout(r, 20));
    return encodeCanvasesToBlob(canvases, 210);
  }

  async function uploadBlobToSupabase(blob, ext, contentType) {
    const id = Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
    const filename = `cm_${id}.${ext}`;
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${filename}`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        "Content-Type": contentType,
        "x-upsert": "false",
      },
      body: blob,
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`Upload cloud gagal (${res.status}): ${txt}`);
    }
    return filename;
  }

  async function saveSessionAndQr(out) {
    const myToken = ++state.uploadToken;
    $("qr-status").textContent = "Membuat Live GIF & QR cloud…";
    $("qr-container").textContent = "⏳";
    const gifBtn = $("btn-download-gif");
    gifBtn.disabled = true;
    gifBtn.textContent = "🎞 Membuat Live GIF…";

    // Build Live GIF in browser (works 100% offline!)
    let gifBlob = null;
    try {
      gifBlob = await buildLiveGif(out);
      if (myToken !== state.uploadToken) return;
      if (state.liveGifUrl) URL.revokeObjectURL(state.liveGifUrl);
      state.liveGifBlob = gifBlob;
      state.liveGifUrl = URL.createObjectURL(gifBlob);
      gifBtn.disabled = false;
      gifBtn.textContent = "🎞 Simpan Live GIF ke Device";
      if (state.viewMode === "gif") {
        $("result-canvas").classList.add("hidden");
        const gp = $("result-gif-preview");
        gp.src = state.liveGifUrl;
        gp.classList.remove("hidden");
      }
    } catch (e) {
      gifBtn.textContent = "🎞 GIF tidak tersedia";
    }

    // 1) Upload to local server silently if running on the laptop bridge (for printing & gallery)
    const localPromise = (async () => {
      try {
        const printDataUrl = out.printCanvas.toDataURL("image/png");
        const softDataUrl = out.softCanvas === out.printCanvas ? printDataUrl : out.softCanvas.toDataURL("image/png");
        const rawShots = state.shots.filter(Boolean).map((img) => img.src);
        const res = await fetch("/api/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: state.currentSession ? state.currentSession.id : "",
            templateId: out.template.id,
            templateName: out.template.name,
            eventTitle: state.config.eventTitle,
            filterName: out.filter.name,
            printDataUrl,
            softDataUrl,
            rawShots,
          }),
        });
        if (!res.ok) return null;
        const data = await res.json();
        if (data && data.ok) {
          state.currentSession = data.session;
          return data.session;
        }
      } catch (e) {}
      return null;
    })();

    // 2) Upload PNG + Live GIF to Supabase Cloud so QR gives BOTH from any phone!
    try {
      const pngBlob = await new Promise((resolve, reject) =>
        out.softCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Canvas export gagal"))), "image/png")
      );
      const [pngName, gifName] = await Promise.all([
        uploadBlobToSupabase(pngBlob, "png", "image/png"),
        gifBlob ? uploadBlobToSupabase(gifBlob, "gif", "image/gif").catch(() => null) : Promise.resolve(null),
      ]);
      if (myToken !== state.uploadToken) return;
      const dlUrl = `${CLOUD_DL_BASE}${encodeURIComponent(pngName)}${gifName ? `&g=${encodeURIComponent(gifName)}` : ""}`;
      $("qr-container").innerHTML = renderQRSvg(dlUrl, 132, 3);
      $("qr-url").textContent = dlUrl;
      $("qr-status").textContent = gifName
        ? "Scan QR untuk download Foto HD + Live GIF!"
        : "Scan QR dengan HP mana saja (4G/5G/Wi-Fi)!";
      const localSession = await localPromise;
      if (localSession && state.config.autoPrint && !localSession.printed) {
        triggerPrint();
      }
      return;
    } catch (cloudErr) {
      // Fallback to local LAN QR if cloud unavailable (e.g., offline hotspot)
      const localSession = await localPromise;
      if (myToken !== state.uploadToken) return;
      if (localSession && localSession.downloadUrl) {
        $("qr-container").innerHTML = renderQRSvg(localSession.downloadUrl, 132, 3);
        $("qr-url").textContent = localSession.downloadUrl;
        $("qr-status").textContent = "QR Lokal (Wi-Fi sama) — cloud offline.";
        if (state.config.autoPrint && !localSession.printed) triggerPrint();
      } else {
        $("qr-container").textContent = "OFFLINE";
        $("qr-url").textContent = "—";
        $("qr-status").textContent = "Tidak ada internet — pakai tombol Simpan Foto & Live GIF di atas.";
      }
    }
  }

  async function downloadLiveGif() {
    if (!state.liveGifBlob) {
      showToast("Live GIF masih diproses…", true);
      return;
    }
    const filename = `capture_memory_${state.templateId}_${Date.now()}.gif`;
    if (navigator.canShare) {
      try {
        const file = new File([state.liveGifBlob], filename, { type: "image/gif" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: "Capture Memory Live GIF" });
          return;
        }
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    const url = state.liveGifUrl || URL.createObjectURL(state.liveGifBlob);
    const a = document.createElement("a");
    a.download = filename;
    a.href = url;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast("Live GIF tersimpan ke folder Download!");
  }

  async function triggerPrint() {
    if (!state.currentSession) {
      showToast("Tunggu hasil tersimpan dulu sebelum print.", true);
      return;
    }
    const btn = $("btn-print");
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = "🖨 Mengirim ke printer…";
    try {
      const res = await fetch("/api/print", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: state.currentSession.id,
          printerName: state.config.printerName,
          copies: state.printCopies,
        }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Print gagal");
      showToast(`Terkirim ke ${data.result.printer} (${state.printCopies}×)!`);
    } catch (err) {
      showToast(`Print gagal: ${err.message}`, true);
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  }

  async function downloadLocalPng() {
    if (!state.lastComposite) return;
    const src = state.viewMode === "sheet" ? state.lastComposite.printCanvas : state.lastComposite.softCanvas;
    const filename = `photobooth_${state.templateId}_${Date.now()}.png`;

    // Prefer native Share sheet on iPad/Android so users can tap "Save Image" straight to Photos/Gallery
    if (navigator.canShare && src.toBlob) {
      try {
        const blob = await new Promise((resolve) => src.toBlob(resolve, "image/png"));
        if (blob) {
          const file = new File([blob], filename, { type: "image/png" });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: state.config.eventTitle || "Photobooth" });
            return;
          }
        }
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }

    const a = document.createElement("a");
    a.download = filename;
    a.href = src.toDataURL("image/png");
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast("Foto tersimpan ke folder Download!");
  }

  // Settings Modal
  async function openSettings() {
    $("modal-settings").classList.remove("hidden");
    await refreshPrinters();
    $("cfg-eventTitle").value = state.config.eventTitle || "";
    $("cfg-eventSubtitle").value = state.config.eventSubtitle || "";
    $("cfg-openTime").value = state.config.openTime || "";
    $("cfg-pillText").value = state.config.pillText || "";
    $("cfg-footerText").value = state.config.footerText || "";
    $("cfg-rulesBody").value = state.config.rulesBody || "";
    $("cfg-countdownSec").value = state.config.countdownSec || 3;
    $("cfg-copies").value = state.config.copies || 1;
    $("cfg-mirrorCamera").checked = !!state.config.mirrorCamera;
    $("cfg-autoPrint").checked = !!state.config.autoPrint;
    if (state.serverInfo) {
      $("info-kiosk-url").textContent = state.serverInfo.kioskUrl || "—";
      $("info-dl-url").textContent = state.serverInfo.downloadBaseUrl || "—";
    }
  }

  async function refreshPrinters() {
    try {
      const res = await fetch("/api/info");
      const data = await res.json();
      if (!data.ok) return;
      state.serverInfo = data;
      const sel = $("cfg-printerName");
      sel.innerHTML = '<option value="">— Pilih Printer —</option>';
      (data.printers || []).forEach((p) => {
        const opt = document.createElement("option");
        opt.value = p.name;
        opt.textContent = p.name + (p.isSelphy ? " ★ SELPHY" : p.isDefault ? " (Default)" : "");
        if (p.name === state.config.printerName) opt.selected = true;
        sel.appendChild(opt);
      });
    } catch (e) {}
  }

  async function saveSettings() {
    const payload = {
      eventTitle: $("cfg-eventTitle").value.trim() || "PHOTOBOOTH",
      eventSubtitle: $("cfg-eventSubtitle").value.trim(),
      openTime: $("cfg-openTime").value.trim(),
      pillText: $("cfg-pillText").value.trim(),
      footerText: $("cfg-footerText").value.trim(),
      rulesBody: $("cfg-rulesBody").value.trim(),
      printerName: $("cfg-printerName").value,
      countdownSec: Number($("cfg-countdownSec").value) || 3,
      copies: Number($("cfg-copies").value) || 1,
      mirrorCamera: $("cfg-mirrorCamera").checked,
      autoPrint: $("cfg-autoPrint").checked,
    };
    state.config = { ...state.config, ...payload };
    state.printCopies = state.config.copies;
    applyConfigToUI();
    updatePrinterUI(state.serverInfo ? state.serverInfo.printers : []);
    try {
      await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      showToast("Pengaturan tersimpan!");
    } catch (e) {
      showToast("Tersimpan lokal (server offline).");
    }
    $("modal-settings").classList.add("hidden");
    if (state.screen === "template") renderTemplateGrid();
    if (state.screen === "result") renderFinalComposite(false);
  }

  // Gallery Modal
  async function openGallery() {
    $("modal-gallery").classList.remove("hidden");
    const grid = $("gallery-grid");
    grid.innerHTML = '<p class="muted">Memuat riwayat sesi…</p>';
    try {
      const res = await fetch("/api/sessions");
      const data = await res.json();
      if (!data.ok || !data.sessions.length) {
        grid.innerHTML = '<p class="muted">Belum ada sesi foto tersimpan.</p>';
        return;
      }
      grid.innerHTML = "";
      data.sessions.forEach((s) => {
        const card = document.createElement("div");
        card.className = "gal-item";
        card.innerHTML = `
          <img src="${s.softUrl}" alt="${s.id}" />
          <div class="gal-meta"><strong>${s.templateName}</strong><br/>${s.createdAt}</div>
          <div class="gal-actions">
            <button class="btn-secondary" data-qr="${s.downloadUrl}">QR</button>
            <button class="btn-primary" data-reprint="${s.id}">Print</button>
            <button class="btn-ghost" data-del="${s.id}">🗑</button>
          </div>
        `;
        card.querySelector("[data-qr]").onclick = () => {
          $("modal-qr-svg").innerHTML = renderQRSvg(s.downloadUrl, 210, 3);
          $("modal-qr-url").textContent = s.downloadUrl;
          $("modal-qr").classList.remove("hidden");
        };
        card.querySelector("[data-reprint]").onclick = async () => {
          const r = await fetch("/api/print", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: s.id, printerName: state.config.printerName, copies: 1 }),
          });
          const d = await r.json();
          showToast(d.ok ? "Berhasil dikirim ke printer!" : `Gagal: ${d.error}`, !d.ok);
        };
        card.querySelector("[data-del]").onclick = async () => {
          await fetch(`/api/sessions/${s.id}`, { method: "DELETE" });
          openGallery();
        };
        grid.appendChild(card);
      });
    } catch (e) {
      grid.innerHTML = '<p class="muted">Gagal memuat galeri (server offline).</p>';
    }
  }

  // Wire events
  function bindEvents() {
    $("btn-home").onclick = () => go("welcome");
    $("btn-start").onclick = () => go("template");
    $("btn-to-camera").onclick = () => go("camera");
    document.querySelectorAll("[data-go]").forEach((b) => {
      b.onclick = () => go(b.dataset.go);
    });
    document.querySelectorAll("[data-close]").forEach((b) => {
      b.onclick = () => $(b.dataset.close).classList.add("hidden");
    });

    $("btn-capture").onclick = captureAllSequence;
    $("btn-single-capture").onclick = captureSingleShot;
    $("btn-retake-all").onclick = () => {
      state.shots = new Array(getSelectedTemplate().shots).fill(null);
      state.liveFrames = Array.from({ length: getSelectedTemplate().shots }, () => []);
      state.activeSlot = 0;
      renderThumbs();
      updateCameraActionState();
    };
    $("btn-to-result").onclick = () => go("result");
    $("btn-back-cam").onclick = () => go("camera");
    $("btn-new-session").onclick = () => {
      state.shots = [];
      state.liveFrames = [];
      state.liveGifBlob = null;
      if (state.liveGifUrl) { URL.revokeObjectURL(state.liveGifUrl); state.liveGifUrl = null; }
      state.activeSlot = 0;
      state.currentSession = null;
      go("template");
    };

    $("btn-retry-camera").onclick = startCamera;
    $("btn-flip-cam").onclick = () => {
      state.facingMode = state.facingMode === "user" ? "environment" : "user";
      startCamera();
    };
    $("btn-mirror-toggle").onclick = () => {
      state.config.mirrorCamera = !state.config.mirrorCamera;
      applyConfigToUI();
      $("camera-video").classList.toggle("mirror", !!state.config.mirrorCamera && state.facingMode === "user");
    };

    const openFile = () => $("file-input").click();
    $("btn-upload-photo").onclick = openFile;
    $("btn-upload-inline").onclick = openFile;
    $("btn-demo-shots").onclick = makeDemoShots;
    $("file-input").onchange = (e) => {
      handleUploadedFiles(e.target.files);
      e.target.value = "";
    };

    $("btn-view-soft").onclick = () => {
      state.viewMode = "soft";
      $("btn-view-soft").classList.add("active");
      $("btn-view-gif").classList.remove("active");
      $("btn-view-sheet").classList.remove("active");
      renderFinalComposite(false);
    };
    $("btn-view-gif").onclick = () => {
      state.viewMode = "gif";
      $("btn-view-gif").classList.add("active");
      $("btn-view-soft").classList.remove("active");
      $("btn-view-sheet").classList.remove("active");
      renderFinalComposite(false);
    };
    $("btn-view-sheet").onclick = () => {
      state.viewMode = "sheet";
      $("btn-view-sheet").classList.add("active");
      $("btn-view-soft").classList.remove("active");
      $("btn-view-gif").classList.remove("active");
      renderFinalComposite(false);
    };

    $("btn-copy-minus").onclick = () => {
      state.printCopies = Math.max(1, state.printCopies - 1);
      $("print-copies").textContent = String(state.printCopies);
    };
    $("btn-copy-plus").onclick = () => {
      state.printCopies = Math.min(10, state.printCopies + 1);
      $("print-copies").textContent = String(state.printCopies);
    };
    $("btn-print").onclick = triggerPrint;
    $("btn-download-local").onclick = downloadLocalPng;
    $("btn-download-gif").onclick = downloadLiveGif;
    $("btn-refresh-qr").onclick = () => {
      if (state.lastComposite) {
        $("btn-refresh-qr").classList.add("hidden");
        saveSessionAndQr(state.lastComposite);
      }
    };

    $("btn-open-settings").onclick = openSettings;
    $("btn-refresh-printers").onclick = refreshPrinters;
    $("btn-save-settings").onclick = saveSettings;
    $("btn-open-gallery").onclick = openGallery;
  }

  bindEvents();
  loadServerInfo();
  onOverlayReady(() => {
    if (state.screen === "template") renderTemplateGrid();
    if (state.screen === "result") renderFinalComposite(false);
  });

  // Register Service Worker for offline mode (works in Chrome, Edge, Safari, Firefox)
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
