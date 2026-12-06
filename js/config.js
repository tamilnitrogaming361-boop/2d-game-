/**
 * config.js
 * Central configuration, court geometry, physics constants, and level definitions
 * for Tennis Angle (Project Code: G0205).
 */
(function (global) {
  'use strict';

  const CONFIG = {
    PROJECT_CODE: 'G0205',
    TITLE: 'Tennis Angle',
    STORAGE_KEY_HIGHSCORE: 'tennis_angle_g0205_highscore',
    STORAGE_KEY_MUTED: 'tennis_angle_g0205_muted',

    // Logical canvas dimensions
    WIDTH: 1120,
    HEIGHT: 640,

    // Court geometry (2D side-view)
    GROUND_Y: 530,
    COURT_LEFT: 80,
    NET_X: 560,
    COURT_RIGHT: 1040,
    NET_HEIGHT: 68,
    NET_TOP_Y: 530 - 68, // 462
    NET_WIDTH: 10,

    // Player bounds and racket specs
    PLAYER_MIN_X: 595,
    PLAYER_MAX_X: 1082,
    PLAYER_START_X: 880,
    PLAYER_SPEED: 490,
    PLAYER_AIM_MIN: -0.35, // ~ -20 deg (downward drive/smash)
    PLAYER_AIM_MAX: 0.96,  // ~ +55 deg (high lob)
    PLAYER_DEFAULT_AIM: 0.42, // ~ +24 deg natural rally angle
    AIM_KEY_SPEED: 1.9, // rad/s when using W/S or Up/Down
    RACKET_HALF_LEN: 38,
    RACKET_REACH_MIN_Y: 530 - 148, // 382 (highest arm reach)
    RACKET_REACH_MAX_Y: 530 - 26,  // 504 (lowest crouch reach)
    SWING_DURATION: 0.22,
    SWING_COOLDOWN: 0.28,
    SWING_IMPULSE_SPEED: 118,

    // Opponent AI specs
    OPPONENT_HOME_X: 195,
    OPPONENT_MIN_X: 95,
    OPPONENT_MAX_X: 515,
    OPPONENT_SPEED: 430,

    // Physics constants
    GRAVITY: 940,
    AIR_DRAG_X: 0.06,
    AIR_DRAG_Y: 0.03,
    MAGNUS_COEFF: 0.032,
    COURT_RESTITUTION: 0.80,
    SPIN_BOUNCE_KICK: 3.6,
    SPIN_BOUNCE_HEIGHT_FACTOR: 0.0045,
    RACKET_DEFLECT_RESTITUTION: 0.92,
    RACKET_SWING_RESTITUTION: 0.98,
    BALL_RADIUS: 10,
    MAX_TRAIL_POINTS: 22,
    SUBSTEPS: 4,
    MAX_FRAME_DT: 0.05,

    // Gameplay rules
    STARTING_LIVES: 3,
    MAX_LIVES: 3,

    // Palette
    COLORS: {
      skyTop: '#0b182e',
      skyBottom: '#193256',
      stadiumSil: '#102038',
      apron: '#166534',
      courtBlue: '#1d4ed8',
      courtBlueLight: '#2563eb',
      courtLine: '#f8fafc',
      netPost: '#cbd5e1',
      netMesh: 'rgba(226, 232, 240, 0.55)',
      netTape: '#ffffff',
      ballCore: '#d9f932',
      ballHighlight: '#f7ff9c',
      ballSeam: '#ffffff',
      playerPrimary: '#38bdf8',
      playerAccent: '#f8fafc',
      opponentPrimary: '#fb7185',
      opponentAccent: '#fde047',
      predictionDot: '#7dd3fc',
      predictionBounce: '#d9f932'
    }
  };

  /**
   * Progressive levels:
   * - predictionTime gradually decreases as difficulty rises
   * - serve speeds, spin intensity, and steep/flat angle variation increase
   */
  const LEVELS = [
    {
      level: 1,
      name: 'Warmup Rally',
      requiredReturns: 6,
      serveSpeedMin: 430,
      serveSpeedMax: 490,
      spinRange: [-4, 6],
      restitutionBonus: 0.0,
      targetZoneWidth: 130,
      predictionTime: 1.85,
      predictionStep: 0.045,
      opponentReturnChance: 0.45,
      hint: 'Full bounce prediction guide active — read the bounce and tilt your racket!'
    },
    {
      level: 2,
      name: 'Angle Clinic',
      requiredReturns: 8,
      serveSpeedMin: 470,
      serveSpeedMax: 545,
      spinRange: [-8, 12],
      restitutionBonus: 0.01,
      targetZoneWidth: 115,
      predictionTime: 1.45,
      predictionStep: 0.045,
      opponentReturnChance: 0.55,
      hint: 'Bounce guide shortened slightly. Watch out for gentle topspin dips!'
    },
    {
      level: 3,
      name: 'Topspin & Slice',
      requiredReturns: 9,
      serveSpeedMin: 515,
      serveSpeedMax: 595,
      spinRange: [-14, 18],
      restitutionBonus: 0.02,
      targetZoneWidth: 105,
      predictionTime: 0.80,
      predictionStep: 0.045,
      opponentReturnChance: 0.62,
      hint: 'Spin now curves the arc and alters the bounce angle on impact.'
    },
    {
      level: 4,
      name: 'Baseline Tempo',
      requiredReturns: 10,
      serveSpeedMin: 555,
      serveSpeedMax: 645,
      spinRange: [-18, 22],
      restitutionBonus: 0.02,
      targetZoneWidth: 95,
      predictionTime: 0.58,
      predictionStep: 0.045,
      opponentReturnChance: 0.70,
      hint: 'Shorter bounce guide! Anticipate steeper kicks and fast low drives.'
    },
    {
      level: 5,
      name: 'Sharp Angles',
      requiredReturns: 12,
      serveSpeedMin: 600,
      serveSpeedMax: 695,
      spinRange: [-22, 26],
      restitutionBonus: 0.03,
      targetZoneWidth: 85,
      predictionTime: 0.40,
      predictionStep: 0.042,
      opponentReturnChance: 0.76,
      hint: 'Minimal bounce preview — read ball velocity and spin directly.'
    },
    {
      level: 6,
      name: 'Championship Set',
      requiredReturns: 14,
      serveSpeedMin: 640,
      serveSpeedMax: 745,
      spinRange: [-26, 30],
      restitutionBonus: 0.04,
      targetZoneWidth: 78,
      predictionTime: 0.26,
      predictionStep: 0.04,
      opponentReturnChance: 0.82,
      hint: 'Pro Tour speed! Short hint only — trust your instincts and swing timing.'
    }
  ];

  global.TennisAngle = global.TennisAngle || {};
  global.TennisAngle.CONFIG = CONFIG;
  global.TennisAngle.LEVELS = LEVELS;
})(window);
