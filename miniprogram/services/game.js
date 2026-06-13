// services/game.js - 游戏业务服务层（含云不可用降级）
const { callCloud, cloudDB, isCloudAvailable } = require('../utils/cloud');

/**
 * 获取游戏列表
 */
const getGameList = async () => {
  if (!isCloudAvailable()) {
    console.warn('[game] 云不可用，返回空游戏列表');
    return [];
  }

  try {
    // 优先从缓存读取
    const cached = wx.getStorageSync('game_list');
    if (cached && Date.now() - cached.timestamp < 5 * 60 * 1000) {
      return cached.data;
    }

    const result = await callCloud('game-api', { action: 'getGameList' });

    // 写入缓存
    wx.setStorageSync('game_list', {
      data: result,
      timestamp: Date.now(),
    });

    return result;
  } catch (err) {
    console.error('获取游戏列表失败:', err);
    throw err;
  }
};

/**
 * 获取游戏详情
 */
const getGameDetail = async (gameId) => {
  if (!isCloudAvailable()) {
    console.warn('[game] 云不可用，无法获取游戏详情');
    return null;
  }

  try {
    return await callCloud('game-api', { action: 'getGameDetail', gameId });
  } catch (err) {
    console.error('获取游戏详情失败:', err);
    throw err;
  }
};

/**
 * 提交分数
 */
const submitScore = async (gameId, score) => {
  if (!isCloudAvailable()) {
    console.warn('[game] 云不可用，分数仅保存在本地');
    return { success: false, reason: 'cloud_unavailable' };
  }

  try {
    return await callCloud('game-api', { action: 'submitScore', gameId, score });
  } catch (err) {
    console.error('提交分数失败:', err);
    return { success: false, reason: err.message || '提交失败' };
  }
};

/**
 * 获取排行榜
 */
const getRankList = async (type = 'today') => {
  if (!isCloudAvailable()) {
    console.warn('[game] 云不可用，排行榜将使用本地数据');
    throw { code: -1, message: '云开发不可用' };
  }

  try {
    return await callCloud('rank', { action: 'getRankList', type });
  } catch (err) {
    console.error('获取排行榜失败:', err);
    throw err;
  }
};

/**
 * 获取用户统计数据
 */
const getMyStats = async () => {
  if (!isCloudAvailable()) {
    console.warn('[game] 云不可用，统计将使用本地数据');
    return null;
  }

  try {
    return await callCloud('game-api', { action: 'getMyStats' });
  } catch (err) {
    console.error('获取个人统计失败:', err);
    throw err;
  }
};

/**
 * 获取用户资料
 */
const getUserProfile = async () => {
  try {
    const { userInfo } = await wx.getUserProfile({ desc: '用于完善个人资料' });
    return userInfo;
  } catch (err) {
    throw err;
  }
};

module.exports = {
  getGameList,
  getGameDetail,
  submitScore,
  getRankList,
  getMyStats,
  getUserProfile,
};
