/* ===========================
   app.js — Musicala · Violín · Nota larga + Guía de arco con 3 velocidades
   =========================== */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ----- Elementos principales ----- */
const backingEl = $("#backing-track");
const btnBacking = $("#btn-backing");
const vizCanvas = $("#viz");
const ctx = vizCanvas.getContext("2d");
const btnMicOn = $("#btn-mic");
const btnMicOff = $("#btn-mic-stop");
const btnBow = $("#btn-bow");
const bowSpeed = $("#bow-speed");
const bowGuide = $("#bow-guide");
const bowProgress = $("#bow-progress");

/* ----- Estado WebAudio ----- */
let audioCtx, analyser, rafId;
let micStream, micNode;
let srcBackingNode;
let isPlaying = false;

/* ----- Guía de arco ----- */
let bowInterval = null;
let direction = 1;
let elapsed = 0;
let bowTempo = parseInt(bowSpeed.value); // tiempo en ms por ciclo completo (ida y vuelta)

/* ---------- Función para iniciar o pausar la guía ---------- */
function toggleBowGuide() {
  if (bowInterval) {
    clearInterval(bowInterval);
    bowInterval = null;
    bowProgress.style.width = "0%";
    btnBow.textContent = "🎚️ Iniciar guía";
    bowGuide.style.boxShadow = "inset 0 0 8px rgba(0,0,0,.25)";
    return;
  }

  elapsed = 0;
  direction = 1;
  btnBow.textContent = "⏸️ Pausar guía";

  bowInterval = setInterval(() => {
    elapsed += 100;
    const progress = (elapsed / bowTempo) * 100;

    if (progress >= 100) {
      elapsed = 0;
      direction *= -1;
      // Efecto visual al cambiar de sentido
      bowGuide.style.boxShadow = "0 0 15px var(--accent)";
      setTimeout(() => (bowGuide.style.boxShadow = "inset 0 0 8px rgba(0,0,0,.25)"), 150);
    }

    bowProgress.style.width = direction === 1 ? `${progress}%` : `${100 - progress}%`;
  }, 100);
}

/* Cambiar velocidad según selección */
bowSpeed.addEventListener("change", () => {
  bowTempo = parseInt(bowSpeed.value);
  if (bowInterval) {
    clearInterval(bowInterval);
    bowInterval = null;
    toggleBowGuide(); // reinicia con nueva velocidad
  }
});

btnBow.addEventListener("click", toggleBowGuide);

/* ---------- Web Audio ---------- */
function ensureCtx() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 2048;
    srcBackingNode = audioCtx.createMediaElementSource(backingEl);
    srcBackingNode.connect(audioCtx.destination);
  }
}

/* ---------- Visualizador ---------- */
function draw() {
  const len = analyser.fftSize;
  const data = new Uint8Array(len);
  const w = vizCanvas.width;
  const h = vizCanvas.height;

  const loop = () => {
    rafId = requestAnimationFrame(loop);
    analyser.getByteTimeDomainData(data);

    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = "#ffffff";
    for (let i = 1; i < 6; i++) ctx.fillRect(0, (h / 6) * i, w, 1);
    ctx.globalAlpha = 1;

    ctx.lineWidth = 2;
    ctx.strokeStyle = "#6b7bff";
    ctx.beginPath();

    const slice = w / len;
    let x = 0;
    for (let i = 0; i < len; i++) {
      const v = data[i] / 128.0;
      const y = (v * h) / 2;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      x += slice;
    }
    ctx.lineTo(w, h / 2);
    ctx.stroke();
  };

  cancelAnimationFrame(rafId);
  loop();
}

function stopDraw() {
  cancelAnimationFrame(rafId);
  ctx.clearRect(0, 0, vizCanvas.width, vizCanvas.height);
}

/* ---------- Acompañamientos ---------- */
$$(".play-with-backing").forEach(btn => {
  btn.addEventListener("click", async () => {
    ensureCtx();
    if (audioCtx.state === "suspended") await audioCtx.resume();

    const src = btn.dataset.src;
    if (!backingEl.src.endsWith("/" + src)) {
      backingEl.src = src;
      await new Promise(res => (backingEl.readyState >= 2 ? res() : backingEl.addEventListener("canplay", res, { once: true })));
    }

    backingEl.currentTime = 0;
    await backingEl.play();
    isPlaying = true;
    btnBacking.disabled = false;
    btnBacking.textContent = "⏸️ Pausar";
    btnBacking.setAttribute("aria-pressed", "true");
  });
});

btnBacking.addEventListener("click", async () => {
  ensureCtx();
  if (!isPlaying) return;
  if (!backingEl.paused) {
    backingEl.pause();
    btnBacking.textContent = "▶ Reanudar";
    btnBacking.setAttribute("aria-pressed", "false");
  } else {
    if (audioCtx.state === "suspended") await audioCtx.resume();
    backingEl.play();
    btnBacking.textContent = "⏸️ Pausar";
    btnBacking.setAttribute("aria-pressed", "true");
  }
});

/* ---------- Micrófono + visualizador ---------- */
btnMicOn.addEventListener("click", async () => {
  try {
    ensureCtx();
    if (audioCtx.state === "suspended") await audioCtx.resume();

    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    micNode = audioCtx.createMediaStreamSource(micStream);
    micNode.connect(analyser);
    draw();

    btnMicOn.disabled = true;
    btnMicOff.disabled = false;
  } catch (e) {
    alert("No se pudo acceder al micrófono. Revisa permisos del navegador.");
    console.error(e);
  }
});

btnMicOff.addEventListener("click", () => {
  try {
    if (micStream) micStream.getTracks().forEach(t => t.stop());
  } catch {}
  micStream = null;
  micNode = null;
  stopDraw();
  btnMicOn.disabled = false;
  btnMicOff.disabled = true;
});

/* ---------- Pausar visualizador al cambiar de pestaña ---------- */
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopDraw();
  else if (micNode) draw();
});
