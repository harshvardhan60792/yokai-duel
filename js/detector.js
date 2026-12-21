// Talks to the YOLO26 model trained on Roboflow.
// Each webcam frame is sent to Roboflow's hosted API, which answers with boxes like:
//   { x, y, width, height, confidence, class: "Rock" }
const Detector = (() => {
  // words that may appear in the dataset's class names, for each move
  const MOVE_WORDS = {
    rock: ["rock", "fist", "stone"],
    paper: ["paper", "palm", "open"],
    scissors: ["scissor", "victory", "peace"],
  };
  const ENDPOINTS = ["https://serverless.roboflow.com", "https://detect.roboflow.com"];
  let endpoint = 0;

  class DetectError extends Error { constructor(kind, msg){ super(msg); this.kind = kind; } }

  function toMove(name){
    name = String(name || "").toLowerCase();
    for (const [move, words] of Object.entries(MOVE_WORDS)) if (words.some(w => name.includes(w))) return move;
    return null;
  }

  // Turns what the player pasted into the API paths to try, in order.
  // Accepts "project/3", a pasted Roboflow URL, or a newer model ID like
  // "workspace/rock-paper-scissors-abcde-1-yolo26s-t1".
  function parseModelId(text){
    const parts = String(text || "").trim().replace(/^https?:\/\//, "").split(/[/?#]/).filter(Boolean);
    let v = -1;
    for (let i = parts.length - 1; i >= 0; i--) if (/^\d+$/.test(parts[i])) { v = i; break; }
    if (v >= 1){
      const skip = new Set(["model", "models", "deploy", "dataset", "visualize", "train", "version", "versions"]);
      let p = v - 1;
      while (p >= 0 && skip.has(parts[p])) p--;
      if (p >= 0) return { label: `${parts[p]}/${parts[v]}`, paths: [`${parts[p]}/${parts[v]}`] };
    }
    const slug = parts[parts.length - 1];
    if (!slug || !/^[\w-]+$/.test(slug)) return null;
    const paths = [];
    const m = slug.match(/^(.+)-(\d+)-[a-z0-9]+-t\d+$/i);           // "<project>-<version>-<model>-t<n>"
    if (m) paths.push(`${m[1]}/${m[2]}`);
    if (parts.length >= 2) paths.push(`${parts[parts.length - 2]}/${slug}`);
    paths.push(slug);
    return { label: slug, paths };
  }

  // grab the current webcam frame as a small JPEG (base64), which is what Roboflow wants
  const grab = document.createElement("canvas");
  function frameToBase64(video){
    const w = 416, h = Math.round(w * video.videoHeight / video.videoWidth) || 312;
    grab.width = w; grab.height = h;
    grab.getContext("2d").drawImage(video, 0, 0, w, h);
    return { b64: grab.toDataURL("image/jpeg", .7).split(",")[1], w, h };
  }

  let workingPath = null;                               // remembered once a path answers
  async function callRoboflow(b64, modelId, apiKey){
    const id = parseModelId(modelId);
    if (!id) throw new DetectError("model", "The model ID should look like project-name/1. Fix it in Settings.");
    if (!apiKey) throw new DetectError("key", "Add your Roboflow API key in Settings, or choose the in-browser model.");
    const paths = id.paths.includes(workingPath) ? [workingPath] : id.paths;
    let denied = false, reached = false;
    for (const path of paths){
      for (let i = 0; i < ENDPOINTS.length; i++){
        const base = ENDPOINTS[(endpoint + i) % ENDPOINTS.length];
        let res;
        try {
          res = await fetch(`${base}/${path}?api_key=${encodeURIComponent(apiKey)}`, {
            method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: b64,
          });
        } catch (e) { continue; }                     // network problem: try the other address
        reached = true;
        if (res.ok){ endpoint = (endpoint + i) % ENDPOINTS.length; workingPath = path; return res.json(); }
        if (res.status === 401 || res.status === 403){ denied = true; continue; }
        if (res.status === 404 || res.status === 405 || res.status === 400) continue;
        throw new DetectError("server", `Roboflow answered with error ${res.status}. Trying again shortly.`);
      }
    }
    if (denied) throw new DetectError("key", "Roboflow did not accept the API key for this model. Check both in Settings.");
    if (!reached) throw new DetectError("net", "Could not reach Roboflow. Check your internet connection.");
    throw new DetectError("model", "Roboflow could not find this model. Check the model ID in Settings.");
  }

  // ---------- live loop state ----------
  const state = { busy: false, lastSent: 0, latency: 0, frames: 0, error: null, errStreak: 0, backoffUntil: 0, dets: [], at: 0 };

  // one detection step, called every animation frame.
  // engine: "roboflow" (our YOLO26 model), "browser" (backup that runs on this device) or "demo"
  async function tick(video, engine, settings, demoMove){
    const now = performance.now();
    if (engine === "demo"){
      // demo mode: the "model" sees whatever move was picked with keys 1/2/3
      if (now - state.at > 200){
        state.dets = demoMove ? [{ move: demoMove, conf: .8 + Math.random() * .19, x: .5, y: .5, w: .4, h: .5, label: demoMove }] : [];
        state.at = now; state.latency = 0; state.error = null;
      }
      return;
    }
    if (engine === "browser"){
      if (state.busy || !video || !video.videoWidth || now < state.backoffUntil || now - state.lastSent < 66) return;
      state.busy = true; state.lastSent = now;
      try {
        await LocalHands.load();
        const t0 = performance.now();
        state.dets = LocalHands.detect(video);
        state.latency = performance.now() - t0; state.frames++;
        state.at = performance.now(); state.error = null; state.errStreak = 0;
      } catch (e) {
        state.error = new DetectError("local", e.message || "The in-browser model could not start.");
        state.backoffUntil = performance.now() + 5000; state.dets = [];
      } finally { state.busy = false; }
      return;
    }
    if (state.busy || !video || !video.videoWidth || now < state.backoffUntil || now - state.lastSent < 1000 / YD_CONFIG.MAX_FPS) return;
    state.busy = true; state.lastSent = now;
    try {
      const f = frameToBase64(video), t0 = performance.now();
      const out = await callRoboflow(f.b64, settings.modelId, settings.apiKey);
      state.latency = performance.now() - t0; state.frames++;
      const iw = (out.image && out.image.width) || f.w, ih = (out.image && out.image.height) || f.h;
      state.dets = (out.predictions || []).map(p => ({
        move: toMove(p.class), conf: p.confidence, label: p.class,
        x: p.x / iw, y: p.y / ih, w: p.width / iw, h: p.height / ih,     // 0..1, not mirrored
      })).filter(d => d.move).sort((a, b) => b.conf - a.conf);
      state.at = performance.now(); state.error = null; state.errStreak = 0;
    } catch (e) {
      state.error = e; state.errStreak++; state.backoffUntil = performance.now() + 2500; state.dets = [];
    } finally { state.busy = false; }
  }

  // send one frame and report what came back (for the Settings "Test connection" button)
  async function test(video, engine, settings){
    if (engine === "demo") return "Demo mode needs no model. Press 1, 2 or 3 to pick your move.";
    if (!video || !video.videoWidth) throw new DetectError("camera", "The camera is not on yet, so there is no frame to check.");
    if (engine === "browser"){
      try { await LocalHands.load(); } catch (e) { throw new DetectError("local", e.message); }
      const d = LocalHands.detect(video)[0];
      return d ? `In-browser model ready. It sees ${d.move} (${Math.round(d.conf * 100)}%).` : "In-browser model ready. No hand in this frame, which is fine.";
    }
    const f = frameToBase64(video), out = await callRoboflow(f.b64, settings.modelId, settings.apiKey);
    const preds = out.predictions || [];
    const names = [...new Set(preds.map(p => p.class))];
    return preds.length ? `Connected. The model sees: ${names.join(", ")}.` : "Connected. No hand in this frame, which is fine.";
  }

  return { tick, test, state, toMove, parseModelId, DetectError };
})();
