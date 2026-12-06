/**
 * game.js
 * Main game loop, delta-time physics orchestration, rally rules,
 * opponent AI, HUD synchronization, and state machine for Tennis Angle (G0205).
 */
(function (global) {
  'use strict';

  const TA = (global.TennisAngle = global.TennisAngle || {});
  const C = TA.CONFIG;
  const Physics = TA.Physics;
  const LevelMgr = TA.LevelManager;

  const STATES = {
    TITLE: 'TITLE',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    LEVEL_CLEAR: 'LEVEL_CLEAR',
    GAME_OVER: 'GAME_OVER'
  };

  class TennisAngleGame {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.sound = new TA.SoundEngine(C);
      this.input = new TA.InputManager(this.canvas, C);
      this.renderer = new TA.Renderer(this.canvas, C, Physics);

      this.dom = this._cacheDom();
      this.highScore = this._loadHighScore();
      this.gameState = STATES.TITLE;
      this.stateLockTimer = 0;

      this._initMatchState();
      this._bindUI();
      this._syncHUD();
      this._syncSoundIcon();
      this._syncOverlays();

      this.lastTimestamp = performance.now();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _cacheDom() {
      return {
        score: document.getElementById('hud-score'),
        streak: document.getElementById('hud-streak'),
        lives: document.getElementById('hud-lives'),
        levelName: document.getElementById('hud-level-name'),
        levelProgress: document.getElementById('hud-level-progress'),
        levelBar: document.getElementById('hud-level-bar'),
        highScore: document.getElementById('hud-highscore'),
        soundIcon: document.getElementById('sound-icon'),

        overlayTitle: document.getElementById('overlay-title'),
        overlayPause: document.getElementById('overlay-pause'),
        overlayClear: document.getElementById('overlay-level-clear'),
        overlayOver: document.getElementById('overlay-game-over'),

        titleHighScore: document.getElementById('title-highscore'),
        clearLevelNum: document.getElementById('clear-level-num'),
        clearSubtitle: document.getElementById('clear-subtitle'),
        clearBonus: document.getElementById('clear-bonus'),
        clearStreak: document.getElementById('clear-streak'),
        clearScore: document.getElementById('clear-score'),
        clearNextNote: document.getElementById('clear-next-note'),

        overBadge: document.getElementById('gameover-badge'),
        overSubtitle: document.getElementById('gameover-subtitle'),
        overScore: document.getElementById('over-score'),
        overLevel: document.getElementById('over-level'),
        overStreak: document.getElementById('over-streak'),
        overHighScore: document.getElementById('over-highscore')
      };
    }

    _bindUI() {
      const unlockAnd = (fn) => () => {
        this.sound.unlock();
        fn();
      };

      document.getElementById('btn-start').addEventListener('click', unlockAnd(() => this.startNewMatch()));
      document.getElementById('btn-resume').addEventListener('click', unlockAnd(() => this.togglePause()));
      document.getElementById('btn-pause-restart').addEventListener('click', unlockAnd(() => this.startNewMatch()));
      document.getElementById('btn-pause-title').addEventListener('click', unlockAnd(() => this.goToTitle()));
      document.getElementById('btn-next-level').addEventListener('click', unlockAnd(() => this.advanceLevel()));
      document.getElementById('btn-play-again').addEventListener('click', unlockAnd(() => this.startNewMatch()));
      document.getElementById('btn-over-title').addEventListener('click', unlockAnd(() => this.goToTitle()));

      document.getElementById('btn-sound').addEventListener('click', unlockAnd(() => this.toggleSound()));
      document.getElementById('btn-pause').addEventListener('click', unlockAnd(() => this.togglePause()));
      document.getElementById('btn-restart-hud').addEventListener('click', unlockAnd(() => {
        if (this.gameState !== STATES.TITLE) {
          this.startNewMatch();
        }
      }));
    }

    _loadHighScore() {
      try {
        const val = parseInt(global.localStorage.getItem(C.STORAGE_KEY_HIGHSCORE) || '0', 10);
        return Number.isFinite(val) && val > 0 ? val : 0;
      } catch (_err) {
        return 0;
      }
    }

    _saveHighScore() {
      try {
        global.localStorage.setItem(C.STORAGE_KEY_HIGHSCORE, String(this.highScore));
      } catch (_err) {
        // Ignore storage errors
      }
    }

    _initMatchState() {
      this.time = 0;
      this.score = 0;
      this.streak = 0;
      this.bestStreak = 0;
      this.lives = C.STARTING_LIVES;
      this.level = 1;
      this.levelReturns = 0;
      this.isNewHighScore = false;

      this.levelCfg = LevelMgr.getLevelConfig(this.level, TA.LEVELS, C);
      this.targetZone = LevelMgr.createTargetZone(this.levelCfg, C);

      this.player = {
        x: C.PLAYER_START_X,
        vx: 0,
        stridePhase: 0
      };

      this.racket = {
        x: C.PLAYER_START_X - 30,
        y: C.GROUND_Y - 62,
        aimAngle: C.PLAYER_DEFAULT_AIM,
        swingTimer: 0,
        swingCooldown: 0
      };

      this.opponent = {
        x: C.OPPONENT_HOME_X,
        vx: 0,
        stridePhase: 0,
        swingTimer: 0
      };

      this.ball = {
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        spin: 0,
        rotation: 0,
        radius: C.BALL_RADIUS,
        owner: 'opponent',
        playerBounces: 0,
        opponentBounces: 0,
        hitCooldown: 0,
        scoredThisShot: false,
        lastHitSweetSpot: false,
        powerShot: false,
        trail: []
      };

      this.serveTimer = 0.65;
      this.netShake = 0;
      this.prediction = null;
      this.bounceRings = [];
      this.particles = [];
      this.callouts = [];
    }

    startNewMatch() {
      this.sound.unlock();
      this._initMatchState();
      this.gameState = STATES.PLAYING;
      this._addCallout(`LEVEL 1: ${this.levelCfg.name.toUpperCase()}`, C.WIDTH * 0.5, 190, '#7dd3fc', 22);
      this._syncHUD();
      this._syncOverlays();
    }

    goToTitle() {
      this._initMatchState();
      this.gameState = STATES.TITLE;
      this._syncHUD();
      this._syncOverlays();
    }

    togglePause() {
      if (this.gameState === STATES.PLAYING) {
        this.gameState = STATES.PAUSED;
        this._syncOverlays();
      } else if (this.gameState === STATES.PAUSED) {
        this.gameState = STATES.PLAYING;
        this._syncOverlays();
      }
    }

    toggleSound() {
      this.sound.toggleMute();
      this._syncSoundIcon();
    }

    advanceLevel() {
      this.level += 1;
      this.levelReturns = 0;
      this.levelCfg = LevelMgr.getLevelConfig(this.level, TA.LEVELS, C);
      this.targetZone = LevelMgr.createTargetZone(this.levelCfg, C);

      // Reset ball and prepare fresh serve
      this.ball.active = false;
      this.ball.trail = [];
      this.prediction = null;
      this.serveTimer = 0.7;

      this.gameState = STATES.PLAYING;
      this._addCallout(`LEVEL ${this.level}: ${this.levelCfg.name.toUpperCase()}`, C.WIDTH * 0.5, 190, '#d9f932', 22);
      this._syncHUD();
      this._syncOverlays();
    }

    _syncSoundIcon() {
      this.dom.soundIcon.textContent = this.sound.isMuted() ? '🔇' : '🔊';
    }

    _syncHUD() {
      this.dom.score.textContent = this.score.toLocaleString();
      this.dom.streak.textContent = this.streak;
      this.dom.streak.classList.toggle('hot', this.streak >= 3);

      // Lives display
      this.dom.lives.innerHTML = '';
      for (let i = 0; i < C.MAX_LIVES; i++) {
        const dot = document.createElement('span');
        dot.className = 'life-ball' + (i >= this.lives ? ' lost' : '');
        this.dom.lives.appendChild(dot);
      }

      this.dom.levelName.textContent = `LVL ${this.level} • ${this.levelCfg.name}`;
      this.dom.levelProgress.textContent = `${this.levelReturns} / ${this.levelCfg.requiredReturns}`;
      const pct = Math.min(100, (this.levelReturns / this.levelCfg.requiredReturns) * 100);
      this.dom.levelBar.style.width = `${pct}%`;

      this.dom.highScore.textContent = this.highScore.toLocaleString();
      this.dom.titleHighScore.textContent = this.highScore.toLocaleString();
    }

    _syncOverlays() {
      this.dom.overlayTitle.classList.toggle('overlay-visible', this.gameState === STATES.TITLE);
      this.dom.overlayPause.classList.toggle('overlay-visible', this.gameState === STATES.PAUSED);
      this.dom.overlayClear.classList.toggle('overlay-visible', this.gameState === STATES.LEVEL_CLEAR);
      this.dom.overlayOver.classList.toggle('overlay-visible', this.gameState === STATES.GAME_OVER);
    }

    _updateHighScore() {
      if (this.score > this.highScore) {
        this.highScore = this.score;
        this.isNewHighScore = true;
        this._saveHighScore();
      }
    }

    _serveNextBall(fromX, fromY) {
      const shot = LevelMgr.generateIncomingShot(fromX, fromY, this.levelCfg, C, Physics);
      this.ball.active = true;
      this.ball.x = shot.x;
      this.ball.y = shot.y;
      this.ball.vx = shot.vx;
      this.ball.vy = shot.vy;
      this.ball.spin = shot.spin;
      this.ball.rotation = 0;
      this.ball.owner = 'opponent';
      this.ball.playerBounces = 0;
      this.ball.opponentBounces = 0;
      this.ball.hitCooldown = 0.08;
      this.ball.scoredThisShot = false;
      this.ball.lastHitSweetSpot = false;
      this.ball.powerShot = false;
      this.ball.trail = [];

      this.opponent.swingTimer = 0.22;
      this.sound.playServe();
      this._spawnParticles(shot.x, shot.y, '#fde047', 6, 120);
    }

    _addBounceRing(x, y, color) {
      this.bounceRings.push({
        x,
        y,
        life: 0.45,
        maxLife: 0.45,
        color
      });
    }

    _spawnParticles(x, y, color, count, speedScale) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.35 + Math.random() * 0.65) * speedScale;
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          size: 2 + Math.random() * 2.2,
          color,
          life: 0.35 + Math.random() * 0.2,
          maxLife: 0.55
        });
      }
    }

    _addCallout(text, x, y, color, size) {
      this.callouts.push({
        text,
        x: Physics.clamp(x, 140, C.WIDTH - 140),
        y,
        vy: -42,
        color: color || '#d9f932',
        size: size || 18,
        life: 1.05,
        maxLife: 1.05
      });
    }

    _loseLife(reasonText) {
      this.ball.active = false;
      this.ball.trail = [];
      this.prediction = null;
      this.streak = 0;
      this.lives = Math.max(0, this.lives - 1);

      this.sound.playMiss();
      this._addCallout(reasonText, C.WIDTH * 0.5, 250, '#fb7185', 22);
      this._syncHUD();

      if (this.lives <= 0) {
        this._triggerGameOver();
      } else {
        this.serveTimer = 0.85;
      }
    }

    _triggerLevelClear() {
      const levelBonus = 250 + this.level * 50;
      this.score += levelBonus;
      if (this.lives < C.MAX_LIVES) {
        this.lives += 1; // Reward +1 recovery life between sets
      }
      this._updateHighScore();
      this._syncHUD();

      this.ball.active = false;
      this.prediction = null;
      this.sound.playLevelClear();

      const nextCfg = LevelMgr.getLevelConfig(this.level + 1, TA.LEVELS, C);
      this.dom.clearLevelNum.textContent = this.level;
      this.dom.clearSubtitle.textContent = `${this.levelCfg.name} complete! (+1 recovery life if below max)`;
      this.dom.clearBonus.textContent = `+${levelBonus}`;
      this.dom.clearStreak.textContent = this.bestStreak;
      this.dom.clearScore.textContent = this.score.toLocaleString();
      this.dom.clearNextNote.textContent = `Next — Level ${nextCfg.level} (${nextCfg.name}): ${nextCfg.hint}`;

      this.gameState = STATES.LEVEL_CLEAR;
      this.stateLockTimer = 0.45;
      this._syncOverlays();
    }

    _triggerGameOver() {
      this._updateHighScore();
      this._syncHUD();
      this.sound.playGameOver();

      this.dom.overBadge.textContent = this.isNewHighScore ? 'NEW HIGH SCORE!' : 'MATCH OVER';
      this.dom.overBadge.className = this.isNewHighScore ? 'pill-badge pill-success' : 'pill-badge pill-danger';
      this.dom.overSubtitle.textContent = this.isNewHighScore
        ? 'Incredible rally! You set a new local record.'
        : 'Out of lives! Read the bounce trajectory and tilt your racket to climb higher.';
      this.dom.overScore.textContent = this.score.toLocaleString();
      this.dom.overLevel.textContent = this.level;
      this.dom.overStreak.textContent = this.bestStreak;
      this.dom.overHighScore.textContent = this.highScore.toLocaleString();

      this.gameState = STATES.GAME_OVER;
      this.stateLockTimer = 0.45;
      this._syncOverlays();
    }

    _loop(timestamp) {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const dt = Math.min(Math.max(rawDt, 0), C.MAX_FRAME_DT);

      const actions = this.input.consumeActions();
      this._handleGlobalActions(actions);

      if (this.stateLockTimer > 0) {
        this.stateLockTimer = Math.max(0, this.stateLockTimer - dt);
      }

      if (this.gameState === STATES.PLAYING) {
        this._updatePlaying(dt, actions);
      } else {
        this.time += dt;
      }

      this.renderer.render({
        time: this.time,
        player: this.player,
        racket: this.racket,
        opponent: this.opponent,
        ball: this.ball,
        targetZone: this.targetZone,
        prediction: this.gameState === STATES.PLAYING ? this.prediction : null,
        bounceRings: this.bounceRings,
        particles: this.particles,
        callouts: this.callouts,
        netShake: this.netShake
      });

      this.input.endFrame();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _handleGlobalActions(actions) {
      if (actions.mute) {
        this.toggleSound();
      }

      if (actions.pause && (this.gameState === STATES.PLAYING || this.gameState === STATES.PAUSED)) {
        this.togglePause();
        return;
      }

      if (actions.restart && this.gameState !== STATES.TITLE) {
        this.startNewMatch();
        return;
      }

      if (actions.confirm && this.stateLockTimer <= 0) {
        if (this.gameState === STATES.TITLE) {
          this.startNewMatch();
        } else if (this.gameState === STATES.LEVEL_CLEAR) {
          this.advanceLevel();
        } else if (this.gameState === STATES.GAME_OVER) {
          this.startNewMatch();
        }
      }
    }

    _updatePlaying(dt, actions) {
      this.time += dt;

      if (this.netShake > 0) {
        this.netShake = Math.max(0, this.netShake - dt);
      }

      this._updatePlayerAndRacket(dt, actions);
      this._updateOpponentAI(dt);
      this._updateEffects(dt);

      // Serve scheduling when no ball is in play
      if (!this.ball.active) {
        this.prediction = null;
        this.serveTimer -= dt;
        if (this.serveTimer <= 0) {
          const serveX = this.opponent.x + 28;
          const serveY = C.GROUND_Y - 76;
          this._serveNextBall(serveX, serveY);
        }
        return;
      }

      // Sub-stepped physics simulation for crisp collision accuracy
      const subDt = dt / C.SUBSTEPS;
      const courtRestitution = C.COURT_RESTITUTION + this.levelCfg.restitutionBonus;

      for (let s = 0; s < C.SUBSTEPS; s++) {
        if (!this.ball.active) break;

        if (this.ball.hitCooldown > 0) {
          this.ball.hitCooldown = Math.max(0, this.ball.hitCooldown - subDt);
        }

        const prevX = this.ball.x;
        const stepRes = Physics.stepBallState(this.ball, subDt, C, courtRestitution);
        this.ball.rotation += this.ball.spin * subDt;

        // Handle net crossing / collision
        this._checkNetInteraction(prevX);
        if (!this.ball.active) break;

        // Handle court bounce events
        if (stepRes.bounced) {
          this._handleCourtBounce(stepRes);
          if (!this.ball.active) break;
        }

        // Player racket deflection / swing collision
        if (this.ball.owner === 'opponent' || this.ball.vx > 0) {
          const hit = Physics.resolveRacketCollision(this.ball, this.racket, C);
          if (hit) {
            this._handlePlayerHit(hit);
          }
        }
      }

      if (!this.ball.active) return;

      // Record ball trail
      this.ball.trail.push({ x: this.ball.x, y: this.ball.y });
      if (this.ball.trail.length > C.MAX_TRAIL_POINTS) {
        this.ball.trail.shift();
      }

      // Off-screen checks
      if (this.ball.x - this.ball.radius > C.WIDTH + 16) {
        this._loseLife('MISSED!');
        return;
      }
      if (this.ball.x + this.ball.radius < -24) {
        if (this.ball.owner === 'player' && !this.ball.scoredThisShot) {
          this._loseLife('OUT LONG!');
        } else if (this.ball.owner === 'player' && this.ball.scoredThisShot) {
          // Clean winner passed behind opponent baseline after bouncing in!
          this._awardCleanWinner();
        } else {
          this.ball.active = false;
          this.serveTimer = 0.6;
        }
        return;
      }

      // Compute bounce-prediction dots for incoming balls
      if (this.ball.owner === 'opponent' && this.ball.vx > 0 && this.ball.playerBounces === 0) {
        this.prediction = Physics.predictBounceTrajectory(
          this.ball,
          this.levelCfg.predictionTime,
          this.levelCfg.predictionStep,
          C,
          courtRestitution
        );
      } else {
        this.prediction = null;
      }
    }

    _updatePlayerAndRacket(dt, actions) {
      const moveAxis = this.input.getMoveAxis();
      const prevX = this.player.x;

      if (moveAxis !== 0) {
        this.player.x += moveAxis * C.PLAYER_SPEED * dt;
      } else if (this.input.mouse.pointerActive) {
        const targetX = Physics.clamp(this.input.mouse.x, C.PLAYER_MIN_X, C.PLAYER_MAX_X);
        const diff = targetX - this.player.x;
        const maxMove = C.PLAYER_SPEED * 1.45 * dt;
        if (Math.abs(diff) <= maxMove) {
          this.player.x = targetX;
        } else {
          this.player.x += Math.sign(diff) * maxMove;
        }
      }

      this.player.x = Physics.clamp(this.player.x, C.PLAYER_MIN_X, C.PLAYER_MAX_X);
      this.player.vx = dt > 0 ? (this.player.x - prevX) / dt : 0;
      this.player.stridePhase += Math.abs(this.player.vx) * dt * 0.045;

      // Racket tilt angle control (keyboard W/S or Up/Down, wheel, or Mouse Y movement)
      const aimAxis = this.input.getAimAxis();
      if (aimAxis !== 0) {
        this.racket.aimAngle += aimAxis * C.AIM_KEY_SPEED * dt;
      } else if (this.input.mouse.wheelDelta !== 0) {
        this.racket.aimAngle -= this.input.mouse.wheelDelta * 0.08;
      } else if (this.input.mouse.movedThisFrame) {
        const normY = Physics.clamp((this.input.mouse.y - 190) / (540 - 190), 0, 1);
        const targetAngle = Physics.lerp(C.PLAYER_AIM_MAX, C.PLAYER_AIM_MIN, normY);
        this.racket.aimAngle = Physics.lerp(this.racket.aimAngle, targetAngle, Math.min(1, dt * 16));
      }

      this.racket.aimAngle = Physics.clamp(this.racket.aimAngle, C.PLAYER_AIM_MIN, C.PLAYER_AIM_MAX);

      // Swing timers
      if (this.racket.swingCooldown > 0) {
        this.racket.swingCooldown = Math.max(0, this.racket.swingCooldown - dt);
      }
      if (this.racket.swingTimer > 0) {
        this.racket.swingTimer = Math.max(0, this.racket.swingTimer - dt);
      }
      if (actions.swing && this.racket.swingCooldown <= 0) {
        this.sound.unlock();
        this.racket.swingTimer = C.SWING_DURATION;
        this.racket.swingCooldown = C.SWING_COOLDOWN;
      }

      // Natural arm reach tracks incoming ball height within athletic range
      this.racket.x = this.player.x - 30;
      let desiredY = C.GROUND_Y - 62;
      if (this.ball.active && this.ball.x > C.NET_X - 90) {
        desiredY = Physics.clamp(this.ball.y, C.RACKET_REACH_MIN_Y, C.RACKET_REACH_MAX_Y);
      }
      this.racket.y = Physics.lerp(this.racket.y, desiredY, Math.min(1, dt * 18));
    }

    _updateOpponentAI(dt) {
      if (this.opponent.swingTimer > 0) {
        this.opponent.swingTimer = Math.max(0, this.opponent.swingTimer - dt);
      }

      let targetX = C.OPPONENT_HOME_X;
      if (this.ball.active && this.ball.owner === 'player' && this.ball.vx < 0) {
        targetX = Physics.clamp(this.ball.x - 18, C.OPPONENT_MIN_X, C.OPPONENT_MAX_X);
      }

      const diff = targetX - this.opponent.x;
      const maxStep = C.OPPONENT_SPEED * dt;
      const prevX = this.opponent.x;

      if (Math.abs(diff) <= maxStep) {
        this.opponent.x = targetX;
      } else {
        this.opponent.x += Math.sign(diff) * maxStep;
      }

      this.opponent.vx = dt > 0 ? (this.opponent.x - prevX) / dt : 0;
      this.opponent.stridePhase += Math.abs(this.opponent.vx) * dt * 0.045;

      // Opponent returns a valid shot after it bounces once on their court
      if (
        this.ball.active &&
        this.ball.owner === 'player' &&
        this.ball.scoredThisShot &&
        this.ball.opponentBounces === 1 &&
        this.ball.x <= this.opponent.x + 36 &&
        this.ball.x >= C.COURT_LEFT - 10 &&
        this.ball.y >= C.GROUND_Y - 125
      ) {
        const canReach = Math.abs(this.ball.x - this.opponent.x) < 42;
        if (canReach && Math.random() < this.levelCfg.opponentReturnChance) {
          this._serveNextBall(this.opponent.x + 26, Math.min(this.ball.y, C.GROUND_Y - 46));
        }
      }
    }

    _checkNetInteraction(prevX) {
      const b = this.ball;
      const crossedToLeft = prevX >= C.NET_X && b.x < C.NET_X;
      const crossedToRight = prevX <= C.NET_X && b.x > C.NET_X;
      const nearNetX = Math.abs(b.x - C.NET_X) <= b.radius + 4;

      if (!crossedToLeft && !crossedToRight && !nearNetX) return;

      // Hit below top tape -> Net fault
      if (b.y + b.radius > C.NET_TOP_Y + 6) {
        this.netShake = 0.35;
        this.sound.playNet();
        this._spawnParticles(C.NET_X, Math.min(b.y, C.GROUND_Y - 10), '#e2e8f0', 8, 110);
        if (b.owner === 'player') {
          this._loseLife('INTO THE NET!');
        } else {
          b.vx = Math.abs(b.vx) * 0.45;
          b.x = C.NET_X + b.radius + 5;
        }
      } else if (b.y + b.radius >= C.NET_TOP_Y - 2 && b.hitCooldown <= 0) {
        // Clipped top net tape -> "LET / NET CORD!"
        this.netShake = 0.25;
        this.sound.playNet();
        b.vx *= 0.86;
        b.vy = Math.min(b.vy, -85);
        b.hitCooldown = 0.12;
        this._addCallout('NET CORD!', C.NET_X, C.NET_TOP_Y - 26, '#e2e8f0', 15);
      }
    }

    _handleCourtBounce(stepRes) {
      const b = this.ball;
      const intensity = Physics.clamp(stepRes.impactSpeed / 480, 0.35, 1.3);
      this.sound.playBounce(intensity);
      this._addBounceRing(stepRes.bounceX, C.GROUND_Y, b.owner === 'player' ? '#38bdf8' : '#d9f932');
      this._spawnParticles(stepRes.bounceX, C.GROUND_Y - 2, '#f8fafc', 5, 95);

      if (b.owner === 'opponent') {
        if (stepRes.bounceX >= C.NET_X) {
          b.playerBounces += 1;
          if (b.playerBounces >= 2) {
            this._loseLife('DOUBLE BOUNCE!');
          }
        }
      } else if (b.owner === 'player') {
        // Bounced on player's own side before crossing net
        if (stepRes.bounceX >= C.NET_X && !b.scoredThisShot) {
          this._loseLife('SHORT FAULT!');
          return;
        }

        // Bounced on opponent's side
        if (stepRes.bounceX < C.NET_X) {
          b.opponentBounces += 1;

          if (!b.scoredThisShot) {
            if (stepRes.bounceX >= C.COURT_LEFT - 4) {
              this._registerValidReturn(stepRes.bounceX);
            } else {
              this._loseLife('OUT LONG!');
            }
          } else if (b.opponentBounces >= 2) {
            this._awardCleanWinner();
          }
        }
      }
    }

    _handlePlayerHit(hit) {
      this.ball.owner = 'player';
      this.ball.playerBounces = 0;
      this.ball.opponentBounces = 0;
      this.ball.scoredThisShot = false;
      this.ball.lastHitSweetSpot = hit.isSweetSpot;
      this.ball.powerShot = hit.isSweetSpot || hit.isSwinging;
      this.prediction = null;

      this.sound.playHit(hit.isSwinging, hit.isSweetSpot);
      this._spawnParticles(
        hit.impactX,
        hit.impactY,
        hit.isSweetSpot ? '#fbbf24' : '#38bdf8',
        hit.isSweetSpot ? 12 : 7,
        hit.isSweetSpot ? 210 : 145
      );

      if (hit.isSweetSpot) {
        this._addCallout('SWEET SPOT!', hit.impactX - 20, hit.impactY - 34, '#fbbf24', 16);
      }
    }

    _registerValidReturn(bounceX) {
      this.ball.scoredThisShot = true;
      this.streak += 1;
      if (this.streak > this.bestStreak) {
        this.bestStreak = this.streak;
      }

      const basePts = 100;
      const streakPts = (this.streak - 1) * 20;
      const sweetPts = this.ball.lastHitSweetSpot ? 60 : 0;

      const hitTarget =
        this.targetZone &&
        bounceX >= this.targetZone.x &&
        bounceX <= this.targetZone.x + this.targetZone.width;
      const targetPts = hitTarget ? 100 : 0;

      const totalPts = basePts + streakPts + sweetPts + targetPts;
      this.score += totalPts;
      this.levelReturns += 1;
      this._updateHighScore();

      if (hitTarget) {
        this.sound.playScore();
        this._addCallout(`TARGET ACE! +${totalPts}`, bounceX, C.GROUND_Y - 52, '#d9f932', 20);
        this.targetZone = LevelMgr.createTargetZone(this.levelCfg, C);
      } else {
        this._addCallout(`CLEAN RETURN +${totalPts}`, bounceX, C.GROUND_Y - 46, '#38bdf8', 17);
      }

      this._syncHUD();

      if (this.levelReturns >= this.levelCfg.requiredReturns) {
        this._triggerLevelClear();
      }
    }

    _awardCleanWinner() {
      this.score += 50;
      this._updateHighScore();
      this.sound.playScore();
      this._addCallout('WINNER! +50', this.ball.x, C.GROUND_Y - 72, '#4ade80', 19);
      this.ball.active = false;
      this.ball.trail = [];
      this.serveTimer = 0.65;
      this._syncHUD();
    }

    _updateEffects(dt) {
      for (let i = this.bounceRings.length - 1; i >= 0; i--) {
        this.bounceRings[i].life -= dt;
        if (this.bounceRings[i].life <= 0) {
          this.bounceRings.splice(i, 1);
        }
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.vy += 420 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
        }
      }

      for (let i = this.callouts.length - 1; i >= 0; i--) {
        const c = this.callouts[i];
        c.y += c.vy * dt;
        c.life -= dt;
        if (c.life <= 0) {
          this.callouts.splice(i, 1);
        }
      }
    }
  }

  // Bootstrap once DOM is ready
  global.addEventListener('DOMContentLoaded', () => {
    TA.game = new TennisAngleGame();
  });
})(window);
