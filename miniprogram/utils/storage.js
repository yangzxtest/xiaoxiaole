/**
 * utils/storage.js - 本地数据持久化层
 *
 * 统一管理所有本地存储，提供缓存和默认值
 * 云端数据不可用时作为降级方案
 */

const KEYS = {
  // 用户
  USER_INFO: 'user_info',
  OPENID: 'openid',

  // 游戏进度
  MAX_UNLOCKED_LEVEL: 'max_unlocked_level',
  LEVEL_STARS: 'level_stars',          // { "1": 3, "2": 2, ... }
  BEST_SCORES: 'best_scores',          // { "1": 1200, "2": 800, ... }

  // 统计
  TOTAL_GAMES: 'total_games',
  TOTAL_SCORE: 'total_score',
  TOTAL_ELIMINATED: 'total_eliminated',
  BEST_COMBO: 'best_combo',
  TOTAL_MOVES: 'total_moves',

  // 设置
  SOUND_ENABLED: 'sound_enabled',
  MUSIC_ENABLED: 'music_enabled',

  // 签到
  DAILY_CHECKIN: 'daily_checkin',

  // 成就
  ACHIEVEMENTS: 'achievements',

  // 教程
  TUTORIAL_COMPLETED: 'tutorial_completed',

  // 缓存
  GAME_LIST_CACHE: 'game_list',
  RANK_CACHE: 'rank_cache',
};

// ========== 通用操作 ==========

function get(key, defaultVal) {
  try {
    const val = wx.getStorageSync(key);
    return val !== '' && val !== undefined && val !== null ? val : defaultVal;
  } catch (e) {
    return defaultVal;
  }
}

function set(key, val) {
  try {
    wx.setStorageSync(key, val);
    return true;
  } catch (e) {
    return false;
  }
}

function remove(key) {
  try {
    wx.removeStorageSync(key);
  } catch (e) {}
}

// ========== 游戏统计 ==========

function incrementStat(key, amount) {
  const current = get(key, 0);
  set(key, current + (amount || 1));
}

function updateMaxStat(key, value) {
  const current = get(key, 0);
  if (value > current) {
    set(key, value);
    return true;
  }
  return false;
}

// ========== 关卡星星 ==========

function getLevelStars() {
  return get(KEYS.LEVEL_STARS, {});
}

function setLevelStar(level, stars) {
  const starsMap = getLevelStars();
  const key = String(level);
  if (!starsMap[key] || starsMap[key] < stars) {
    starsMap[key] = stars;
    set(KEYS.LEVEL_STARS, starsMap);
  }
}

function getLevelStar(level) {
  const starsMap = getLevelStars();
  return starsMap[String(level)] || 0;
}

// ========== 关卡最高分 ==========

function getBestScores() {
  return get(KEYS.BEST_SCORES, {});
}

function setBestScore(level, score) {
  const scores = getBestScores();
  const key = String(level);
  if (!scores[key] || scores[key] < score) {
    scores[key] = score;
    set(KEYS.BEST_SCORES, scores);
    return true;
  }
  return false;
}

function getBestScore(level) {
  const scores = getBestScores();
  return scores[String(level)] || 0;
}

// ========== 游戏结果记录 ==========

/**
 * 记录一局游戏结果
 */
function recordGameResult(result) {
  const { score, level, eliminated, maxCombo, moves, passed } = result;

  incrementStat(KEYS.TOTAL_GAMES, 1);
  incrementStat(KEYS.TOTAL_SCORE, score);
  incrementStat(KEYS.TOTAL_ELIMINATED, eliminated || 0);
  incrementStat(KEYS.TOTAL_MOVES, moves || 0);
  updateMaxStat(KEYS.BEST_COMBO, maxCombo || 0);

  if (passed) {
    setLevelStar(level, _calculateStars(score, level));
  }

  setBestScore(level, score);
}

/**
 * 根据分数计算星级（目标分的倍率）
 */
function _calculateStars(score, level) {
  const engine = require('./game-engine');
  const levelInfo = engine.getLevel(level);
  const target = levelInfo.targetScore;
  if (score >= target * 2) return 3;
  if (score >= target * 1.5) return 2;
  if (score >= target) return 1;
  return 0;
}

// ========== 统计汇总 ==========

function getStatsSummary() {
  return {
    totalGames: get(KEYS.TOTAL_GAMES, 0),
    totalScore: get(KEYS.TOTAL_SCORE, 0),
    totalEliminated: get(KEYS.TOTAL_ELIMINATED, 0),
    bestCombo: get(KEYS.BEST_COMBO, 0),
    totalMoves: get(KEYS.TOTAL_MOVES, 0),
    maxUnlockedLevel: get(KEYS.MAX_UNLOCKED_LEVEL, 1),
  };
}

module.exports = {
  KEYS,
  get, set, remove,
  incrementStat, updateMaxStat,
  getLevelStars, setLevelStar, getLevelStar,
  getBestScores, setBestScore, getBestScore,
  recordGameResult, getStatsSummary,
};
