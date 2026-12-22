// Yokai Duel: game rules, screens and the webcam window.
(() => {
  const $ = id => document.getElementById(id);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pickOne = arr => arr[Math.random() * arr.length | 0];
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = matchMedia("(hover: none)").matches;               // phone or tablet

  // ---------------- rules ----------------
  const MOVES = ["rock", "paper", "scissors"];
  const BEATS = { rock: "scissors", paper: "rock", scissors: "paper" };          // key beats value
  const counterOf = m => MOVES.find(k => BEATS[k] === m);                         // the move that beats m
  const INFO = {
    rock: { k: "石", name: "Earth", e: "✊" }, paper: { k: "紙", name: "Wind", e: "✋" }, scissors: { k: "鋏", name: "Blade", e: "✌️" },
  };
  const weighted = w => { let r = Math.random(), s = 0; for (const m of MOVES){ s += w[m]; if (r < s) return m; } return "rock"; };

  const BOSSES = [
    { id: "kappa", name: "Kappa", title: "of the river", short: "River kappa", kanji: "河", emoji: "🐢", hp: 200, atk: 16,
      palette: ["#7CF0D6", "#3FA58F", "#1f5c55", "#EFE6D2", "#F2C14E", "#2a1d33"],
      theme: { sky: ["#06121a", "#0f2a33"], moon: "#d9f3ea", hills: ["#1c3b44", "#163038", "#10232a", "#0b171c"], gate: "#E8452C", petal: "#7CF0D6", aura: "rgba(124,240,214,.25)", flame: "#7CF0D6" },
      habit: "It trusts its heavy shell, so it throws <b>rock</b> most of the time.",
      ai: () => weighted({ rock: .55, paper: .25, scissors: .2 }) },
    { id: "kitsune", name: "Kitsune", title: "fox of nine folds", short: "Kitsune", kanji: "狐", emoji: "🦊", hp: 280, atk: 21,
      palette: ["#EFE6D2", "#F2C14E", "#E8452C", "#8a2b1c", "#2a1d33", "#ffffff"],
      theme: { sky: ["#0b0918", "#1D1838"], moon: "#EFE6D2", hills: ["#2b2550", "#221d42", "#191532", "#110e22"], gate: "#E8452C", petal: "#E8452C", aura: "rgba(124,240,214,.22)", flame: "#7CF0D6" },
      habit: "After losing, she folds into <b>paper</b>. Otherwise she likes to <b>copy your last move</b>.",
      ai: ctx => (ctx.bossLost && Math.random() < .75) ? "paper" : (ctx.playerLast && Math.random() < .55) ? ctx.playerLast : pickOne(MOVES) },
    { id: "oni", name: "Oni", title: "at the gate", short: "Gate oni", kanji: "鬼", emoji: "👹", hp: 360, atk: 27,
      palette: ["#E8452C", "#8a2b1c", "#F2C14E", "#EFE6D2", "#2a1d33", "#ffffff"],
      theme: { sky: ["#16060a", "#3a0d14"], moon: "#ffb199", hills: ["#3a1418", "#2c0f13", "#1f0a0d", "#140608"], gate: "#F2C14E", petal: "#F2C14E", aura: "rgba(232,69,44,.28)", flame: "#E8452C" },
      habit: "It reads your last move and throws the one that <b>beats it</b>.",
      ai: ctx => (ctx.playerLast && Math.random() < .6) ? counterOf(ctx.playerLast) : pickOne(MOVES) },
  ];

  const CHARMS = [
    { id: "stone",   k: "石", name: "Stone heart",   desc: "Winning with Earth deals ×1.6 damage." },
    { id: "lantern", k: "灯", name: "Paper lantern", desc: "Heal 12 HP on every draw." },
    { id: "twin",    k: "双", name: "Twin edge",     desc: "Blade lands critical hits from 80% sure." },
    { id: "mask",    k: "面", name: "Fox mask",      desc: "Draws still deal 15 damage." },
    { id: "bell",    k: "鈴", name: "Iron bell",     desc: "Take 30% less damage." },
    { id: "ki",      k: "気", name: "Ki surge",      desc: "Critical hits deal ×2.5 instead of ×1.8." },
  ];

  // ---------------- settings (saved in this browser only) ----------------
  const SKEY = "yokaiDuel.settings";
  const saved = JSON.parse(localStorage.getItem(SKEY) || "{}");
  const settings = Object.assign({ modelId: YD_CONFIG.MODEL_ID || "", apiKey: "", engine: "browser", thermal: true, sound: true, voice: true }, saved);
  if (!saved.engine) settings.engine = saved.demo ? "demo" : (saved.modelId && saved.apiKey) ? "roboflow" : "browser";
  delete settings.demo;
  // if Roboflow stops answering mid-game, switch to the in-browser model until Settings are saved again
  let fallback = false;
  const engine = () => (settings.engine === "roboflow" && fallback) ? "browser" : settings.engine;
  const isDemo = () => settings.engine === "demo";
  const ENGINE_TAG = { roboflow: "Roboflow", browser: "In-browser", demo: "Demo mode" };
  const saveSettings = () => localStorage.setItem(SKEY, JSON.stringify(settings));
  const applySound = () => { Sfx.enabled = settings.sound; Announcer.enabled = settings.sound && settings.voice; };
  applySound();
  const best = () => +localStorage.getItem("yokaiDuel.best") || 0;

  // ---------------- run state ----------------
  let phase = "title";            // title | intro | idle | chant | read | resolve | charm | end
  let run = null, boss = null, ctx = null, demoMove = null, samples = [], lastSampleAt = 0, charmChoices = [];

  function newRun(){
    run = { level: 1, xp: 0, hp: 100, maxHp: 100, score: 0, combo: 0, bestCombo: 0, crits: 0, rounds: 0, stage: 0, charms: [],
            beaten: 0, confSum: 0, confN: 0 };
  }
  const has = id => run && run.charms.includes(id);
  const xpNeed = () => 60 + run.level * 40;
  const critLineFor = move => (move === "scissors" && has("twin")) ? .8 : YD_CONFIG.CRIT_LINE;

  // ---------------- camera ----------------
  const video = document.createElement("video"); video.muted = true; video.playsInline = true;
  let camState = "off";            // off | starting | live | blocked
  async function startCamera(){
    if (camState === "live" || camState === "starting") return;
    camState = "starting";
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: "user" }, audio: false });
      video.srcObject = stream; await video.play(); camState = "live";
    } catch (e) {
      camState = "blocked";
      toast("Camera blocked. Allow camera access for this page, or choose demo mode in Settings.");
    }
    updateModeLine();
  }

  // ---------------- webcam window (mirrored, optional thermal look) ----------------
  const cam = $("cam"), cc = cam.getContext("2d", { willReadFrequently: true });
  const LUT = (() => { const S = [[0, "#0E0B14"], [.3, "#1D1838"], [.5, "#6A2BD9"], [.65, "#E8452C"], [.82, "#F2C14E"], [1, "#FFF6E4"]], out = [];
    const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    for (let i = 0; i < 256; i++){ const v = i / 255; let k = 0; while (k < S.length - 2 && v > S[k + 1][0]) k++;
      const t = (v - S[k][0]) / (S[k + 1][0] - S[k][0]), A = hx(S[k][1]), B = hx(S[k + 1][1]); out.push(A.map((a, j) => a + (B[j] - a) * t)); }
    return out; })();
  const demoHand = document.createElement("canvas"); demoHand.width = 160; demoHand.height = 120;
  const HAND_EMOJI = { rock: "✊", paper: "✋", scissors: "✌️" };

  function drawCam(){
    const CW = cam.width, CH = cam.height;
    let crop = null;
    cc.fillStyle = "#000"; cc.fillRect(0, 0, CW, CH);
    if (camState === "live" && video.videoWidth){
      const vw = video.videoWidth, vh = video.videoHeight, a = CW / CH;
      crop = vw / vh > a ? { sx: (vw - vh * a) / 2, sy: 0, sw: vh * a, sh: vh, vw, vh } : { sx: 0, sy: (vh - vw / a) / 2, sw: vw, sh: vw / a, vw, vh };
      cc.save(); cc.translate(CW, 0); cc.scale(-1, 1); cc.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, CW, CH); cc.restore();
    } else if (isDemo()){
      const d = demoHand.getContext("2d"); d.clearRect(0, 0, 160, 120); d.font = "80px serif"; d.textAlign = "center"; d.textBaseline = "middle";
      d.fillText(HAND_EMOJI[demoMove || "rock"], 84, 64); cc.drawImage(demoHand, 0, 0);
    } else {
      cc.fillStyle = "#EFE6D2"; cc.font = "12px DotGothic16, monospace"; cc.textAlign = "center";
      cc.fillText(camState === "blocked" ? "Camera blocked" : "Waiting for camera", CW / 2, CH / 2); cc.textAlign = "start";
    }
    if (settings.thermal && (camState === "live" || isDemo())){
      const img = cc.getImageData(0, 0, CW, CH), p = img.data;
      for (let i = 0; i < p.length; i += 4){
        let v = p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11;
        v = Math.max(0, Math.min(255, (v * 1.1 + (Math.random() - .5) * 14) | 0));
        const c = LUT[v]; p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2];
      }
      cc.putImageData(img, 0, 0);
    }
    // the model's box around the hand (mirrored to match the picture)
    const d = liveDets()[0];
    if (d){
      let x = d.x, y = d.y, w = d.w, h = d.h;
      if (crop){ x = (x * crop.vw - crop.sx) / crop.sw; y = (y * crop.vh - crop.sy) / crop.sh; w = w * crop.vw / crop.sw; h = h * crop.vh / crop.sh; }
      x = 1 - x;
      const sure = d.conf >= critLineFor(d.move);
      cc.strokeStyle = sure ? "#F2C14E" : "#EFE6D2"; cc.lineWidth = 2;
      cc.strokeRect((x - w / 2) * CW, (y - h / 2) * CH, w * CW, h * CH);
      cc.fillStyle = sure ? "#F2C14E" : "#EFE6D2"; cc.fillRect((x - w / 2) * CW, (y - h / 2) * CH - 9, 44, 9);
      cc.fillStyle = "#0E0B14"; cc.font = "8px monospace"; cc.fillText(`${INFO[d.move].name} ${Math.round(d.conf * 100)}`, (x - w / 2) * CW + 2, (y - h / 2) * CH - 2);
    }
  }

  // fresh detections only (older than 1.5 s counts as "no hand")
  const liveDets = () => performance.now() - Detector.state.at < 1500 ? Detector.state.dets : [];

  // ---------------- command box (live "what the model sees") ----------------
  let lastErrorShown = "";
  function updateCommand(){
    const dets = liveDets(), bestBy = {};
    for (const d of dets) if (!bestBy[d.move] || d.conf > bestBy[d.move]) bestBy[d.move] = d.conf;
    const top = dets[0];
    document.querySelectorAll("#moves li").forEach(li => {
      const m = li.dataset.move, c = bestBy[m] || 0;
      li.classList.toggle("on", !!top && top.move === m);
      li.querySelector(".pct").textContent = Math.round(c * 100) + "%";
    });
    const line = critLineFor(top ? top.move : null);
    $("critLine").style.left = (line * 100) + "%";
    $("focusBar").style.width = top ? (top.conf * 100) + "%" : "0%";
    const ft = $("focusText"), err = Detector.state.error;
    ft.classList.remove("ready");
    if (err && !isDemo()){ ft.textContent = engine() === "browser" && LocalHands.info.status !== "failed" ? "Model loading" : "Model offline"; if (err.message !== lastErrorShown){ lastErrorShown = err.message; toast(err.message); } }
    else if (!top) ft.textContent = isDemo() ? "Press 1, 2 or 3" : (engine() === "browser" && LocalHands.info.status === "loading") ? "Loading model..." : "Show your hand";
    else if (top.conf >= line){ ft.textContent = "Critical ready"; ft.classList.add("ready"); }
    else ft.textContent = "Steady...";
    $("camTag").textContent = isDemo() ? "Demo mode" : camState === "live" ? `${fallback ? "Backup" : ENGINE_TAG[engine()]}, ${Math.round(Detector.state.latency)} ms` : camState === "blocked" ? "Camera blocked" : "Camera starting";
  }

  // ---------------- HUD ----------------
  function renderPath(){
    const html = [];
    BOSSES.forEach((b, i) => {
      if (i) html.push(`<div class="link ${run && i <= run.beaten ? "done" : ""}"></div>`);
      const st = !run ? "" : i < run.beaten ? "done" : i === run.stage ? "now" : "";
      html.push(`<div class="node ${st}"><div class="gate">${st === "done" ? "✓" : i <= (run ? run.stage : 0) ? i + 1 : "?"}</div>${b.short}</div>`);
    });
    $("path").innerHTML = html.join("");
  }
  function renderCharms(){
    $("charms").innerHTML = run.charms.length ? run.charms.map(id => { const c = CHARMS.find(x => x.id === id);
      return `<div class="charm" title="${c.desc}"><div class="ic"><span>${c.k}</span></div>${c.name}</div>`; }).join("")
      : `<p class="empty">No charms yet. Beat a spirit to choose one.</p>`;
  }
  function renderHud(){
    $("lvl").textContent = `Lv ${run.level}`; $("heroLv").textContent = `Lv ${run.level}`;
    $("xpBar").style.width = Math.min(100, run.xp / xpNeed() * 100) + "%";
    $("xpText").textContent = `XP ${run.xp} / ${xpNeed()}`; $("scoreText").textContent = `Score ${run.score.toLocaleString()}`;
    const hp = Math.max(0, run.hp) / run.maxHp * 100;
    $("heroHp").style.width = hp + "%"; $("heroLag").style.width = hp + "%";
    $("heroNum").textContent = `HP ${Math.max(0, run.hp)} / ${run.maxHp}`;
    $("comboText").textContent = run.combo > 1 ? `Combo ×${run.combo}` : "Combo 0";
    $("kiBar").style.width = Math.min(100, run.combo * 20) + "%";
    if (boss){
      const bh = Math.max(0, boss.hpNow) / boss.hp * 100;
      $("bossHp").style.width = bh + "%"; $("bossLag").style.width = bh + "%";
      $("bossNum").textContent = `HP ${Math.max(0, boss.hpNow)} / ${boss.hp}`;
      $("roundText").textContent = `Round ${ctx.round}`;
      const h = $("habit");
      if (ctx.round > 3){ h.innerHTML = `Habit spotted: ${boss.habit}`; h.classList.remove("locked"); }
      else { h.textContent = `Watch it closely. Its habit shows after ${4 - ctx.round} more round${ctx.round === 3 ? "" : "s"}.`; h.classList.add("locked"); }
    }
  }
  function log(text){
    const el = $("log"), p = document.createElement("p"); p.innerHTML = text; el.appendChild(p);
    while (el.children.length > 4) el.firstChild.remove();
  }
  function toast(text){
    const t = document.createElement("div"); t.className = "toast"; t.textContent = text; $("toasts").appendChild(t);
    setTimeout(() => t.remove(), 4200);
  }

  // popups: damage numbers etc. (x, y in viewport pixels)
  function popup(html, x, y, cls = ""){
    const box = $("popups").getBoundingClientRect(), el = document.createElement("div");
    el.className = "pop " + cls; el.innerHTML = html; el.style.left = (x - box.left) + "px"; el.style.top = (y - box.top) + "px";
    $("popups").appendChild(el); setTimeout(() => el.remove(), 1500);
  }
  const heroPoint = () => { const r = $("hero").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * .35 }; };
  function flash(red){ if (reduceMotion) return; const f = $("flash"); f.classList.toggle("red", !!red); f.animate([{ opacity: red ? .45 : .85 }, { opacity: 0 }], { duration: 280 }); }
  function shake(){ if (reduceMotion) return; const h = $("hud"); h.classList.remove("shake"); void h.offsetWidth; h.classList.add("shake"); }

  // ---------------- flow ----------------
  function show(id, on){ $(id).classList.toggle("hidden", !on);
    document.body.classList.toggle("menu", !$("title").classList.contains("hidden") || !$("end").classList.contains("hidden")); }

  // ---------------- "what to do now" line + round result card ----------------
  function guide(text, cls = ""){
    const g = $("guide");
    if (text === undefined) text = isDemo() ? (touch ? "Tap a move, then tap Duel" : "Press 1, 2 or 3 to pick a move, then press Space")
                                            : (touch ? "Tap Duel to start the round" : "Press Space (or click Duel) to start the round");
    g.textContent = text; g.className = "guide " + cls; g.hidden = !text;
  }
  const VERDICT = { win: "You win!", lose: "You lose", draw: "Draw" };
  function showClash(move, bossMove, outcome, crit){
    const c = $("clash"), you = INFO[move], them = INFO[bossMove];
    const why = outcome === "draw" ? `You both chose ${you.name}` : outcome === "win" ? `${you.name} beats ${them.name}` : `${them.name} beats ${you.name}`;
    c.className = "clash " + outcome;
    c.innerHTML = `<div class="side you ${outcome === "win" ? "best" : ""}"><small>You</small><span class="hand">${you.e}</span><b>${you.name}</b><i>${you.k}</i></div>
      <div class="vs">VS</div>
      <div class="side foe ${outcome === "lose" ? "best" : ""}"><small>${boss.name}</small><span class="hand">${them.e}</span><b>${them.name}</b><i>${them.k}</i></div>
      <div class="verdict">${crit ? "Critical hit!" : VERDICT[outcome]}</div>
      <div class="why">${why}.</div><div class="res" id="clashRes"></div>`;
    c.hidden = false;
  }
  function clashResult(text){ const r = $("clashRes"); if (r) r.textContent = text; }
  function hideClash(){ $("clash").hidden = true; }

  // ---------------- how to play ----------------
  let afterHowto = null;
  function openHowto(then){ afterHowto = then || null; show("howto", true); $("howtoBtn").focus(); }
  function closeHowto(){ show("howto", false); localStorage.setItem("yokaiDuel.howto", "1"); const f = afterHowto; afterHowto = null; if (f) f(); }

  async function startRun(){
    if (!localStorage.getItem("yokaiDuel.howto")) return openHowto(startRun);
    if (settings.engine === "roboflow" && (!settings.modelId || !settings.apiKey)){ openSettings(); toast("Add your model ID and API key first, or choose the in-browser model."); return; }
    if (engine() === "browser" && LocalHands.info.status === "failed"){ openSettings(); toast(LocalHands.info.error); return; }
    Sfx.unlock(); newRun(); show("title", false); show("end", false);
    $("log").innerHTML = ""; renderCharms();
    await enterStage(0);
  }

  async function enterStage(i){
    phase = "intro"; run.stage = i; run.hurtThisStage = false;
    boss = Object.assign({}, BOSSES[i]); boss.hpNow = boss.hp;
    ctx = { round: 1, playerLast: null, bossLost: false };
    $("bossName").textContent = boss.name; $("bossTitle").textContent = boss.title; $("bossKanji").textContent = boss.kanji;
    renderPath(); renderHud();
    World.setBoss(boss); Sfx.play("boss"); Announcer.say("boss" + (i + 1));
    $("bannerK").textContent = boss.kanji; $("bannerSmall").textContent = `Spirit ${i + 1} of ${BOSSES.length}`;
    $("bannerBig").textContent = `${boss.name}, ${boss.title}`;
    show("banner", true); await sleep(2700); show("banner", false); Announcer.say("begin");
    log(`${boss.name} appears. Press <b>Space</b> to duel.`);
    phase = "idle"; guide();
  }

  function showChant(kana, romaji, pon){
    const c = $("chant"); c.className = "chant" + (pon ? " pon" : "");
    c.innerHTML = `<span class="kana">${kana}</span><span class="romaji">${romaji}</span>`;
  }

  async function duel(){
    if (phase !== "idle") return;
    if (isDemo() && !demoMove) toast("Demo mode: press 1, 2 or 3 to choose your move.");
    phase = "chant"; World.windup(true); guide("Get ready. Make your hand shape...");
    showChant("じゃん", "3..."); Sfx.play("jan"); Announcer.say("jan"); await sleep(650);
    showChant("けん", "2..."); Sfx.play("ken"); Announcer.say("ken"); await sleep(650);
    showChant("ぽん!", "1... SHOW!", true); Sfx.play("pon"); Announcer.say("pon");
    samples = []; lastSampleAt = 0; phase = "read"; guide("Show your hand to the camera NOW!", "now");
    const recent = liveDets()[0]; if (recent && performance.now() - Detector.state.at < 350) samples.push(recent);
    await sleep(900);
    // the model may be slow: wait a little longer for at least one answer
    const until = performance.now() + 1200;
    while (!samples.length && performance.now() < until && !isDemo()) await sleep(60);
    phase = "resolve"; World.windup(false); guide("");
    $("chant").innerHTML = "";

    let move = null, conf = 0;
    if (isDemo()){ move = demoMove || pickOne(MOVES); conf = samples.length ? samples[0].conf : rand(.82, .99); }
    else if (samples.length){
      const score = {}, top = {};
      for (const s of samples){ score[s.move] = (score[s.move] || 0) + s.conf; top[s.move] = Math.max(top[s.move] || 0, s.conf); }
      move = Object.keys(score).sort((a, b) => score[b] - score[a])[0]; conf = top[move];
    }
    if (!move){
      Sfx.play("miss"); const b = World.bossPoint();
      popup(`<span class="num">?</span><small>No hand seen on pon</small>`, b.x, b.y, "miss");
      log("No hand seen on <b>pon</b>. The spirit waits. Show your hand and try again.");
      phase = "idle"; guide("No hand seen. Keep your hand in the camera box, then press Space again.", "warn"); return;
    }
    await resolve(move, conf);
  }

  async function resolve(move, conf){
    run.rounds++; run.confSum += conf; run.confN++;
    const bossMove = boss.ai(ctx);
    const outcome = move === bossMove ? "draw" : BEATS[move] === bossMove ? "win" : "lose";
    const crit = outcome === "win" && conf >= critLineFor(move);
    const b = World.bossPoint(), me = heroPoint();
    const you = INFO[move], them = INFO[bossMove];
    log(`You: ${you.name}. ${boss.name}: ${them.name}.`);
    showClash(move, bossMove, outcome, crit); Announcer.say(outcome);
    await sleep(700);

    if (outcome === "win"){
      let dmg = (30 + 6 * (run.level - 1)) * rand(.9, 1.1) * (1 + .1 * Math.min(run.combo, 5));
      if (move === "rock" && has("stone")) dmg *= 1.6;
      if (crit) dmg *= has("ki") ? 2.5 : 1.8;
      dmg = Math.round(dmg);
      boss.hpNow -= dmg; run.combo++; run.bestCombo = Math.max(run.bestCombo, run.combo);
      if (run.combo === 3 || run.combo === 5) setTimeout(() => Announcer.say("combo"), 1400);
      run.score += dmg + (crit ? 50 : 0) + run.combo * 5;
      World.hit(crit); Sfx.play(crit ? "crit" : "hit");
      if (crit){ run.crits++; flash(); shake();
        popup(`<span class="tag">会心!</span><span class="num">${dmg}</span><small>Critical, ${Math.round(conf * 100)}% sure</small>`, b.x, b.y);
        log(`${you.name} beats ${them.name}. <b>Critical hit!</b>`); }
      else { popup(`<span class="num">${dmg}</span><small>damage</small>`, b.x, b.y);
        log(`${you.name} beats ${them.name}.${conf < critLineFor(move) ? " Hold steadier for a critical." : ""}`); }
      clashResult(`${boss.name} loses ${dmg} HP${crit ? " (critical hit!)" : ""}`);
      gainXp(crit ? 18 : 12);
    } else if (outcome === "lose"){
      let dmg = Math.round(boss.atk * rand(.9, 1.15) * (has("bell") ? .7 : 1));
      run.hp -= dmg; run.combo = 0; run.hurtThisStage = true;
      World.attack(); Sfx.play("hurt"); flash(true); shake();
      const h = $("hero"); h.classList.remove("hurt"); void h.offsetWidth; h.classList.add("hurt");
      setTimeout(() => popup(`<span class="tag">痛</span><span class="num">-${dmg}</span>`, me.x, me.y, "hurt"), 300);
      log(`${them.name} beats ${you.name}. ${boss.name} strikes for ${dmg}.`);
      clashResult(`You lose ${dmg} HP`);
    } else {
      Sfx.play("draw"); let extra = "";
      if (has("lantern")){ const heal = Math.min(12, run.maxHp - run.hp); run.hp += heal; if (heal) popup(`<span class="num">+${heal}</span>`, me.x, me.y, "heal"); extra += " The lantern heals you."; }
      if (has("mask")){ boss.hpNow -= 15; World.hit(false); popup(`<span class="num">15</span><small>Fox mask</small>`, b.x, b.y); extra += " The fox mask still bites."; }
      if (!has("lantern") && !has("mask")) popup(`<span class="num">Draw</span>`, b.x, b.y, "miss");
      log(`Both threw ${you.name}. A draw.${extra}`);
      clashResult(extra ? extra.trim() : "Nobody gets hurt. Go again.");
    }

    ctx.playerLast = move; ctx.bossLost = outcome === "win"; ctx.round++;
    renderHud();
    await sleep(1900);
    hideClash();

    if (boss.hpNow <= 0) return bossDefeated();
    if (run.hp <= 0) return endGame(false);
    phase = "idle"; guide();
  }

  function gainXp(n){
    run.xp += n;
    while (run.xp >= xpNeed()){
      run.xp -= xpNeed(); run.level++; run.maxHp += 12; run.hp = Math.min(run.maxHp, run.hp + Math.round(run.maxHp * .25));
      Sfx.play("level"); const me = heroPoint();
      setTimeout(() => popup(`<span class="tag">Level up!</span><span class="num">Lv ${run.level}</span>`, me.x, me.y - 60, "heal"), 500);
      log(`<b>Level up!</b> You are now level ${run.level}. Max HP +12, and you heal a little.`);
    }
  }

  async function bossDefeated(){
    phase = "resolve"; World.defeat(); Sfx.play("win"); Announcer.say(run.hurtThisStage ? "winner" : "flawless");
    run.beaten++; run.score += 500 * (run.stage + 1);
    log(`<b>${boss.name} is defeated!</b>`);
    gainXp(50 * (run.stage + 1)); renderHud(); renderPath();
    await sleep(1800);
    if (run.stage === BOSSES.length - 1) return endGame(true);
    run.hp = Math.min(run.maxHp, run.hp + Math.round(run.maxHp * .4)); renderHud();
    showCharmPick();
  }

  function showCharmPick(){
    phase = "charm";
    const pool = CHARMS.filter(c => !has(c.id)).sort(() => Math.random() - .5);
    charmChoices = pool.slice(0, 3);
    $("pickTitle").textContent = `${boss.name} is defeated`;
    $("pickLead").textContent = "You rest at the shrine and heal 40% of your HP. Choose one charm to carry up the mountain.";
    $("pickRow").innerHTML = charmChoices.map((c, i) => `<button class="win pick" data-i="${i}"><div class="ic"><span>${c.k}</span></div><h3>${c.name}</h3><p>${c.desc}</p><kbd>${i + 1}</kbd></button>`).join("");
    $("pickRow").querySelectorAll(".pick").forEach(b => b.onclick = () => chooseCharm(+b.dataset.i));
    show("charmPick", true);
    const first = $("pickRow").querySelector(".pick"); if (first) first.focus();
  }

  async function chooseCharm(i){
    if (phase !== "charm" || !charmChoices[i]) return;
    const c = charmChoices[i]; run.charms.push(c.id); Sfx.play("select");
    show("charmPick", false); renderCharms(); log(`You take the <b>${c.name}</b>. ${c.desc}`);
    await enterStage(run.stage + 1);
  }

  function endGame(won){
    phase = "end"; Announcer.say(won ? "winner" : "gameover");
    if (won) run.score += Math.max(0, run.hp) * 2;
    const prevBest = best(); if (run.score > prevBest) localStorage.setItem("yokaiDuel.best", run.score);
    Sfx.play(won ? "win" : "lose");
    const card = document.querySelector(".end-card"); card.classList.toggle("lose", !won);
    $("endK").textContent = won ? "勝" : "負";
    $("endTitle").textContent = won ? "Shrine cleared" : `You fell to the ${boss.name}`;
    $("endLead").textContent = won ? "All three spirits are beaten. The shrine bell rings for you."
      : `You beat ${run.beaten} of ${BOSSES.length} spirits. Read the habit, hold your gesture steady, and climb again.`;
    const avg = run.confN ? Math.round(run.confSum / run.confN * 100) : 0;
    const stats = [["Score", run.score.toLocaleString(), run.score > prevBest ? "best" : ""], ["Best run", Math.max(prevBest, run.score).toLocaleString(), ""],
      ["Spirits beaten", `${run.beaten} / ${BOSSES.length}`, ""], ["Rounds", run.rounds, ""], ["Critical hits", run.crits, ""],
      ["Model sureness", `${avg}%`, ""]];
    $("endStats").innerHTML = stats.map(([k, v, c]) => `<div class="${c}"><dt>${k}${c ? " (new best)" : ""}</dt><dd>${v}</dd></div>`).join("");
    show("end", true); $("againBtn").focus();
  }

  // ---------------- title + settings ----------------
  function updateModeLine(){
    const m = $("modeLine"); m.classList.remove("warn");
    const warn = t => { m.textContent = t; m.classList.add("warn"); };
    const local = LocalHands.info;
    if (isDemo()) m.textContent = "Demo mode is on: choose moves with keys 1, 2 and 3.";
    else if (camState === "blocked") warn("The camera is blocked. Allow it for this page, or use demo mode.");
    else if (settings.engine === "browser"){
      if (local.status === "failed") warn(local.error);
      else m.textContent = local.status === "ready" ? "In-browser hand reader ready. Nothing leaves your device." : "Loading the in-browser hand reader...";
    }
    else if (!settings.modelId || !settings.apiKey) warn("Add your Roboflow model ID and API key in Settings, or choose the in-browser model.");
    else { const id = Detector.parseModelId(settings.modelId); if (id) m.textContent = `Our YOLO26 model on Roboflow: ${id.label}` + (fallback ? " (offline, using the in-browser backup)" : ""); else warn("The model ID looks wrong. It should look like project-name/1."); }
  }
  function renderModelCard(){
    const s = YD_CONFIG.MODEL_STATS, rows = [["Model", s.name], ["Trained on", `${s.images.toLocaleString()} images`]];
    if (s.map50 != null) rows.push(["mAP50", s.map50]); if (s.precision != null) rows.push(["Precision", s.precision]); if (s.recall != null) rows.push(["Recall", s.recall]);
    rows.push(["Best run", best().toLocaleString()]);
    $("modelCard").innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  }

  const dlg = $("settings");
  function openSettings(){
    $("fModel").value = settings.modelId; $("fKey").value = settings.apiKey;
    document.querySelector(`input[name=engine][value=${settings.engine}]`).checked = true; syncEngineForm();
    $("fThermal").checked = settings.thermal; $("fSound").checked = settings.sound; $("fVoice").checked = settings.voice;
    $("testLine").textContent = ""; $("testLine").classList.remove("bad");
    if (!dlg.open) dlg.showModal();
  }
  const formEngine = () => document.querySelector("input[name=engine]:checked").value;
  function syncEngineForm(){ $("rfFields").disabled = formEngine() !== "roboflow"; $("testLine").textContent = ""; }
  document.querySelectorAll("input[name=engine]").forEach(r => r.onchange = syncEngineForm);
  function readForm(){ return { modelId: $("fModel").value.trim(), apiKey: $("fKey").value.trim(), engine: formEngine(), thermal: $("fThermal").checked, sound: $("fSound").checked, voice: $("fVoice").checked }; }
  $("settingsForm").addEventListener("submit", () => {
    Object.assign(settings, readForm()); saveSettings(); applySound();
    $("soundBtn").classList.toggle("off", !settings.sound);
    Detector.state.error = null; Detector.state.errStreak = 0; Detector.state.backoffUntil = 0; lastErrorShown = ""; fallback = false;
    updateModeLine(); if (!isDemo()) startCamera();
    if (settings.engine === "browser") warmLocal();
  });
  $("testBtn").onclick = async () => {
    const f = readForm(), line = $("testLine"); line.classList.remove("bad");
    line.textContent = f.engine === "roboflow" ? "Sending one camera frame to Roboflow..." : "Loading the in-browser model...";
    if (f.engine !== "demo") await startCamera();
    try { line.textContent = await Detector.test(video, f.engine, f); }
    catch (e){ line.textContent = e.message; line.classList.add("bad"); }
  };
  $("settingsBtn").onclick = openSettings; $("titleSettingsBtn").onclick = openSettings;
  $("soundBtn").onclick = () => { settings.sound = !settings.sound; applySound(); saveSettings(); $("soundBtn").classList.toggle("off", !settings.sound); };
  $("soundBtn").classList.toggle("off", !settings.sound);
  $("howtoBtn").onclick = closeHowto; $("titleHowtoBtn").onclick = () => openHowto(); $("helpBtn").onclick = () => openHowto();
  // demo mode on phones: tap a move instead of pressing 1, 2 or 3
  document.querySelectorAll("#moves li").forEach(li => li.onclick = () => {
    if (!isDemo()) return; demoMove = li.dataset.move; Sfx.play("select");
    if (phase === "idle") guide(`You picked ${INFO[demoMove].name}. ${touch ? "Tap Duel" : "Press Space"} to duel`);
  });
  $("startBtn").onclick = startRun; $("againBtn").onclick = startRun; $("duelBtn").onclick = duel;

  addEventListener("keydown", e => {
    if (dlg.open || e.target.tagName === "INPUT") return;
    const k = e.key.toLowerCase();
    if (!$("howto").classList.contains("hidden")){ if (k === "enter" || k === " " || k === "escape"){ e.preventDefault(); closeHowto(); } return; }
    if (k === " "){ e.preventDefault(); duel(); }
    else if (k === "enter"){ if (phase === "title" || phase === "end"){ e.preventDefault(); startRun(); } }
    else if (["1", "2", "3"].includes(k)){
      const i = +k - 1;
      if (phase === "charm") chooseCharm(i);
      else if (isDemo()){ demoMove = MOVES[i]; Sfx.play("select"); if (phase === "idle") guide(`You picked ${INFO[demoMove].name}. Press Space to duel`); }
    }
    else if (k === "s"){ e.preventDefault(); openSettings(); }
    else if (k === "m") $("soundBtn").click();
  });

  // ---------------- main loop ----------------
  let lastUi = 0;
  function loop(t){
    World.frame(t);
    const active = phase !== "title" && phase !== "end" && phase !== "charm";
    if (active || dlg.open) Detector.tick(video, engine(), settings, demoMove);
    if (settings.engine === "roboflow" && !fallback && Detector.state.errStreak >= 3){
      fallback = true; Detector.state.error = null; Detector.state.errStreak = 0; Detector.state.backoffUntil = 0;
      toast("Roboflow is not answering. Switched to the in-browser backup so you can keep playing."); updateModeLine();
    }
    if (phase === "read" && Detector.state.at > lastSampleAt){ lastSampleAt = Detector.state.at; const d = Detector.state.dets[0]; if (d) samples.push(d); }
    if (t - lastUi > 90){ drawCam(); updateCommand(); lastUi = t; }
    requestAnimationFrame(loop);
  }

  // ---------------- boot ----------------
  World.init($("world"));
  World.setBoss(null);
  document.body.classList.add("menu");
  newRun(); renderPath(); renderCharms(); renderHud(); run = null; renderPath();
  log("Welcome, climber.");
  renderModelCard(); updateModeLine();
  // load the in-browser model early: as the main reader, or ready as Roboflow's backup
  function warmLocal(){ LocalHands.load().catch(() => {}).finally(updateModeLine); updateModeLine(); }
  if (!isDemo()){ startCamera(); if (location.protocol !== "file:") warmLocal(); }
  requestAnimationFrame(loop);

  // for testing in the browser console
  window.YokaiDuel = { get phase(){ return phase; }, get run(){ return run; }, get boss(){ return boss; }, settings };
})();
