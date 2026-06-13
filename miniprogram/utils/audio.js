/**
 * utils/audio.js - 音效管理器
 *
 * 特性：
 * - 音效池：多个 InnerAudioContext 复用，支持同时播放多个音效
 * - 合成音效：无需外部音频文件，使用预编码的 PCM/WAV 生成音效
 * - 分类控制：BGM / SFX / UI 三类独立音量控制
 * - 内存管理：自动回收空闲音频实例
 *
 * 注意：微信小程序不支持 Web Audio API 的 OscillatorNode，
 * 所以使用预编码的 WAV base64 方式生成音效。
 * 同时小程序环境中没有 btoa()，需手动实现 base64 编码。
 */

// ========== base64 编码（小程序环境无 btoa）==========
const _b64Chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function _btoa(binaryStr) {
  let result = '';
  for (let i = 0; i < binaryStr.length; i += 3) {
    const b1 = binaryStr.charCodeAt(i);
    const b2 = i + 1 < binaryStr.length ? binaryStr.charCodeAt(i + 1) : 0;
    const b3 = i + 2 < binaryStr.length ? binaryStr.charCodeAt(i + 2) : 0;
    result += _b64Chars[b1 >> 2];
    result += _b64Chars[((b1 & 3) << 4) | (b2 >> 4)];
    result += i + 1 < binaryStr.length ? _b64Chars[((b2 & 15) << 2) | (b3 >> 6)] : '=';
    result += i + 2 < binaryStr.length ? _b64Chars[b3 & 63] : '=';
  }
  return result;
}

// ========== 音量控制 ==========
let _masterVolume = 1.0;
let _sfxVolume = 0.8;

// ========== 音效池 ==========
const _pool = [];          // 空闲的 InnerAudioContext
const _active = new Set(); // 正在播放的
const MAX_POOL_SIZE = 6;

function _getAudioContext() {
  // 复用空闲实例
  if (_pool.length > 0) {
    return _pool.pop();
  }
  // 创建新实例
  try {
    const ctx = wx.createInnerAudioContext();
    return ctx;
  } catch (e) {
    return null;
  }
}

function _returnToPool(ctx) {
  if (_active.has(ctx)) {
    _active.delete(ctx);
  }
  if (_pool.length < MAX_POOL_SIZE) {
    _pool.push(ctx);
  } else {
    try { ctx.destroy(); } catch (e) {}
  }
}

// ========== 合成音效生成 ==========

/**
 * 生成极简 WAV 文件的 base64 编码
 * @param {number} frequency - 频率 (Hz)
 * @param {number} duration - 时长 (秒)
 * @param {number} volume - 音量 0~1
 * @param {string} waveType - 波形: 'sine' | 'square' | 'sawtooth'
 * @param {number} sampleRate - 采样率
 * @returns {string} base64 编码的 WAV
 */
function generateTone(frequency, duration, volume = 0.5, waveType = 'sine', sampleRate = 22050) {
  const numSamples = Math.floor(sampleRate * duration);
  const dataSize = numSamples * 2; // 16-bit = 2 bytes per sample
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  // WAV header
  const writeString = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);          // SubChunk1Size
  view.setUint16(20, 1, true);           // PCM
  view.setUint16(22, 1, true);           // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // ByteRate
  view.setUint16(32, 2, true);           // BlockAlign
  view.setUint16(34, 16, true);          // BitsPerSample
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  // Generate samples
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const progress = i / numSamples;
    // Envelope: attack-decay-sustain-release
    let env;
    if (progress < 0.05) {
      env = progress / 0.05;  // attack
    } else if (progress < 0.15) {
      env = 1 - 0.3 * (progress - 0.05) / 0.1;  // decay
    } else if (progress < 0.7) {
      env = 0.7;  // sustain
    } else {
      env = 0.7 * (1 - (progress - 0.7) / 0.3);  // release
    }

    let sample;
    switch (waveType) {
      case 'square':
        sample = Math.sin(2 * Math.PI * frequency * t) > 0 ? 1 : -1;
        break;
      case 'sawtooth':
        sample = 2 * ((frequency * t) % 1) - 1;
        break;
      default: // sine
        sample = Math.sin(2 * Math.PI * frequency * t);
    }

    // Apply envelope and volume
    sample *= env * volume;
    const intSample = Math.max(-32768, Math.min(32767, Math.round(sample * 32767)));
    view.setInt16(44 + i * 2, intSample, true);
  }

  // Convert to base64
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return 'data:audio/wav;base64,' + _btoa(binary);
}

/**
 * 生成复合音效（多频率叠加 + 频率滑动）
 */
function generateComplexTone(freqStart, freqEnd, duration, volume = 0.5, sampleRate = 22050) {
  const numSamples = Math.floor(sampleRate * duration);
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let phase = 0;
  for (let i = 0; i < numSamples; i++) {
    const progress = i / numSamples;
    const freq = freqStart + (freqEnd - freqStart) * progress;

    // Envelope
    let env;
    if (progress < 0.02) env = progress / 0.02;
    else if (progress < 0.1) env = 1 - 0.2 * (progress - 0.02) / 0.08;
    else if (progress < 0.6) env = 0.8;
    else env = 0.8 * (1 - (progress - 0.6) / 0.4);

    phase += (2 * Math.PI * freq) / sampleRate;
    const sample = Math.sin(phase) * env * volume;
    const intSample = Math.max(-32768, Math.min(32767, Math.round(sample * 32767)));
    view.setInt16(44 + i * 2, intSample, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return 'data:audio/wav;base64,' + _btoa(binary);
}

// ========== 预生成所有音效 ==========
let _sounds = null;

function initSounds() {
  if (_sounds) return _sounds;

  _sounds = {
    // 交换方块 - 短促的弹跳音
    swap: generateTone(600, 0.08, 0.4, 'sine'),

    // 普通消除 - 上升音阶
    match: generateComplexTone(523, 784, 0.15, 0.5),

    // 连击 - 更高更亮的上升音
    combo: generateComplexTone(660, 1047, 0.2, 0.6),

    // 大连击 (4+ combo)
    combo_big: generateComplexTone(784, 1318, 0.25, 0.7),

    // 炸弹/条纹方块爆炸 - 低频冲击
    bomb: generateComplexTone(200, 80, 0.3, 0.6),

    // 彩虹方块 - 闪烁音
    rainbow: generateComplexTone(880, 1760, 0.35, 0.5),

    // 无效交换 - 短促的嗡嗡声
    invalid: generateTone(200, 0.12, 0.3, 'square'),

    // 选中 - 轻微点击
    select: generateTone(800, 0.04, 0.25, 'sine'),

    // 通关 - 胜利音阶（上行音，在下方重新生成覆盖）
    win: generateComplexTone(523, 1047, 0.5, 0.6),

    // 失败 - 下行音
    fail: generateComplexTone(440, 220, 0.4, 0.4),

    // 倒计时警告 - 滴答
    tick: generateTone(1000, 0.03, 0.3, 'square'),

    // 续命成功 - 恢复音
    revive: generateComplexTone(440, 880, 0.3, 0.5),

    // 签到 - 礼物音
    checkin: generateComplexTone(660, 1320, 0.25, 0.5),

    // 成就解锁 - 号角音
    achievement: generateComplexTone(523, 1047, 0.4, 0.6),
  };

  return _sounds;
}

// ========== 公开 API ==========

/**
 * 播放音效
 * @param {string} name - 音效名称
 */
function play(name) {
  if (!_sounds) initSounds();
  if (!_sounds[name]) return;

  const effectiveVolume = _masterVolume * _sfxVolume;
  if (effectiveVolume <= 0) return;

  const ctx = _getAudioContext();
  if (!ctx) return;

  ctx.src = _sounds[name];
  ctx.volume = effectiveVolume;
  ctx.startTime = 0;

  const onEnded = () => {
    ctx.offEnded(onEnded);
    ctx.offError(onError);
    _returnToPool(ctx);
  };

  const onError = () => {
    ctx.offEnded(onEnded);
    ctx.offError(onError);
    _returnToPool(ctx);
  };

  ctx.onEnded(onEnded);
  ctx.onError(onError);
  _active.add(ctx);

  try {
    ctx.play();
  } catch (e) {
    _returnToPool(ctx);
  }
}

/**
 * 设置主音量
 * @param {number} vol - 0~1
 */
function setMasterVolume(vol) {
  _masterVolume = Math.max(0, Math.min(1, vol));
}

/**
 * 设置音效音量
 * @param {number} vol - 0~1
 */
function setSfxVolume(vol) {
  _sfxVolume = Math.max(0, Math.min(1, vol));
}

/**
 * 初始化音效系统（在 app.js onLaunch 中调用）
 */
function init() {
  initSounds();
}

/**
 * 销毁所有音频实例
 */
function destroyAll() {
  for (const ctx of _active) {
    try { ctx.stop(); ctx.destroy(); } catch (e) {}
  }
  _active.clear();
  for (const ctx of _pool) {
    try { ctx.destroy(); } catch (e) {}
  }
  _pool.length = 0;
}

module.exports = {
  play,
  init,
  setMasterVolume,
  setSfxVolume,
  destroyAll,
};
