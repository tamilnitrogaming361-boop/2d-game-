# Tennis Angle (G0205)

**Project Code:** G0205  
**Category:** Sports  
**Difficulty:** Easy  
**Tech Stack:** HTML5 Canvas, CSS3, Vanilla JavaScript, Web Audio API (Zero external assets)

---

## Overview

**Tennis Angle** is a self-contained 2D side-view tennis game where players read incoming serves, predict bounce angles off the court, position their player, tilt their racket face, and return shots cleanly across the net. Early levels provide a dotted bounce-prediction trajectory guide that gradually shortens as levels progress with faster serves, varied topspin/slice, and sharper bounce angles.

---

## Setup & Running Locally

No build tools, package managers, or external libraries are required.

### Option 1: Open Directly
Double-click `index.html` to open it in any modern browser (Chrome, Edge, Firefox, Safari).

### Option 2: Run via Local Static Server (Recommended)
```bash
# Using Python 3
python -m http.server 8080
```
Then open `http://localhost:8080` in your browser.

---

## Controls

| Action | Mouse | Keyboard |
| :--- | :--- | :--- |
| **Move Across Court** | Move Mouse X | `A` / `D` or `←` / `→` |
| **Tilt Racket Angle** | Move Mouse Y / Scroll Wheel | `W` / `S` or `↑` / `↓` |
| **Swing (Power Hit)** | Left Click | `Space` |
| **Deflect** | Hold racket in ball path | Hold racket in ball path |
| **Pause / Resume** | HUD Pause Button | `P` or `Esc` |
| **Quick Restart** | HUD Restart Button | `R` |
| **Toggle Sound SFX** | HUD Sound Button | `M` |

---

## Project Structure

```text
├── index.html          # Main document, HUD, and state overlays (Title, Pause, Level Clear, Game Over)
├── css/
│   └── style.css       # Stadium theme, responsive canvas stage, HUD & modal styles
├── js/
│   ├── config.js       # Court geometry, physics constants, color palette, and level definitions
│   ├── mathPhysics.js  # Vector reflection, gravity + Magnus spin integration, bounce prediction
│   ├── audio.js        # Procedural Web Audio API synthesizer (serve, bounce, hit, net, chimes)
│   ├── input.js        # Unified Mouse, Wheel, Touch, and Keyboard input handler
│   ├── levels.js       # Progressive difficulty scaling and physically verified serve generator
│   ├── renderer.js     # Procedural 2D Canvas rendering (court, net, characters, trails, rings)
│   └── game.js         # Delta-time sub-stepped loop, rally state machine, AI, and localStorage high score
└── README.md           # Project documentation and bounce-angle reflection math
```

---

## Physics & Bounce-Angle Reflection Math

### 1. Projectile Flight with Gravity & Spin (Magnus Effect)
Each sub-step ($\Delta t$), the ball's velocity $\vec{v} = (v_x, v_y)$ and position $\vec{p} = (x, y)$ integrate vertical gravity $g$, gentle air drag, and a simplified Magnus lift/dip force from ball spin $\omega$:

$$a_y = g + k_{\text{magnus}} \cdot \omega \cdot v_x$$

- **Topspin** ($\omega \cdot v_x > 0$) curves the ball downward faster into the court.
- **Backspin / Slice** ($\omega \cdot v_x < 0$) adds upward lift, making the ball float longer.

### 2. Court Bounce & Angle Coupling
When the ball contacts the court surface ($y + r \ge y_{\text{ground}}$ with $v_y > 0$):

$$v_y' = -e_{\text{court}} \cdot v_y \cdot h(\omega), \qquad v_x' = v_x + \omega \cdot k_{\text{kick}}$$

where $e_{\text{court}} \approx 0.80$ is the vertical restitution coefficient. Topspin kicks $v_x'$ forward and lowers bounce height (producing a sharper, flatter bounce angle), while backspin checks forward speed and produces a steeper bounce.

### 3. Racket Tilt & Vector Reflection
The player controls the racket tilt angle $\theta$, which defines the racket's front-face unit normal $\hat{n}$ pointing toward the net:

$$\hat{n} = (-\cos\theta,\ -\sin\theta)$$

When the ball strikes the racket face while the racket moves with swing velocity $\vec{v}_{\text{swing}}$, collision is solved in the racket's relative frame:

$$\vec{v}_{\text{rel}} = \vec{v}_{\text{ball}} - \vec{v}_{\text{swing}}$$

$$\vec{v}_{\text{rel}}' = \vec{v}_{\text{rel}} - (1 + e_{\text{racket}})(\vec{v}_{\text{rel}} \cdot \hat{n})\hat{n}$$

$$\vec{v}_{\text{out}} = \vec{v}_{\text{rel}}' + \vec{v}_{\text{swing}}$$

Because the reflection depends directly on both the incoming bounce velocity $\vec{v}_{\text{ball}}$ and the racket normal $\hat{n}(\theta)$, tilting the racket upward ($\theta > 0$) lifts low or dropping balls cleanly over the net, while flattening or tilting slightly downward ($\theta \le 0$) drives high-bouncing balls sharply into the opponent's court.

### 4. Dotted Bounce-Prediction Trajectory
For incoming shots, `predictBounceTrajectory` runs the same `stepBallState` integrator forward in time for `predictionTime` seconds (from `1.85s` in Level 1 down to `0.26s` in Level 6), plotting both the pre-bounce arc and post-bounce reflection angle so beginners learn to read spin and bounce physics naturally.
