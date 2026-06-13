// pages/profile/profile.js - 个人中心 v3（签到 + 成就 + 统计）
const { getMyStats } = require('../../services/game');
const adManager = require('../../utils/ad-manager');
const checkin = require('../../utils/daily-checkin');
const achievements = require('../../utils/achievements');
const storage = require('../../utils/storage');

Page({
  data: {
    userInfo: null,
    loading: true,

    // 统计
    stats: {
      totalGames: 0,
      bestScore: 0,
      totalScore: 0,
      totalEliminated: 0,
      bestCombo: 0,
      rank: '-',
      maxLevel: 1,
    },

    // 签到
    showCheckin: false,
    checkinStatus: null,

    // 成就
    achievementProgress: { unlocked: 0, total: 0 },
    recentAchievements: [],

    // 签到动画
    checkinReward: null,
    showCheckinAnim: false,
  },

  _bannerAd: null,

  onShow() {
    this.loadProfile();
    this.loadCheckinStatus();
    this.loadAchievements();
    this.showBannerAd();
  },

  onHide() { this.hideBannerAd(); },
  onUnload() { this.hideBannerAd(); },

  // ========== Banner 广告 ==========

  showBannerAd() {
    try {
      this._bannerAd = adManager.createBannerAd('profile');
      this._bannerAd.create();
    } catch (e) {}
  },

  hideBannerAd() {
    if (this._bannerAd) {
      this._bannerAd.destroy();
      this._bannerAd = null;
    }
  },

  // ========== 数据加载 ==========

  async loadProfile() {
    // 优先从本地存储获取数据
    const localStats = storage.getStatsSummary();

    this.setData({
      stats: {
        totalGames: localStats.totalGames || 0,
        bestScore: Math.max(...Object.values(storage.getBestScores()), 0),
        totalScore: localStats.totalScore || 0,
        totalEliminated: localStats.totalEliminated || 0,
        bestCombo: localStats.bestCombo || 0,
        rank: '-',
        maxLevel: localStats.maxUnlockedLevel || 1,
      },
      loading: false,
    });

    // 尝试从云端获取更新
    try {
      const app = getApp();
      if (app.globalData.userInfo) {
        this.setData({ userInfo: app.globalData.userInfo });
      }

      const { userInfo, stats } = await getMyStats();
      if (stats) {
        this.setData({
          userInfo: userInfo || this.data.userInfo,
          stats: {
            ...this.data.stats,
            ...stats,
            // 取本地和云端的最大值
            bestScore: Math.max(this.data.stats.bestScore, stats.bestScore || 0),
            totalGames: Math.max(this.data.stats.totalGames, stats.totalGames || 0),
          },
        });
      }
    } catch (err) {
      // 云端失败不影响本地数据展示
      console.warn('云端数据加载失败，使用本地数据');
    }
  },

  loadCheckinStatus() {
    const status = checkin.getCheckinStatus();
    this.setData({ checkinStatus: status });
  },

  loadAchievements() {
    const progress = achievements.getAchievementProgress();
    const list = achievements.getAchievementList();
    const recent = list.filter(a => a.unlocked).slice(-3);

    this.setData({
      achievementProgress: progress,
      recentAchievements: recent,
    });
  },

  // ========== 签到 ==========

  openCheckin() {
    const status = checkin.getCheckinStatus();
    this.setData({ showCheckin: true, checkinStatus: status });
  },

  closeCheckin() {
    this.setData({ showCheckin: false });
  },

  doCheckin() {
    const result = checkin.doCheckin();
    if (result.success) {
      // 播放签到音效
      const audio = require('../../utils/audio');
      audio.play('checkin');

      // 更新签到状态
      this.loadCheckinStatus();

      // 显示奖励动画
      this.setData({
        checkinReward: result.reward,
        showCheckinAnim: true,
      });

      wx.vibrateLong();

      setTimeout(() => {
        this.setData({ showCheckinAnim: false });
      }, 1500);

      // 更新成就
      achievements.updateStats({
        maxConsecutiveCheckins: result.consecutiveDays,
        totalCheckins: 1,
      });
      this.loadAchievements();
    }
  },

  // ========== 用户信息 ==========

  async onGetUserInfo() {
    try {
      const { userInfo } = await wx.getUserProfile({ desc: '用于完善个人资料' });
      this.setData({ userInfo });
      if (wx.cloud) {
        await wx.cloud.callFunction({
          name: 'login',
          data: { userInfo },
        });
      }
    } catch (err) {
      if (!err.errMsg?.includes('cancel')) {
        wx.showToast({ title: '获取信息失败', icon: 'none' });
      }
    }
  },

  // ========== 导航 ==========

  viewRank() {
    wx.switchTab({ url: '/pages/rank/rank' });
  },

  viewAchievements() {
    wx.navigateTo({ url: '/packageA/pages/achievements/achievements' });
  },

  onShareAppMessage() {
    const { stats } = this.data;
    return {
      title: `我玩了这个小游戏${stats.totalGames}局，最高${stats.bestScore}分！`,
      path: '/pages/index/index',
    };
  },
});
