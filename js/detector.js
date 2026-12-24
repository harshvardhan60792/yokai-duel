// Runs the hand reader on the webcam, many times a second, and keeps the latest answer.
// Everything happens in the player's browser: nothing is uploaded.
const Detector = (() => {
  const state = { busy: false, lastSent: 0, latency: 0, frames: 0, error: null, backoffUntil: 0, dets: [], at: 0 };

  // one detection step, called every animation frame.
  // engine: "browser" (the hand reader) or "demo" (no camera)
  async function tick(video, engine, demoMove){
    const now = performance.now();
    if (engine === "demo"){
      // demo mode: the "hand reader" sees whatever move was picked with keys 1/2/3
      if (now - state.at > 200){
        state.dets = demoMove ? [{ move: demoMove, conf: .8 + Math.random() * .19, x: .5, y: .5, w: .4, h: .5, label: demoMove }] : [];
        state.at = now; state.latency = 0; state.error = null;
      }
      return;
    }
    if (state.busy || !video || !video.videoWidth || now < state.backoffUntil || now - state.lastSent < 66) return;
    state.busy = true; state.lastSent = now;
    try {
      await LocalHands.load();
      const t0 = performance.now();
      state.dets = LocalHands.detect(video);
      state.latency = performance.now() - t0; state.frames++;
      state.at = performance.now(); state.error = null;
    } catch (e) {
      state.error = new Error(e.message || "The hand reader could not start.");
      state.backoffUntil = performance.now() + 5000; state.dets = [];
    } finally { state.busy = false; }
  }

  // check one frame and report what it sees (for the Settings "Test camera" button)
  async function test(video, engine){
    if (engine === "demo") return "Demo mode needs no camera. Press 1, 2 or 3 to pick your move.";
    if (!video || !video.videoWidth) throw new Error("The camera is not on yet, so there is no frame to check.");
    await LocalHands.load();
    const d = LocalHands.detect(video)[0];
    return d ? `Working. It sees ${d.move} (${Math.round(d.conf * 100)}%).` : "Working. No hand in this frame, which is fine.";
  }

  return { tick, test, state };
})();
