// components/game-card/game-card.js - 游戏卡片组件
Component({
  properties: {
    game: {
      type: Object,
      value: {},
    },
  },

  methods: {
    onTap() {
      this.triggerEvent('tap', { id: this.properties.game.id });
    },
  },
});
