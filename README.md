# Yokai Duel: hand gesture Rock-Paper-Scissors

A browser game where you fight yokai (Japanese spirit monsters) by showing rock, paper or scissors to your webcam.
A YOLO model that we trained on Roboflow detects your hand and reads your gesture.

![Yokai Duel screenshot](screenshot.png)

- **Roboflow project:** [ADD YOUR ROBOFLOW PROJECT LINK HERE]
- **Live game:** https://harshvardhan60792.github.io/yokai-duel/

## How it works

1. The webcam shows your hand in the browser.
2. About 5 times a second, the page sends a small snapshot to our model hosted on Roboflow.
3. The model sends back a box around the hand, the gesture name (rock, paper or scissors) and how sure it is.
4. The game uses that answer as your move in the battle.

```
Webcam -> game page -> Roboflow model (YOLO26) -> gesture + confidence -> battle
```

## The model

| Item | Value |
|---|---|
| Platform | Roboflow (dataset, training and hosting) |
| Model | YOLO26 Small, starting from pretrained COCO weights (transfer learning) |
| Classes | Rock, Paper, Scissors |
| Images | 1,160 (812 train, 228 validation, 120 test) |
| Image size | 640 x 640 |
| Augmentations | flip, brightness, blur, mosaic, saturation, hue, grayscale |
| mAP@50 | [ADD] |
| Precision | [ADD] |
| Recall | [ADD] |

## The game

- Climb the shrine and beat 3 bosses: River kappa, Kitsune (fox spirit) and Gate oni.
- Rock = Earth, Paper = Wind, Scissors = Blade. Normal rock-paper-scissors rules.
- **Model confidence matters:** if the model is very sure about your gesture, you land a critical hit.
- Each boss has a habit (a move pattern). Spot it to win.
- After each boss you pick one charm (power-up).
- XP, levels, combos and a saved high score.

## How to run

1. Open the live game link, or download this repo and open `index.html` in Chrome.
2. Click **Settings**.
3. Paste the Roboflow **model ID** (for example `rock-paper-scissors-abcde/1`) and your Roboflow **API key**.
4. Turn off **Demo mode**, click **Test connection**, then **Save**.
5. Allow the camera and press **Space** to duel.

The API key is saved only in your own browser. It is not in this code.

**Demo mode** works without the model: press 1, 2 or 3 to choose your move.

## Controls

| Key | Action |
|---|---|
| Space | Duel (start a round) |
| Enter | Start / play again |
| 1, 2, 3 | Pick a charm (or a move in demo mode) |
| S | Settings |
| M | Sound on/off |

## Files

| File | What it does |
|---|---|
| `index.html` | Page layout |
| `css/style.css` | Styling |
| `js/config.js` | Model ID and model results |
| `js/detector.js` | Sends webcam frames to Roboflow and reads the answer |
| `js/game.js` | Game rules, bosses, charms, scores |
| `js/world.js` | Background, boss sprites and effects |
| `js/audio.js` | Sound effects |

## Limitations

- Needs internet, because the model runs on Roboflow's servers.
- About 5 detections per second, not full video speed.
- Works worse in low light, with busy backgrounds, or when the hand is far away or partly hidden.
- The dataset is limited, so unusual hand angles can be misread.

## Future work

- Run the model directly in the browser so it works offline.
- Add more gestures and more bosses.
- Two-player mode.

## Team

- [NAME 1]
- [NAME 2]
- [NAME 3]
