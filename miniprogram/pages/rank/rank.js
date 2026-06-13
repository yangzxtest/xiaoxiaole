// pages/rank/rank.js - 排行榜 v2（本地兜底）
const { getRankList } = require('../../services/game');
const storage = require('../../utils/storage');

Page({
  data: {
    ranks: [],
    myRank: null,
    loading: true,
    currentTab: 'today',
    useLocalData: false,
  },

  onLoad() {
    this.loadRanks();
  },

  onShow() {
    this.loadRanks();
  },

  async loadRanks() {
    try {
      const { ranks, myRank } = await getRankList(this.data.currentTab);
      this.setData({ ranks, myRank, loading: false, useLocalData: false });
    } catch (err) {
      console.warn('云端排行榜加载失败，使用本地数据');
      this.loadLocalRanks();
    }
  },

  /**
   * 本地数据兜底：显示模拟排行榜
   */
  loadLocalRanks() {
    const localStats = storage.getStatsSummary();
    const bestScore = Math.max(...Object.values(storage.getBestScores()), 0);

    // 模拟排行榜数据（本地模式）
    const mockNames = ['小明', '消消乐达人', '星星玩家', '连击王者', '快乐消除', '方块大师', '彩虹猎人', '时间管理'];
    const ranks = mockNames.map((name, i) => ({
      rank: i + 1,
      nickName: name,
      avatarUrl: '',
      bestScore: Math.max(5000 - i * 400 + Math.floor(Math.random() * 300), 100),
    }));

    // 按分数排序
    ranks.sort((a, b) => b.bestScore - a.bestScore);
    ranks.forEach((r, i) => r.rank = i + 1);

    // 插入自己
    const myRank = {
      rank: ranks.filter(r => r.bestScore > bestScore).length + 1,
      nickName: '我',
      avatarUrl: '',
      bestScore,
    };

    this.setData({
      ranks: ranks.slice(0, 20),
      myRank,
      loading: false,
      useLocalData: true,
    });
  },

  switchTab(e) {
    const { tab } = e.currentTarget.dataset;
    this.setData({ currentTab: tab, loading: true });
    this.loadRanks();
  },

  onShareAppMessage() {
    const { myRank } = this.data;
    return {
      title: myRank ? `我排名第${myRank.rank}名，快来挑战！` : '排行榜已更新，来看看你的排名',
      path: '/pages/rank/rank',
    };
  },
});
