// components/modal/modal.js - 通用弹窗组件
Component({
  properties: {
    visible: {
      type: Boolean,
      value: false,
    },
    title: {
      type: String,
      value: '',
    },
    showCancel: {
      type: Boolean,
      value: true,
    },
    cancelText: {
      type: String,
      value: '取消',
    },
    confirmText: {
      type: String,
      value: '确定',
    },
    maskClosable: {
      type: Boolean,
      value: true,
    },
  },

  methods: {
    onMaskTap() {
      if (this.properties.maskClosable) {
        this.triggerEvent('close');
      }
    },

    preventBubble() {
      // 阻止事件冒泡到遮罩层
    },

    onCancel() {
      this.triggerEvent('cancel');
    },

    onConfirm() {
      this.triggerEvent('confirm');
    },
  },
});
