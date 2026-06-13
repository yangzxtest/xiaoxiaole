// app.js - 小程序入口，初始化云开发环境
const audio = require('./utils/audio');
const analytics = require('./utils/analytics');
const privacy = require('./utils/privacy');

App({
  onLaunch(options) {
    // 初始化云开发环境（安全降级：无云环境不崩溃）
    if (wx.cloud) {
      try {
        wx.cloud.init({
          traceUser: true,
          // 替换为你的云开发环境 ID；留空则使用默认环境
          // 在微信开发者工具中开通云开发后会自动生成
          env: 'your-env-id',
        });
      } catch (e) {
        console.warn('[app] 云开发初始化失败，将使用本地降级方案:', e.message || e);
      }
    } else {
      console.warn('[app] 当前基础库不支持云开发，将使用本地降级方案');
    }

    // 获取系统信息用于适配
    this.getSystemInfo();

    // 检查更新
    this.checkUpdate();

    // 静默登录（云不可用时安全降级）
    this.silentLogin();

    // 初始化音效系统
    audio.init();

    // 初始化数据分析
    analytics.init(options.scene);
    analytics.events.appLaunch(options.scene);

    // 全局错误处理
    this.setupErrorHandler();
  },

  globalData: {
    userInfo: null,
    systemInfo: null,
    openid: null,
    gameConfig: null,
    hasError: false,
  },

  // 获取系统信息
  getSystemInfo() {
    try {
      // 新版 API 拆分，避免 getSystemInfoSync 废弃警告
      const deviceInfo = wx.getDeviceInfo ? wx.getDeviceInfo() : {};
      const windowInfo = wx.getWindowInfo ? wx.getWindowInfo() : {};
      const appBaseInfo = wx.getAppBaseInfo ? wx.getAppBaseInfo() : {};
      this.globalData.systemInfo = {
        ...deviceInfo,
        ...windowInfo,
        ...appBaseInfo,
        // 兼容旧代码可能引用的字段
        screenWidth: windowInfo.screenWidth || deviceInfo.screenWidth,
        screenHeight: windowInfo.screenHeight || deviceInfo.screenHeight,
        windowWidth: windowInfo.windowWidth,
        windowHeight: windowInfo.windowHeight,
        pixelRatio: windowInfo.pixelRatio,
        platform: deviceInfo.platform,
        system: deviceInfo.system,
        SDKVersion: appBaseInfo.SDKVersion,
      };
    } catch (e) {
      console.error('获取系统信息失败', e);
    }
  },

  // 静默登录 - 获取 openid（云不可用时安全降级）
  async silentLogin() {
    try {
      if (!wx.cloud) {
        console.warn('[app] 云不可用，跳过登录');
        return;
      }
      const { result } = await wx.cloud.callFunction({
        name: 'login',
      });
      this.globalData.openid = result.openid;
      this.globalData.userInfo = result.userInfo;
    } catch (err) {
      console.warn('[app] 静默登录失败（云不可用），使用本地模式:', err.errMsg || err);
    }
  },

  // 检查小程序更新
  checkUpdate() {
    if (wx.canIUse('getUpdateManager')) {
      const updateManager = wx.getUpdateManager();
      updateManager.onCheckForUpdate((res) => {
        if (res.hasUpdate) {
          updateManager.onUpdateReady(() => {
            wx.showModal({
              title: '更新提示',
              content: '新版本已经准备好，是否重启应用？',
              success: (modalRes) => {
                if (modalRes.confirm) {
                  updateManager.applyUpdate();
                }
              },
            });
          });
          updateManager.onUpdateFailed(() => {
            wx.showModal({
              title: '更新提示',
              content: '新版本下载失败，请检查网络后重试',
            });
          });
        }
      });
    }
  },

  // 全局错误处理 - 防止白屏
  setupErrorHandler() {
    // 监听 JS 错误
    wx.onError((err) => {
      console.error('[全局错误]', err);
      this.globalData.hasError = true;
      analytics.trackEvent('system', 'error', { error: String(err).substring(0, 200) });
    });

    // 监听页面不存在
    wx.onPageNotFound((res) => {
      console.error('[页面不存在]', res);
      // 重定向到首页
      wx.reLaunch({ url: '/pages/index/index' });
    });

    // 监听未处理的 Promise 拒绝
    if (wx.onUnhandledRejection) {
      wx.onUnhandledRejection((res) => {
        console.error('[未处理的Promise拒绝]', res.reason);
        analytics.trackEvent('system', 'unhandled_rejection', {
          reason: String(res.reason).substring(0, 200),
        });
      });
    }
  },
});
