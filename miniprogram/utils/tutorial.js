/**
 * utils/tutorial.js - 新手引导系统
 *
 * 首次进入游戏时显示遮罩式引导
 * 引导步骤：
 * 1. 欢迎 + 基本说明
 * 2. 点击选中方块
 * 3. 交换消除
 * 4. 特殊方块介绍
 *
 * 只在首次游戏时触发，完成后不再显示
 */

const STORAGE_KEY = 'tutorial_completed';

const STEPS = [
  {
    id: 'welcome',
    title: '欢迎来到开心消消乐！',
    desc: '交换相邻方块，使三个或以上\n相同颜色连成一线即可消除',
    highlight: null,
    arrow: null,
  },
  {
    id: 'select',
    title: '选择方块',
    desc: '点击一个方块将其选中\n选中的方块会放大高亮显示',
    highlight: 'board',
    arrow: { target: 'board-center', direction: 'down' },
  },
  {
    id: 'swap',
    title: '交换消除',
    desc: '点击相邻方块或滑动来交换\n三个同色连线即可消除得分！\n也可以直接滑动方块来交换',
    highlight: 'board',
    arrow: { target: 'board-center', direction: 'down' },
  },
  {
    id: 'special',
    title: '特殊方块',
    desc: '4连 → 条纹方块（消整行/列）\nL/T形 → 炸弹方块（消3×3）\n5连 → 彩虹方块（消同色全部）',
    highlight: null,
    arrow: null,
  },
  {
    id: 'combo',
    title: '连击加分',
    desc: '一次交换引发连续消除即为连击\n连击倍率最高 x5\n尽量制造连锁反应！',
    highlight: null,
    arrow: null,
  },
  {
    id: 'goal',
    title: '关卡目标',
    desc: '在限定时间内达到目标分数即可过关\n看广告可以续命获得额外时间\n准备好了吗？开始吧！',
    highlight: null,
    arrow: null,
  },
];

/**
 * 检查是否已完成新手引导
 */
function isTutorialCompleted() {
  return wx.getStorageSync(STORAGE_KEY) === true;
}

/**
 * 标记新手引导完成
 */
function markTutorialCompleted() {
  wx.setStorageSync(STORAGE_KEY, true);
}

/**
 * 重置新手引导（用于测试）
 */
function resetTutorial() {
  wx.removeStorageSync(STORAGE_KEY);
}

/**
 * 获取引导步骤
 */
function getSteps() {
  return STEPS;
}

module.exports = {
  isTutorialCompleted,
  markTutorialCompleted,
  resetTutorial,
  getSteps,
  STEPS,
};
