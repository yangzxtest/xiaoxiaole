// cloudfunctions/share/index.js - 分享追踪云函数
const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const { OPENID } = wxContext;
  const { action, shareOpenid, gameId } = event;

  switch (action) {
    case 'trackShare':
      return trackShare(OPENID, gameId);
    case 'trackOpen':
      return trackOpen(OPENID, shareOpenid, gameId);
    default:
      return { code: -1, message: '未知操作' };
  }
};

// 记录分享行为
async function trackShare(openid, gameId) {
  try {
    await db.collection('share_records').add({
      data: {
        _openid: openid,
        gameId,
        type: 'share',
        createdAt: db.serverDate(),
      },
    });
    return { code: 0, data: {} };
  } catch (err) {
    return { code: -1, message: '记录失败' };
  }
}

// 记录通过分享打开的行为（用于裂变分析）
async function trackOpen(openid, shareOpenid, gameId) {
  try {
    // 不记录自己打开自己的分享
    if (openid === shareOpenid) {
      return { code: 0, data: {} };
    }

    await db.collection('share_records').add({
      data: {
        _openid: openid,
        fromOpenid: shareOpenid,
        gameId,
        type: 'open',
        createdAt: db.serverDate(),
      },
    });
    return { code: 0, data: {} };
  } catch (err) {
    return { code: -1, message: '记录失败' };
  }
}
