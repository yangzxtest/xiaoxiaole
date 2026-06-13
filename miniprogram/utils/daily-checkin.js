/**
 * utils/daily-checkin.js - 每日签到系统
 *
 * 7天一周期，连续签到奖励递增：
 * Day 1: +50 分   Day 2: +100 分  Day 3: +150 分
 * Day 4: +200 分  Day 5: +300 分  Day 6: +500 分  Day 7: +1 提示券
 *
 * 断签则从 Day 1 重新开始
 * 奖励以 "签到分数" 形式累加到用户总分（不影响单局分数）
 */

const STORAGE_KEY = 'daily_checkin';

// 奖励配置（与道具系统联动）
const REWARDS = [
  { day: 1, type: 'prop',   propId: 'shuffle',       value: 1, label: '洗牌卡x1',  icon: '🔀' },
  { day: 2, type: 'prop',   propId: 'addTime',       value: 1, label: '加时卡x1',  icon: '⏱' },
  { day: 3, type: 'score',  value: 150,              label: '150分',    icon: '🎁' },
  { day: 4, type: 'prop',   propId: 'bombHammer',    value: 1, label: '炸弹锤x1',  icon: '💣' },
  { day: 5, type: 'score',  value: 300,              label: '300分',    icon: '🎁' },
  { day: 6, type: 'prop',   propId: 'rainbowHammer', value: 1, label: '彩虹锤x1',  icon: '🌈' },
  { day: 7, type: 'prop',   propId: 'shuffle',       value: 2, label: '洗牌卡x2',  icon: '🎁' },
];

function _getToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function _getYesterday() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * 获取签到状态
 * @returns {{
 *   checkedToday: boolean,
 *   consecutiveDays: number,
 *   lastCheckDate: string,
 *   totalCheckins: number,
 *   todayReward: object|null,
 *   weekProgress: object[]
 * }}
 */
function getCheckinStatus() {
  const data = wx.getStorageSync(STORAGE_KEY) || {
    consecutiveDays: 0,
    lastCheckDate: '',
    totalCheckins: 0,
    totalScore: 0,
    hintTickets: 0,
  };

  const today = _getToday();
  const yesterday = _getYesterday();
  const checkedToday = data.lastCheckDate === today;

  // 如果不是今天也不是昨天签到的，连续天数重置
  let consecutiveDays = data.consecutiveDays;
  if (!checkedToday && data.lastCheckDate !== yesterday) {
    consecutiveDays = 0;
  }

  // 构建周进度
  const currentDay = checkedToday ? consecutiveDays : consecutiveDays + 1;
  const weekProgress = REWARDS.map((reward, index) => {
    const dayNum = index + 1;
    return {
      day: dayNum,
      ...reward,
      completed: dayNum <= (checkedToday ? consecutiveDays : consecutiveDays),
      isToday: dayNum === (checkedToday ? consecutiveDays + 1 : consecutiveDays + 1) && !checkedToday,
    };
  });

  // 今日奖励预览
  const nextDay = checkedToday ? consecutiveDays + 1 : consecutiveDays + 1;
  const todayReward = !checkedToday ? REWARDS[(nextDay - 1) % 7] : null;

  return {
    checkedToday,
    consecutiveDays,
    lastCheckDate: data.lastCheckDate,
    totalCheckins: data.totalCheckins,
    todayReward,
    weekProgress,
    totalScore: data.totalScore || 0,
    hintTickets: data.hintTickets || 0,
  };
}

/**
 * 执行签到
 * @returns {{ success: boolean, reward: object, consecutiveDays: number }} 签到结果
 */
function doCheckin() {
  const status = getCheckinStatus();
  if (status.checkedToday) {
    return { success: false, reward: null, consecutiveDays: status.consecutiveDays };
  }

  const data = wx.getStorageSync(STORAGE_KEY) || {
    consecutiveDays: 0,
    lastCheckDate: '',
    totalCheckins: 0,
    totalScore: 0,
    hintTickets: 0,
  };

  const yesterday = _getYesterday();
  // 连续签到判定
  if (data.lastCheckDate === yesterday) {
    data.consecutiveDays++;
  } else {
    data.consecutiveDays = 1;
  }

  // 7天一循环
  const rewardIndex = (data.consecutiveDays - 1) % 7;
  const reward = REWARDS[rewardIndex];

  // 发放奖励
  if (reward.type === 'score') {
    data.totalScore = (data.totalScore || 0) + reward.value;
  } else if (reward.type === 'hint') {
    data.hintTickets = (data.hintTickets || 0) + reward.value;
  } else if (reward.type === 'prop') {
    // 道具通过 props 模块发放
    try {
      const propsModule = require('./props');
      propsModule.addProp(reward.propId, reward.value);
    } catch (e) {
      console.warn('签到道具发放失败:', e);
    }
  }

  data.lastCheckDate = _getToday();
  data.totalCheckins = (data.totalCheckins || 0) + 1;

  wx.setStorageSync(STORAGE_KEY, data);

  return {
    success: true,
    reward,
    consecutiveDays: data.consecutiveDays,
    totalScore: data.totalScore,
    hintTickets: data.hintTickets,
  };
}

/**
 * 获取签到奖励的累计分数
 */
function getCheckinScore() {
  const data = wx.getStorageSync(STORAGE_KEY) || {};
  return data.totalScore || 0;
}

/**
 * 使用提示券
 * @returns {boolean} 是否使用成功
 */
function useHintTicket() {
  const data = wx.getStorageSync(STORAGE_KEY) || {};
  if ((data.hintTickets || 0) <= 0) return false;
  data.hintTickets--;
  wx.setStorageSync(STORAGE_KEY, data);
  return true;
}

/**
 * 获取提示券数量
 */
function getHintTickets() {
  const data = wx.getStorageSync(STORAGE_KEY) || {};
  return data.hintTickets || 0;
}

module.exports = {
  REWARDS,
  getCheckinStatus,
  doCheckin,
  getCheckinScore,
  useHintTicket,
  getHintTickets,
};
