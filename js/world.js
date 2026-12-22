// Draws the background (moon, ink-wash mountains, torii gate, petals) and the pixel-art boss.
const World = (() => {
  const TAU = Math.PI * 2;
  let cv, cx, W = 0, H = 0, boss = null, sprite = null;
  const fx = { hitT: -1e9, crit: false, attackT: -1e9, windup: false, deathT: -1e9, bits: [], introT: -1e9 };

  // ---------- pixel sprite: emoji -> 40px -> colours snapped to the boss palette + dark outline ----------
  function makeSprite(emoji, pal, size = 40){
    const c = document.createElement("canvas"); c.width = c.height = size; const x = c.getContext("2d");
    x.font = `${size * .86}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",serif`;
    x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(emoji, size / 2, size * .54);
    const d = x.getImageData(0, 0, size, size), p = d.data;
    const P = pal.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
    const solid = new Uint8Array(size * size);
    for (let i = 0; i < p.length; i += 4){
      if (p[i + 3] < 110){ p[i + 3] = 0; continue; }
      let best = 0, bd = Infinity;
      for (let k = 0; k < P.length; k++){ const dd = (p[i] - P[k][0]) ** 2 + (p[i + 1] - P[k][1]) ** 2 + (p[i + 2] - P[k][2]) ** 2; if (dd < bd){ bd = dd; best = k; } }
      p[i] = P[best][0]; p[i + 1] = P[best][1]; p[i + 2] = P[best][2]; p[i + 3] = 255; solid[i >> 2] = 1;
    }
    const out = new Uint8ClampedArray(p);
    for (let y = 0; y < size; y++) for (let xx = 0; xx < size; xx++){
      const i = y * size + xx; if (solid[i]) continue;
      if ((xx > 0 && solid[i - 1]) || (xx < size - 1 && solid[i + 1]) || (y > 0 && solid[i - size]) || (y < size - 1 && solid[i + size])){
        out[i * 4] = 14; out[i * 4 + 1] = 11; out[i * 4 + 2] = 20; out[i * 4 + 3] = 255; }
    }
    x.putImageData(new ImageData(out, size, size), 0, 0);
    // white version for the hit flash
    const white = document.createElement("canvas"); white.width = white.height = size; const wx = white.getContext("2d");
    wx.drawImage(c, 0, 0); wx.globalCompositeOperation = "source-in"; wx.fillStyle = "#fff"; wx.fillRect(0, 0, size, size);
    return { img: c, white, data: out, size };
  }

  // ---------- scenery ----------
  const ridges = [0, 1, 2, 3].map(k => { const pts = [], s = k * 13.7;
    for (let i = 0; i <= 160; i++){ const t = i / 160; pts.push(Math.sin(t * 6 + s) * .5 + Math.sin(t * 17 + s * 2) * .22 + Math.sin(t * 41 + s) * .08); }
    return pts; });
  const petals = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), s: 2 + Math.random() * 3 | 0, v: .0006 + Math.random() * .0012, w: Math.random() * TAU }));
  const flames = Array.from({ length: 9 }, (_, i) => ({ a: i / 9 * TAU, r: .9 + Math.random() * .3, ph: Math.random() * TAU }));

  function resize(){
    const r = devicePixelRatio || 1; W = innerWidth; H = innerHeight;
    cv.width = W * r; cv.height = H * r; cx = cv.getContext("2d"); cx.setTransform(r, 0, 0, r, 0, 0);
  }

  function bossRect(t){
    const tall = H > W * 1.1;                                       // phone held upright
    const wide = !tall && H <= 520;                                 // phone held sideways
    const size = tall ? Math.min(W * .6, H * .26) : wide ? H * .4 : Math.min(W, H) * .42;
    let bx = tall ? W * .5 : wide ? W * .42 : W * .56;
    let by = (tall ? H * .36 : wide ? H * .6 : H * .42) + Math.sin(t * .002) * 10;
    const since = t - fx.attackT;
    if (since < 520){ const k = Math.sin(Math.min(1, since / 520) * Math.PI); by += k * H * .12; bx -= k * W * .08; return { x: bx, y: by, s: size * (1 + k * .35) }; }
    if (fx.windup) bx += Math.sin(t * .09) * 3;
    const intro = t - fx.introT; if (intro < 700) by -= (1 - intro / 700) ** 3 * H * .5;
    return { x: bx, y: by, s: size };
  }

  function drawScene(t){
    const th = boss ? boss.theme : { sky: ["#0b0918", "#1D1838"], moon: "#EFE6D2", hills: ["#2b2550", "#221d42", "#191532", "#110e22"], gate: "#E8452C", petal: "#E8452C" };
    const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, th.sky[0]); g.addColorStop(.55, th.sky[1]); g.addColorStop(1, "#0E0B14");
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    // moon with halftone shading
    const mx = W * .3, my = H * .32, mr = Math.min(W, H) * .17;
    cx.save(); cx.beginPath(); cx.arc(mx, my, mr, 0, TAU); cx.clip(); cx.fillStyle = th.moon; cx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    cx.fillStyle = "rgba(29,24,56,.35)";
    for (let y = my - mr; y < my + mr; y += 7) for (let x = mx - mr; x < mx + mr; x += 7){
      const s = Math.max(0, (Math.hypot(x - mx + mr * .4, y - my + mr * .3) / mr - .5) * 3.2);
      if (s > 0){ cx.beginPath(); cx.arc(x, y, Math.min(3.4, s), 0, TAU); cx.fill(); } }
    cx.restore();
    cx.fillStyle = "rgba(239,230,210,.07)"; cx.beginPath(); cx.arc(mx, my, mr * 1.5, 0, TAU); cx.fill();
    // ink-wash mountains with mist
    ridges.forEach((pts, k) => { const base = H * (.42 + k * .1), amp = H * (.12 - k * .015);
      cx.fillStyle = th.hills[k]; cx.beginPath(); cx.moveTo(0, H);
      for (let i = 0; i <= 160; i++) cx.lineTo(i / 160 * W, base - pts[i] * amp);
      cx.lineTo(W, H); cx.fill();
      const m = cx.createLinearGradient(0, base - amp * .3, 0, base + amp * .9);
      m.addColorStop(0, "rgba(239,230,210,0)"); m.addColorStop(.5, "rgba(239,230,210,.05)"); m.addColorStop(1, "rgba(239,230,210,0)");
      cx.fillStyle = m; cx.fillRect(0, base - amp, W, amp * 2); });
    // torii gate
    const tx = W * .14, ty = H * .7, ts = Math.min(H * .26, W * .3); cx.fillStyle = th.gate; cx.globalAlpha = .9;
    cx.fillRect(tx - ts * .62, ty - ts, ts * 1.24, ts * .08); cx.fillRect(tx - ts * .5, ty - ts * .8, ts, ts * .06);
    cx.fillRect(tx - ts * .4, ty - ts, ts * .08, ts); cx.fillRect(tx + ts * .32, ty - ts, ts * .08, ts); cx.globalAlpha = 1;
    cx.fillStyle = "#0E0B14"; cx.fillRect(0, H * .82, W, H * .18);
  }

  function drawBoss(t){
    if (!sprite) return;
    const dead = t - fx.deathT < 1e8 && fx.deathT > 0;
    const r = bossRect(t), half = r.s / 2;
    if (!dead){
      // aura + spirit flames
      const au = cx.createRadialGradient(r.x, r.y, 0, r.x, r.y, r.s * .9);
      au.addColorStop(0, boss.theme.aura); au.addColorStop(1, "rgba(0,0,0,0)");
      cx.fillStyle = au; cx.globalAlpha = fx.windup ? .9 + Math.sin(t * .03) * .1 : .7;
      cx.beginPath(); cx.arc(r.x, r.y, r.s * .9, 0, TAU); cx.fill(); cx.globalAlpha = 1;
      for (const f of flames){ const a = f.a + t * .0012, fxp = r.x + Math.cos(a) * r.s * .62 * f.r, fyp = r.y + Math.sin(a) * r.s * .28 * f.r - r.s * .05, fl = 6 + Math.sin(t * .01 + f.ph) * 3;
        cx.fillStyle = boss.theme.flame; cx.fillRect(fxp - 4, fyp - fl, 8, fl + 6); cx.fillStyle = "#fff"; cx.globalAlpha = .7; cx.fillRect(fxp - 2, fyp - fl * .4, 4, fl * .6 + 4); cx.globalAlpha = 1; }
      cx.fillStyle = "rgba(0,0,0,.4)"; cx.beginPath(); cx.ellipse(r.x, H * .8, r.s * .35, r.s * .05, 0, 0, TAU); cx.fill();
      const hit = t - fx.hitT < (fx.crit ? 300 : 200);
      cx.imageSmoothingEnabled = false;
      const jx = hit ? (Math.random() - .5) * (fx.crit ? 26 : 14) : 0;
      cx.drawImage(sprite.img, r.x - half + jx, r.y - half, r.s, r.s);
      if (hit){ cx.globalAlpha = .8; cx.drawImage(sprite.white, r.x - half + jx, r.y - half, r.s, r.s); cx.globalAlpha = 1; }
    }
    // slash marks after the player's hit
    const sh = t - fx.hitT;
    if (sh < 260){ const k = sh / 260; cx.globalAlpha = 1 - k;
      cx.strokeStyle = "#fff"; cx.lineWidth = fx.crit ? 8 : 5; cx.beginPath(); cx.moveTo(r.x - r.s * .6, r.y - r.s * .5); cx.lineTo(r.x - r.s * .6 + r.s * 1.2 * Math.min(1, k * 3), r.y - r.s * .5 + r.s * .95 * Math.min(1, k * 3)); cx.stroke();
      if (fx.crit){ cx.strokeStyle = "#F2C14E"; cx.lineWidth = 4; cx.beginPath(); cx.moveTo(r.x + r.s * .6, r.y - r.s * .45); cx.lineTo(r.x - r.s * .5, r.y + r.s * .5); cx.stroke(); }
      cx.globalAlpha = 1; }
    // claw marks when the boss hits you
    const at = t - fx.attackT;
    if (at > 300 && at < 700){ const k = (at - 300) / 400; cx.globalAlpha = 1 - k; cx.strokeStyle = "#E8452C"; cx.lineWidth = 10;
      for (let i = 0; i < 3; i++){ cx.beginPath(); cx.moveTo(W * (.15 + i * .06), H * .55); cx.lineTo(W * (.05 + i * .06), H * .95); cx.stroke(); }
      cx.globalAlpha = 1; }
    // defeat: the sprite breaks into pixels that float up
    if (dead && fx.bits.length){ const k = (t - fx.deathT) / 1600;
      for (const b of fx.bits){ const e = Math.max(0, k - b.d); if (e <= 0){ cx.fillStyle = b.c; cx.fillRect(b.x, b.y, b.s, b.s); continue; }
        if (e > 1) continue; cx.globalAlpha = 1 - e; cx.fillStyle = b.c;
        cx.fillRect(b.x + b.vx * e * 160, b.y - e * e * 260 + b.vy * e * 60, b.s, b.s); cx.globalAlpha = 1; } }
  }

  function drawPetals(t){
    for (const p of petals){ p.y += p.v; p.x += Math.sin(t * .001 + p.w) * .0004; if (p.y > 1){ p.y = 0; p.x = Math.random(); }
      cx.fillStyle = p.s > 3 ? (boss ? boss.theme.petal : "#E8452C") : "rgba(239,230,210,.55)"; cx.fillRect(p.x * W | 0, p.y * H | 0, p.s, p.s); }
  }

  return {
    init(canvas){ cv = canvas; resize(); addEventListener("resize", resize); },
    setBoss(def){ boss = def; sprite = def ? makeSprite(def.emoji, def.palette) : null; fx.deathT = -1; fx.bits = []; fx.introT = performance.now(); },
    hit(crit){ fx.hitT = performance.now(); fx.crit = crit; },
    attack(){ fx.attackT = performance.now(); },
    windup(on){ fx.windup = on; },
    defeat(){
      if (!sprite) return; const t = performance.now(), r = bossRect(t), n = sprite.size, px = r.s / n; fx.bits = [];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++){ const i = (y * n + x) * 4; if (sprite.data[i + 3] < 200) continue;
        fx.bits.push({ x: r.x - r.s / 2 + x * px, y: r.y - r.s / 2 + y * px, s: Math.ceil(px), c: `rgb(${sprite.data[i]},${sprite.data[i + 1]},${sprite.data[i + 2]})`,
          vx: (Math.random() - .5) * 2, vy: Math.random() - .5, d: (n - y) / n * .4 + Math.random() * .15 }); }
      fx.deathT = t;
    },
    bossPoint(){ const r = bossRect(performance.now()); return { x: r.x, y: r.y }; },
    frame(t){ if (!cx) return; drawScene(t); drawBoss(t); drawPetals(t); },
  };
})();
