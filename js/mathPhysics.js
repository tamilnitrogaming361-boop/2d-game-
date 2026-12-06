/**
 * mathPhysics.js
 * 2D vector helpers, delta-time ball integration (gravity, air drag, Magnus spin),
 * ground bounce restitution & spin coupling, racket vector reflection,
 * and bounce-prediction trajectory simulation.
 */
(function (global) {
  'use strict';

  const TA = (global.TennisAngle = global.TennisAngle || {});

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function dot(ax, ay, bx, by) {
    return ax * bx + ay * by;
  }

  /**
   * Computes the unit normal (pointing toward the net / leftward)
   * and tangent vector of the player's tilted racket face.
   * @param {number} aimAngle - Angle in radians (positive = tilted upward for lift)
   */
  function getRacketBasis(aimAngle) {
    const nx = -Math.cos(aimAngle);
    const ny = -Math.sin(aimAngle);
    // Tangent rotated 90 deg from normal along the racket face
    const tx = -ny;
    const ty = nx;
    return { nx, ny, tx, ty };
  }

  /**
   * Reflects velocity vector v across unit normal n with restitution e,
   * accounting for moving racket velocity vSwing:
   *   v_rel = v - vSwing
   *   v_rel' = v_rel - (1 + e) * dot(v_rel, n) * n
   *   v' = v_rel' + vSwing
   */
  function reflectWithVelocity(vx, vy, nx, ny, restitution, swingVx, swingVy) {
    const relVx = vx - swingVx;
    const relVy = vy - swingVy;
    const vn = dot(relVx, relVy, nx, ny);
    const factor = (1 + restitution) * vn;
    return {
      vx: relVx - factor * nx + swingVx,
      vy: relVy - factor * ny + swingVy
    };
  }

  /**
   * Advances a ball state { x, y, vx, vy, spin, radius } by dt seconds.
   * Handles gravity, mild air drag, Magnus spin curvature, and court bounce.
   * Returns bounce info if a court bounce occurred during this step.
   */
  function stepBallState(state, dt, config, restitutionOverride) {
    const C = config;
    const restitution = restitutionOverride !== undefined ? restitutionOverride : C.COURT_RESTITUTION;

    // Acceleration: gravity + Magnus spin force proportional to spin * vx
    const ay = C.GRAVITY + C.MAGNUS_COEFF * state.spin * state.vx;

    // Air drag (subtle damping)
    state.vx *= Math.max(0, 1 - C.AIR_DRAG_X * dt);
    state.vy *= Math.max(0, 1 - C.AIR_DRAG_Y * dt);

    state.vy += ay * dt;
    state.x += state.vx * dt;
    state.y += state.vy * dt;

    let bounced = false;
    let bounceX = state.x;
    let impactSpeed = 0;

    // Ground / court surface collision
    if (state.y + state.radius >= C.GROUND_Y && state.vy > 0) {
      state.y = C.GROUND_Y - state.radius;
      impactSpeed = state.vy;

      // Spin-coupled vertical bounce height adjustment:
      // Topspin (spin * sign(vx) > 0) keeps bounce lower/sharper; backspin pops higher
      const travelSign = state.vx >= 0 ? 1 : -1;
      const effectiveTopspin = state.spin * travelSign;
      const heightMod = clamp(1 - effectiveTopspin * C.SPIN_BOUNCE_HEIGHT_FACTOR, 0.86, 1.14);

      state.vy = -state.vy * restitution * heightMod;

      // Tangential kick from spin on court surface
      state.vx += state.spin * C.SPIN_BOUNCE_KICK;

      // Spin decays partially on bounce and aligns slightly with rolling friction
      state.spin *= 0.58;

      bounced = true;
      bounceX = state.x;
    }

    return { bounced, bounceX, impactSpeed };
  }

  /**
   * Checks and resolves collision between the live ball and the player's racket segment.
   * Returns hit details if a collision occurred, or null otherwise.
   */
  function resolveRacketCollision(ball, racket, config) {
    if (ball.hitCooldown > 0) return null;

    const { nx, ny, tx, ty } = getRacketBasis(racket.aimAngle);
    const dx = ball.x - racket.x;
    const dy = ball.y - racket.y;

    const perpDist = dot(dx, dy, nx, ny);
    const alongDist = dot(dx, dy, tx, ty);

    const maxReach = config.RACKET_HALF_LEN + ball.radius * 0.65;
    if (Math.abs(alongDist) > maxReach) return null;

    // Check proximity to racket plane (thin capsule around face)
    if (perpDist < -ball.radius - 7 || perpDist > ball.radius + 9) return null;

    // Racket head velocity during an active swing
    const isSwinging = racket.swingTimer > 0;
    const swingFactor = isSwinging ? Math.sin((racket.swingTimer / config.SWING_DURATION) * Math.PI) : 0;
    const swingSpeed = isSwinging ? config.SWING_IMPULSE_SPEED * (0.65 + 0.55 * swingFactor) : 0;
    const swingVx = nx * swingSpeed;
    const swingVy = ny * swingSpeed;

    // Relative velocity must approach the front face (or be swept by the swing)
    const relVn = dot(ball.vx - swingVx, ball.vy - swingVy, nx, ny);
    if (relVn >= -5) return null;

    // Sweet spot check: central region of racket strings during a swing
    const isSweetSpot = isSwinging && Math.abs(alongDist) <= 15;
    const restitution = isSwinging
      ? (isSweetSpot ? config.RACKET_SWING_RESTITUTION + 0.06 : config.RACKET_SWING_RESTITUTION)
      : config.RACKET_DEFLECT_RESTITUTION;

    // Reflect velocity vector
    const reflected = reflectWithVelocity(ball.vx, ball.vy, nx, ny, restitution, swingVx, swingVy);

    // Ensure ball always moves clearly leftward across the net after clean player contact
    if (reflected.vx > -220) {
      reflected.vx = -250 - (isSwinging ? 110 : 30);
    }
    // Cap extreme return speeds so crisp swings stay controllable inside the court
    const speed = Math.hypot(reflected.vx, reflected.vy);
    const maxReturnSpeed = isSweetSpot ? 790 : 730;
    if (speed > maxReturnSpeed) {
      const scale = maxReturnSpeed / speed;
      reflected.vx *= scale;
      reflected.vy *= scale;
    }

    // Reposition ball cleanly in front of the racket face to prevent tunneling/double-hits
    ball.x = racket.x + alongDist * tx + (ball.radius + 4) * nx;
    ball.y = racket.y + alongDist * ty + (ball.radius + 4) * ny;
    ball.vx = reflected.vx;
    ball.vy = reflected.vy;

    // Impart player spin based on racket tilt (positive tilt brushes upward -> topspin for leftward shot -> negative omega)
    const brushSpin = -Math.sin(racket.aimAngle) * (isSwinging ? 16 : 9);
    ball.spin = clamp(ball.spin * 0.25 + brushSpin, -28, 28);
    ball.hitCooldown = 0.14;

    return {
      isSwinging,
      isSweetSpot,
      alongDist,
      outVx: ball.vx,
      outVy: ball.vy,
      impactX: ball.x,
      impactY: ball.y
    };
  }

  /**
   * Simulates the ball's future path forward for `predictionTime` seconds
   * so the renderer can draw the dotted bounce-prediction indicator.
   * Stops early if it crosses back left past the net or hits the far right boundary.
   */
  function predictBounceTrajectory(ball, predictionTime, stepDt, config, restitution) {
    if (predictionTime <= 0.02) {
      return { points: [], bouncePoint: null };
    }

    const sim = {
      x: ball.x,
      y: ball.y,
      vx: ball.vx,
      vy: ball.vy,
      spin: ball.spin,
      radius: ball.radius
    };

    const points = [];
    let bouncePoint = null;
    const totalSteps = Math.floor(predictionTime / stepDt);

    for (let i = 0; i < totalSteps; i++) {
      // Sub-step twice per prediction point for high accuracy on the bounce vertex
      const subDt = stepDt * 0.5;
      for (let s = 0; s < 2; s++) {
        const res = stepBallState(sim, subDt, config, restitution);
        if (res.bounced && !bouncePoint) {
          bouncePoint = { x: res.bounceX, y: config.GROUND_Y };
        }
      }

      // Stop predicting if ball goes off right edge or returns back past the net
      if (sim.x > config.WIDTH - 20 || (sim.vx < 0 && sim.x < config.NET_X - 30)) {
        break;
      }

      points.push({
        x: sim.x,
        y: sim.y,
        postBounce: bouncePoint !== null
      });
    }

    return { points, bouncePoint };
  }

  /**
   * Computes incoming bounce angle (in degrees above horizontal) from velocity vector.
   */
  function getAngleDeg(vx, vy) {
    return (Math.atan2(-vy, Math.abs(vx)) * 180) / Math.PI;
  }

  TA.Physics = {
    clamp,
    lerp,
    dot,
    getRacketBasis,
    reflectWithVelocity,
    stepBallState,
    resolveRacketCollision,
    predictBounceTrajectory,
    getAngleDeg
  };
})(window);
