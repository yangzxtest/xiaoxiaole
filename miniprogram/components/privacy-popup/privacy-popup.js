// components/privacy-popup/privacy-popup.js
Component({
  properties: {
    show: {
      type: Boolean,
      value: false,
    },
    apiDesc: {
      type: String,
      value: '',
    },
  },

  methods: {
    onAccept() {
      this.triggerEvent('accept');
    },

    onReject() {
      this.triggerEvent('reject');
    },

    viewPolicy() {
      wx.navigateTo({
        url: '/pages/privacy-policy/privacy-policy',
        fail: () => {
          wx.showModal({
            title: '隐私政策',
            content: '我们重视你的隐私保护。本小程序仅收集必要的头像、昵称和游戏数据，不会收集其他敏感信息。你可以随时在"我的"页面管理授权。',
            showCancel: false,
          });
        },
      });
    },

    preventMove() {
      // 阻止遮罩下方滚动
    },
  },
});
