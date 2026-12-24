# Yokai Duel: play Rock Paper Scissors with your webcam

**[▶ Play now (free, in your browser)](https://harshvardhan60792.github.io/yokai-duel/)**: a rock paper scissors (stone paper scissors) game you play with your real hand, using AI hand detection.

A browser game where you fight yokai (Japanese spirit monsters) by showing rock, paper or scissors to your webcam.
The hand reader runs right inside your browser, so anyone can play from the link: no account, no key, nothing uploaded.

The project began with a YOLO26 hand detection model that I trained on Roboflow. Its results are below.

![Yokai Duel screenshot](screenshot.png)

- **Roboflow project:** https://app.roboflow.com/harshvardhans-workspace-wvohu/rock-paper-scissors-udnjb-fo2bg
- **Live game:** https://harshvardhan60792.github.io/yokai-duel/

## How it works

1. The webcam shows your hand in the browser.
2. Several times a second, Google's **MediaPipe Hand Landmarker** (a ready-made model, not trained by me) finds 21 points on the hand.
3. **My own rule** checks which fingers are stretched out: none = rock, all four = paper, index + middle = scissors. Unclear shapes are ignored.
4. The game uses that answer as your move in the battle.

```
Webcam -> MediaPipe (21 hand points) -> finger rule -> gesture + confidence -> battle
```

## The model I trained (YOLO26 on Roboflow)

The first version of the game used this model through Roboflow's hosted API. The live game no longer uses it, because the API needs a private key and internet for every frame.

| Item | Value |
|---|---|
| Platform | Roboflow (dataset, training and hosting) |
| Model | YOLO26 Small, starting from pretrained COCO weights (transfer learning) |
| Classes | Rock, Paper, Scissors |
| Images | 1,160 (812 train, 228 validation, 120 test) |
| Image size | 640 x 640 |
| Augmentations | flip, brightness, blur, mosaic, saturation, hue, grayscale |
| mAP@50 (test set) | 97.2% |
| Precision | 97.6% |
| Recall | 95.3% |
| F1 score | 96.4% |

## The game

- Climb the shrine and beat 3 bosses: River kappa, Kitsune (fox spirit) and Gate oni.
- The three moves are elements: ✊ Earth 石 (fist), ✋ Wind 紙 (open hand), ✌️ Blade 鋏 (two fingers).
- Earth beats Blade, Blade beats Wind, Wind beats Earth (rock-paper-scissors rules).
- **Model confidence matters:** if the hand reader is very sure about your gesture, you land a critical hit.
- Each boss has a habit (a move pattern). Spot it to win.
- After each boss you pick one charm (power-up).
- XP, levels, combos and a saved high score.
- A fighting-game style announcer calls the countdown, results and boss rounds.
- A big result card after every round shows your hand, the spirit's hand and who won.

## How to run

**Just play:** open the live game link, allow the camera and press **Enter**. A short How to play screen explains the rules. Then press **Space** to duel.

**Demo mode** works without a camera: press 1, 2 or 3 to choose your move.

## Controls

| Key | Action |
|---|---|
| Space | Duel (start a round) |
| Enter | Start / play again |
| 1, 2, 3 | Pick a charm (or a move in demo mode) |
| R | Restart from the first spirit (asks first) |
| S | Settings |
| M | Sound on/off |

## Files

| File | What it does |
|---|---|
| `index.html` | Page layout |
| `css/style.css` | Styling |
| `js/config.js` | Game setting (critical hit line) |
| `js/detector.js` | Runs the hand reader on the webcam and keeps the latest answer |
| `js/handlocal.js` | Hand reader (MediaPipe) and my finger rule |
| `vendor/mediapipe/` | MediaPipe library and hand model (Apache 2.0, by Google) |
| `js/game.js` | Game rules, bosses, charms, scores |
| `js/world.js` | Background, boss sprites and effects |
| `js/audio.js` | Sound effects and the announcer |
| `audio/voice/` | Announcer voice: "Voiceover Pack: Fighter" by Kenney (kenney.nl), CC0 |

## Limitations

- The hand reader only knows the 3 shapes from my finger rule, and can't run when the game is opened as a local file.
- Works worse in low light, with busy backgrounds, or when the hand is far away or partly hidden.
- Unusual hand angles can be misread.

## Future work

- Export my own YOLO26 model to run in the browser, replacing MediaPipe.
- Add more gestures and more bosses.
- Two-player mode.

## Author

Solo project by [harshvardhan60792](https://github.com/harshvardhan60792).
