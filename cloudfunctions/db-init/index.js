// scripts/db-init.js - 云数据库初始化脚本
// 在微信开发者工具的云开发控制台中执行，或部署为临时云函数运行
//
// 使用方法：
// 1. 将此文件部署为云函数 db-init
// 2. 在云开发控制台调用
// 3. 初始化完成后删除此云函数
//
// 需要创建的集合：
// - users          用户信息
// - games          游戏配置
// - game_records   游戏记录
// - rank_today     今日排行
// - rank_week      本周排行
// - rank_all       总排行
// - share_records  分享记录

const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event, context) => {
  const results = {};

  // ========== 1. 创建集合 ==========
  const collections = [
    'users',
    'games',
    'game_records',
    'rank_today',
    'rank_week',
    'rank_all',
    'share_records',
  ];

  for (const name of collections) {
    try {
      await db.createCollection(name);
      results[name] = 'created';
    } catch (err) {
      if (err.errCode === -1) {
        results[name] = 'already_exists';
      } else {
        results[name] = `error: ${err.message}`;
      }
    }
  }

  // ========== 2. 插入示例游戏数据 ==========
  const sampleGames = [
    {
      name: '极速点击',
      desc: '60秒内疯狂点击，看你能拿多少分！',
      rule: '在限定时间内尽可能多地点击屏幕，每次点击得1分，连续快速点击触发连击加成！',
      coverUrl: 'cloud://your-env-id.game-assets/click-game.png',
      bannerUrl: 'cloud://your-env-id.game-assets/click-banner.png',
      type: 'click',
      duration: 60,
      isHot: true,
      status: 'active',
      sort: 1,
      playerCount: 0,
      createdAt: db.serverDate(),
      updatedAt: db.serverDate(),
    },
    {
      name: '数字记忆',
      desc: '记住闪现的数字序列，挑战你的记忆力！',
      rule: '屏幕会依次闪现数字，记住顺序后按正确顺序点击，每答对一轮分数翻倍！',
      coverUrl: 'cloud://your-env-id.game-assets/memory-game.png',
      bannerUrl: 'cloud://your-env-id.game-assets/memory-banner.png',
      type: 'memory',
      duration: 0,
      isHot: true,
      status: 'active',
      sort: 2,
      playerCount: 0,
      createdAt: db.serverDate(),
      updatedAt: db.serverDate(),
    },
    {
      name: '颜色匹配',
      desc: '文字颜色和文字内容不一致，你选哪个？',
      rule: '屏幕显示一个颜色词（如"红色"），但文字颜色可能是另一种颜色，你需要选择文字的实际颜色而非文字内容！',
      coverUrl: 'cloud://your-env-id.game-assets/color-game.png',
      bannerUrl: 'cloud://your-env-id.game-assets/color-banner.png',
      type: 'color',
      duration: 30,
      isHot: false,
      status: 'active',
      sort: 3,
      playerCount: 0,
      createdAt: db.serverDate(),
      updatedAt: db.serverDate(),
    },
    {
      name: '反应测试',
      desc: '屏幕变绿时立刻点击，测测你的反应速度！',
      rule: '等待屏幕从红色变为绿色时立即点击，5轮取平均值，越快分数越高！',
      coverUrl: 'cloud://your-env-id.game-assets/reaction-game.png',
      bannerUrl: 'cloud://your-env-id.game-assets/reaction-banner.png',
      type: 'reaction',
      duration: 0,
      isHot: false,
      status: 'active',
      sort: 4,
      playerCount: 0,
      createdAt: db.serverDate(),
      updatedAt: db.serverDate(),
    },
  ];

  // 检查是否已有游戏数据
  const existGames = await db.collection('games').count();
  if (existGames.total === 0) {
    for (const game of sampleGames) {
      await db.collection('games').add({ data: game });
    }
    results.sampleData = 'inserted';
  } else {
    results.sampleData = 'skipped_already_exists';
  }

  // ========== 3. 设置数据库权限 ==========
  // 注意：集合权限需要在云开发控制台手动设置
  // 推荐权限配置：
  // - users:        创建者可读写
  // - games:        所有用户可读，仅管理端可写
  // - game_records: 创建者可读写
  // - rank_today:   所有用户可读，仅创建者可写
  // - rank_week:    所有用户可读，仅创建者可写
  // - rank_all:     所有用户可读，仅创建者可写
  // - share_records:创建者可读写
  results.permissions = '请在云开发控制台手动设置集合权限';

  return {
    code: 0,
    message: '数据库初始化完成',
    data: results,
  };
};
