// cloudfunctions/login/index.js - 登录云函数
const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const { OPENID, APPID, UNIONID } = wxContext;
  const { userInfo } = event;

  try {
    // 查找或创建用户
    const userRes = await db.collection('users').where({ _openid: OPENID }).get();

    let user;
    if (userRes.data.length === 0) {
      // 新用户 - 创建记录
      const newUser = {
        _openid: OPENID,
        unionId: UNIONID || '',
        nickName: userInfo?.nickName || '玩家' + Math.floor(Math.random() * 10000),
        avatarUrl: userInfo?.avatarUrl || '',
        bestScore: 0,
        totalScore: 0,
        totalGames: 0,
        createdAt: db.serverDate(),
        updatedAt: db.serverDate(),
      };
      const addRes = await db.collection('users').add({ data: newUser });
      user = { ...newUser, _id: addRes._id };
    } else {
      user = userRes.data[0];
      // 如果传了新的用户信息，更新
      if (userInfo) {
        await db.collection('users').doc(user._id).update({
          data: {
            nickName: userInfo.nickName,
            avatarUrl: userInfo.avatarUrl,
            updatedAt: db.serverDate(),
          },
        });
        user.nickName = userInfo.nickName;
        user.avatarUrl = userInfo.avatarUrl;
      }
    }

    return {
      code: 0,
      data: {
        openid: OPENID,
        userInfo: {
          nickName: user.nickName,
          avatarUrl: user.avatarUrl,
          bestScore: user.bestScore,
          totalGames: user.totalGames,
        },
      },
    };
  } catch (err) {
    console.error('登录失败:', err);
    return { code: -1, message: '登录失败' };
  }
};
