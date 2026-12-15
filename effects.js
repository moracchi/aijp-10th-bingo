/* ==========================================================================
   AIJP 10周年 グランドフィナーレ BINGOルーレット — Visual Effects & Wheel Engine
   Unified 60fps animation loop driving:
   1. Background stage spotlights & rising champagne bokeh (#bg-canvas)
   2. High-DPI segmented luxury roulette wheel (#wheel-canvas)
   3. Fireworks, 3D metallic confetti cannons, shockwaves & lightning (#fx-canvas)
   ========================================================================== */

(function (global) {
  'use strict';

  const GOLD_PALETTE = ['#fff6bd', '#ffd84d', '#f5b025', '#ffdf78', '#ffffff', '#e62448'];
  const CRIMSON_PALETTE = ['#ff2449', '#ff6e24', '#ffd84d', '#fff4b8', '#ff004c', '#ffffff'];
  const RAINBOW_PALETTE = ['#ff1a75', '#ff8c00', '#ffe600', '#00f0b5', '#2998ff', '#b833ff', '#ffffff', '#ffd700'];

  class EffectsEngine {
    constructor(opts) {
      this.bgCanvas = opts.bgCanvas;
      this.fxCanvas = opts.fxCanvas;
      this.wheelCanvas = opts.wheelCanvas;
      this.wheelEl = opts.wheelEl;
      this.onFireworkPop = opts.onFireworkPop || function () {};

      this.bgCtx = this.bgCanvas.getContext('2d');
      this.fxCtx = this.fxCanvas.getContext('2d');
      this.wheelCtx = this.wheelCanvas.getContext('2d');

      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      // Visual state
      this.mode = 'idle'; // idle | spinning | tension | reveal | complete
      this.tier = 'gold'; // gold | crimson | rainbow
      this.wheelAngle = 0;
      this.wheelSpeed = 0.08; // rad/sec idle drift
      this.rayAngle = 0;

      // Particle pools
      this.bokeh = [];
      this.confetti = [];
      this.sparks = [];
      this.shockwaves = [];
      this.fireworks = [];
      this.lightning = [];

      // Wheel center cache (in viewport px)
      this.centerX = this.width * 0.5;
      this.centerY = this.height * 0.5;
      this.wheelRadiusPx = 180;

      this._lastTime = performance.now();
      this._rafId = null;

      this._initBokeh();
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    start() {
      if (this._rafId) return;
      this._lastTime = performance.now();
      const loop = (now) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
        this._lastTime = now;
        this._update(dt);
        this._render();
        this._rafId = requestAnimationFrame(loop);
      };
      this._rafId = requestAnimationFrame(loop);
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      [this.bgCanvas, this.fxCanvas].forEach((cv) => {
        cv.width = Math.floor(this.width * this.dpr);
        cv.height = Math.floor(this.height * this.dpr);
        cv.style.width = this.width + 'px';
        cv.style.height = this.height + 'px';
      });
      this.bgCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.fxCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Size wheel canvas crisp at DPR
      const wRect = this.wheelCanvas.getBoundingClientRect();
      const size = Math.max(220, Math.round(wRect.width || 400));
      this.wheelCanvas.width = Math.floor(size * this.dpr);
      this.wheelCanvas.height = Math.floor(size * this.dpr);
      this.wheelCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.wheelDrawSize = size;

      this._updateWheelCenter();
    }

    _updateWheelCenter() {
      if (!this.wheelEl) return;
      const rect = this.wheelEl.getBoundingClientRect();
      if (rect.width > 0) {
        this.centerX = rect.left + rect.width * 0.5;
        this.centerY = rect.top + rect.height * 0.5;
        this.wheelRadiusPx = rect.width * 0.45;
      }
    }

    setState(mode, tier) {
      this.mode = mode;
      if (tier) this.tier = tier;
      this._updateWheelCenter();
    }

    setWheelAngle(rad) {
      this.wheelAngle = rad;
    }

    _initBokeh() {
      this.bokeh = [];
      const count = 62;
      for (let i = 0; i < count; i++) {
        this.bokeh.push(this._makeBokeh(true));
      }
    }

    _makeBokeh(randomY) {
      return {
        x: Math.random() * this.width,
        y: randomY ? Math.random() * this.height : this.height + 20 + Math.random() * 60,
        r: 1.5 + Math.random() * 5.2,
        vy: -(10 + Math.random() * 28),
        vx: (Math.random() - 0.5) * 12,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: 1.4 + Math.random() * 2.8,
        alpha: 0.14 + Math.random() * 0.42,
        isSparkle: Math.random() < 0.36
      };
    }

    /* ========================================================================
       Public Effect Triggers
       ======================================================================== */

    triggerShockwave(tier, count) {
      this._updateWheelCenter();
      const rings = count || 2;
      const color =
        tier === 'rainbow' ? '#ffdd55' : tier === 'crimson' ? '#ff2a4d' : '#ffd859';
      for (let i = 0; i < rings; i++) {
        this.shockwaves.push({
          x: this.centerX,
          y: this.centerY,
          r: this.wheelRadiusPx * (0.65 + i * 0.12),
          maxR: Math.max(this.width, this.height) * (0.62 + i * 0.15),
          speed: 780 + i * 260,
          alpha: 0.92 - i * 0.18,
          lineWidth: 10 - i * 2.5,
          color: color,
          rainbow: tier === 'rainbow'
        });
      }
    }

    triggerLightning(tier) {
      this._updateWheelCenter();
      const count = tier === 'rainbow' ? 7 : 5;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const startR = this.wheelRadiusPx * 0.72;
        const endR = this.wheelRadiusPx * (1.8 + Math.random() * 0.9);
        const points = [];
        const steps = 8;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const r = startR + (endR - startR) * t;
          const jitter = s === 0 || s === steps ? 0 : (Math.random() - 0.5) * 0.32;
          points.push({
            x: this.centerX + Math.cos(angle + jitter) * r,
            y: this.centerY + Math.sin(angle + jitter) * r
          });
        }
        this.lightning.push({
          points,
          life: 0.28 + Math.random() * 0.14,
          maxLife: 0.38,
          color: tier === 'rainbow' ? '#fff7b0' : tier === 'crimson' ? '#ff5566' : '#80f4ff'
        });
      }
    }

    emitWheelSparks(amount, tier) {
      this._updateWheelCenter();
      const palette =
        tier === 'rainbow' ? RAINBOW_PALETTE : tier === 'crimson' ? CRIMSON_PALETTE : GOLD_PALETTE;
      for (let i = 0; i < amount; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = this.wheelRadiusPx * (0.94 + Math.random() * 0.08);
        const speed = 130 + Math.random() * 280;
        // Tangential + outward spray
        const dir = a + 0.65 + (Math.random() - 0.5) * 0.4;
        this.sparks.push({
          x: this.centerX + Math.cos(a) * r,
          y: this.centerY + Math.sin(a) * r,
          vx: Math.cos(dir) * speed,
          vy: Math.sin(dir) * speed,
          size: 1.8 + Math.random() * 3.2,
          life: 0.42 + Math.random() * 0.38,
          maxLife: 0.8,
          color: palette[Math.floor(Math.random() * palette.length)],
          gravity: 220
        });
      }
    }

    triggerCelebration(tier) {
      this._updateWheelCenter();
      this.triggerShockwave(tier, tier === 'rainbow' ? 4 : 2);

      // Radial wheel spark explosion
      const burstCount = tier === 'rainbow' ? 110 : tier === 'crimson' ? 85 : 65;
      const palette =
        tier === 'rainbow' ? RAINBOW_PALETTE : tier === 'crimson' ? CRIMSON_PALETTE : GOLD_PALETTE;

      for (let i = 0; i < burstCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const speed = 180 + Math.random() * 580;
        this.sparks.push({
          x: this.centerX + Math.cos(a) * (this.wheelRadiusPx * 0.35),
          y: this.centerY + Math.sin(a) * (this.wheelRadiusPx * 0.35),
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed - 60,
          size: 2.2 + Math.random() * 4.4,
          life: 0.75 + Math.random() * 0.85,
          maxLife: 1.6,
          color: palette[Math.floor(Math.random() * palette.length)],
          gravity: 340
        });
      }

      // Twin Confetti Cannons from bottom-left & bottom-right corners!
      const confettiPerSide = tier === 'rainbow' ? 85 : tier === 'crimson' ? 62 : 48;
      this._launchConfettiCannon(0.04 * this.width, this.height * 0.96, -0.95, confettiPerSide, palette);
      this._launchConfettiCannon(0.96 * this.width, this.height * 0.96, -Math.PI + 0.95, confettiPerSide, palette);

      // Extra golden top rain on high tiers
      if (tier === 'rainbow' || tier === 'crimson') {
        for (let i = 0; i < (tier === 'rainbow' ? 60 : 30); i++) {
          this.confetti.push({
            x: Math.random() * this.width,
            y: -15 - Math.random() * 140,
            vx: (Math.random() - 0.5) * 90,
            vy: 90 + Math.random() * 160,
            w: 7 + Math.random() * 8,
            h: 4 + Math.random() * 5,
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 10,
            tilt: Math.random() * Math.PI * 2,
            vTilt: 4 + Math.random() * 8,
            color: palette[Math.floor(Math.random() * palette.length)],
            life: 3.4 + Math.random() * 1.8,
            maxLife: 5.2,
            ribbon: Math.random() < 0.3
          });
        }
      }

      // Staggered Fireworks!
      const fwCount = tier === 'rainbow' ? 6 : tier === 'crimson' ? 4 : 2;
      for (let i = 0; i < fwCount; i++) {
        setTimeout(() => {
          this._spawnFirework(tier);
        }, i * (tier === 'rainbow' ? 240 : 290));
      }
    }

    _launchConfettiCannon(originX, originY, baseAngle, count, palette) {
      for (let i = 0; i < count; i++) {
        const spread = (Math.random() - 0.5) * 0.68;
        const angle = baseAngle + spread;
        const speed = 560 + Math.random() * 640;
        const isRibbon = Math.random() < 0.28;
        this.confetti.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          w: isRibbon ? 14 + Math.random() * 12 : 7 + Math.random() * 7,
          h: isRibbon ? 3.5 + Math.random() * 2.5 : 4 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 13,
          tilt: Math.random() * Math.PI * 2,
          vTilt: 5 + Math.random() * 9,
          color: palette[Math.floor(Math.random() * palette.length)],
          life: 2.8 + Math.random() * 1.9,
          maxLife: 4.7,
          ribbon: isRibbon
        });
      }
    }

    _spawnFirework(tier) {
      const palette =
        tier === 'rainbow' ? RAINBOW_PALETTE : tier === 'crimson' ? CRIMSON_PALETTE : GOLD_PALETTE;
      // Place in left or right sky flanks so it frames the wheel cleanly
      const leftSide = Math.random() < 0.5;
      const x = leftSide
        ? this.width * (0.1 + Math.random() * 0.24)
        : this.width * (0.66 + Math.random() * 0.24);
      const y = this.height * (0.14 + Math.random() * 0.34);

      this.onFireworkPop();

      const primaryColor = palette[Math.floor(Math.random() * palette.length)];
      const secondaryColor = palette[Math.floor(Math.random() * palette.length)];
      const rays = tier === 'rainbow' ? 46 : 34;

      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
        const speed = 95 + Math.random() * 195;
        this.fireworks.push({
          x,
          y,
          px: x,
          py: y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          color: i % 2 === 0 ? primaryColor : secondaryColor,
          size: 1.8 + Math.random() * 2.2,
          life: 0.78 + Math.random() * 0.55,
          maxLife: 1.35
        });
      }
    }

    /* ========================================================================
       Frame Update
       ======================================================================== */

    _update(dt) {
      // Spotlight rotation speed adapts to excitement
      const raySpeed =
        this.mode === 'tension'
          ? 0.95
          : this.mode === 'spinning'
            ? 0.52
            : this.mode === 'reveal'
              ? 0.35
              : 0.09;
      this.rayAngle += raySpeed * dt;

      // Idle gentle drift of wheel when not actively controlled by spin timeline
      if (this.mode === 'idle' || this.mode === 'complete') {
        this.wheelAngle += 0.14 * dt;
      }

      // Ambient bokeh update
      const bokehBoost = this.mode === 'spinning' || this.mode === 'tension' ? 3.2 : 1;
      for (let i = 0; i < this.bokeh.length; i++) {
        const b = this.bokeh[i];
        b.y += b.vy * bokehBoost * dt;
        b.x += b.vx * dt;
        b.phase += b.twinkleSpeed * dt;
        if (b.y < -25 || b.x < -30 || b.x > this.width + 30) {
          this.bokeh[i] = this._makeBokeh(false);
        }
      }

      // Shockwaves
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.r += sw.speed * dt;
        sw.alpha -= dt * 1.45;
        sw.lineWidth = Math.max(1, sw.lineWidth * (1 - dt * 1.8));
        if (sw.alpha <= 0 || sw.r >= sw.maxR) {
          this.shockwaves.splice(i, 1);
        }
      }

      // Sparks
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.life -= dt;
        if (s.life <= 0) {
          this.sparks.splice(i, 1);
          continue;
        }
        s.vx *= Math.pow(0.96, dt * 60);
        s.vy = s.vy * Math.pow(0.96, dt * 60) + s.gravity * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }

      // Fireworks
      for (let i = this.fireworks.length - 1; i >= 0; i--) {
        const f = this.fireworks[i];
        f.life -= dt;
        if (f.life <= 0) {
          this.fireworks.splice(i, 1);
          continue;
        }
        f.px = f.x;
        f.py = f.y;
        f.vx *= Math.pow(0.955, dt * 60);
        f.vy = f.vy * Math.pow(0.955, dt * 60) + 150 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
      }

      // Confetti
      for (let i = this.confetti.length - 1; i >= 0; i--) {
        const c = this.confetti[i];
        c.life -= dt;
        if (c.life <= 0 || c.y > this.height + 60) {
          this.confetti.splice(i, 1);
          continue;
        }
        // Realistic air drag & flutter
        c.vx *= Math.pow(0.975, dt * 60);
        c.vy = c.vy * Math.pow(0.985, dt * 60) + 275 * dt;
        if (c.vy > 210) c.vy = 210; // terminal flutter velocity
        c.x += (c.vx + Math.sin(c.tilt * 1.4) * 35) * dt;
        c.y += c.vy * dt;
        c.rot += c.vRot * dt;
        c.tilt += c.vTilt * dt;
      }

      // Cap particle pools for guaranteed 60fps
      if (this.confetti.length > 360) this.confetti.splice(0, this.confetti.length - 360);
      if (this.sparks.length > 320) this.sparks.splice(0, this.sparks.length - 320);

      // Lightning
      for (let i = this.lightning.length - 1; i >= 0; i--) {
        this.lightning[i].life -= dt;
        if (this.lightning[i].life <= 0) {
          this.lightning.splice(i, 1);
        }
      }
    }

    /* ========================================================================
       Frame Render
       ======================================================================== */

    _render() {
      this._renderBackground();
      this._renderWheel();
      this._renderForegroundFx();
    }

    _renderBackground() {
      const ctx = this.bgCtx;
      ctx.clearRect(0, 0, this.width, this.height);

      // Rotating Spotlight Beams behind the Roulette
      const beamCount = this.tier === 'rainbow' && (this.mode === 'tension' || this.mode === 'reveal') ? 16 : 12;
      const maxLen = Math.hypot(this.width, this.height) * 0.85;

      ctx.save();
      ctx.translate(this.centerX, this.centerY);
      ctx.rotate(this.rayAngle);
      ctx.globalCompositeOperation = 'lighter';

      for (let i = 0; i < beamCount; i++) {
        const a = (i / beamCount) * Math.PI * 2;
        const spread = (Math.PI / beamCount) * 0.42;

        let innerColor = 'rgba(255, 212, 85, 0.11)';
        if (this.mode === 'spinning') {
          innerColor = 'rgba(255, 212, 85, 0.17)';
        } else if (this.mode === 'tension' || this.mode === 'reveal') {
          if (this.tier === 'crimson') {
            innerColor = i % 2 === 0 ? 'rgba(255, 36, 70, 0.24)' : 'rgba(255, 195, 50, 0.18)';
          } else if (this.tier === 'rainbow') {
            const hue = ((i / beamCount) * 360 + this.rayAngle * 140) % 360;
            innerColor = `hsla(${hue}, 95%, 60%, 0.24)`;
          } else {
            innerColor = 'rgba(255, 215, 80, 0.22)';
          }
        }

        const grad = ctx.createRadialGradient(0, 0, 20, 0, 0, maxLen);
        grad.addColorStop(0, innerColor);
        grad.addColorStop(0.55, 'rgba(255, 190, 50, 0.03)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, maxLen, a - spread, a + spread);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.restore();

      // Floating Champagne Bokeh & Golden Stardust
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.bokeh.length; i++) {
        const b = this.bokeh[i];
        const twinkle = 0.55 + 0.45 * Math.sin(b.phase);
        const alpha = b.alpha * twinkle;

        if (b.isSparkle) {
          // 4-point star glint
          ctx.fillStyle = `rgba(255, 242, 185, ${alpha})`;
          const s = b.r * 1.45;
          ctx.beginPath();
          ctx.moveTo(b.x, b.y - s);
          ctx.lineTo(b.x + s * 0.25, b.y - s * 0.25);
          ctx.lineTo(b.x + s, b.y);
          ctx.lineTo(b.x + s * 0.25, b.y + s * 0.25);
          ctx.lineTo(b.x, b.y + s);
          ctx.lineTo(b.x - s * 0.25, b.y + s * 0.25);
          ctx.lineTo(b.x - s, b.y);
          ctx.lineTo(b.x - s * 0.25, b.y - s * 0.25);
          ctx.closePath();
          ctx.fill();
        } else {
          const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 2.1);
          g.addColorStop(0, `rgba(255, 224, 125, ${alpha})`);
          g.addColorStop(1, 'rgba(255, 190, 60, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r * 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    _renderWheel() {
      const ctx = this.wheelCtx;
      const size = this.wheelDrawSize || 400;
      const cx = size * 0.5;
      const cy = size * 0.5;
      const outerR = size * 0.49;
      const innerR = size * 0.34;
      const segments = 24;
      const slice = (Math.PI * 2) / segments;

      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.wheelAngle);

      const isRainbowActive = this.tier === 'rainbow' && (this.mode === 'tension' || this.mode === 'reveal');
      const isCrimsonActive = this.tier === 'crimson' && (this.mode === 'tension' || this.mode === 'reveal');

      for (let i = 0; i < segments; i++) {
        const a0 = i * slice;
        const a1 = a0 + slice;

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, outerR, a0, a1);
        ctx.closePath();

        if (isRainbowActive) {
          const hue = (i * (360 / segments) + this.rayAngle * 220) % 360;
          ctx.fillStyle = i % 2 === 0 ? `hsl(${hue}, 86%, 46%)` : `hsl(${(hue + 20) % 360}, 78%, 28%)`;
        } else if (i % 6 === 0) {
          // Royal 10th Anniversary Gold Jackpot Slices!
          const g = ctx.createLinearGradient(
            Math.cos(a0) * innerR,
            Math.sin(a0) * innerR,
            Math.cos(a0) * outerR,
            Math.sin(a0) * outerR
          );
          g.addColorStop(0, '#9c6205');
          g.addColorStop(0.55, '#ffd859');
          g.addColorStop(1, '#fff3b0');
          ctx.fillStyle = g;
        } else if (i % 2 === 0) {
          ctx.fillStyle = isCrimsonActive ? '#d11138' : '#8a0f29';
        } else {
          ctx.fillStyle = isCrimsonActive ? '#360612' : '#150d26';
        }
        ctx.fill();

        // Crisp metallic gold radial divider
        ctx.strokeStyle = 'rgba(255, 226, 130, 0.72)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Tiny glowing diamond accent inside each slice
        const midA = a0 + slice * 0.5;
        const dotR = (outerR + innerR) * 0.51;
        const dx = Math.cos(midA) * dotR;
        const dy = Math.sin(midA) * dotR;
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(midA + Math.PI / 2);
        ctx.fillStyle = i % 6 === 0 ? '#4d2200' : 'rgba(255, 230, 140, 0.78)';
        ctx.beginPath();
        ctx.moveTo(0, -4.5);
        ctx.lineTo(3.2, 0);
        ctx.lineTo(0, 4.5);
        ctx.lineTo(-3.2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Metallic rim rings
      ctx.beginPath();
      ctx.arc(0, 0, outerR - 1.5, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffe588';
      ctx.lineWidth = 3;
      ctx.stroke();

      // 24 metallic brass ticker pegs around rim
      for (let i = 0; i < segments; i++) {
        const a = i * slice;
        const px = Math.cos(a) * (outerR - 6);
        const py = Math.sin(a) * (outerR - 6);
        ctx.beginPath();
        ctx.arc(px, py, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = '#fff9d6';
        ctx.fill();
        ctx.strokeStyle = '#8a5204';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      ctx.restore();
    }

    _renderForegroundFx() {
      const ctx = this.fxCtx;
      ctx.clearRect(0, 0, this.width, this.height);

      // 1. Shockwaves
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.shockwaves.length; i++) {
        const sw = this.shockwaves[i];
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        if (sw.rainbow) {
          const hue = (sw.r * 0.9) % 360;
          ctx.strokeStyle = `hsla(${hue}, 100%, 66%, ${Math.max(0, sw.alpha)})`;
        } else {
          ctx.strokeStyle = sw.color;
          ctx.globalAlpha = Math.max(0, sw.alpha);
        }
        ctx.lineWidth = sw.lineWidth;
        ctx.stroke();
      }
      ctx.restore();

      // 2. Lightning Bolts
      if (this.lightning.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < this.lightning.length; i++) {
          const bolt = this.lightning[i];
          const a = Math.max(0, bolt.life / bolt.maxLife);
          ctx.beginPath();
          bolt.points.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.strokeStyle = bolt.color;
          ctx.globalAlpha = a;
          ctx.lineWidth = 5;
          ctx.shadowBlur = 18;
          ctx.shadowColor = bolt.color;
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Fireworks
      if (this.fireworks.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < this.fireworks.length; i++) {
          const f = this.fireworks[i];
          const alpha = Math.max(0, f.life / f.maxLife);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = f.color;
          ctx.lineWidth = f.size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(f.px, f.py);
          ctx.lineTo(f.x, f.y);
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. Sparks
      if (this.sparks.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < this.sparks.length; i++) {
          const s = this.sparks[i];
          const alpha = Math.max(0, s.life / s.maxLife);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 5. 3D Metallic Confetti
      if (this.confetti.length > 0) {
        ctx.save();
        for (let i = 0; i < this.confetti.length; i++) {
          const c = this.confetti[i];
          const alpha = Math.min(1, c.life * 1.1);
          const scaleY = Math.cos(c.tilt);

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(c.x, c.y);
          ctx.rotate(c.rot);
          ctx.scale(1, Math.abs(scaleY) < 0.14 ? 0.14 : scaleY);

          ctx.fillStyle = c.color;
          ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);

          // Metallic specular glint when flat-angled
          if (Math.abs(scaleY) > 0.78) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
            ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w * 0.45, c.h);
          }
          ctx.restore();
        }
        ctx.restore();
      }
    }
  }

  global.EffectsEngine = EffectsEngine;
})(window);
