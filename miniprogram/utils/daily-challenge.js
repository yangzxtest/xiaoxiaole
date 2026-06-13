/**
 * utils/daily-challenge.js - 每日挑战系统
 *
 * 特点：
 * - 基于日期的种子随机，每天全球统一棋盘
 * - 限定步数模式（非限时），更注重策略
 * - 每日排行榜
 * - 挑战奖励（分数加成、提示券）
 */

const storage = require('./storage');

const DAILY_KEY = 'daily_challenge';
const DAILY_REWARD_KEY = 'daily_reward_claimed';

/**
 * 获取今天的日期字符串 YYYY-MM-DD
 */
function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * 基于日期生成种子
 */
function dateSeed(dateStr) {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = ((hash << 5) - hash) + dateStr.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

/**
 * 种子随机数生成器
 */
function seededRandom(seed) {
  let s = seed;
  return function () {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * 获取今日挑战配置
 * 每天步数和目标分不同，增加策略性
 */
function getDailyConfig() {
  const today = getTodayStr();
  const seed = dateSeed(today);
  const rng = seededRandom(seed);

  // 步数 15~25
  const moves = Math.floor(rng() * 11) + 15;
  // 目标分 500~2000
  const targetScore = Math.floor(rng() * 1501) + 500;

  return {
    date: today,
    seed,
    moves,
    targetScore,
    type: rng() > 0.5 ? 'limited_moves' : 'limited_time',
    timeLimit: Math.floor(rng() * 31) + 40, // 40-70秒（限时模式用）
    bonusMultiplier: moves <= 18 ? 1.5 : 1.0, // 低步数有加成
  };
}

/**
 * 基于种子创建确定性棋盘
 */
function createSeededBoard(seed) {
  const ROWS = 8, COLS = 8, TYPES = 6;
  const rng = seededRandom(seed);
  const board = [];

  for (let r = 0; r < ROWS; r++) {
    board[r] = [];
    for (let c = 0; c < COLS; c++) {
      let type;
      do {
        type = Math.floor(rng() * TYPES);
      } while (wouldMatchSeeded(board, r, c, type));
      board[r][c] = { type, special: 'none' };
    }
  }
  return board;
}

function wouldMatchSeeded(board, r, c, type) {
  if (c >= 2) {
    const p1 = board[r][c - 1], p2 = board[r][c - 2];
    if (p1 && p2 && p1.type === type && p2.type === type) return true;
  }
  if (r >= 2) {
    const p1 = board[r - 1]?.[c], p2 = board[r - 2]?.[c];
    if (p1 && p2 && p1.type === type && p2.type === type) return true;
  }
  return false;
}

/**
 * 获取今日挑战状态
 */
function getDailyState() {
  try {
    const state = wx.getStorageSync(DAILY_KEY);
    if (state && state.date === getTodayStr()) {
      return state;
    }
  } catch (e) {}
  return null;
}

/**
 * 保存今日挑战结果
 */
function saveDailyResult(score, movesUsed, passed) {
  const today = getTodayStr();
  const config = getDailyConfig();
  const state = {
    date: today,
    score,
    movesUsed,
    passed,
    bonusMultiplier: config.bonusMultiplier,
    effectiveScore: Math.floor(score * config.bonusMultiplier),
  };

  try {
    wx.setStorageSync(DAILY_KEY, state);
  } catch (e) {}

  return state;
}

/**
 * 是否已领取今日奖励
 */
function isRewardClaimed() {
  try {
    const claimed = wx.getStorageSync(DAILY_REWARD_KEY);
    return claimed === getTodayStr();
  } catch (e) {
    return false;
  }
}

/**
 * 标记今日奖励已领取
 */
function markRewardClaimed() {
  try {
    wx.setStorageSync(DAILY_REWARD_KEY, getTodayStr());
  } catch (e) {}
}

/**
 * 获取挑战奖励
 * 通关 + 签到双重激励
 */
function getDailyRewards(passed, score) {
  if (!passed) return { score: 0, hints: 0 };

  const baseScore = 50;
  const scoreBonus = Math.min(Math.floor(score / 100), 100);
  const hintVoucher = score >= 1000 ? 2 : 1;

  return {
    score: baseScore + scoreBonus,
    hints: hintVoucher,
  };
}

module.exports = {
  getTodayStr,
  getDailyConfig,
  createSeededBoard,
  getDailyState,
  saveDailyResult,
  isRewardClaimed,
  markRewardClaimed,
  getDailyRewards,
  dateSeed,
  seededRandom,
};
