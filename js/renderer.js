/**
 * renderer.js
 * Crisp procedural HTML5 Canvas 2D renderer for Tennis Angle.
 * Draws the stadium backdrop, hardcourt, net, target zone, bounce-prediction arc,
 * bounce impact rings, ball trail, spinning tennis ball, characters, racket tilt gauge,
 * and floating feedback callouts.
 */
(function (global) {
  'use strict';

  const TA = (global.TennisAngle = global.TennisAngle || {});

  class Renderer {
    constructor(canvas, config, Physics) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.config = config;
      this.Physics = Physics;
    }

    render(state) {
      const ctx = this.ctx;
      const C = this.config;

      ctx.save();
      ctx.clearRect(0, 0, C.WIDTH, C.HEIGHT);

      this._drawBackdrop(ctx, state.time);
      this._drawCourt(ctx, state.targetZone, state.time);
      this._drawNet(ctx, state.netShake);

      // Ground effects beneath characters and ball
      this._drawBounceRings(ctx, state.bounceRings);
      if (state.ball && state.ball.active) {
        this._drawBallShadow(ctx, state.ball);
      }

      // Dotted bounce-prediction trajectory (only for incoming ball)
      if (state.prediction && state.prediction.points.length > 0) {
        this._drawPrediction(ctx, state.prediction, state.time);
      }

      // Characters
      this._drawOpponent(ctx, state.opponent, state.time);
      this._drawPlayer(ctx, state.player, state.racket, state.time);

      // Ball trail & ball
      if (state.ball && state.ball.active) {
        this._drawBallTrail(ctx, state.ball);
        this._drawBall(ctx, state.ball);
      }

      // Sparks & floating text
      this._drawParticles(ctx, state.particles);
      this._drawCallouts(ctx, state.callouts);

      ctx.restore();
    }

    _drawBackdrop(ctx, time) {
      const C = this.config;
      const grad = ctx.createLinearGradient(0, 0, 0, C.GROUND_Y);
      grad.addColorStop(0, C.COLORS.skyTop);
      grad.addColorStop(1, C.COLORS.skyBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, C.WIDTH, C.GROUND_Y);

      // Subtle floodlight beams
      const lights = [210, 560, 910];
      lights.forEach((lx, idx) => {
        const beam = ctx.createRadialGradient(lx, 42, 8, lx, 160, 290);
        const pulse = 0.08 + 0.015 * Math.sin(time * 1.4 + idx);
        beam.addColorStop(0, `rgba(226, 240, 255, ${pulse + 0.12})`);
        beam.addColorStop(0.4, `rgba(125, 211, 252, ${pulse * 0.55})`);
        beam.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = beam;
        ctx.fillRect(lx - 280, 0, 560, C.GROUND_Y);

        // Light fixture
        ctx.fillStyle = '#334155';
        ctx.fillRect(lx - 26, 16, 52, 10);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(lx - 20, 24, 40, 5);
      });

      // Distant stadium tribunes silhouette
      ctx.fillStyle = C.COLORS.stadiumSil;
      ctx.beginPath();
      ctx.moveTo(0, C.GROUND_Y);
      ctx.lineTo(0, 395);
      ctx.lineTo(130, 370);
      ctx.lineTo(350, 370);
      ctx.lineTo(430, 392);
      ctx.lineTo(690, 392);
      ctx.lineTo(770, 370);
      ctx.lineTo(990, 370);
      ctx.lineTo(C.WIDTH, 395);
      ctx.lineTo(C.WIDTH, C.GROUND_Y);
      ctx.closePath();
      ctx.fill();

      // Subtle stadium tier horizontal lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let y = 398; y < C.GROUND_Y; y += 22) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(C.WIDTH, y);
        ctx.stroke();
      }

      // Back wall / court windscreen banner
      ctx.fillStyle = '#0f2942';
      ctx.fillRect(0, C.GROUND_Y - 38, C.WIDTH, 38);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.fillRect(0, C.GROUND_Y - 38, C.WIDTH, 3);
    }

    _drawCourt(ctx, targetZone, time) {
      const C = this.config;
      const gY = C.GROUND_Y;
      const apronH = C.HEIGHT - gY;

      // Green court apron
      const apronGrad = ctx.createLinearGradient(0, gY, 0, C.HEIGHT);
      apronGrad.addColorStop(0, '#166534');
      apronGrad.addColorStop(1, '#0f4725');
      ctx.fillStyle = apronGrad;
      ctx.fillRect(0, gY, C.WIDTH, apronH);

      // Blue inner tournament hardcourt slab (2.5D top surface)
      const courtW = C.COURT_RIGHT - C.COURT_LEFT;
      const courtSlabGrad = ctx.createLinearGradient(0, gY, 0, gY + 56);
      courtSlabGrad.addColorStop(0, C.COLORS.courtBlueLight);
      courtSlabGrad.addColorStop(1, C.COLORS.courtBlue);
      ctx.fillStyle = courtSlabGrad;

      ctx.beginPath();
      ctx.moveTo(C.COURT_LEFT, gY);
      ctx.lineTo(C.COURT_RIGHT, gY);
      ctx.lineTo(C.COURT_RIGHT + 26, gY + 56);
      ctx.lineTo(C.COURT_LEFT - 26, gY + 56);
      ctx.closePath();
      ctx.fill();

      // Highlighted bonus target zone on opponent's court
      if (targetZone) {
        const pulse = 0.28 + 0.12 * Math.sin(time * 4.5);
        ctx.fillStyle = `rgba(217, 249, 50, ${pulse})`;
        ctx.beginPath();
        ctx.moveTo(targetZone.x, gY + 1);
        ctx.lineTo(targetZone.x + targetZone.width, gY + 1);
        ctx.lineTo(targetZone.x + targetZone.width - 4, gY + 42);
        ctx.lineTo(targetZone.x + 4, gY + 42);
        ctx.closePath();
        ctx.fill();

        // Top stripe on ground line
        ctx.fillStyle = '#d9f932';
        ctx.fillRect(targetZone.x, gY - 2, targetZone.width, 4);

        ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
        ctx.font = '700 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('BONUS ZONE', targetZone.x + targetZone.width * 0.5, gY + 25);
      }

      // Crisp white court lines
      ctx.strokeStyle = C.COLORS.courtLine;
      ctx.lineWidth = 3;

      // Top horizon baseline edge
      ctx.beginPath();
      ctx.moveTo(C.COURT_LEFT, gY);
      ctx.lineTo(C.COURT_RIGHT, gY);
      ctx.stroke();

      // Outer court trapezoid border
      ctx.beginPath();
      ctx.moveTo(C.COURT_LEFT, gY);
      ctx.lineTo(C.COURT_LEFT - 26, gY + 56);
      ctx.lineTo(C.COURT_RIGHT + 26, gY + 56);
      ctx.lineTo(C.COURT_RIGHT, gY);
      ctx.stroke();

      // Service line ticks (halfway on each side)
      const leftServiceX = (C.COURT_LEFT + C.NET_X) * 0.5;
      const rightServiceX = (C.NET_X + C.COURT_RIGHT) * 0.5;
      ctx.lineWidth = 2;
      [leftServiceX, rightServiceX].forEach((sx) => {
        ctx.beginPath();
        ctx.moveTo(sx, gY);
        ctx.lineTo(sx + (sx < C.NET_X ? -8 : 8), gY + 56);
        ctx.stroke();
      });

      // Center service line connecting service boxes
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
      ctx.beginPath();
      ctx.moveTo(leftServiceX - 4, gY + 28);
      ctx.lineTo(rightServiceX + 4, gY + 28);
      ctx.stroke();

      // Baseline labels
      ctx.fillStyle = 'rgba(248, 250, 252, 0.5)';
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('OPPONENT COURT', C.COURT_LEFT + 8, gY + 76);
      ctx.textAlign = 'right';
      ctx.fillText('YOUR COURT', C.COURT_RIGHT - 8, gY + 76);
    }

    _drawNet(ctx, netShake) {
      const C = this.config;
      const x = C.NET_X + (netShake ? Math.sin(netShake * 38) * 3 : 0);
      const topY = C.NET_TOP_Y;
      const bottomY = C.GROUND_Y + 8;

      // Ground shadow under net
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(x - 6, C.GROUND_Y, 12, 16);

      // Mesh backing
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.fillRect(x - 4, topY, 8, bottomY - topY);

      // Cross-hatched nylon mesh
      ctx.strokeStyle = C.COLORS.netMesh;
      ctx.lineWidth = 1;
      for (let y = topY + 6; y < bottomY; y += 8) {
        ctx.beginPath();
        ctx.moveTo(x - 4, y);
        ctx.lineTo(x + 4, y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(x - 2, topY);
      ctx.lineTo(x - 2, bottomY);
      ctx.moveTo(x + 2, topY);
      ctx.lineTo(x + 2, bottomY);
      ctx.stroke();

      // White net post & top tape
      ctx.fillStyle = C.COLORS.netPost;
      ctx.fillRect(x - 3, topY - 3, 6, bottomY - topY + 3);
      ctx.fillStyle = C.COLORS.netTape;
      ctx.fillRect(x - 5, topY - 4, 10, 9);
    }

    _drawPrediction(ctx, prediction, time) {
      const C = this.config;
      const pts = prediction.points;
      const total = pts.length;

      for (let i = 0; i < total; i++) {
        const pt = pts[i];
        const fade = 1 - i / (total + 1);
        const radius = pt.postBounce ? 3.2 : 2.6;
        ctx.fillStyle = pt.postBounce
          ? `rgba(217, 249, 50, ${0.72 * fade})`
          : `rgba(125, 211, 252, ${0.58 * fade})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius * (0.65 + 0.35 * fade), 0, Math.PI * 2);
        ctx.fill();
      }

      if (prediction.bouncePoint) {
        const bx = prediction.bouncePoint.x;
        const by = C.GROUND_Y;
        const pulse = 1 + 0.14 * Math.sin(time * 8);

        ctx.save();
        ctx.strokeStyle = 'rgba(217, 249, 50, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(bx, by + 2, 13 * pulse, 4.5 * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(217, 249, 50, 0.25)';
        ctx.fill();
        ctx.restore();
      }
    }

    _drawBounceRings(ctx, rings) {
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        const progress = 1 - r.life / r.maxLife;
        const alpha = Math.max(0, 1 - progress);
        const rx = 8 + progress * 34;
        const ry = 3 + progress * 10;

        ctx.save();
        ctx.strokeStyle = r.color || `rgba(217, 249, 50, ${alpha * 0.85})`;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 2.5 * (1 - progress * 0.5);
        ctx.beginPath();
        ctx.ellipse(r.x, r.y + 2, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Inner crisp ring
        if (progress < 0.7) {
          ctx.beginPath();
          ctx.ellipse(r.x, r.y + 2, rx * 0.52, ry * 0.52, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    _drawBallShadow(ctx, ball) {
      const C = this.config;
      const height = Math.max(0, C.GROUND_Y - ball.y - ball.radius);
      const scale = Math.max(0.35, 1 - height / 340);
      const alpha = Math.max(0.14, 0.45 * scale);

      ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
      ctx.beginPath();
      ctx.ellipse(ball.x, C.GROUND_Y + 3, 12 * scale, 4 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawBallTrail(ctx, ball) {
      const trail = ball.trail;
      if (!trail || trail.length < 2) return;

      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        const t = (i + 1) / trail.length;
        const radius = ball.radius * 0.78 * t;
        ctx.fillStyle = ball.powerShot
          ? `rgba(251, 191, 36, ${0.34 * t})`
          : `rgba(217, 249, 50, ${0.26 * t})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawBall(ctx, ball) {
      const C = this.config;
      ctx.save();
      ctx.translate(ball.x, ball.y);

      // Outer speed glow on power shots
      if (ball.powerShot) {
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 14;
      }

      // Main sphere gradient
      const grad = ctx.createRadialGradient(-3, -3, 1, 0, 0, ball.radius);
      grad.addColorStop(0, C.COLORS.ballHighlight);
      grad.addColorStop(0.65, C.COLORS.ballCore);
      grad.addColorStop(1, '#9eb816');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating tennis ball seams
      ctx.rotate(ball.rotation);
      ctx.strokeStyle = C.COLORS.ballSeam;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-ball.radius * 0.62, 0, ball.radius * 0.75, -0.75, 0.75);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ball.radius * 0.62, 0, ball.radius * 0.75, Math.PI - 0.75, Math.PI + 0.75);
      ctx.stroke();

      ctx.restore();
    }

    _drawOpponent(ctx, opponent, time) {
      const C = this.config;
      const x = opponent.x;
      const groundY = C.GROUND_Y;
      const stride = Math.sin(opponent.stridePhase) * Math.min(1, Math.abs(opponent.vx) / 220) * 10;

      ctx.save();

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.beginPath();
      ctx.ellipse(x, groundY + 3, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Legs
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 4, groundY - 32);
      ctx.lineTo(x - 8 + stride, groundY - 2);
      ctx.moveTo(x + 4, groundY - 32);
      ctx.lineTo(x + 8 - stride, groundY - 2);
      ctx.stroke();

      // Torso
      ctx.fillStyle = C.COLORS.opponentPrimary;
      ctx.beginPath();
      ctx.roundRect(x - 12, groundY - 68, 24, 38, 8);
      ctx.fill();

      // Head + visor
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(x, groundY - 82, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(x, groundY - 85, 11.2, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x, groundY - 87, 15, 4);

      // Opponent arm & racket
      const swingAng = opponent.swingTimer > 0
        ? -0.6 + Math.sin((opponent.swingTimer / 0.22) * Math.PI) * 1.15
        : -0.35 + Math.sin(time * 3) * 0.05;
      const shoulderX = x + 6;
      const shoulderY = groundY - 58;
      const handX = shoulderX + Math.cos(swingAng) * 24;
      const handY = shoulderY + Math.sin(swingAng) * 24;

      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(shoulderX, shoulderY);
      ctx.lineTo(handX, handY);
      ctx.stroke();

      // Racket
      ctx.save();
      ctx.translate(handX, handY);
      ctx.rotate(swingAng + 0.45);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(18, 0);
      ctx.stroke();
      ctx.strokeStyle = C.COLORS.opponentAccent;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(30, 0, 14, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    _drawPlayer(ctx, player, racket, time) {
      const C = this.config;
      const x = player.x;
      const groundY = C.GROUND_Y;
      const stride = Math.sin(player.stridePhase) * Math.min(1, Math.abs(player.vx) / 240) * 11;

      ctx.save();

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.beginPath();
      ctx.ellipse(x, groundY + 3, 20, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Legs
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 5, groundY - 34);
      ctx.lineTo(x - 9 + stride, groundY - 2);
      ctx.moveTo(x + 5, groundY - 34);
      ctx.lineTo(x + 9 - stride, groundY - 2);
      ctx.stroke();

      // Shoes
      ctx.fillStyle = C.COLORS.playerPrimary;
      ctx.beginPath();
      ctx.ellipse(x - 9 + stride, groundY - 1, 7, 3.5, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 9 - stride, groundY - 1, 7, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Torso
      ctx.fillStyle = C.COLORS.playerPrimary;
      ctx.beginPath();
      ctx.roundRect(x - 13, groundY - 72, 26, 40, 8);
      ctx.fill();

      // Jersey stripe
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(x - 13, groundY - 56, 26, 6);

      // Head + headband
      ctx.fillStyle = '#fed7aa';
      ctx.beginPath();
      ctx.arc(x, groundY - 86, 11.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(x + 1, groundY - 89, 11.5, Math.PI, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#d9f932';
      ctx.fillRect(x - 11, groundY - 92, 22, 4);

      // Arm reaching from shoulder to racket grip
      const shoulderX = x - 6;
      const shoulderY = groundY - 60;
      const { nx, ny, tx, ty } = this.Physics.getRacketBasis(racket.aimAngle);

      // Visual swing offset during swing animation
      const isSwinging = racket.swingTimer > 0;
      const swingWave = isSwinging ? Math.sin((racket.swingTimer / C.SWING_DURATION) * Math.PI) : 0;
      const rx = racket.x + nx * swingWave * 16;
      const ry = racket.y + ny * swingWave * 16;

      // Grip connects slightly below racket head
      const gripX = rx - tx * 22;
      const gripY = ry - ty * 22;

      ctx.strokeStyle = '#fed7aa';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(shoulderX, shoulderY);
      ctx.lineTo(gripX, gripY);
      ctx.stroke();

      // Swing motion arc effect
      if (isSwinging) {
        ctx.strokeStyle = `rgba(217, 249, 50, ${0.48 * swingWave})`;
        ctx.lineWidth = 10 * swingWave;
        ctx.beginPath();
        ctx.arc(rx, ry, C.RACKET_HALF_LEN, Math.atan2(ny, nx) - 0.65, Math.atan2(ny, nx) + 0.65);
        ctx.stroke();
      }

      // Racket handle & shaft
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(gripX, gripY);
      ctx.lineTo(rx - tx * 8, ry - ty * 8);
      ctx.stroke();

      // Racket string bed aligned along tangent (tx, ty)
      const headAngle = Math.atan2(ty, tx);
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(headAngle);

      // String mesh inside oval
      ctx.fillStyle = isSwinging ? 'rgba(217, 249, 50, 0.25)' : 'rgba(56, 189, 248, 0.16)';
      ctx.beginPath();
      ctx.ellipse(0, 0, C.RACKET_HALF_LEN - 2, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
      ctx.lineWidth = 1;
      for (let s = -24; s <= 24; s += 8) {
        ctx.beginPath();
        ctx.moveTo(s, -9);
        ctx.lineTo(s, 9);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-28, 0);
      ctx.lineTo(28, 0);
      ctx.stroke();

      // Crisp outer racket rim
      ctx.strokeStyle = isSwinging ? '#d9f932' : '#f8fafc';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, C.RACKET_HALF_LEN, 12, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Sweet spot indicator dot
      ctx.fillStyle = isSwinging ? '#d9f932' : 'rgba(217, 249, 50, 0.5)';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Aim normal vector arrow & degree indicator
      const arrowLen = 42 + 4 * Math.sin(time * 5);
      const tipX = rx + nx * arrowLen;
      const tipY = ry + ny * arrowLen;

      ctx.save();
      ctx.strokeStyle = 'rgba(217, 249, 50, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(rx + nx * 14, ry + ny * 14);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Arrowhead
      const headLen = 7;
      const normAng = Math.atan2(ny, nx);
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - headLen * Math.cos(normAng - 0.5), tipY - headLen * Math.sin(normAng - 0.5));
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - headLen * Math.cos(normAng + 0.5), tipY - headLen * Math.sin(normAng + 0.5));
      ctx.stroke();

      // Degree badge
      const deg = Math.round((racket.aimAngle * 180) / Math.PI);
      const degStr = `${deg >= 0 ? '+' : ''}${deg}°`;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.beginPath();
      ctx.roundRect(rx + 18, ry - 12, 42, 20, 6);
      ctx.fill();
      ctx.fillStyle = '#d9f932';
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(degStr, rx + 39, ry + 2);
      ctx.restore();

      ctx.restore();
    }

    _drawParticles(ctx, particles) {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    _drawCallouts(ctx, callouts) {
      for (let i = 0; i < callouts.length; i++) {
        const c = callouts[i];
        const alpha = Math.min(1, (c.life / c.maxLife) * 1.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `800 ${c.size || 18}px "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.strokeText(c.text, c.x, c.y);
        ctx.fillStyle = c.color || '#d9f932';
        ctx.fillText(c.text, c.x, c.y);
        ctx.restore();
      }
    }
  }

  TA.Renderer = Renderer;
})(window);
