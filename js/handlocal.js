// Backup hand reader that runs fully inside the player's browser (no internet service, no API key).
// It uses Google's MediaPipe Hand Landmarker, which finds 21 points on the hand.
// Our own rule then checks which fingers are stretched out:
//   no fingers out -> rock,  all four out -> paper,  index + middle out -> scissors
const LocalHands = (() => {
  const BASE = "vendor/mediapipe/";
  let landmarker = null, loading = null, lastTs = -1;
  const info = { status: "idle", error: "" };          // idle | loading | ready | failed

  async function create(files, delegate){
    return Vision.HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: BASE + "hand_landmarker.task", delegate },
      runningMode: "VIDEO", numHands: 1,
      minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .5,
    });
  }

  function load(){
    if (landmarker) return Promise.resolve(landmarker);
    if (loading) return loading;
    info.status = "loading"; info.error = "";
    loading = (async () => {
      if (location.protocol === "file:") throw new Error("The in-browser model only works when the game is opened from its web link (GitHub Pages), not from a file.");
      if (!window.Vision) throw new Error("The in-browser model files did not load.");
      const files = await Vision.FilesetResolver.forVisionTasks(new URL(BASE + "wasm", location.href).href);
      try { landmarker = await create(files, "GPU"); }        // graphics card: faster
      catch (e) { landmarker = await create(files, "CPU"); }  // some laptops can't use it
      info.status = "ready";
      return landmarker;
    })().catch(e => { loading = null; info.status = "failed"; info.error = e.message || String(e); throw e; });
    return loading;
  }

  // how "stretched out" a finger is: tip distance from the wrist compared to its middle joint
  const FINGERS = [[8, 6], [12, 10], [16, 14], [20, 18]];          // index, middle, ring, pinky: [tip, joint]
  const PATTERNS = { rock: [0, 0, 0, 0], paper: [1, 1, 1, 1], scissors: [1, 1, 0, 0] };

  function classify(L, aspect){
    // landmarks are 0..1 of width and height; put them on the same scale before measuring
    const dist = (a, b) => Math.hypot(L[a].x - L[b].x, (L[a].y - L[b].y) / aspect, L[a].z - L[b].z);
    const out = FINGERS.map(([tip, joint]) => {
      const r = dist(tip, 0) / (dist(joint, 0) || 1e-6);
      return Math.max(0, Math.min(1, (r - .95) / .3));            // 0 = curled, 1 = stretched
    });
    let best = null, bestFit = 0;
    for (const [move, want] of Object.entries(PATTERNS)){
      const fit = want.reduce((s, w, i) => s + (w ? out[i] : 1 - out[i]), 0) / 4;
      if (fit > bestFit){ bestFit = fit; best = move; }
    }
    return { move: best, fit: bestFit };
  }

  // one camera frame -> list of detections in the same shape as the Roboflow ones
  function detect(video){
    if (!landmarker) return [];
    let ts = performance.now(); if (ts <= lastTs) ts = lastTs + 1; lastTs = ts;
    const res = landmarker.detectForVideo(video, ts);
    if (!res.landmarks || !res.landmarks.length) return [];
    const L = res.landmarks[0], hand = (res.handedness && res.handedness[0] && res.handedness[0][0]) || { score: .9 };
    const { move, fit } = classify(L, video.videoWidth / video.videoHeight);
    if (!move || fit < .8) return [];                              // unclear shape: treat as no move
    const xs = L.map(p => p.x), ys = L.map(p => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const w = (x1 - x0) * 1.3, h = (y1 - y0) * 1.3;
    return [{ move, conf: hand.score * fit, label: move, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w, h }];
  }

  return { load, detect, info };
})();
