/**
 * 汉五铢铜钱掷钱音效引擎（纯 Web Audio API 物理拟声，零外部音频依赖）
 * 模拟：抛钱相击清脆声、三枚青铜钱先后落盘木案声、渐密弹跳余韵与变爻轻磬提示
 */
(function (root) {
  'use strict';

  let audioCtx = null;
  let noiseBuffer = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    const AudioCtx = root.AudioContext || root.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioCtx) {
      try {
        audioCtx = new AudioCtx();
      } catch (e) {
        return null;
      }
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
    }
    return audioCtx;
  }

  function getNoiseBuffer(ctx) {
    if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
      return noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buffer;
    return buffer;
  }

  /**
   * 合成单次青铜古钱撞击与金属共振（圆钱方孔薄铜片非谐模态频率）
   */
  function triggerBronzeStrike(ctx, startTime, baseFreq, volume, decayScale, withWoodThud) {
    const master = ctx.createGain();
    master.gain.setValueAtTime(Math.max(0.0001, volume), startTime);
    master.connect(ctx.destination);

    // 非谐金属泛音比（古青铜方孔钱较现代钢币略温厚，阻尼稍快）
    const modes = [
      { ratio: 1.0,  amp: 0.42, decay: 0.24 * decayScale },
      { ratio: 1.57, amp: 0.30, decay: 0.19 * decayScale },
      { ratio: 2.14, amp: 0.22, decay: 0.14 * decayScale },
      { ratio: 2.76, amp: 0.14, decay: 0.10 * decayScale },
      { ratio: 3.48, amp: 0.08, decay: 0.07 * decayScale }
    ];

    modes.forEach(function (m) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const freq = baseFreq * m.ratio;
      osc.frequency.setValueAtTime(freq, startTime);
      // 极微小的撞击瞬态音高滑落，增加真实金属张力
      osc.frequency.exponentialRampToValueAtTime(freq * 0.996, startTime + m.decay);

      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(m.amp, startTime + 0.0025);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + m.decay);

      osc.connect(g);
      g.connect(master);
      osc.start(startTime);
      osc.stop(startTime + m.decay + 0.02);
    });

    // 金属碰撞瞬态高频微噪（清脆“铿”的起音）
    const clinkSrc = ctx.createBufferSource();
    clinkSrc.buffer = getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(baseFreq * 1.9, startTime);
    bp.Q.setValueAtTime(5.5, startTime);

    const clinkGain = ctx.createGain();
    clinkGain.gain.setValueAtTime(0.0001, startTime);
    clinkGain.gain.linearRampToValueAtTime(0.28, startTime + 0.0015);
    clinkGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.026);

    clinkSrc.connect(bp);
    bp.connect(clinkGain);
    clinkGain.connect(master);
    clinkSrc.start(startTime);
    clinkSrc.stop(startTime + 0.035);

    // 落木案低频轻叩（温润案台感）
    if (withWoodThud) {
      const woodOsc = ctx.createOscillator();
      const woodGain = ctx.createGain();
      woodOsc.type = 'triangle';
      woodOsc.frequency.setValueAtTime(195 + Math.random() * 45, startTime);
      woodOsc.frequency.exponentialRampToValueAtTime(78, startTime + 0.045);

      woodGain.gain.setValueAtTime(0.0001, startTime);
      woodGain.gain.linearRampToValueAtTime(0.32, startTime + 0.002);
      woodGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.055);

      woodOsc.connect(woodGain);
      woodGain.connect(master);
      woodOsc.start(startTime);
      woodOsc.stop(startTime + 0.065);
    }
  }

  /**
   * 播放一次「掷三枚汉五铢铜钱」的完整拟声音效
   * @param {boolean} isFast 是否为迅捷节奏
   */
  function playCoinToss(isFast) {
    const ctx = ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.01;
    const speedScale = isFast ? 0.52 : 1.0;

    // 1. 起手摇钱相击（三枚铜钱离手瞬间互相轻碰 2-3 下）
    triggerBronzeStrike(ctx, now, 2860, 0.14, 0.55, false);
    triggerBronzeStrike(ctx, now + 0.045 * speedScale, 3120, 0.12, 0.45, false);

    // 2. 三枚五铢钱先后落盘并渐密弹跳停稳
    // 每枚铜钱基频略有差异，贴合古钱铸造微差
    const coinProfiles = [
      { baseFreq: 2520, landOffset: 0.24 * speedScale },
      { baseFreq: 2685, landOffset: 0.34 * speedScale },
      { baseFreq: 2410, landOffset: 0.45 * speedScale }
    ];

    coinProfiles.forEach(function (coin, idx) {
      const jitter = (Math.random() - 0.5) * 0.025;
      const t0 = now + coin.landOffset + jitter;
      const f = coin.baseFreq * (0.985 + Math.random() * 0.03);

      // 主落盘
      triggerBronzeStrike(ctx, t0, f, 0.26, 1.0, true);
      // 第一次弹跳
      triggerBronzeStrike(ctx, t0 + 0.095 * speedScale, f * 1.02, 0.16, 0.78, true);
      // 第二次轻跳
      triggerBronzeStrike(ctx, t0 + 0.165 * speedScale, f * 1.035, 0.10, 0.58, false);
      // 第三次微颤落定
      triggerBronzeStrike(ctx, t0 + 0.215 * speedScale, f * 1.045, 0.055, 0.42, false);

      // 最后一枚落地时偶发与邻钱轻碰余响
      if (idx === 2) {
        triggerBronzeStrike(ctx, t0 + 0.125 * speedScale, 3340, 0.09, 0.85, false);
      }
    });
  }

  /**
   * 播放一键起卦 / 余爻成卦时的铜钱齐落散响
   */
  function playInstantCast() {
    const ctx = ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.01;
    const freqs = [2440, 2610, 2790, 2530, 2910];
    freqs.forEach(function (f, i) {
      const t = now + i * 0.055;
      triggerBronzeStrike(ctx, t, f, 0.22 - i * 0.02, 0.9, i < 3);
    });
    // 终了轻落定音
    triggerBronzeStrike(ctx, now + 0.34, 2680, 0.12, 1.15, true);
  }

  /**
   * 变爻落成时的温润古磬提示（老阳 / 老阴专属轻鸣）
   */
  function playChangingChime() {
    const ctx = ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.02;
    const partials = [
      { freq: 587.33, amp: 0.09, decay: 0.72 },  // D5
      { freq: 1174.66, amp: 0.045, decay: 0.48 },
      { freq: 1762.0, amp: 0.022, decay: 0.32 }
    ];

    partials.forEach(function (p) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(p.amp, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + p.decay + 0.03);
    });
  }

  function setEnabled(val) {
    enabled = Boolean(val);
  }

  function isEnabled() {
    return enabled;
  }

  const CoinSound = {
    playCoinToss: playCoinToss,
    playInstantCast: playInstantCast,
    playChangingChime: playChangingChime,
    setEnabled: setEnabled,
    isEnabled: isEnabled
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CoinSound;
  } else {
    root.CoinSound = CoinSound;
  }
})(typeof window !== 'undefined' ? window : globalThis);
