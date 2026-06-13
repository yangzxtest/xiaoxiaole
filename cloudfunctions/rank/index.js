// cloudfunctions/rank/index.js - 排行榜云函数
const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const { OPENID } = wxContext;
  const { action, type } = event;

  switch (action) {
    case 'getRankList':
      return getRankList(OPENID, type);
    default:
      return { code: -1, message: '未知操作' };
  }
};

async function getRankList(openid, type = 'today') {
  try {
    const today = new Date();
    const dateStr = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;

    let collection = 'rank_today';
    let where = {};

    switch (type) {
      case 'today':
        collection = 'rank_today';
        where = { date: dateStr };
        break;
      case 'week':
        collection = 'rank_week';
        // 本周开始日期
        const weekStart = new Date(today);
        weekStart.setDate(today.getDate() - today.getDay());
        where = { weekStart: _.gte(weekStart.toISOString()) };
        break;
      case 'all':
        collection = 'rank_all';
        break;
    }

    // 获取 Top 50
    const { data: rankData } = await db.collection(collection)
      .where(where)
      .orderBy('bestScore', 'desc')
      .limit(50)
      .get();

    // 批量获取用户信息
    const openids = rankData.map(r => r._openid);
    const { data: users } = await db.collection('users')
      .where({ _openid: _.in(openids) })
      .get();

    const userMap = {};
    users.forEach(u => { userMap[u._openid] = u; });

    const ranks = rankData.map((r, i) => ({
      rank: i + 1,
      openid: r._openid,
      nickName: userMap[r._openid]?.nickName || '神秘玩家',
      avatarUrl: userMap[r._openid]?.avatarUrl || '',
      bestScore: r.bestScore,
    }));

    // 获取我的排名
    const myRankData = await db.collection(collection)
      .where({ ...where, _openid: openid })
      .get();

    let myRank = null;
    if (myRankData.data.length > 0) {
      const myScore = myRankData.data[0].bestScore;
      const higherCount = await db.collection(collection)
        .where({ ...where, bestScore: _.gt(myScore) })
        .count();

      const myUser = userMap[openid] || {};
      myRank = {
        rank: higherCount.total + 1,
        nickName: myUser.nickName || '我',
        avatarUrl: myUser.avatarUrl || '',
        bestScore: myScore,
      };
    }

    return { code: 0, data: { ranks, myRank } };
  } catch (err) {
    console.error('获取排行榜失败:', err);
    return { code: -1, message: '获取排行榜失败' };
  }
}
