// pages/result/result.js - 消消乐结果页 v4（星级 + 社交对比）
const adManager = require('../../utils/ad-manager');
const analytics = require('../../utils/analytics');

Page({
  data: {
    score: 0,
    originalScore: 0,
    bestScore: 0,
    rank: 0,
    gameId: '',
    isNewRecord: false,
    eliminated: 0,
    maxCombo: 0,
    moves: 0,
    avgScore: 0,
    level: 1,
    passed: false,
    nextLevel: 2,
    maxUnlocked: 1,
    reviveUsed: 0,

    // 星级
    stars: 0,
    starAnimPhase: 0,

    // 社交挑战
    challengeScore: 0,
    challengerName: '',

    // 双倍得分广告
    canDoubleScore: false,
    scoreDoubled: false,
    showAdLoading: false,
    doubleAdReady: false,
  },

  _doubleAd: null,

  onLoad(options) {
    const { score, best, rank, gameId, eliminated, maxCombo, moves, level, passed, reviveUsed, stars, cs, cn } = options;
    const s = parseInt(score) || 0;
    const b = parseInt(best) || 0;
    const m = parseInt(moves) || 1;
    const isNewRecord = s >= b && s > 0;
    const lvl = parseInt(level) || 1;
    const isPassed = parseInt(passed) === 1;
    const revives = parseInt(reviveUsed) || 0;
    const starCount = parseInt(stars) || 0;

    // 社交挑战
    const challengeScore = parseInt(cs) || 0;
    const challengerName = decodeURIComponent(cn || '');

    this._doubleAd = adManager.getRewardedAd('double');

    this.setData({
      score: s,
      originalScore: s,
      bestScore: Math.max(b, s),
      rank: parseInt(rank) || 0,
      gameId,
      isNewRecord,
      eliminated: parseInt(eliminated) || 0,
      maxCombo: parseInt(maxCombo) || 0,
      moves: m,
      avgScore: Math.round(s / m),
      level: lvl,
      passed: isPassed,
      nextLevel: lvl + 1,
      maxUnlocked: require('../../utils/game-engine').getMaxUnlockedLevel(),
      reviveUsed: revives,
      canDoubleScore: s > 0,
      scoreDoubled: false,
      stars: starCount,
      starAnimPhase: 0,
      challengeScore,
      challengerName,
    });

    if (isNewRecord) wx.vibrateLong();

    // 星级动画（逐个亮起）
    if (starCount > 0) {
      this._playStarAnimation(starCount);
    }

    analytics.events.gameEnd(lvl, s, isPassed);

    if (isPassed) {
      adManager.showInterstitial();
    }
  },

  _playStarAnimation(count) {
    for (let i = 1; i <= count; i++) {
      setTimeout(() => {
        this.setData({ starAnimPhase: i });
        wx.vibrateShort({ type: 'medium' });
      }, i * 400);
    }
  },

  onUnload() {},

  onDoubleScore() {
    if (this.data.scoreDoubled || !this.data.canDoubleScore) return;

    this.setData({ showAdLoading: true });

    this._doubleAd.show({
      onReward: () => {
        const newScore = this.data.originalScore * 2;
        const isNewRecord = newScore >= this.data.bestScore && newScore > 0;

        this.setData({
          score: newScore,
          scoreDoubled: true,
          canDoubleScore: false,
          showAdLoading: false,
          isNewRecord,
          bestScore: Math.max(this.data.bestScore, newScore),
          avgScore: Math.round(newScore / this.data.moves),
        });

        wx.vibrateLong();
        wx.showToast({ title: '得分翻倍！', icon: 'none', duration: 1500 });
      },
      onFail: () => {
        this.setData({ showAdLoading: false });
        wx.showToast({ title: '广告加载失败', icon: 'none', duration: 1500 });
      },
      onCancel: () => {
        this.setData({ showAdLoading: false });
      },
    });
  },

  playAgain() {
    wx.redirectTo({
      url: `/pages/game/game?id=${this.data.gameId}&level=${this.data.level}`,
    });
  },

  playNextLevel() {
    wx.redirectTo({
      url: `/pages/game/game?id=${this.data.gameId}&level=${this.data.nextLevel}`,
    });
  },

  goHome() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  viewRank() {
    wx.switchTab({ url: '/pages/rank/rank' });
  },

  onShareAppMessage() {
    const { score, level, maxCombo, passed } = this.data;
    analytics.events.share('result', score);
    if (passed) {
      return {
        title: `第${level}关通关！${score}分，最大${maxCombo}连击！`,
        path: `/pages/game/game?id=${this.data.gameId}&level=${this.data.level}&cs=${score}&cn=${encodeURIComponent('我')}`,
      };
    }
    return {
      title: `消消乐第${level}关${score}分，来帮我过关！`,
      path: `/pages/game/game?id=${this.data.gameId}&level=${this.data.level}`,
    };
  },

  onShareTimeline() {
    const { score, level } = this.data;
    return {
      title: `开心消消乐第${level}关${score}分！`,
    };
  },
});
