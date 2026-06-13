/**
 * utils/ad-manager.js - 广告管理器
 *
 * 集中管理激励视频广告和 Banner 广告：
 * - 自动加载 & 错误重试
 * - 频次控制（防止广告疲劳）
 * - 多广告位支持（续命/提示/双倍分/Banner）
 * - 降级兜底（广告加载失败时的替代方案）
 *
 * ⚠️ 上线前必须替换 AD_UNIT_IDS 中的占位符为真实广告位 ID
 *   在微信公众平台 → 流量主 → 广告位管理 中创建
 */

// ========== 广告位 ID 配置 ==========
// 上线前替换为真实广告位 ID
const AD_UNIT_IDS = {
  // 激励视频广告位
  REWARD_REVIVE: 'adunit-revive-placeholder',     // 续命
  REWARD_HINT: 'adunit-hint-placeholder',          // 提示
  REWARD_DOUBLE: 'adunit-double-placeholder',       // 双倍得分

  // Banner 广告位
  BANNER_HOME: 'adunit-banner-home-placeholder',    // 首页 Banner
  BANNER_PROFILE: 'adunit-banner-profile-placeholder', // 个人中心 Banner

  // 插屏广告位
  INTERSTITIAL: 'adunit-interstitial-placeholder',  // 关卡间插屏
};

// ========== 频次控制配置 ==========
const FREQ_CONFIG = {
  // 同一广告位两次展示之间的最小间隔（毫秒）
  MIN_INTERVAL: 30 * 1000,         // 30秒
  // 每局游戏最多展示续命广告次数
  MAX_REVIVE_PER_GAME: 2,
  // 每局游戏最多展示提示广告次数
  MAX_HINT_PER_GAME: 3,
  // 每日激励视频最大展示次数
  MAX_DAILY_REWARD: 20,
};

// ========== 频次控制状态 ==========
let _lastShowTime = {};    // { adUnitId: timestamp }
let _sessionCount = {};    // { adUnitId: count } — 本次游戏会话计数
let _dailyCount = 0;       // 当日激励视频总计数
let _dailyDate = '';       // 当日日期字符串

function _getToday() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function _resetDailyIfNeeded() {
  const today = _getToday();
  if (_dailyDate !== today) {
    _dailyDate = today;
    _dailyCount = 0;
  }
}

/**
 * 检查是否可以展示广告（频次控制）
 * @param {string} adUnitId - 广告位 ID
 * @param {number} [maxSession] - 本局最大次数，不传则只检查间隔
 * @returns {boolean}
 */
function canShow(adUnitId, maxSession) {
  _resetDailyIfNeeded();

  // 每日上限
  if (_dailyCount >= FREQ_CONFIG.MAX_DAILY_REWARD) return false;

  // 间隔检查
  const now = Date.now();
  if (_lastShowTime[adUnitId] && now - _lastShowTime[adUnitId] < FREQ_CONFIG.MIN_INTERVAL) {
    return false;
  }

  // 会话上限
  if (maxSession !== undefined && (_sessionCount[adUnitId] || 0) >= maxSession) {
    return false;
  }

  return true;
}

function recordShow(adUnitId) {
  _resetDailyIfNeeded();
  _lastShowTime[adUnitId] = Date.now();
  _sessionCount[adUnitId] = (_sessionCount[adUnitId] || 0) + 1;
  _dailyCount++;
}

/**
 * 重置会话计数（新游戏开始时调用）
 */
function resetSession() {
  _sessionCount = {};
}

// ========== 激励视频广告 ==========

class RewardedVideoAd {
  constructor(adUnitId) {
    this._adUnitId = adUnitId;
    this._ad = null;
    this._loaded = false;
    this._loading = false;
    this._init();
  }

  _init() {
    // 在真机上创建广告实例
    if (typeof wx !== 'undefined' && wx.createRewardedVideoAd) {
      try {
        this._ad = wx.createRewardedVideoAd({
          adUnitId: this._adUnitId,
        });

        this._ad.onLoad(() => {
          this._loaded = true;
          this._loading = false;
        });

        this._ad.onError((err) => {
          this._loaded = false;
          this._loading = false;
          console.warn(`[AdManager] 激励视频广告加载失败 (${this._adUnitId}):`, err.errCode, err.errMsg);
        });

        // 自动预加载
        this._load();
      } catch (e) {
        console.warn('[AdManager] 创建激励视频广告失败:', e);
      }
    }
  }

  _load() {
    if (this._loading || !this._ad) return;
    this._loading = true;
    this._ad.load().catch(() => {
      this._loading = false;
    });
  }

  /**
   * 展示激励视频广告
   * @param {Function} onReward - 看完广告的回调（发放奖励）
   * @param {Function} [onFail] - 广告展示失败的回调
   * @param {Function} [onCancel] - 用户中途关闭的回调
   * @param {number} [maxSession] - 本局最大展示次数
   */
  show({ onReward, onFail, onCancel, maxSession }) {
    // 频次检查
    if (!canShow(this._adUnitId, maxSession)) {
      if (onFail) onFail('频率限制');
      return;
    }

    // 广告未准备好
    if (!this._ad) {
      console.warn('[AdManager] 广告实例不存在（可能在开发者工具或无广告环境）');
      // 开发环境兜底：直接发放奖励，方便测试
      if (onReward) onReward();
      return;
    }

    // 注册一次性关闭回调
    const closeHandler = (res) => {
      this._ad.offClose(closeHandler);

      if (res && res.isEnded) {
        // 用户看完广告
        recordShow(this._adUnitId);
        if (onReward) onReward();
      } else {
        // 用户中途关闭
        if (onCancel) onCancel();
      }

      // 重新加载下一条广告
      this._loaded = false;
      this._load();
    };

    const errorHandler = (err) => {
      this._ad.offError(errorHandler);
      console.warn('[AdManager] 广告展示错误:', err);
      if (onFail) onFail(err.errMsg || '广告展示失败');

      // 重新加载
      this._loaded = false;
      this._load();
    };

    this._ad.onClose(closeHandler);
    this._ad.onError(errorHandler);

    this._ad.show().catch(() => {
      // show 失败，先 load 再试一次
      this._ad.offClose(closeHandler);
      this._ad.offError(errorHandler);

      this._ad.load().then(() => {
        this._ad.onClose(closeHandler);
        this._ad.onError(errorHandler);
        return this._ad.show();
      }).catch(() => {
        this._ad.offClose(closeHandler);
        this._ad.offError(errorHandler);
        if (onFail) onFail('广告加载失败');
      });
    });
  }

  destroy() {
    if (this._ad) {
      this._ad.destroy();
      this._ad = null;
      this._loaded = false;
    }
  }
}

// ========== Banner 广告 ==========

class BannerAd {
  constructor(adUnitId, style) {
    this._adUnitId = adUnitId;
    this._style = style || {};
    this._ad = null;
  }

  /**
   * 创建并展示 Banner 广告
   * @returns {Object|null} Banner 广告实例（用于页面 setData 控制显示/隐藏）
   */
  create() {
    if (typeof wx === 'undefined' || !wx.createBannerAd) return null;

    try {
      const sysInfo = wx.getSystemInfoSync();
      const bannerWidth = 300;
      const bannerHeight = 80;

      this._ad = wx.createBannerAd({
        adUnitId: this._adUnitId,
        style: {
          left: (sysInfo.windowWidth - bannerWidth) / 2,
          top: sysInfo.windowHeight - bannerHeight - 10,
          width: bannerWidth,
          ...this._style,
        },
      });

      this._ad.onResize((size) => {
        // 居中
        if (this._ad) {
          this._ad.style.left = (sysInfo.windowWidth - size.width) / 2;
          this._ad.style.top = sysInfo.windowHeight - size.height - 10;
        }
      });

      this._ad.onError((err) => {
        console.warn('[AdManager] Banner广告错误:', err.errCode);
      });

      this._ad.show().catch(() => {});

      return this._ad;
    } catch (e) {
      console.warn('[AdManager] 创建Banner广告失败:', e);
      return null;
    }
  }

  destroy() {
    if (this._ad) {
      this._ad.destroy();
      this._ad = null;
    }
  }
}

// ========== 广告实例单例池 ==========

const _rewardedAds = {};
const _bannerAds = {};

/**
 * 获取激励视频广告实例（单例）
 * @param {string} purpose - 用途: 'revive' | 'hint' | 'double'
 * @returns {RewardedVideoAd}
 */
function getRewardedAd(purpose) {
  if (!_rewardedAds[purpose]) {
    const unitIdMap = {
      revive: AD_UNIT_IDS.REWARD_REVIVE,
      hint: AD_UNIT_IDS.REWARD_HINT,
      double: AD_UNIT_IDS.REWARD_DOUBLE,
    };
    _rewardedAds[purpose] = new RewardedVideoAd(unitIdMap[purpose] || AD_UNIT_IDS.REWARD_REVIVE);
  }
  return _rewardedAds[purpose];
}

/**
 * 创建 Banner 广告
 * @param {string} purpose - 用途: 'home' | 'profile'
 * @returns {BannerAd}
 */
function createBannerAd(purpose) {
  // 销毁旧的
  if (_bannerAds[purpose]) {
    _bannerAds[purpose].destroy();
  }

  const unitIdMap = {
    home: AD_UNIT_IDS.BANNER_HOME,
    profile: AD_UNIT_IDS.BANNER_PROFILE,
  };

  _bannerAds[purpose] = new BannerAd(unitIdMap[purpose] || AD_UNIT_IDS.BANNER_HOME);
  return _bannerAds[purpose];
}

/**
 * 销毁所有 Banner 广告
 */
function destroyAllBanners() {
  for (const key in _bannerAds) {
    _bannerAds[key].destroy();
    delete _bannerAds[key];
  }
}

/**
 * 销毁所有广告实例
 */
function destroyAll() {
  for (const key in _rewardedAds) {
    _rewardedAds[key].destroy();
    delete _rewardedAds[key];
  }
  destroyAllBanners();
}

// ========== 插屏广告 ==========

class InterstitialAd {
  constructor(adUnitId) {
    this._adUnitId = adUnitId;
    this._ad = null;
    this._lastShowTime = 0;
    this._init();
  }

  _init() {
    if (typeof wx !== 'undefined' && wx.createInterstitialAd) {
      try {
        this._ad = wx.createInterstitialAd({
          adUnitId: this._adUnitId,
        });
        this._ad.onLoad(() => {});
        this._ad.onError((err) => {
          console.warn('[AdManager] 插屏广告错误:', err.errCode);
        });
        this._ad.onClose(() => {
          // 插屏关闭后预加载下一条
          this._load();
        });
      } catch (e) {
        console.warn('[AdManager] 创建插屏广告失败:', e);
      }
    }
  }

  _load() {
    if (this._ad) {
      this._ad.load().catch(() => {});
    }
  }

  /**
   * 展示插屏广告
   * @param {number} minInterval - 最小展示间隔（毫秒），默认 60 秒
   */
  show(minInterval = 60000) {
    if (!this._ad) return;

    const now = Date.now();
    if (now - this._lastShowTime < minInterval) return;

    this._ad.show().then(() => {
      this._lastShowTime = now;
    }).catch(() => {
      this._load();
    });
  }

  destroy() {
    if (this._ad) {
      this._ad.destroy();
      this._ad = null;
    }
  }
}

let _interstitialAd = null;

/**
 * 获取插屏广告实例
 */
function getInterstitialAd() {
  if (!_interstitialAd) {
    _interstitialAd = new InterstitialAd(AD_UNIT_IDS.INTERSTITIAL);
  }
  return _interstitialAd;
}

/**
 * 展示插屏广告（关卡切换时调用）
 */
function showInterstitial() {
  const ad = getInterstitialAd();
  ad.show();
}

// ========== 模块导出 ==========

module.exports = {
  AD_UNIT_IDS,
  FREQ_CONFIG,

  // 频次控制
  canShow,
  recordShow,
  resetSession,

  // 广告实例
  getRewardedAd,
  createBannerAd,
  getInterstitialAd,
  showInterstitial,
  destroyAllBanners,
  destroyAll,
};
