/* ==========================================================================
   AIJP 10周年 グランドフィナーレ BINGOルーレット — Main Application Logic
   Strict duplicate-free lottery pool, Space-key draw trigger,
   multi-tier hype choreography, Vegas LED marquee, and minimal drawn chips.
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'aijp_10th_grand_finale_bingo_v1';
  const SPEED_DURATIONS = {
    fast: 2200,
    normal: 3600,
    epic: 5000
  };
  const BULB_COUNT = 36;
  const WHEEL_SEGMENTS = 24;

  // DOM References
  const el = {
    body: document.body,
    stage: document.getElementById('stage'),
    bgCanvas: document.getElementById('bg-canvas'),
    fxCanvas: document.getElementById('fx-canvas'),
    wheelCanvas: document.getElementById('wheel-canvas'),
    machine: document.getElementById('roulette-machine'),
    marqueeRing: document.getElementById('marquee-ring'),
    pointer: document.getElementById('wheel-pointer'),
    bingoLetter: document.getElementById('bingo-letter'),
    numberDisplay: document.getElementById('number-display'),
    screenFlash: document.getElementById('screen-flash'),
    cutinOverlay: document.getElementById('cutin-overlay'),
    cutinSub: document.getElementById('cutin-sub'),
    cutinText: document.getElementById('cutin-text'),
    historyList: document.getElementById('history-list'),

    // Setup / Settings modal (accessible via Esc key anytime)
    setupModal: document.getElementById('setup-modal'),
    setupForm: document.getElementById('setup-form'),
    resumeBox: document.getElementById('resume-box'),
    resumeDetail: document.getElementById('resume-detail'),
    btnResume: document.getElementById('btn-resume'),
    presetChips: Array.from(document.querySelectorAll('.preset-chip')),
    inputMin: document.getElementById('input-min'),
    inputMax: document.getElementById('input-max'),
    rangeSummary: document.getElementById('range-summary'),
    rangeError: document.getElementById('range-error'),
    selectSpeed: document.getElementById('select-speed'),
    checkSound: document.getElementById('check-sound'),
    checkBingoLetters: document.getElementById('check-bingo-letters'),
    btnCancelSettings: document.getElementById('btn-cancel-settings'),
    btnStartLabel: document.getElementById('btn-start-label')
  };

  // Engines
  const sound = new window.SoundEngine();
  const fx = new window.EffectsEngine({
    bgCanvas: el.bgCanvas,
    fxCanvas: el.fxCanvas,
    wheelCanvas: el.wheelCanvas,
    wheelEl: el.machine,
    onFireworkPop: () => sound.playFireworkPop()
  });

  // Application State
  const state = {
    initialized: false,
    min: 1,
    max: 75,
    remainingPool: [],
    drawnOrder: [],
    drawnSet: new Set(),
    speed: 'normal',
    soundEnabled: true,
    showBingoLetters: true,

    // Runtime animation state
    isSpinning: false,
    cooldownUntil: 0,
    currentTier: 'gold',
    lastSpecialTier: null,
    marqueePhase: 0,
    marqueeMode: 'idle', // idle | spinning | tension | reveal | complete
    bulbs: [],
    spinRafId: null,
    pointerTimeout: null,
    cutinTimeout: null,
    flashTimeout: null,
    shakeTimeout: null
  };

  /* ==========================================================================
     Cryptographic Unbiased Shuffle (Duplicate-Free Guarantee)
     ========================================================================== */

  function secureRandomInt(maxExclusive) {
    if (maxExclusive <= 1) return 0;
    if (window.crypto && window.crypto.getRandomValues) {
      const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
      const buf = new Uint32Array(1);
      let val;
      do {
        window.crypto.getRandomValues(buf);
        val = buf[0];
      } while (val >= limit);
      return val % maxExclusive;
    }
    return Math.floor(Math.random() * maxExclusive);
  }

  function buildShuffledPool(min, max) {
    const pool = [];
    for (let n = min; n <= max; n++) {
      pool.push(n);
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = secureRandomInt(i + 1);
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    return pool;
  }

  /* ==========================================================================
     Persistence (Protects live event against accidental refresh)
     ========================================================================== */

  function saveState() {
    if (!state.initialized) return;
    try {
      const payload = {
        min: state.min,
        max: state.max,
        remainingPool: state.remainingPool,
        drawnOrder: state.drawnOrder,
        speed: state.speed,
        soundEnabled: state.soundEnabled,
        showBingoLetters: state.showBingoLetters
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {
      // Ignore private-mode storage restrictions
    }
  }

  function loadSavedState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (
        typeof data.min !== 'number' ||
        typeof data.max !== 'number' ||
        !Array.isArray(data.remainingPool) ||
        !Array.isArray(data.drawnOrder)
      ) {
        return null;
      }
      const totalExpected = data.max - data.min + 1;
      const seen = new Set([...data.drawnOrder, ...data.remainingPool]);
      if (seen.size !== totalExpected || data.drawnOrder.length + data.remainingPool.length !== totalExpected) {
        return null;
      }
      return data;
    } catch (_) {
      return null;
    }
  }

  /* ==========================================================================
     Vegas Marquee LED Ring Setup & Animation
     ========================================================================== */

  function buildMarqueeBulbs() {
    el.marqueeRing.innerHTML = '';
    state.bulbs = [];
    for (let i = 0; i < BULB_COUNT; i++) {
      const bulb = document.createElement('div');
      bulb.className = 'marquee-bulb';
      const deg = (i / BULB_COUNT) * 360;
      bulb.style.setProperty('--deg', deg + 'deg');
      el.marqueeRing.appendChild(bulb);
      state.bulbs.push(bulb);
    }
  }

  function startMarqueeLoop() {
    let lastTick = performance.now();
    function step(now) {
      const interval =
        state.marqueeMode === 'tension'
          ? 52
          : state.marqueeMode === 'spinning'
            ? 68
            : state.marqueeMode === 'reveal'
              ? 88
              : 240;

      if (now - lastTick >= interval) {
        lastTick = now;
        state.marqueePhase = (state.marqueePhase + 1) % BULB_COUNT;
        renderMarqueeBulbs();
      }
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function renderMarqueeBulbs() {
    const mode = state.marqueeMode;
    const tier = state.currentTier;
    const p = state.marqueePhase;

    for (let i = 0; i < BULB_COUNT; i++) {
      const bulb = state.bulbs[i];
      bulb.className = 'marquee-bulb';

      if (mode === 'idle') {
        if ((i + p) % 3 === 0) bulb.classList.add('is-lit');
      } else if (mode === 'spinning') {
        const d1 = (i - p + BULB_COUNT) % BULB_COUNT;
        const d2 = (i - ((p + BULB_COUNT / 2) % BULB_COUNT) + BULB_COUNT) % BULB_COUNT;
        if (d1 < 5 || d2 < 5) bulb.classList.add('is-lit');
      } else if (mode === 'tension') {
        if (tier === 'rainbow') {
          const hue = ((i * 360) / BULB_COUNT + p * 22) % 360;
          bulb.style.setProperty('--rainbow-color', `hsl(${hue}, 100%, 60%)`);
          if ((i + p) % 2 === 0) bulb.classList.add('is-rainbow');
        } else if (tier === 'crimson') {
          bulb.classList.add((i + p) % 2 === 0 ? 'is-crimson' : 'is-lit');
        } else {
          if ((i + p) % 2 === 0) bulb.classList.add('is-lit');
        }
      } else if (mode === 'reveal' || mode === 'complete') {
        if (tier === 'rainbow' || mode === 'complete') {
          const hue = ((i * 360) / BULB_COUNT + p * 18) % 360;
          bulb.style.setProperty('--rainbow-color', `hsl(${hue}, 100%, 62%)`);
          bulb.classList.add('is-rainbow');
        } else if (tier === 'crimson') {
          bulb.classList.add((i + p) % 2 === 0 ? 'is-crimson' : 'is-lit');
        } else {
          if ((i + p) % 2 === 0) bulb.classList.add('is-lit');
        }
      }
    }
  }

  /* ==========================================================================
     B-I-N-G-O Column Helper (Active when range is 1..75 and enabled)
     ========================================================================== */

  function getBingoLetter(num) {
    if (!state.showBingoLetters || state.min !== 1 || state.max !== 75 || typeof num !== 'number') {
      return null;
    }
    if (num >= 1 && num <= 15) return 'B';
    if (num >= 16 && num <= 30) return 'I';
    if (num >= 31 && num <= 45) return 'N';
    if (num >= 46 && num <= 60) return 'G';
    if (num >= 61 && num <= 75) return 'O';
    return null;
  }

  function updateCenterNumber(num, displayClass) {
    const text = num === null || num === undefined ? '?' : String(num);
    el.numberDisplay.textContent = text;
    el.numberDisplay.className = 'number-display';
    if (text.length >= 3) {
      el.numberDisplay.classList.add('is-3digits');
    }
    if (displayClass) {
      displayClass.split(' ').forEach((cls) => {
        if (cls) el.numberDisplay.classList.add(cls);
      });
    }

    const letter = typeof num === 'number' ? getBingoLetter(num) : null;
    el.bingoLetter.className = 'bingo-letter';
    if (letter) {
      el.bingoLetter.textContent = letter;
      el.bingoLetter.classList.add('col-' + letter);
    } else {
      el.bingoLetter.textContent = '';
      el.bingoLetter.classList.add('is-hidden');
    }
  }

  /* ==========================================================================
     Visual Cue Helpers (Flash, Shake, Pointer Flick, Cut-In)
     ========================================================================== */

  function triggerScreenFlash(type) {
    clearTimeout(state.flashTimeout);
    el.screenFlash.className = 'screen-flash';
    void el.screenFlash.offsetWidth;
    el.screenFlash.classList.add('flash-' + type);
    state.flashTimeout = setTimeout(() => {
      el.screenFlash.className = 'screen-flash';
    }, 950);
  }

  function triggerCameraShake(hard) {
    clearTimeout(state.shakeTimeout);
    el.stage.classList.remove('shake-soft', 'shake-hard');
    void el.stage.offsetWidth;
    el.stage.classList.add(hard ? 'shake-hard' : 'shake-soft');
    state.shakeTimeout = setTimeout(() => {
      el.stage.classList.remove('shake-soft', 'shake-hard');
    }, 700);
  }

  function flickPointer() {
    el.pointer.classList.add('is-flick');
    clearTimeout(state.pointerTimeout);
    state.pointerTimeout = setTimeout(() => {
      el.pointer.classList.remove('is-flick');
    }, 55);
  }

  function showCutIn(tier, mainText, subText) {
    clearTimeout(state.cutinTimeout);
    el.cutinOverlay.className = 'cutin-overlay';
    el.cutinSub.textContent = subText;
    el.cutinText.textContent = mainText;
    void el.cutinOverlay.offsetWidth;
    if (tier === 'rainbow') {
      el.cutinOverlay.classList.add('cutin-rainbow');
    }
    el.cutinOverlay.classList.add('is-active');
    state.cutinTimeout = setTimeout(() => {
      el.cutinOverlay.className = 'cutin-overlay';
    }, 1300);
  }

  function setBodyVisualClasses(classes) {
    el.body.className = classes.join(' ');
  }

  /* ==========================================================================
     Minimal Small Drawn Numbers Rendering
     ========================================================================== */

  function renderHistoryStrip() {
    const drawnCount = state.drawnOrder.length;
    if (drawnCount === 0) {
      el.historyList.innerHTML = '';
      return;
    }

    const latestNum = state.drawnOrder[drawnCount - 1];
    const frag = document.createDocumentFragment();
    for (let i = 0; i < drawnCount; i++) {
      const num = state.drawnOrder[i];
      const chip = document.createElement('span');
      chip.className = 'history-chip' + (num === latestNum ? ' is-latest' : '');
      chip.textContent = num;
      frag.appendChild(chip);
    }

    el.historyList.innerHTML = '';
    el.historyList.appendChild(frag);
    el.historyList.scrollTop = el.historyList.scrollHeight;
  }

  /* ==========================================================================
     Excitement Tier & Choreography Selection
     ========================================================================== */

  function chooseChoreography(nextDrawIndex, isFinalDraw) {
    if (nextDrawIndex === 1) {
      return {
        tier: 'rainbow',
        hasSlip: false,
        cutinSub: 'AIJP 10TH ANNIVERSARY OPENING',
        cutinText: '✨ 開幕レインボー抽選!! ✨'
      };
    }
    if (nextDrawIndex === 10) {
      return {
        tier: 'rainbow',
        hasSlip: false,
        cutinSub: '10TH ANNIVERSARY MEMORIAL DRAW',
        cutinText: '🌈 10周年記念レインボー!! 🌈'
      };
    }
    if (isFinalDraw) {
      return {
        tier: 'rainbow',
        hasSlip: false,
        cutinSub: 'AIJP 10TH GRAND FINALE',
        cutinText: '👑 運命のラストナンバー!! 👑'
      };
    }

    const r = Math.random();
    const canSlip = state.max - state.min >= 2;

    if (r < 0.16 && state.lastSpecialTier !== 'rainbow') {
      state.lastSpecialTier = 'rainbow';
      return {
        tier: 'rainbow',
        hasSlip: canSlip && Math.random() < 0.3,
        cutinSub: 'GRAND FINALE PREMIER FEVER',
        cutinText: '🌈 レインボー確定演出!! 🌈'
      };
    }
    if (r < 0.46 && state.lastSpecialTier !== 'crimson') {
      state.lastSpecialTier = 'crimson';
      return {
        tier: 'crimson',
        hasSlip: canSlip && Math.random() < 0.28,
        cutinSub: 'EXCITING REACH CHANCE',
        cutinText: '🔥 激アツ!! まもなく確定!! 🔥'
      };
    }

    state.lastSpecialTier = null;
    const goldSlip = canSlip && r >= 0.85;
    return {
      tier: 'gold',
      hasSlip: goldSlip,
      cutinSub: 'AIJP 10TH BINGO',
      cutinText: '⚡ 運命の瞬間!! ⚡'
    };
  }

  function pickDisplaySampleNumber(excludeNum) {
    const pool = state.remainingPool.length >= 2 ? state.remainingPool : null;
    if (pool) {
      for (let tries = 0; tries < 6; tries++) {
        const candidate = pool[Math.floor(Math.random() * pool.length)];
        if (candidate !== excludeNum) return candidate;
      }
    }
    const span = state.max - state.min + 1;
    if (span <= 1) return state.min;
    let n = state.min + Math.floor(Math.random() * span);
    if (n === excludeNum) {
      n = excludeNum < state.max ? excludeNum + 1 : state.min;
    }
    return n;
  }

  /* ==========================================================================
     Main Lottery Spin & Reveal Pipeline
     ========================================================================== */

  function startDraw() {
    if (!state.initialized || state.isSpinning) return;
    if (performance.now() < state.cooldownUntil) return;

    sound.unlock();

    if (state.remainingPool.length === 0) {
      handleAllComplete();
      return;
    }

    let winningNumber = null;
    while (state.remainingPool.length > 0) {
      const candidate = state.remainingPool.pop();
      if (!state.drawnSet.has(candidate)) {
        winningNumber = candidate;
        break;
      }
    }
    if (winningNumber === null) {
      handleAllComplete();
      return;
    }

    state.isSpinning = true;
    const drawNumberIndex = state.drawnOrder.length + 1;
    const isFinalDraw = state.remainingPool.length === 0;
    const choreo = chooseChoreography(drawNumberIndex, isFinalDraw);
    state.currentTier = choreo.tier;

    const totalDuration = SPEED_DURATIONS[state.speed] || 3600;
    const slipDuration = choreo.hasSlip ? 260 : 0;
    const spinDuration = totalDuration - slipDuration;
    const cutinTriggerPoint = 0.46;
    const tensionTriggerPoint = 0.44;

    sound.playSpinStart();
    sound.playTensionSwell(totalDuration / 1000, choreo.tier);
    fx.setState('spinning', 'gold');
    fx.triggerShockwave('gold', 1);
    state.marqueeMode = 'spinning';

    setBodyVisualClasses(['is-spinning', 'tier-gold']);

    const startAngle = fx.wheelAngle;
    const fullRotations = state.speed === 'fast' ? 6.5 : state.speed === 'epic' ? 12.5 : 9.2;
    const totalAngleDelta = fullRotations * Math.PI * 2 + (Math.random() * Math.PI * 1.4);
    const segmentAngle = (Math.PI * 2) / WHEEL_SEGMENTS;

    let lastSegmentIndex = Math.floor(startAngle / segmentAngle);
    let lastNumberSwapTime = 0;
    let cutinFired = false;
    let tensionEntered = false;
    let lastDisplayed = null;
    const startTime = performance.now();

    function spinProgressCurve(t) {
      if (t < 0.14) {
        const u = t / 0.14;
        return 0.16 * (u * u);
      }
      const u = (t - 0.14) / 0.86;
      return 0.16 + 0.84 * (1 - Math.pow(1 - u, 3.4));
    }

    function animateSpin(now) {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / spinDuration);
      const eased = spinProgressCurve(t);
      const currentAngle = startAngle + totalAngleDelta * eased;

      fx.setWheelAngle(currentAngle);

      if (t < 0.72 && Math.random() < (t < 0.45 ? 0.55 : 0.25)) {
        fx.emitWheelSparks(t < 0.45 ? 3 : 2, tensionEntered ? choreo.tier : 'gold');
      }

      if (!tensionEntered && t >= tensionTriggerPoint) {
        tensionEntered = true;
        state.marqueeMode = 'tension';
        fx.setState('tension', choreo.tier);
        setBodyVisualClasses(['is-spinning', 'is-tension', 'tier-' + choreo.tier]);
      }

      if (!cutinFired && t >= cutinTriggerPoint && (choreo.tier === 'crimson' || choreo.tier === 'rainbow')) {
        cutinFired = true;
        sound.playKyuin(choreo.tier === 'rainbow');
        showCutIn(choreo.tier, choreo.cutinText, choreo.cutinSub);
        fx.triggerLightning(choreo.tier);
        fx.triggerShockwave(choreo.tier, 2);
        triggerCameraShake(false);
        triggerScreenFlash(choreo.tier);
      }

      const segIdx = Math.floor(currentAngle / segmentAngle);
      if (segIdx !== lastSegmentIndex) {
        lastSegmentIndex = segIdx;
        flickPointer();
        sound.playTick(t, tensionEntered ? choreo.tier : 'gold');

        if (t >= 0.52) {
          const sample = pickDisplaySampleNumber(winningNumber);
          lastDisplayed = sample;
          updateCenterNumber(sample, 'is-rolling-slow');
        }
      }

      if (t < 0.52 && now - lastNumberSwapTime >= 42) {
        lastNumberSwapTime = now;
        const sample = pickDisplaySampleNumber(lastDisplayed);
        lastDisplayed = sample;
        updateCenterNumber(sample, 'is-rolling-fast');
      }

      if (t < 1) {
        state.spinRafId = requestAnimationFrame(animateSpin);
      } else {
        if (choreo.hasSlip) {
          const decoy = pickDisplaySampleNumber(winningNumber);
          updateCenterNumber(decoy, 'is-tease');
          flickPointer();
          sound.playTick(1, choreo.tier);

          setTimeout(() => {
            sound.playSlipZap();
            fx.setWheelAngle(currentAngle + segmentAngle * 1.15);
            flickPointer();
            fx.triggerLightning('gold');
            triggerScreenFlash('zap');
            finalizeReveal(winningNumber, choreo, isFinalDraw);
          }, slipDuration);
        } else {
          finalizeReveal(winningNumber, choreo, isFinalDraw);
        }
      }
    }

    state.spinRafId = requestAnimationFrame(animateSpin);
  }

  function finalizeReveal(winningNumber, choreo, isFinalDraw) {
    state.drawnSet.add(winningNumber);
    state.drawnOrder.push(winningNumber);
    saveState();

    const isRainbow = choreo.tier === 'rainbow';
    const isCrimson = choreo.tier === 'crimson';

    state.marqueeMode = 'reveal';
    fx.setState('reveal', choreo.tier);
    setBodyVisualClasses(['is-revealing', 'tier-' + choreo.tier]);

    updateCenterNumber(winningNumber, isRainbow ? 'is-rainbow-impact' : 'is-impact');

    triggerScreenFlash(choreo.tier);
    triggerCameraShake(isRainbow || isCrimson);
    fx.triggerCelebration(choreo.tier);
    sound.playRevealFanfare(choreo.tier);

    renderHistoryStrip();

    state.isSpinning = false;
    state.cooldownUntil = performance.now() + 680;

    if (isFinalDraw) {
      setTimeout(() => {
        if (!state.isSpinning && state.remainingPool.length === 0) {
          state.marqueeMode = 'complete';
          fx.setState('complete', 'rainbow');
        }
      }, 2400);
    }
  }

  function handleAllComplete() {
    state.cooldownUntil = performance.now() + 900;
    sound.playAllComplete();
    fx.triggerCelebration('rainbow');
    showCutIn('rainbow', '🎊 全数字 抽選完了!! 🎊', 'AIJP 10TH GRAND FINALE');
    state.marqueeMode = 'complete';
    fx.setState('complete', 'rainbow');
    setBodyVisualClasses(['is-complete', 'tier-rainbow']);
  }

  /* ==========================================================================
     Game Initialization & Setup Modal Logic
     ========================================================================== */

  function syncPresetHighlight() {
    const minVal = parseInt(el.inputMin.value, 10);
    const maxVal = parseInt(el.inputMax.value, 10);

    el.presetChips.forEach((chip) => {
      const cMin = parseInt(chip.dataset.min, 10);
      const cMax = parseInt(chip.dataset.max, 10);
      chip.classList.toggle('is-active', minVal === cMin && maxVal === cMax);
    });

    const validation = validateRange(minVal, maxVal);
    if (validation.valid) {
      el.rangeError.classList.add('hidden');
      el.rangeSummary.innerHTML = `全 <strong>${validation.count}</strong> 個の数字で抽選します（同じ数字は出ません）`;
    } else {
      el.rangeError.textContent = validation.message;
      el.rangeError.classList.remove('hidden');
      el.rangeSummary.innerHTML = '有効な範囲を入力してください';
    }
  }

  function validateRange(minVal, maxVal) {
    if (!Number.isInteger(minVal) || !Number.isInteger(maxVal)) {
      return { valid: false, message: '整数で入力してください。' };
    }
    if (minVal < 0 || maxVal > 999) {
      return { valid: false, message: '0 〜 999 の範囲で指定してください。' };
    }
    if (minVal > maxVal) {
      return { valid: false, message: '最小値は最大値以下にしてください。' };
    }
    const count = maxVal - minVal + 1;
    if (count > 1000) {
      return { valid: false, message: '数字の個数は最大 1000 個までです。' };
    }
    return { valid: true, count };
  }

  function applyNewGame(min, max) {
    if (state.spinRafId) {
      cancelAnimationFrame(state.spinRafId);
      state.spinRafId = null;
    }
    sound.stopTension();

    state.initialized = true;
    state.min = min;
    state.max = max;
    state.remainingPool = buildShuffledPool(min, max);
    state.drawnOrder = [];
    state.drawnSet = new Set();
    state.isSpinning = false;
    state.cooldownUntil = performance.now() + 250;
    state.currentTier = 'gold';
    state.lastSpecialTier = null;
    state.marqueeMode = 'idle';

    applyOptionsFromForm();
    saveState();

    setBodyVisualClasses(['is-idle', 'tier-gold']);
    fx.setState('idle', 'gold');
    updateCenterNumber(null, 'is-ready');
    renderHistoryStrip();
    closeSetupModal();

    sound.unlock();
    sound.playOpeningChime();
    fx.triggerShockwave('gold', 1);
  }

  function resumeSavedGame(saved) {
    state.initialized = true;
    state.min = saved.min;
    state.max = saved.max;
    state.remainingPool = [...saved.remainingPool];
    state.drawnOrder = [...saved.drawnOrder];
    state.drawnSet = new Set(saved.drawnOrder);
    state.speed = saved.speed || 'normal';
    state.soundEnabled = saved.soundEnabled !== false;
    state.showBingoLetters = saved.showBingoLetters !== false;
    state.isSpinning = false;
    state.currentTier = 'gold';
    state.marqueeMode = state.remainingPool.length === 0 ? 'complete' : 'idle';

    el.inputMin.value = state.min;
    el.inputMax.value = state.max;
    el.selectSpeed.value = state.speed;
    el.checkSound.checked = state.soundEnabled;
    el.checkBingoLetters.checked = state.showBingoLetters;
    sound.setEnabled(state.soundEnabled);
    syncPresetHighlight();

    const latest = state.drawnOrder.length > 0 ? state.drawnOrder[state.drawnOrder.length - 1] : null;
    updateCenterNumber(latest, latest === null ? 'is-ready' : '');

    if (state.remainingPool.length === 0) {
      setBodyVisualClasses(['is-complete', 'tier-rainbow']);
      fx.setState('complete', 'rainbow');
    } else {
      setBodyVisualClasses(['is-idle', 'tier-gold']);
      fx.setState('idle', 'gold');
    }

    renderHistoryStrip();
    closeSetupModal();
    sound.unlock();
    sound.playOpeningChime();
  }

  function applyOptionsFromForm() {
    state.speed = el.selectSpeed.value;
    state.soundEnabled = el.checkSound.checked;
    state.showBingoLetters = el.checkBingoLetters.checked;
    sound.setEnabled(state.soundEnabled);
  }

  function openSetupModal() {
    if (state.isSpinning) return;
    el.inputMin.value = state.min;
    el.inputMax.value = state.max;
    el.selectSpeed.value = state.speed;
    el.checkSound.checked = state.soundEnabled;
    el.checkBingoLetters.checked = state.showBingoLetters;
    syncPresetHighlight();

    if (state.initialized) {
      el.resumeBox.classList.add('hidden');
      el.btnCancelSettings.classList.remove('hidden');
      el.btnStartLabel.textContent =
        state.drawnOrder.length > 0 ? 'リセットして新しくスタート' : 'この設定でスタート！';
    } else {
      el.btnCancelSettings.classList.add('hidden');
      el.btnStartLabel.textContent = 'この設定でスタート！';
      const saved = loadSavedState();
      if (saved && saved.drawnOrder.length > 0) {
        const total = saved.max - saved.min + 1;
        el.resumeDetail.textContent = `範囲 ${saved.min}〜${saved.max}（抽選済 ${saved.drawnOrder.length} / ${total}）`;
        el.resumeBox.classList.remove('hidden');
      } else {
        el.resumeBox.classList.add('hidden');
      }
    }

    el.setupModal.classList.add('is-open');
  }

  function closeSetupModal() {
    el.setupModal.classList.remove('is-open');
    state.cooldownUntil = Math.max(state.cooldownUntil, performance.now() + 250);
    fx.resize();
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  }

  function isSetupOpen() {
    return el.setupModal.classList.contains('is-open');
  }

  /* ==========================================================================
     Event Listeners
     ========================================================================== */

  function bindEvents() {
    el.presetChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        el.inputMin.value = chip.dataset.min;
        el.inputMax.value = chip.dataset.max;
        syncPresetHighlight();
      });
    });

    el.inputMin.addEventListener('input', syncPresetHighlight);
    el.inputMax.addEventListener('input', syncPresetHighlight);

    el.btnResume.addEventListener('click', () => {
      const saved = loadSavedState();
      if (saved) resumeSavedGame(saved);
    });

    el.setupForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const minVal = parseInt(el.inputMin.value, 10);
      const maxVal = parseInt(el.inputMax.value, 10);
      const check = validateRange(minVal, maxVal);
      if (!check.valid) {
        syncPresetHighlight();
        return;
      }

      if (state.initialized && state.drawnOrder.length > 0) {
        const ok = window.confirm(
          `現在 ${state.drawnOrder.length} 個の数字が抽選済みです。\n履歴をリセットして新しい設定（${minVal}〜${maxVal}）で最初からスタートしますか？`
        );
        if (!ok) return;
      }

      applyNewGame(minVal, maxVal);
    });

    el.btnCancelSettings.addEventListener('click', () => {
      applyOptionsFromForm();
      saveState();
      const latest = state.drawnOrder.length > 0 ? state.drawnOrder[state.drawnOrder.length - 1] : null;
      if (!state.isSpinning && latest !== null) {
        updateCenterNumber(latest, '');
      }
      closeSetupModal();
    });

    // Strict Space-Key Draw Control (Esc re-opens settings modal)
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      if (e.key === 'Escape') {
        if (isSetupOpen()) {
          if (state.initialized) {
            applyOptionsFromForm();
            saveState();
            closeSetupModal();
          }
        } else if (state.initialized && !state.isSpinning) {
          openSetupModal();
        }
        return;
      }

      if (isSetupOpen()) return;
      if (e.repeat) return;

      // Only Space key triggers the lottery!
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        startDraw();
      }
    });
  }

  /* ==========================================================================
     Bootstrap
     ========================================================================== */

  function init() {
    buildMarqueeBulbs();
    bindEvents();
    fx.start();
    startMarqueeLoop();
    openSetupModal();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => fx.resize()).catch(() => {});
    }
  }

  init();
})();
