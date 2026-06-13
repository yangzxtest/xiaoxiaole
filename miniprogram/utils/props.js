/**
 * utils/props.js - 道具系统
 *
 * 道具类型：
 * - shuffle: 洗牌卡 — 重新打乱棋盘排列
 * - addTime: 加时卡 — 增加 10 秒
 * - bombHammer: 炸弹锤 — 消除指定方块及 3×3 范围
 * - rainbowHammer: 彩虹锤 — 消除指定颜色的所有方块
 * - undoStep: 悔棋卡 — 撤销上一步操作
 *
 * 道具获取方式：
 * - 每日签到奖励
 * - 成就解锁奖励
 * - 观看激励视频广告
 * - 新手引导赠送
 */

const storage = require('./storage');

// ========== 道具定义 ==========

const PROP_DEFS = {
  shuffle: {
    id: 'shuffle',
    name: '洗牌卡',
    icon: '🔀',
    desc: '重新打乱棋盘排列',
    maxOwn: 10,
  },
  addTime: {
    id: 'addTime',
    name: '加时卡',
    icon: '⏱',
    desc: '增加 10 秒游戏时间',
    maxOwn: 10,
  },
  bombHammer: {
    id: 'bombHammer',
    name: '炸弹锤',
    icon: '💣',
    desc: '消除指定方块及周围 3×3 范围',
    maxOwn: 5,
  },
  rainbowHammer: {
    id: 'rainbowHammer',
    name: '彩虹锤',
    icon: '🌈',
    desc: '消除指定颜色的所有方块',
    maxOwn: 5,
  },
  undoStep: {
    id: 'undoStep',
    name: '悔棋卡',
    icon: '↩',
    desc: '撤销上一步交换操作',
    maxOwn: 5,
  },
};

// ========== 存储操作 ==========

const STORAGE_KEY = 'prop_inventory';

function _getInventory() {
  return storage.get(STORAGE_KEY, {
    shuffle: 2,
    addTime: 2,
    bombHammer: 1,
    rainbowHammer: 0,
    undoStep: 1,
  });
}

function _saveInventory(inv) {
  storage.set(STORAGE_KEY, inv);
}

/**
 * 获取所有道具数量
 * @returns {Object} { shuffle: 2, addTime: 1, ... }
 */
function getInventory() {
  return _getInventory();
}

/**
 * 获取某个道具数量
 * @param {string} propId
 * @returns {number}
 */
function getCount(propId) {
  const inv = _getInventory();
  return inv[propId] || 0;
}

/**
 * 增加道具
 * @param {string} propId
 * @param {number} [amount=1]
 * @returns {boolean} 是否增加成功
 */
function addProp(propId, amount = 1) {
  if (!PROP_DEFS[propId]) return false;
  const inv = _getInventory();
  const def = PROP_DEFS[propId];
  inv[propId] = Math.min((inv[propId] || 0) + amount, def.maxOwn);
  _saveInventory(inv);
  return true;
}

/**
 * 使用道具（扣除数量）
 * @param {string} propId
 * @param {number} [amount=1]
 * @returns {boolean} 是否使用成功（数量足够）
 */
function useProp(propId, amount = 1) {
  if (!PROP_DEFS[propId]) return false;
  const inv = _getInventory();
  if ((inv[propId] || 0) < amount) return false;
  inv[propId] -= amount;
  _saveInventory(inv);
  return true;
}

/**
 * 获取道具定义
 * @param {string} propId
 * @returns {Object|null}
 */
function getPropDef(propId) {
  return PROP_DEFS[propId] || null;
}

/**
 * 获取所有道具定义列表（带数量）
 * @returns {Array} [{ id, name, icon, desc, count, maxOwn }]
 */
function getPropList() {
  const inv = _getInventory();
  return Object.keys(PROP_DEFS).map(id => ({
    ...PROP_DEFS[id],
    count: inv[id] || 0,
  }));
}

/**
 * 判断道具是否可用
 * @param {string} propId
 * @returns {boolean}
 */
function canUse(propId) {
  return getCount(propId) > 0;
}

// ========== 道具广告补偿 ==========

const PROP_AD_REWARDS = {
  shuffle: { propId: 'shuffle', amount: 1 },
  addTime: { propId: 'addTime', amount: 1 },
  bombHammer: { propId: 'bombHammer', amount: 1 },
  rainbowHammer: { propId: 'rainbowHammer', amount: 1 },
};

/**
 * 观看广告获取道具
 * @param {string} rewardKey - PROP_AD_REWARDS 的 key
 */
function grantAdReward(rewardKey) {
  const reward = PROP_AD_REWARDS[rewardKey];
  if (reward) {
    addProp(reward.propId, reward.amount);
    return reward;
  }
  return null;
}

// ========== 签到奖励配置 ==========

const CHECKIN_PROP_REWARDS = [
  { propId: 'shuffle', amount: 1 },    // 第1天
  { propId: 'addTime', amount: 1 },    // 第2天
  { propId: 'shuffle', amount: 1 },    // 第3天
  { propId: 'bombHammer', amount: 1 }, // 第4天
  { propId: 'addTime', amount: 1 },    // 第5天
  { propId: 'rainbowHammer', amount: 1 }, // 第6天
  { propId: 'shuffle', amount: 2 },    // 第7天（大奖）
];

/**
 * 根据签到天数发放道具
 * @param {number} dayIndex - 0~6 对应第1~7天
 * @returns {Object|null} 发放的道具信息
 */
function grantCheckinReward(dayIndex) {
  const reward = CHECKIN_PROP_REWARDS[dayIndex];
  if (reward) {
    addProp(reward.propId, reward.amount);
    return reward;
  }
  return null;
}

module.exports = {
  PROP_DEFS,
  PROP_AD_REWARDS,
  CHECKIN_PROP_REWARDS,
  getInventory,
  getCount,
  addProp,
  useProp,
  canUse,
  getPropDef,
  getPropList,
  grantAdReward,
  grantCheckinReward,
};
