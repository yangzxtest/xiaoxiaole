/**
 * utils/achievements.js - 成就系统
 *
 * 15+ 成就，涵盖：消除、连击、特殊方块、关卡、总分、签到
 * 成就解锁时弹出通知，所有数据持久化到本地存储
 */

const STORAGE_KEY = 'achievements';

// ========== 成就定义 ==========
const ACHIEVEMENT_DEFS = [
  // 消除类
  { id: 'first_eliminate',  name: '初出茅庐',    desc: '完成第一次消除',       icon: '🎯', condition: s => s.totalEliminated >= 1 },
  { id: 'eliminate_100',    name: '消除达人',    desc: '累计消除100个方块',    icon: '💥', condition: s => s.totalEliminated >= 100 },
  { id: 'eliminate_500',    name: '消除大师',    desc: '累计消除500个方块',    icon: '🔥', condition: s => s.totalEliminated >= 500 },
  { id: 'eliminate_2000',   name: '消除之王',    desc: '累计消除2000个方块',   icon: '👑', condition: s => s.totalEliminated >= 2000 },

  // 连击类
  { id: 'combo_3',          name: '小试牛刀',    desc: '达成3连击',           icon: '✨', condition: s => s.maxComboEver >= 3 },
  { id: 'combo_5',          name: '连击高手',    desc: '达成5连击',           icon: '⚡', condition: s => s.maxComboEver >= 5 },
  { id: 'combo_8',          name: '连击之王',    desc: '达成8连击',           icon: '🌟', condition: s => s.maxComboEver >= 8 },

  // 特殊方块类
  { id: 'first_stripe',     name: '条纹初现',    desc: '首次生成条纹方块',    icon: '🟦', condition: s => s.stripesCreated >= 1 },
  { id: 'first_bomb',       name: '炸弹专家',    desc: '首次生成炸弹方块',    icon: '💣', condition: s => s.bombsCreated >= 1 },
  { id: 'first_rainbow',    name: '彩虹之光',    desc: '首次生成彩虹方块',    icon: '🌈', condition: s => s.rainbowsCreated >= 1 },
  { id: 'special_10',       name: '特殊收藏家',  desc: '累计生成10个特殊方块', icon: '💎', condition: s => (s.stripesCreated + s.bombsCreated + s.rainbowsCreated) >= 10 },

  // 关卡类
  { id: 'level_5',          name: '初学乍练',    desc: '通关第5关',           icon: '📖', condition: s => s.maxLevel >= 5 },
  { id: 'level_15',         name: '渐入佳境',    desc: '通关第15关',          icon: '📚', condition: s => s.maxLevel >= 15 },
  { id: 'level_30',         name: '炉火纯青',    desc: '通关第30关',          icon: '🏅', condition: s => s.maxLevel >= 30 },
  { id: 'level_50',         name: '登峰造极',    desc: '通关全部50关',        icon: '🏆', condition: s => s.maxLevel >= 50 },

  // 总分类
  { id: 'score_5000',       name: '小有成就',    desc: '累计得分5000',        icon: '🥉', condition: s => s.totalScore >= 5000 },
  { id: 'score_20000',      name: '分数猎人',    desc: '累计得分20000',       icon: '🥈', condition: s => s.totalScore >= 20000 },
  { id: 'score_100000',     name: '分数之神',    desc: '累计得分100000',      icon: '🥇', condition: s => s.totalScore >= 100000 },

  // 签到类
  { id: 'checkin_7',        name: '坚持不懈',    desc: '连续签到7天',         icon: '📅', condition: s => s.maxConsecutiveCheckins >= 7 },
  { id: 'checkin_30',       name: '月度常客',    desc: '累计签到30天',        icon: '🗓', condition: s => s.totalCheckins >= 30 },

  // 社交类
  { id: 'share_first',      name: '分享达人',    desc: '首次分享游戏',        icon: '📢', condition: s => s.shareCount >= 1 },
  { id: 'share_10',         name: '传播大使',    desc: '分享游戏10次',        icon: '📣', condition: s => s.shareCount >= 10 },
];

// ========== 状态管理 ==========

/**
 * 获取成就数据
 */
function getAchievementData() {
  return wx.getStorageSync(STORAGE_KEY) || {
    unlocked: {},  // { achievementId: unlockTimestamp }
    stats: {
      totalEliminated: 0,
      maxComboEver: 0,
      stripesCreated: 0,
      bombsCreated: 0,
      rainbowsCreated: 0,
      maxLevel: 1,
      totalScore: 0,
      maxConsecutiveCheckins: 0,
      totalCheckins: 0,
      shareCount: 0,
    },
  };
}

/**
 * 保存成就数据
 */
function saveAchievementData(data) {
  wx.setStorageSync(STORAGE_KEY, data);
}

/**
 * 获取成就列表（含解锁状态）
 * @returns {Array<{ id, name, desc, icon, unlocked, unlockTime, progress }>}
 */
function getAchievementList() {
  const data = getAchievementData();
  return ACHIEVEMENT_DEFS.map(def => ({
    id: def.id,
    name: def.name,
    desc: def.desc,
    icon: def.icon,
    unlocked: !!data.unlocked[def.id],
    unlockTime: data.unlocked[def.id] || null,
  }));
}

/**
 * 获取解锁数量和总数
 */
function getAchievementProgress() {
  const data = getAchievementData();
  const unlocked = Object.keys(data.unlocked).length;
  return { unlocked, total: ACHIEVEMENT_DEFS.length };
}

// ========== 统计更新 ==========

/**
 * 更新统计数据并检查新成就
 * @param {object} updates - 要更新的统计字段
 * @returns {Array<object>} 新解锁的成就列表
 */
function updateStats(updates) {
  const data = getAchievementData();
  const newUnlocks = [];

  // 合并更新
  for (const key in updates) {
    if (key === 'totalEliminated' || key === 'totalScore' || key === 'totalCheckins'
      || key === 'shareCount' || key === 'stripesCreated' || key === 'bombsCreated'
      || key === 'rainbowsCreated') {
      // 累加型
      data.stats[key] = (data.stats[key] || 0) + updates[key];
    } else if (key === 'maxComboEver' || key === 'maxLevel' || key === 'maxConsecutiveCheckins') {
      // 取最大值型
      data.stats[key] = Math.max(data.stats[key] || 0, updates[key]);
    } else {
      data.stats[key] = updates[key];
    }
  }

  // 检查成就
  for (const def of ACHIEVEMENT_DEFS) {
    if (data.unlocked[def.id]) continue;
    if (def.condition(data.stats)) {
      data.unlocked[def.id] = Date.now();
      newUnlocks.push(def);
    }
  }

  saveAchievementData(data);
  return newUnlocks;
}

/**
 * 仅检查成就（不更新统计）
 */
function checkAchievements() {
  const data = getAchievementData();
  const newUnlocks = [];

  for (const def of ACHIEVEMENT_DEFS) {
    if (data.unlocked[def.id]) continue;
    if (def.condition(data.stats)) {
      data.unlocked[def.id] = Date.now();
      newUnlocks.push(def);
    }
  }

  if (newUnlocks.length > 0) {
    saveAchievementData(data);
  }

  return newUnlocks;
}

module.exports = {
  ACHIEVEMENT_DEFS,
  getAchievementData,
  getAchievementList,
  getAchievementProgress,
  updateStats,
  checkAchievements,
};
