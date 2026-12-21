// Tiny chiptune sound effects made with the Web Audio API (no sound files needed).
const Sfx = (() => {
  let ctx = null, enabled = true;

  function ac(){
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  // play one square/triangle note
  function tone(freq, start, dur, type = "square", vol = .08, slideTo = null){
    const a = ac(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + start;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .02);
  }

  function noise(start, dur, vol = .12){
    const a = ac(), n = a.createBufferSource(), b = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const g = a.createGain(); g.gain.value = vol; n.buffer = b; n.connect(g).connect(a.destination); n.start(a.currentTime + start);
  }

  const sounds = {
    jan:    () => tone(392, 0, .12),
    ken:    () => tone(440, 0, .12),
    pon:    () => { tone(660, 0, .18); tone(880, .05, .2, "triangle"); },
    hit:    () => { noise(0, .12, .16); tone(220, 0, .15, "square", .08, 90); },
    crit:   () => { noise(0, .2, .2); tone(880, 0, .1); tone(1320, .08, .25, "square", .09); tone(1760, .16, .25, "triangle", .07); },
    hurt:   () => { noise(0, .25, .18); tone(160, 0, .3, "sawtooth", .08, 60); },
    draw:   () => { tone(330, 0, .1, "triangle"); tone(330, .12, .1, "triangle"); },
    miss:   () => tone(200, 0, .2, "triangle", .06, 150),
    select: () => tone(988, 0, .06, "square", .05),
    level:  () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * .09, .18, "square", .07)),
    win:    () => [523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, i * .12, .22, "square", .07)),
    lose:   () => [392, 330, 262, 196].forEach((f, i) => tone(f, i * .18, .3, "triangle", .08)),
    boss:   () => { tone(110, 0, .6, "sawtooth", .06, 80); noise(.1, .4, .08); },
  };

  return {
    play(name){ if (!enabled || !sounds[name]) return; try { sounds[name](); } catch (e) { /* audio blocked until first click */ } },
    unlock(){ try { ac(); } catch (e) {} },
    set enabled(v){ enabled = v; },
    get enabled(){ return enabled; },
  };
})();
