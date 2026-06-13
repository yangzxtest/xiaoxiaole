/**
 * utils/analytics.js - 数据分析与事件埋点
 *
 * 关键行为追踪 + 漏斗分析 + 离线上报
 * 上报方式：云函数 analytics-report（批量）+ 本地缓存离线补发
 *
 * 事件分类：
 * - system: 启动、前后台切换
 * - game: 开始、结束、暂停、续命
 * - social: 分享、邀请
 * - ad: 广告展示、点击、完成
 * - retention: 签到、每日挑战、成就
 * - funnel: 关键转化漏斗节点
 */

const storage = require('./storage');

const ANALYTICS_KEY = 'analytics_queue';
const MAX_QUEUE_SIZE = 50;
const FLUSH_INTERVAL = 30000; // 30秒批量上报

let _queue = [];
let _flushTimer = null;
let _sessionId = null;
let _scene = '';

// ========== 初始化 ==========

function init(scene) {
  _sessionId = generateId();
  _scene = scene || '';

  // 恢复离线队列
  try {
    _queue = wx.getStorageSync(ANALYTICS_KEY) || [];
  } catch (e) {
    _queue = [];
  }

  // 定期批量上报
  startFlushTimer();

  // 应用前后台切换
  wx.onAppShow(() => {
    trackEvent('system', 'app_show');
    startFlushTimer();
  });

  wx.onAppHide(() => {
    trackEvent('system', 'app_hide');
    flush();
    stopFlushTimer();
  });
}

// ========== 事件追踪 ==========

/**
 * 追踪事件
 * @param {string} category - 事件分类
 * @param {string} action - 事件动作
 * @param {object} params - 事件参数
 */
function trackEvent(category, action, params = {}) {
  const event = {
    id: generateId(),
    sessionId: _sessionId,
    category,
    action,
    params,
    timestamp: Date.now(),
    scene: _scene,
  };

  _queue.push(event);

  // 队列满则立即上报
  if (_queue.length >= MAX_QUEUE_SIZE) {
    flush();
  } else {
    // 保存到本地防丢
    saveQueue();
  }
}

// ========== 漏斗事件 ==========

/**
 * 追踪漏斗步骤
 * 漏斗路径：launch → home_view → game_start → game_end → share
 */
function trackFunnel(step, params = {}) {
  trackEvent('funnel', step, params);
}

// ========== 预设事件快捷方法 ==========

const events = {
  // 系统
  appLaunch: (scene) => trackEvent('system', 'launch', { scene }),
  appShow: () => trackEvent('system', 'app_show'),
  appHide: () => trackEvent('system', 'app_hide'),

  // 漏斗
  homeView: () => trackFunnel('home_view'),
  gameStart: (level) => trackFunnel('game_start', { level }),
  gameEnd: (level, score, passed) => trackFunnel('game_end', { level, score, passed }),
  shareClick: (from) => trackFunnel('share_click', { from }),

  // 游戏
  gamePause: (level) => trackEvent('game', 'pause', { level }),
  gameResume: (level) => trackEvent('game', 'resume', { level }),
  gameRevive: (level) => trackEvent('game', 'revive', { level }),
  hintUse: (level, isAd) => trackEvent('game', 'hint_use', { level, isAd }),
  comboAchieved: (combo) => trackEvent('game', 'combo', { combo }),
  specialBlock: (type) => trackEvent('game', 'special_block', { type }),

  // 广告
  adShow: (type, adUnitId) => trackEvent('ad', 'show', { type, adUnitId }),
  adClick: (type) => trackEvent('ad', 'click', { type }),
  adReward: (type) => trackEvent('ad', 'reward_earned', { type }),
  adFail: (type, reason) => trackEvent('ad', 'fail', { type, reason }),

  // 留存
  dailyCheckin: (day) => trackEvent('retention', 'daily_checkin', { day }),
  dailyChallenge: (passed) => trackEvent('retention', 'daily_challenge', { passed }),
  achievementUnlock: (id) => trackEvent('retention', 'achievement_unlock', { id }),

  // 社交
  share: (from, score) => trackEvent('social', 'share', { from, score }),
  shareCardGenerated: () => trackEvent('social', 'share_card_generated'),
};

// ========== 上报 ==========

function flush() {
  if (_queue.length === 0) return;

  const batch = _queue.splice(0, MAX_QUEUE_SIZE);
  saveQueue();

  // 尝试云函数上报
  try {
    if (!wx.cloud) {
      // 云不可用，静默丢弃（本地已有记录）
      return;
    }
    wx.cloud.callFunction({
      name: 'game-api',
      data: {
        action: 'analytics',
        events: batch,
      },
    }).catch(() => {
      // 上报失败，放回队列
      _queue = batch.concat(_queue);
      saveQueue();
    });
  } catch (e) {
    // 云函数不可用，静默丢弃（本地已有记录）
  }
}

function startFlushTimer() {
  stopFlushTimer();
  _flushTimer = setInterval(flush, FLUSH_INTERVAL);
}

function stopFlushTimer() {
  if (_flushTimer) {
    clearInterval(_flushTimer);
    _flushTimer = null;
  }
}

// ========== 辅助 ==========

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 6);
}

function saveQueue() {
  try {
    // 只保存最近的事件
    const toSave = _queue.slice(-MAX_QUEUE_SIZE);
    wx.setStorageSync(ANALYTICS_KEY, toSave);
  } catch (e) {}
}

module.exports = {
  init,
  trackEvent,
  trackFunnel,
  events,
  flush,
};
