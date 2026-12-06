/**
 * levels.js
 * Level progression manager and physically verified serve / opponent shot generator.
 */
(function (global) {
  'use strict';

  const TA = (global.TennisAngle = global.TennisAngle || {});

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  /**
   * Returns the level configuration for any 1-based level number.
   * Levels beyond the curated list scale smoothly for endless replayability.
   */
  function getLevelConfig(levelNum, levels, config) {
    if (levelNum <= levels.length) {
      return levels[levelNum - 1];
    }
    const last = levels[levels.length - 1];
    const extra = levelNum - levels.length;
    return {
      level: levelNum,
      name: `Grand Slam +${extra}`,
      requiredReturns: last.requiredReturns + extra * 2,
      serveSpeedMin: Math.min(790, last.serveSpeedMin + extra * 18),
      serveSpeedMax: Math.min(860, last.serveSpeedMax + extra * 20),
      spinRange: [
        Math.max(-32, last.spinRange[0] - extra * 2),
        Math.min(34, last.spinRange[1] + extra * 2)
      ],
      restitutionBonus: Math.min(0.08, last.restitutionBonus + extra * 0.01),
      targetZoneWidth: Math.max(66, last.targetZoneWidth - extra * 4),
      predictionTime: Math.max(0.16, last.predictionTime - extra * 0.03),
      predictionStep: 0.04,
      opponentReturnChance: Math.min(0.90, last.opponentReturnChance + extra * 0.02),
      hint: `Level ${levelNum}: Elite speed and spin — minimal bounce guide!`
    };
  }

  /**
   * Generates a physically valid incoming ball trajectory launched from (startX, startY)
   * on the left side of the court, guaranteed to clear the net and land on the player's court.
   */
  function generateIncomingShot(startX, startY, levelCfg, config, Physics) {
    const restitution = config.COURT_RESTITUTION + levelCfg.restitutionBonus;

    for (let attempt = 0; attempt < 18; attempt++) {
      // Pick varied landing target on player's side: short angled vs deep baseline
      const landingX = randRange(config.NET_X + 95, config.COURT_RIGHT - 45);
      const desiredSpeed = randRange(levelCfg.serveSpeedMin, levelCfg.serveSpeedMax);
      const spin = randRange(levelCfg.spinRange[0], levelCfg.spinRange[1]);

      const dx = landingX - startX;
      // Base flight time from horizontal speed, adding arc for steeper bounce angles on later attempts
      const baseTime = dx / desiredSpeed;
      const arcBoost = attempt * 0.035 + randRange(-0.04, 0.14);
      const flightTime = Math.max(0.68, baseTime + arcBoost);

      const estVx = dx / flightTime;
      const estAy = config.GRAVITY + config.MAGNUS_COEFF * spin * estVx;
      const targetY = config.GROUND_Y - config.BALL_RADIUS;
      const estVy = (targetY - startY - 0.5 * estAy * flightTime * flightTime) / flightTime;

      // Simulate forward to verify net clearance and in-bounds landing
      const sim = {
        x: startX,
        y: startY,
        vx: estVx,
        vy: estVy,
        spin,
        radius: config.BALL_RADIUS
      };

      let clearedNet = false;
      let hitNet = false;
      let landedIn = false;

      const dt = 0.012;
      for (let t = 0; t < 2.2; t += dt) {
        const prevX = sim.x;
        const res = Physics.stepBallState(sim, dt, config, restitution);

        // Net crossing check
        if (prevX < config.NET_X && sim.x >= config.NET_X) {
          if (sim.y + sim.radius >= config.NET_TOP_Y - 12) {
            hitNet = true;
            break;
          }
          clearedNet = true;
        }

        if (res.bounced) {
          if (res.bounceX > config.NET_X + 45 && res.bounceX <= config.COURT_RIGHT - 15) {
            landedIn = true;
          }
          break;
        }
      }

      if (clearedNet && !hitNet && landedIn) {
        return {
          x: startX,
          y: startY,
          vx: estVx,
          vy: estVy,
          spin
        };
      }
    }

    // Safe fallback lob guaranteed to clear net and land mid-court
    return {
      x: startX,
      y: startY,
      vx: 440,
      vy: -310,
      spin: 4
    };
  }

  /**
   * Generates a highlighted bonus target zone on the opponent's court.
   */
  function createTargetZone(levelCfg, config) {
    const width = levelCfg.targetZoneWidth;
    const minX = config.COURT_LEFT + 18;
    const maxX = config.NET_X - 55 - width;
    const x = randRange(minX, Math.max(minX, maxX));
    return { x, width };
  }

  TA.LevelManager = {
    getLevelConfig,
    generateIncomingShot,
    createTargetZone
  };
})(window);
