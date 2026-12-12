/* ---------- Project filter ---------- */
(function () {
  const select = document.getElementById("skillFilter");
  const cards = document.querySelectorAll(".project");
  const count = document.getElementById("count");
  if (!select) return;

  function applyFilter() {
    const val = select.value;
    let shown = 0;
    cards.forEach(card => {
      const match = val === "all" || card.dataset.tags.split(" ").includes(val);
      card.style.display = match ? "" : "none";
      if (match) shown++;
    });
    count.textContent = val === "all" ? `All ${shown} projects` : `${shown} project(s)`;
  }
  select.addEventListener("change", applyFilter);
  applyFilter();
})();

/* ---------- SR-71 Blackbird that follows the cursor ---------- */
(function () {
  const hero = document.querySelector(".hero");
  const canvas = document.getElementById("heroCanvas");
  if (!hero || !canvas) return;
  const ctx = canvas.getContext("2d");

  let w, h, s;
  const plane  = { x: 0, y: 0, vx: 0, vy: 0, hd: -0.6, bank: 0 };
  const target = { x: 0, y: 0 };   // last cursor position inside the hero
  const trail  = [];
  const BASE_SPEED = 7;            // px per frame, normal cruise
  let ab = 0, abGoal = 0;          // afterburner level 0..1 (click + hold)
  let speedFrac = 0;               // current speed relative to cruise, 0..1
  let last = performance.now();

  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const angleDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = hero.getBoundingClientRect();
    w = r.width; h = r.height;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    s = clamp(w * 0.14, 90, 170) / 100;
    if (!plane.x) {                        // first load: fly in to a resting spot
      plane.x = w * 0.2;   plane.y = h * 0.75;
      target.x = w * 0.78; target.y = h * 0.5;
    }
  }

  /* SR-71 top-down outline (nose at +x, length 100, wingspan ~54) */
  const HALF = [[52,0],[30,2.2],[12,4.5],[-26,27],[-31,27],[-38,8],[-50,1.5]];

  function drawPlane() {
    ctx.save();
    ctx.translate(plane.x, plane.y);
    ctx.rotate(plane.hd);
    ctx.scale(s, s * Math.cos(plane.bank));
    ctx.lineWidth = 1.2 / s;
    ctx.lineJoin = "round";

    // fuselage + delta wing + chines
    ctx.beginPath();
    ctx.moveTo(HALF[0][0], HALF[0][1]);
    for (let i = 1; i < HALF.length; i++) ctx.lineTo(HALF[i][0], HALF[i][1]);
    for (let i = HALF.length - 1; i >= 1; i--) ctx.lineTo(HALF[i][0], -HALF[i][1]);
    ctx.closePath();
    ctx.fillStyle = "#0a0f1e";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.stroke();

    // centerline detail
    ctx.strokeStyle = "rgba(255,255,255,0.15)";
    ctx.beginPath(); ctx.moveTo(45, 0); ctx.lineTo(-48, 0); ctx.stroke();

    // engine nacelles, inlet spikes, tail fins
    for (const sg of [-1, 1]) {
      const y = sg * 11;
      ctx.fillStyle = "#18213a";
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.fillRect(-46, y - 2.8, 48, 5.6);
      ctx.strokeRect(-46, y - 2.8, 48, 5.6);
      ctx.beginPath();
      ctx.moveTo(2, y - 2.8); ctx.lineTo(9, y); ctx.lineTo(2, y + 2.8);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#3a4a7a";
      ctx.fillRect(-44, y - 0.6, 14, 1.2);
    }

    // canopy
    ctx.fillStyle = "rgba(130,170,255,0.85)";
    ctx.beginPath(); ctx.ellipse(34, 0, 5, 1.5, 0, 0, 7); ctx.fill();

    // exhaust flames (longer with speed, much longer with afterburner)
    for (const sg of [-1, 1]) {
      const y = sg * 11;
      const len = (3 + 7 * speedFrac + 20 * ab) * (0.85 + Math.random() * 0.3);
      const g = ctx.createLinearGradient(-46, 0, -46 - len, 0);
      g.addColorStop(0, "rgba(255,255,255,0.95)");
      g.addColorStop(0.4, "rgba(140,180,255,0.8)");
      g.addColorStop(1, "rgba(80,120,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-46, y - 2.2); ctx.lineTo(-46 - len, y); ctx.lineTo(-46, y + 2.2);
      ctx.closePath(); ctx.fill();

      if (ab > 0.4) {                      // shock diamonds
        ctx.fillStyle = `rgba(255,255,255,${ab})`;
        for (let k = 1; k <= 3; k++) {
          ctx.beginPath();
          ctx.arc(-46 - len * k * 0.22, y, 0.9, 0, 7);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  function drawTrail() {
    for (const p of trail) {
      const r = p.r + (1 - p.life) * 9;
      ctx.fillStyle = `rgba(255,255,255,${p.life * 0.28})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    }
  }

  function drawHUD() {
    const hdg = ((plane.hd * 180 / Math.PI + 90) % 360 + 360) % 360;
    const mach = Math.min(3.3, speedFrac * 3.0 + ab * 0.3);
    const lines = [
      "SR-71 BLACKBIRD",
      `HDG ${String(Math.round(hdg)).padStart(3, "0")}°   MACH ${mach.toFixed(1)}`,
      "ALT 85,000 FT",
      ab > 0.5 ? "AFTERBURNER: ON" : "CLICK + HOLD: AFTERBURNER"
    ];
    ctx.font = "12px ui-monospace, Menlo, Consolas, monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    lines.forEach((t, i) => ctx.fillText(t, 18, h - 18 - (lines.length - 1 - i) * 16));
  }

  function update(dt) {
    ab += (abGoal - ab) * 0.1 * dt;
    const maxSpeed = BASE_SPEED + 6 * ab;
    const gain = 0.05 + 0.04 * ab;         // afterburner = more aggressive pursuit

    // desired velocity is proportional to distance (capped), so the plane
    // eases to a stop at the cursor instead of orbiting it
    let vx = (target.x - plane.x) * gain;
    let vy = (target.y - plane.y) * gain;
    const sp = Math.hypot(vx, vy);
    if (sp > maxSpeed) { vx *= maxSpeed / sp; vy *= maxSpeed / sp; }

    plane.vx += (vx - plane.vx) * 0.08 * dt;
    plane.vy += (vy - plane.vy) * 0.08 * dt;
    plane.x  += plane.vx * dt;
    plane.y  += plane.vy * dt;

    const speed = Math.hypot(plane.vx, plane.vy);
    speedFrac = clamp(speed / BASE_SPEED, 0, 1);

    // nose points along the direction of travel; heading is held when stopped
    let bankGoal = 0;
    if (speed > 0.4) {
      const diff = angleDiff(plane.hd, Math.atan2(plane.vy, plane.vx));
      plane.hd += diff * 0.1 * dt;
      bankGoal = clamp(diff * 1.2, -0.7, 0.7);
    }
    plane.bank += (bankGoal - plane.bank) * 0.1 * dt;

    // contrails while moving or with afterburner lit
    if (speed > 1 || ab > 0.3) {
      const c = Math.cos(plane.hd), sn = Math.sin(plane.hd), cb = Math.cos(plane.bank);
      for (const sg of [-1, 1]) {
        const lx = -46 * s, ly = sg * 11 * s * cb;
        trail.push({
          x: plane.x + c * lx - sn * ly,
          y: plane.y + sn * lx + c * ly,
          life: 1,
          r: 1.5 + ab * 1.8
        });
      }
    }
    for (const p of trail) p.life -= 0.012 * dt;
    while (trail.length && trail[0].life <= 0) trail.shift();
  }

  function frame(now) {
    const dt = clamp((now - last) / 16.667, 0.1, 3);   // normalize to 60 fps
    last = now;
    update(dt);
    ctx.clearRect(0, 0, w, h);
    drawTrail();
    drawPlane();
    drawHUD();
    requestAnimationFrame(frame);
  }

  hero.addEventListener("pointermove", e => {
    const r = hero.getBoundingClientRect();
    target.x = e.clientX - r.left;
    target.y = e.clientY - r.top;
  });
  hero.addEventListener("pointerdown", e => {
    const r = hero.getBoundingClientRect();
    target.x = e.clientX - r.left;
    target.y = e.clientY - r.top;
    abGoal = 1;
  });
  window.addEventListener("pointerup", () => { abGoal = 0; });
  window.addEventListener("pointercancel", () => { abGoal = 0; });
  window.addEventListener("resize", resize);

  resize();
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    plane.x = target.x; plane.y = target.y;     // static plane, no animation
    drawPlane(); drawHUD();
  } else {
    requestAnimationFrame(frame);
  }
})();
