// pages/achievements/achievements.js - 成就列表页
const achievements = require('../../../utils/achievements');

Page({
  data: {
    list: [],
    progress: { unlocked: 0, total: 0 },
  },

  onShow() {
    this.loadData();
  },

  loadData() {
    const list = achievements.getAchievementList();
    const progress = achievements.getAchievementProgress();
    this.setData({ list, progress });
  },

  onShareAppMessage() {
    const { progress } = this.data;
    return {
      title: `我已解锁 ${progress.unlocked} 个成就，快来挑战！`,
      path: '/pages/index/index',
    };
  },
});
