// pages/index/index.js - 首页 v5（每日挑战 + 埋点）
const engine = require('../../utils/game-engine');
const adManager = require('../../utils/ad-manager');
const checkin = require('../../utils/daily-checkin');
const achievements = require('../../utils/achievements');
const storage = require('../../utils/storage');
const analytics = require('../../utils/analytics');

Page({
  data: {
    levels: [],
    maxUnlocked: 1,
    currentLevel: 1,
    loading: false,

    // 签到提示
    needCheckin: false,

    // 成就
    achievementProgress: { unlocked: 0, total: 0 },
  },

  _bannerAd: null,

  onShow() {
    this.loadLevels();
    this.loadCheckinStatus();
    this.loadAchievements();
    this.showBannerAd();
    analytics.events.homeView();
  },

  onHide() { this.hideBannerAd(); },
  onUnload() { this.hideBannerAd(); },

  // ========== 数据加载 ==========

  loadLevels() {
    const maxUnlocked = engine.getMaxUnlockedLevel();
    const levels = [];
    for (let i = 1; i <= 50; i++) {
      const info = engine.getLevel(i);
      const stars = storage.getLevelStar(i);
      levels.push({
        ...info,
        unlocked: i <= maxUnlocked,
        stars,
      });
    }

    this.setData({
      levels,
      maxUnlocked,
      currentLevel: maxUnlocked,
    });
  },

  loadCheckinStatus() {
    const status = checkin.getCheckinStatus();
    this.setData({ needCheckin: !status.checkedToday });
  },

  loadAchievements() {
    const progress = achievements.getAchievementProgress();
    this.setData({ achievementProgress: progress });
  },

  // ========== Banner 广告 ==========

  showBannerAd() {
    try {
      this._bannerAd = adManager.createBannerAd('home');
      this._bannerAd.create();
    } catch (e) {}
  },

  hideBannerAd() {
    if (this._bannerAd) {
      this._bannerAd.destroy();
      this._bannerAd = null;
    }
  },

  // ========== 交互 ==========

  onLevelTap(e) {
    const { level } = e.currentTarget.dataset;
    if (level > this.data.maxUnlocked) {
      wx.showToast({ title: '请先通过上一关', icon: 'none' });
      return;
    }
    wx.navigateTo({
      url: `/pages/game/game?id=default&level=${level}`,
    });
  },

  quickStart() {
    wx.navigateTo({
      url: `/pages/game/game?id=default&level=${this.data.maxUnlocked}`,
    });
  },

  goToCheckin() {
    wx.switchTab({ url: '/pages/profile/profile' });
  },

  goToDailyChallenge() {
    wx.navigateTo({ url: '/packageB/pages/daily-challenge/daily-challenge' });
  },

  onShareAppMessage() {
    analytics.events.share('home', 0);
    achievements.updateStats({ shareCount: 1 });
    return {
      title: '开心消消乐，越玩越上瘾！',
      path: '/pages/index/index',
    };
  },

  onShareTimeline() {
    return { title: '开心消消乐，越玩越上瘾！' };
  },
});
