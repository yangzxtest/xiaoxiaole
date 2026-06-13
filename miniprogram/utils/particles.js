/**
 * utils/particles.js - 粒子特效系统
 *
 * 使用 CSS 动画 + 多层 DOM 实现粒子效果
 * 无需 Canvas，性能友好，适配小程序双线程架构
 *
 * 粒子类型：
 * - burst: 消除方块时喷射碎片
 * - sparkle: 特殊方块生成时闪光
 * - confetti: 通关时撒花
 * - shockwave: 炸弹爆炸冲击波
 * - glow: 连击时屏幕边缘发光
 */

// 方块颜色映射
const GEM_COLORS = {
  0: '#FF6B6B',  // 红
  1: '#4ECDC4',  // 蓝
  2: '#FFE66D',  // 黄
  3: '#6BCB77',  // 绿
  4: '#9B59B6',  // 紫
  5: '#F39C12',  // 橙
};

/**
 * 生成消除碎片粒子
 * @param {number} r - 棋盘行
 * @param {number} c - 棋盘列
 * @param {number} type - 方块颜色类型
 * @param {number} count - 粒子数量 (4-8)
 * @returns {Array} 粒子数据数组
 */
function createBurstParticles(r, c, type, count = 8) {
  const color = GEM_COLORS[type] || '#fff';
  const particles = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 / count) * i + Math.random() * 0.5;
    const distance = 35 + Math.random() * 55;
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance;
    const size = 6 + Math.random() * 10;
    const duration = 0.35 + Math.random() * 0.25;

    particles.push({
      id: `burst_${Date.now()}_${r}_${c}_${i}`,
      type: 'burst',
      r, c,
      x: dx,
      y: dy,
      size,
      color,
      duration,
      delay: Math.random() * 0.06,
    });
  }
  // 额外添加 2-3 个小碎片拖尾
  for (let i = 0; i < 3; i++) {
    const angle = Math.random() * Math.PI * 2;
    const distance = 50 + Math.random() * 40;
    particles.push({
      id: `burst_trail_${Date.now()}_${r}_${c}_${i}`,
      type: 'burst',
      r, c,
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      size: 3 + Math.random() * 4,
      color: '#fff',
      duration: 0.25 + Math.random() * 0.15,
      delay: 0.05 + Math.random() * 0.08,
    });
  }
  return particles;
}

/**
 * 生成闪光粒子（特殊方块生成）
 */
function createSparkleParticles(r, c, specialType) {
  const color = specialType === 'rainbow' ? '#fff'
    : specialType === 'bomb' ? '#FFD700'
    : '#87CEEB';
  const particles = [];
  const count = 12;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 / count) * i + Math.random() * 0.3;
    const distance = 18 + Math.random() * 35;
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance;

    particles.push({
      id: `sparkle_${Date.now()}_${r}_${c}_${i}`,
      type: 'sparkle',
      r, c,
      x: dx,
      y: dy,
      size: 4 + Math.random() * 6,
      color,
      duration: 0.5,
      delay: i * 0.025,
    });
  }
  return particles;
}

/**
 * 生成撒花粒子（通关）
 */
function createConfettiParticles(count = 30) {
  const colors = ['#FF6B6B', '#4ECDC4', '#FFE66D', '#6BCB77', '#9B59B6', '#F39C12'];
  const particles = [];
  for (let i = 0; i < count; i++) {
    const color = colors[Math.floor(Math.random() * colors.length)];
    const x = Math.random() * 750;
    const rotation = Math.random() * 360;
    const size = 8 + Math.random() * 12;

    particles.push({
      id: `confetti_${Date.now()}_${i}`,
      type: 'confetti',
      x,
      y: -20,
      targetY: 800 + Math.random() * 400,
      rotation,
      rotationSpeed: (Math.random() - 0.5) * 720,
      swayAmount: 30 + Math.random() * 50,
      swaySpeed: 2 + Math.random() * 3,
      size,
      color,
      duration: 2 + Math.random() * 1.5,
      delay: Math.random() * 0.8,
    });
  }
  return particles;
}

/**
 * 生成冲击波粒子（炸弹）— 双环效果
 */
function createShockwaveParticle(r, c) {
  const ts = Date.now();
  return [
    {
      id: `shock_${ts}_${r}_${c}`,
      type: 'shockwave',
      r, c,
      duration: 0.6,
    },
    {
      id: `shock2_${ts}_${r}_${c}`,
      type: 'shockwave',
      r, c,
      duration: 0.45,
      delay: 0.08,
    },
  ];
}

/**
 * 生成连击边缘发光
 */
function createGlowEffect(comboLevel) {
  const intensity = Math.min(comboLevel / 5, 1);
  const color = comboLevel >= 4 ? '#FFD700' : comboLevel >= 2 ? '#E94560' : '#4ECDC4';
  return [{
    id: `glow_${Date.now()}`,
    type: 'glow',
    intensity,
    color,
    duration: 0.8,
  }];
}

/**
 * 为消除位置批量生成粒子
 * @param {Array<{r, c, type}>} eliminatedCells - 被消除的方块列表
 * @returns {Array} 所有粒子
 */
function createEliminationParticles(eliminatedCells) {
  const allParticles = [];
  // 每个消除位置只生成 3-4 个粒子，避免太多
  for (const cell of eliminatedCells) {
    const count = 3 + Math.floor(Math.random() * 2);
    const particles = createBurstParticles(cell.r, cell.c, cell.type, count);
    allParticles.push(...particles);
  }
  return allParticles;
}

/**
 * 从 eliminatedSet 和 board 数据中提取消除方块信息
 * @param {Object} eliminatedSet - { "r-c": true }
 * @param {Array} board - 棋盘数据
 * @returns {Array<{r, c, type}>}
 */
function extractEliminatedCells(eliminatedSet, cells) {
  const result = [];
  for (const key in eliminatedSet) {
    const [r, c] = key.split('-').map(Number);
    const cellData = cells.find(c => c.r === r && c.c === c);
    const type = cellData ? cellData.type : 0;
    result.push({ r, c, type: type >= 0 ? type : 0 });
  }
  return result;
}

module.exports = {
  GEM_COLORS,
  createBurstParticles,
  createSparkleParticles,
  createConfettiParticles,
  createShockwaveParticle,
  createGlowEffect,
  createEliminationParticles,
  extractEliminatedCells,
};
