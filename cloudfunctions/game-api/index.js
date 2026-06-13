// cloudfunctions/game-api/index.js - 游戏核心 API 云函数
const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const { OPENID } = wxContext;
  const { action } = event;

  switch (action) {
    case 'getGameList':
      return getGameList();
    case 'getGameDetail':
      return getGameDetail(event.gameId);
    case 'submitScore':
      return submitScore(OPENID, event.gameId, event.score);
    case 'getMyStats':
      return getMyStats(OPENID);
    default:
      return { code: -1, message: '未知操作' };
  }
};

// 获取游戏列表
async function getGameList() {
  try {
    const { data: games } = await db.collection('games')
      .where({ status: 'active' })
      .orderBy('sort', 'asc')
      .limit(20)
      .get();

    const { data: hotGames } = await db.collection('games')
      .where({ status: 'active', isHot: true })
      .orderBy('sort', 'asc')
      .limit(5)
      .get();

    return { code: 0, data: { games, hotGames } };
  } catch (err) {
    console.error('获取游戏列表失败:', err);
    return { code: -1, message: '获取游戏列表失败' };
  }
}

// 获取游戏详情
async function getGameDetail(gameId) {
  try {
    const { data: game } = await db.collection('games').doc(gameId).get();
    return { code: 0, data: game };
  } catch (err) {
    console.error('获取游戏详情失败:', err);
    return { code: -1, message: '游戏不存在' };
  }
}

// 提交分数 - 核心逻辑
async function submitScore(openid, gameId, score) {
  try {
    // 1. 记录游戏记录
    await db.collection('game_records').add({
      data: {
        _openid: openid,
        gameId,
        score,
        createdAt: db.serverDate(),
      },
    });

    // 2. 更新用户最高分和统计
    const userRes = await db.collection('users').where({ _openid: openid }).get();
    if (userRes.data.length > 0) {
      const user = userRes.data[0];
      const updateData = {
        totalGames: _.inc(1),
        totalScore: _.inc(score),
        updatedAt: db.serverDate(),
      };
      if (score > user.bestScore) {
        updateData.bestScore = score;
      }
      await db.collection('users').doc(user._id).update({ data: updateData });
    }

    // 3. 更新排行榜（today 集合）
    const today = new Date();
    const dateStr = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
    const rankKey = `rank_${gameId}_${dateStr}`;

    const existRank = await db.collection('rank_today')
      .where({ _openid: openid, gameId, date: dateStr })
      .get();

    if (existRank.data.length === 0) {
      await db.collection('rank_today').add({
        data: {
          _openid: openid,
          gameId,
          bestScore: score,
          date: dateStr,
          createdAt: db.serverDate(),
        },
      });
    } else if (score > existRank.data[0].bestScore) {
      await db.collection('rank_today').doc(existRank.data[0]._id).update({
        data: { bestScore: score },
      });
    }

    // 4. 获取当前排名
    const rankCount = await db.collection('rank_today')
      .where({ gameId, date: dateStr, bestScore: _.gt(score) })
      .count();

    const bestScore = Math.max(score, userRes.data[0]?.bestScore || 0);

    return {
      code: 0,
      data: {
        bestScore,
        rank: rankCount.total + 1,
      },
    };
  } catch (err) {
    console.error('提交分数失败:', err);
    return { code: -1, message: '提交分数失败' };
  }
}

// 获取个人统计
async function getMyStats(openid) {
  try {
    const userRes = await db.collection('users').where({ _openid: openid }).get();

    if (userRes.data.length === 0) {
      return {
        code: 0,
        data: {
          userInfo: null,
          stats: { totalGames: 0, bestScore: 0, totalScore: 0, rank: '-' },
        },
      };
    }

    const user = userRes.data[0];
    const rankRes = await db.collection('rank_today')
      .where({ bestScore: _.gt(user.bestScore) })
      .count();

    return {
      code: 0,
      data: {
        userInfo: {
          nickName: user.nickName,
          avatarUrl: user.avatarUrl,
        },
        stats: {
          totalGames: user.totalGames,
          bestScore: user.bestScore,
          totalScore: user.totalScore,
          rank: rankRes.total + 1,
        },
      },
    };
  } catch (err) {
    console.error('获取个人统计失败:', err);
    return { code: -1, message: '获取统计数据失败' };
  }
}
