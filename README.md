# Yokai Duel: play Rock Paper Scissors with your webcam

**[▶ Play now (free, in your browser)](https://harshvardhan60792.github.io/yokai-duel/)**: a rock paper scissors (stone paper scissors) game you play with your real hand, using AI hand detection.

A browser game where you fight yokai (Japanese spirit monsters) by showing rock, paper or scissors to your webcam.
A YOLO26 model that I trained on Roboflow detects your hand and reads your gesture.
If Roboflow isn't available, a backup hand tracker runs right inside your browser, so anyone can play from the link.

![Yokai Duel screenshot](screenshot.png)

- **Roboflow project:** https://app.roboflow.com/harshvardhans-workspace-wvohu/rock-paper-scissors-udnjb-fo2bg
- **Live game:** https://harshvardhan60792.github.io/yokai-duel/

## How it works

1. The webcam shows your hand in the browser.
2. About 5 times a second, the page sends a small snapshot to my model hosted on Roboflow.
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
| mAP@50 (test set) | 97.2% |
| Precision | 97.6% |
| Recall | 95.3% |
| F1 score | 96.4% |

## Backup: in-browser hand reader

So the game works for anyone, without my API key or internet service:

- Uses Google's **MediaPipe Hand Landmarker** (a ready-made model, not trained by me). It finds 21 points on the hand.
- **My own rule** turns those points into a move: it checks which fingers are stretched out.
  No fingers = rock, all four = paper, index + middle = scissors. Unclear shapes are ignored.
- Runs fully on the player's device. Nothing is uploaded and no key is needed.
- If Roboflow stops answering during a game, the game switches to it automatically.

| Point | My YOLO26 (Roboflow) | Backup (MediaPipe) |
|---|---|---|
| Trained by | Me, on 1,160 images | Google (pretrained) |
| Runs on | Roboflow's servers | The player's browser |
| Needs | Internet + API key | Nothing |
| Output | Box + class + confidence | 21 hand points, my rule picks the class |

## The game

- Climb the shrine and beat 3 bosses: River kappa, Kitsune (fox spirit) and Gate oni.
- The three moves are elements: ✊ Earth 石 (fist), ✋ Wind 紙 (open hand), ✌️ Blade 鋏 (two fingers).
- Earth beats Blade, Blade beats Wind, Wind beats Earth (rock-paper-scissors rules).
- **Model confidence matters:** if the model is very sure about your gesture, you land a critical hit.
- Each boss has a habit (a move pattern). Spot it to win.
- After each boss you pick one charm (power-up).
- XP, levels, combos and a saved high score.
- A fighting-game style announcer calls the countdown, results and boss rounds.
- A big result card after every round shows your hand, the spirit's hand and who won.

## How to run

**Just play:** open the live game link, allow the camera and press **Enter**. A short How to play screen explains the rules. Then press **Space** to duel.
It uses the in-browser hand reader by default.

**With my Roboflow model:**
1. Click **Settings** and choose **My YOLO26 model on Roboflow**.
2. The model ID is already filled in. Paste the Roboflow **API key**.
3. Click **Test connection**, then **Save**.

The API key is saved only in your own browser. It is not in this code.

**Demo mode** works without a camera: press 1, 2 or 3 to choose your move.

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
| `js/handlocal.js` | Backup in-browser hand reader and my finger rule |
| `vendor/mediapipe/` | MediaPipe library and hand model (Apache 2.0, by Google) |
| `js/game.js` | Game rules, bosses, charms, scores |
| `js/world.js` | Background, boss sprites and effects |
| `js/audio.js` | Sound effects and the announcer |
| `audio/voice/` | Announcer voice: "Voiceover Pack: Fighter" by Kenney (kenney.nl), CC0 |

## Limitations

- My YOLO26 model needs internet, because it runs on Roboflow's servers, at about 5 detections per second.
- The backup only knows the 3 shapes from my finger rule, and can't run when the game is opened as a local file.
- Works worse in low light, with busy backgrounds, or when the hand is far away or partly hidden.
- The dataset is limited, so unusual hand angles can be misread.

## Future work

- Export my own YOLO26 model to run in the browser, replacing the MediaPipe backup.
- Add more gestures and more bosses.
- Two-player mode.

## Author

Solo project by [harshvardhan60792](https://github.com/harshvardhan60792).
