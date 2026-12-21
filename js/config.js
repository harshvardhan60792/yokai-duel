// Project settings. Safe to put on GitHub: the API key is NOT stored here.
// Your API key is typed into the game's Settings and saved only in your own browser.
window.YD_CONFIG = {
  // Your Roboflow model ID, e.g. "rock-paper-scissors-ab12c/1".
  // You can also leave this empty and paste it in the game's Settings instead.
  MODEL_ID: "harshvardhans-workspace-wvohu/rock-paper-scissors-udnjb-fo2bg-1-yolo26s-t1",

  // Shown on the title screen. Fill these in from your Roboflow training results.
  MODEL_STATS: {
    name: "YOLO26 Small",
    images: 1160,
    map50: "97.2%",
    precision: "97.6%",
    recall: "95.3%",
  },

  CRIT_LINE: 0.88,    // model confidence needed for a critical hit
  MAX_FPS: 5,         // most frames per second sent to Roboflow (each frame uses a tiny bit of credit)
};
