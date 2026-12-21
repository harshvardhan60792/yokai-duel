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

  // accepts "project/3", or a pasted Roboflow URL that ends in the project and version
  function parseModelId(text){
    const parts = String(text || "").trim().replace(/^https?:\/\//, "").split(/[/?#]/).filter(Boolean);
    let v = -1;
    for (let i = parts.length - 1; i >= 0; i--) if (/^\d+$/.test(parts[i])) { v = i; break; }
    if (v < 1) return null;
    const skip = new Set(["model", "models", "deploy", "dataset", "visualize", "train", "version", "versions"]);
    let p = v - 1;
    while (p >= 0 && skip.has(parts[p])) p--;
    return p >= 0 ? { project: parts[p], version: parts[v] } : null;
  }

  // grab the current webcam frame as a small JPEG (base64), which is what Roboflow wants
  const grab = document.createElement("canvas");
  function frameToBase64(video){
    const w = 416, h = Math.round(w * video.videoHeight / video.videoWidth) || 312;
    grab.width = w; grab.height = h;
    grab.getContext("2d").drawImage(video, 0, 0, w, h);
    return { b64: grab.toDataURL("image/jpeg", .7).split(",")[1], w, h };
  }

  async function callRoboflow(b64, modelId, apiKey){
    const id = parseModelId(modelId);
    if (!id) throw new DetectError("model", "The model ID should look like project-name/1. Fix it in Settings.");
    if (!apiKey) throw new DetectError("key", "Add your Roboflow API key in Settings, or turn on demo mode.");
    for (let i = 0; i < ENDPOINTS.length; i++){
      const base = ENDPOINTS[(endpoint + i) % ENDPOINTS.length];
      let res;
      try {
        res = await fetch(`${base}/${id.project}/${id.version}?api_key=${encodeURIComponent(apiKey)}`, {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: b64,
        });
      } catch (e) { continue; }                       // network problem: try the other address
      if (res.ok){ endpoint = (endpoint + i) % ENDPOINTS.length; return res.json(); }
      if (res.status === 401 || res.status === 403) throw new DetectError("key", "Roboflow did not accept the API key. Check it in Settings.");
      if (res.status === 404 || res.status === 405) continue;
      throw new DetectError("server", `Roboflow answered with error ${res.status}. Trying again shortly.`);
    }
    throw new DetectError("model", "Could not reach your model. Check the model ID and your internet connection.");
  }

  // ---------- live loop state ----------
  const state = { busy: false, lastSent: 0, latency: 0, frames: 0, error: null, backoffUntil: 0, dets: [], at: 0 };

  // one detection step; called every animation frame, sends at most MAX_FPS frames a second
  async function tick(video, settings, demoMove){
    const now = performance.now();
    if (settings.demo){
      // demo mode: the "model" sees whatever move was picked with keys 1/2/3
      if (now - state.at > 200){
        state.dets = demoMove ? [{ move: demoMove, conf: .8 + Math.random() * .19, x: .5, y: .5, w: .4, h: .5, label: demoMove }] : [];
        state.at = now; state.latency = 0; state.error = null;
      }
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
      state.at = performance.now(); state.error = null;
    } catch (e) {
      state.error = e; state.backoffUntil = performance.now() + 2500; state.dets = [];
    } finally { state.busy = false; }
  }

  // send one frame and report what came back (for the Settings "Test connection" button)
  async function test(video, settings){
    if (!video || !video.videoWidth) throw new DetectError("camera", "The camera is not on yet, so there is no frame to send.");
    const f = frameToBase64(video), out = await callRoboflow(f.b64, settings.modelId, settings.apiKey);
    const preds = out.predictions || [];
    const names = [...new Set(preds.map(p => p.class))];
    return preds.length ? `Connected. The model sees: ${names.join(", ")}.` : "Connected. No hand in this frame, which is fine.";
  }

  return { tick, test, state, toMove, parseModelId, DetectError };
})();
