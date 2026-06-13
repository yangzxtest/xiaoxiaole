// components/share-button/share-button.js - 分享按钮组件
Component({
  properties: {
    text: {
      type: String,
      value: '分享给好友',
    },
    type: {
      type: String,
      value: 'default', // default | card
    },
    from: {
      type: String,
      value: '', // 来源标识，用于分享追踪
    },
    iconSrc: {
      type: String,
      value: '',
    },
    gameId: {
      type: String,
      value: '',
    },
  },

  methods: {},
});
