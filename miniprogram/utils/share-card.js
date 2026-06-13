/**
 * utils/share-card.js - Canvas 分享卡片生成器
 *
 * 使用 wx canvas 2d API 绘制精美的分享图片
 * 包含：分数、关卡、连击、特殊方块统计
 * 深色游戏风格，与小程序 UI 一致
 */

/**
 * 绘制分享卡片
 * @param {object} canvas - Canvas 实例
 * @param {object} ctx - Canvas 2D 渲染上下文
 * @param {object} data - { score, level, maxCombo, passed, eliminated, bestScore }
 * @returns {Promise<string>} 临时文件路径
 */
function drawShareCard(canvas, ctx, data) {
  const { score, level, maxCombo, passed, eliminated, bestScore } = data;
  const W = 600;
  const H = 480;

  canvas.width = W;
  canvas.height = H;

  // === 背景 ===
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#1a1a2e');
  bgGrad.addColorStop(0.5, '#16213e');
  bgGrad.addColorStop(1, '#0f3460');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // === 装饰圆点 ===
  ctx.globalAlpha = 0.06;
  for (let i = 0; i < 20; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H;
    const r = 10 + Math.random() * 30;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = ['#E94560', '#4ECDC4', '#FFE66D', '#6BCB77', '#9B59B6', '#F39C12'][Math.floor(Math.random() * 6)];
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // === 顶部色块 ===
  const topGrad = ctx.createLinearGradient(0, 0, W, 0);
  topGrad.addColorStop(0, '#E94560');
  topGrad.addColorStop(1, '#F39C12');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, W, 6);

  // === 游戏名称 ===
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('开心消消乐', W / 2, 55);

  // === 状态标签 ===
  const statusText = passed ? '✨ 通关成功' : '💪 挑战记录';
  const statusColor = passed ? '#6BCB77' : '#FFE66D';
  ctx.fillStyle = statusColor;
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(statusText, W / 2, 90);

  // === 关卡 ===
  ctx.fillStyle = '#8b8b9e';
  ctx.font = '18px sans-serif';
  ctx.fillText(`第 ${level} 关`, W / 2, 118);

  // === 分数大字 ===
  ctx.fillStyle = '#FFE66D';
  ctx.font = 'bold 72px sans-serif';
  ctx.fillText(String(score), W / 2, 200);

  ctx.fillStyle = '#8b8b9e';
  ctx.font = '16px sans-serif';
  ctx.fillText('分', W / 2 + String(score).length * 22 + 10, 190);

  // === 统计数据 ===
  const statsY = 260;
  const statsData = [
    { label: '消除方块', value: eliminated || 0 },
    { label: '最大连击', value: `x${maxCombo || 0}` },
    { label: '最高分', value: bestScore || score },
  ];

  const statWidth = 160;
  const startX = (W - statWidth * statsData.length) / 2;

  statsData.forEach((stat, i) => {
    const x = startX + i * statWidth + statWidth / 2;

    // 分割线
    if (i > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - statWidth / 2, statsY - 10);
      ctx.lineTo(x - statWidth / 2, statsY + 50);
      ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(String(stat.value), x, statsY + 20);

    ctx.fillStyle = '#8b8b9e';
    ctx.font = '16px sans-serif';
    ctx.fillText(stat.label, x, statsY + 45);
  });

  // === 小方块装饰 ===
  const gemColors = ['#FF6B6B', '#4ECDC4', '#FFE66D', '#6BCB77', '#9B59B6', '#F39C12'];
  const gemY = 340;
  const gemSize = 28;
  const gemGap = 12;
  const totalGemWidth = 6 * gemSize + 5 * gemGap;
  const gemStartX = (W - totalGemWidth) / 2;

  for (let i = 0; i < 6; i++) {
    const gx = gemStartX + i * (gemSize + gemGap);
    const grad = ctx.createLinearGradient(gx, gemY, gx + gemSize, gemY + gemSize);
    grad.addColorStop(0, gemColors[i]);
    grad.addColorStop(1, _darken(gemColors[i], 0.2));
    ctx.fillStyle = grad;

    // 圆角矩形
    _roundRect(ctx, gx, gemY, gemSize, gemSize, 5);
    ctx.fill();

    // 高光
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    _roundRect(ctx, gx + 4, gemY + 3, gemSize * 0.4, gemSize * 0.2, 2);
    ctx.fill();
  }

  // === 底部提示 ===
  ctx.fillStyle = '#8b8b9e';
  ctx.font = '16px sans-serif';
  ctx.fillText('长按识别小程序码，来挑战我吧！', W / 2, H - 40);

  // === 底部装饰线 ===
  const bottomGrad = ctx.createLinearGradient(0, 0, W, 0);
  bottomGrad.addColorStop(0, 'transparent');
  bottomGrad.addColorStop(0.5, '#E94560');
  bottomGrad.addColorStop(1, 'transparent');
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(0, H - 4, W, 4);

  // === 导出图片 ===
  return new Promise((resolve, reject) => {
    wx.canvasToTempFilePath({
      canvas,
      width: W,
      height: H,
      destWidth: W * 2,
      destHeight: H * 2,
      success: (res) => resolve(res.tempFilePath),
      fail: reject,
    });
  });
}

// ========== 工具函数 ==========

function _roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function _darken(hex, amount) {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((num >> 16) & 0xFF) * (1 - amount));
  const g = Math.max(0, ((num >> 8) & 0xFF) * (1 - amount));
  const b = Math.max(0, (num & 0xFF) * (1 - amount));
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

module.exports = {
  drawShareCard,
};
