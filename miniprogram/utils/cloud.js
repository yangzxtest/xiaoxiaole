// utils/cloud.js - 云开发统一调用封装（懒初始化版）
//
// 关键改进：
// 1. db 和 command 不再在模块级创建，而是懒初始化
// 2. 首次云函数调用失败后自动标记为不可用，避免反复报错
// 3. 确保即使云环境未配置也不会导致 require 崩溃

let _db = null;
let _ = null;
let _cloudAvailable = null; // null=未检测, true=可用, false=不可用

/**
 * 检查云开发是否可用
 * @returns {boolean}
 */
function isCloudAvailable() {
  if (_cloudAvailable !== null) return _cloudAvailable;

  try {
    if (typeof wx === 'undefined' || !wx.cloud) {
      _cloudAvailable = false;
      return false;
    }
    // 尝试获取数据库实例，如果云未初始化会抛异常
    _db = wx.cloud.database();
    _ = _db.command;
    _cloudAvailable = true;
    return true;
  } catch (e) {
    console.warn('[cloud] 云开发不可用，将使用本地降级方案:', e.message || e);
    _cloudAvailable = false;
    return false;
  }
}

/**
 * 标记云开发不可用（云函数调用失败时调用，避免反复尝试）
 */
function markCloudUnavailable() {
  _cloudAvailable = false;
  _db = null;
  _ = null;
}

/**
 * 获取数据库实例（懒初始化）
 * @returns {object|null}
 */
function getDB() {
  if (_db) return _db;
  if (isCloudAvailable()) return _db;
  return null;
}

/**
 * 获取数据库 command 对象（懒初始化）
 * @returns {object|null}
 */
function getCommand() {
  if (_) return _;
  if (isCloudAvailable()) return _;
  return null;
}

/**
 * 调用云函数（安全封装）
 * 首次调用失败后自动标记云不可用，后续不再尝试
 * @param {string} name - 云函数名
 * @param {object} data - 参数
 * @returns {Promise}
 */
const callCloud = (name, data = {}) => {
  return new Promise((resolve, reject) => {
    if (!isCloudAvailable()) {
      reject({ code: -1, message: '云开发不可用' });
      return;
    }

    wx.cloud.callFunction({
      name,
      data,
      success: (res) => {
        if (res.result && res.result.code === 0) {
          resolve(res.result.data);
        } else {
          reject(res.result || { code: -1, message: '云函数调用失败' });
        }
      },
      fail: (err) => {
        // 权限类错误 → 标记云不可用，后续不再尝试
        const errMsg = err.errMsg || '';
        if (errMsg.includes('-601034') || errMsg.includes('没有权限') || errMsg.includes('未开通')) {
          console.warn('[cloud] 云环境未开通，后续将使用本地降级方案');
          markCloudUnavailable();
        } else {
          console.error(`云函数 ${name} 调用失败:`, err);
        }
        reject({ code: -1, message: errMsg || '网络错误' });
      },
    });
  });
};

// 云数据库操作封装（懒初始化版）
const cloudDB = {
  // 查询
  query(collection, options = {}) {
    const db = getDB();
    if (!db) return Promise.reject({ code: -1, message: '云数据库不可用' });

    let query = db.collection(collection);
    if (options.where) query = query.where(options.where);
    if (options.orderBy) query = query.orderBy(options.orderBy.field, options.orderBy.order);
    if (options.limit) query = query.limit(options.limit);
    if (options.skip) query = query.skip(options.skip);
    if (options.field) query = query.field(options.field);
    return query.get();
  },

  // 新增
  add(collection, data) {
    const db = getDB();
    if (!db) return Promise.reject({ code: -1, message: '云数据库不可用' });
    return db.collection(collection).add({ data });
  },

  // 更新
  update(collection, docId, data) {
    const db = getDB();
    if (!db) return Promise.reject({ code: -1, message: '云数据库不可用' });
    return db.collection(docId).doc(docId).update({ data });
  },

  // 删除
  remove(collection, docId) {
    const db = getDB();
    if (!db) return Promise.reject({ code: -1, message: '云数据库不可用' });
    return db.collection(collection).doc(docId).remove();
  },

  // 计数
  count(collection, where = {}) {
    const db = getDB();
    if (!db) return Promise.reject({ code: -1, message: '云数据库不可用' });
    return db.collection(collection).where(where).count();
  },
};

module.exports = {
  callCloud,
  cloudDB,
  isCloudAvailable,
  getDB,
  getCommand,
  // 保留 db 和 _ 的导出以兼容旧代码（懒加载）
  get db() { return getDB(); },
  get _() { return getCommand(); },
};
