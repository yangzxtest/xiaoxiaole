// pages/daily-challenge/daily-challenge.js - 每日挑战
const dailyChallenge = require('../../../utils/daily-challenge');
const storage = require('../../../utils/storage');
const engine = require('../../../utils/game-engine');

Page({
  data: {
    config: null,
    state: null,
    rewardClaimed: false,
    loading: true,
  },

  onLoad() {
    this.loadChallenge();
  },

  onShow() {
    this.loadChallenge();
  },

  loadChallenge() {
    const config = dailyChallenge.getDailyConfig();
    const state = dailyChallenge.getDailyState();
    const rewardClaimed = dailyChallenge.isRewardClaimed();

    this.setData({
      config,
      state,
      rewardClaimed,
      loading: false,
    });
  },

  startChallenge() {
    const config = this.data.config;
    const params = `level=0&moves=${config.moves}&targetScore=${config.targetScore}&daily=1&date=${config.date}`;

    wx.navigateTo({
      url: `/pages/game/game?id=daily&${params}`,
    });
  },

  claimReward() {
    if (this.data.rewardClaimed || !this.data.state || !this.data.state.passed) return;

    const rewards = dailyChallenge.getDailyRewards(this.data.state.passed, this.data.state.score);

    dailyChallenge.markRewardClaimed();

    // 发放奖励到本地
    const currentHints = storage.get('daily_hints', 0);
    storage.set('daily_hints', currentHints + rewards.hints);

    this.setData({ rewardClaimed: true });

    wx.showModal({
      title: '奖励已领取！',
      content: `获得 ${rewards.score} 分加成 + ${rewards.hints} 张提示券`,
      showCancel: false,
      confirmText: '太棒了',
    });
  },

  viewRank() {
    wx.switchTab({ url: '/pages/rank/rank' });
  },

  onShareAppMessage() {
    const { config, state } = this.data;
    return {
      title: `今日消消乐挑战${state && state.passed ? state.effectiveScore + '分' : ''}，来试试？`,
      path: '/packageB/pages/daily-challenge/daily-challenge',
    };
  },
});
