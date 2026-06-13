/**
 * utils/privacy.js - 隐私合规管理
 *
 * 微信小程序隐私 API 使用规范：
 * 1. 必须在 app.json 声明 __usePrivacyCheck__
 * 2. 使用隐私 API 前必须弹窗获得用户同意
 * 3. 用户拒绝后不能再次弹出（需手动引导到设置页）
 */

const PRIVACY_ACCEPTED_KEY = 'privacy_accepted';
const PRIVACY_VERSION_KEY = 'privacy_version';
const CURRENT_PRIVACY_VERSION = 1;

/**
 * 检查是否已同意隐私协议
 */
function isPrivacyAccepted() {
  try {
    const accepted = wx.getStorageSync(PRIVACY_ACCEPTED_KEY);
    const version = wx.getStorageSync(PRIVACY_VERSION_KEY);
    return accepted && version >= CURRENT_PRIVACY_VERSION;
  } catch (e) {
    return false;
  }
}

/**
 * 标记用户已同意隐私协议
 */
function acceptPrivacy() {
  try {
    wx.setStorageSync(PRIVACY_ACCEPTED_KEY, true);
    wx.setStorageSync(PRIVACY_VERSION_KEY, CURRENT_PRIVACY_VERSION);
  } catch (e) {}
}

/**
 * 拒绝隐私协议
 */
function rejectPrivacy() {
  try {
    wx.removeStorageSync(PRIVACY_ACCEPTED_KEY);
  } catch (e) {}
}

/**
 * 需要隐私授权才能使用的 API 列表
 */
const PRIVACY_APIS = {
  getUserProfile: '使用你的头像和昵称',
  chooseAddress: '使用你的收货地址',
  getLocation: '使用你的位置信息',
  chooseImage: '使用你的相册/相机',
  getRecorderManager: '使用你的麦克风',
  getFileSystemManager: '使用你的文件',
};

/**
 * 检查某个 API 是否需要隐私授权
 */
function requiresPrivacyAuth(apiName) {
  return !!PRIVACY_APIS[apiName];
}

/**
 * 执行需要隐私授权的操作
 * 先检查授权状态，未授权则弹窗
 * @param {string} apiName - API 名称
 * @param {Function} callback - 授权后执行的回调
 * @param {Page} pageCtx - 页面上下文（用于弹窗控制）
 */
function executeWithPrivacy(apiName, callback, pageCtx) {
  if (isPrivacyAccepted()) {
    callback();
    return;
  }

  // 需要弹窗让用户同意
  if (pageCtx && pageCtx.setData) {
    pageCtx.setData({
      showPrivacyPopup: true,
      privacyApiName: apiName,
      privacyDesc: PRIVACY_APIS[apiName] || '使用你的个人信息',
      _privacyCallback: callback,
    });
  }
}

/**
 * 用户同意隐私协议后执行
 */
function onPrivacyAccepted(pageCtx) {
  acceptPrivacy();
  if (pageCtx && pageCtx.data._privacyCallback) {
    const cb = pageCtx.data._privacyCallback;
    pageCtx.setData({
      showPrivacyPopup: false,
      privacyApiName: '',
      privacyDesc: '',
      _privacyCallback: null,
    });
    cb();
  } else {
    pageCtx && pageCtx.setData({ showPrivacyPopup: false });
  }
}

/**
 * 用户拒绝隐私协议
 */
function onPrivacyRejected(pageCtx) {
  rejectPrivacy();
  pageCtx && pageCtx.setData({
    showPrivacyPopup: false,
    privacyApiName: '',
    privacyDesc: '',
    _privacyCallback: null,
  });
  wx.showToast({ title: '需要同意隐私协议才能使用此功能', icon: 'none', duration: 2000 });
}

module.exports = {
  isPrivacyAccepted,
  acceptPrivacy,
  rejectPrivacy,
  requiresPrivacyAuth,
  executeWithPrivacy,
  onPrivacyAccepted,
  onPrivacyRejected,
  PRIVACY_APIS,
  CURRENT_PRIVACY_VERSION,
};
