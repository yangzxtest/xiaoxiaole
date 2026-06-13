// pages/game/game.js - 开心消消乐 v6（道具 + 障碍 + 社交）
const engine = require('../../utils/game-engine');
const { submitScore } = require('../../services/game');
const adManager = require('../../utils/ad-manager');
const audio = require('../../utils/audio');
const achievements = require('../../utils/achievements');
const storage = require('../../utils/storage');
const tutorial = require('../../utils/tutorial');
const privacy = require('../../utils/privacy');
const particles = require('../../utils/particles');
const props = require('../../utils/props');
const analytics = require('../../utils/analytics');

const ANIM = {
  SWAP: 200,
  ELIMINATE: 400,   // 加长匹配原版弹性消除
  FALL: 280,        // 加长配合弹性回弹
  FILL: 220,
  SHAKE: 280,
  SCORE_POP: 800,
  PARTICLE: 700,
};

const REVIVE_EXTRA_TIME = 15;

Page({
  data: {
    loading: true,
    score: 0,
    gameState: 'ready',
    timeLeft: 90,
    combo: 0,
    maxCombo: 0,
    totalEliminated: 0,
    moves: 0,
    level: 1,
    levelInfo: null,
    targetScore: 800,
    levelPassed: false,

    // 棋盘
    cells: [],
    selectedCell: null,
    hintCells: null,

    // 动画
    eliminatedSet: {},
    shakeCell: null,
    scorePops: [],
    specialEffects: [],

    // 粒子特效
    particles: [],
    confetti: [],
    glowEffect: null,

    // 连击大字
    comboLabel: null,

    // 屏幕震动
    screenShake: false,

    // 滑动交换偏移
    swipeFrom: null,        // { r, c }
    swipeOffsetX: 0,        // rpx 偏移
    swipeOffsetY: 0,        // rpx 偏移

    // 音效
    soundEnabled: true,

    // 广告
    showReviveModal: false,
    reviveUsed: 0,
    hintFreeUsed: 0,
    showAdLoading: false,
    adType: '',

    // 道具
    propInventory: {},
    showPropPanel: false,
    propMode: '',           // '' | 'bombHammer' | 'rainbowHammer' — 使用道具时的选择模式

    // 障碍动画
    brokenIceCells: {},
    brokenChainCells: {},

    // 新手引导
    showTutorial: false,
    tutorialStep: 0,
    tutorialSteps: tutorial.STEPS,

    // 隐私协议
    showPrivacyPopup: false,
    privacyApiName: '',
    privacyDesc: '',

    // 社交挑战
    challengeScore: 0,      // 好友挑战分数（0=无挑战）
    challengerName: '',     // 挑战者昵称
  },

  // 内部状态
  _gameTimer: null,
  _startTime: 0,
  _pausedElapsed: 0,
  _board: null,
  _animating: false,
  _touchStart: null,
  _swiping: false,         // 是否正在滑动
  _swipeFrom: null,        // 滑动起始格子 {r, c}
  _swipeOffset: { x: 0, y: 0 }, // 当前滑动偏移
  _comboCount: 0,
  _popIdCounter: 0,
  _particleIdCounter: 0,
  _prevCellsList: null,
  _reviveAd: null,
  _hintAd: null,
  _extraTime: 0,
  _sessionEliminated: 0,
  _sessionSpecials: { stripes: 0, bombs: 0, rainbows: 0 },
  _lastTickSecond: 0,
  _undoStack: [],           // 悔棋栈

  // 棋盘几何信息（用于 overlay 触摸坐标换算）
  _boardRect: null,        // { left, top, width, height } px
  _cellSizePx: 0,          // 每格像素宽度
  _cellSizeRpx: 85,        // 每格 rpx 宽度（默认值）
  _pxToRpx: 2,             // px → rpx 转换系数

  onLoad(options) {
    try {
      const level = parseInt(options.level) || 1;
      const levelInfo = engine.getLevel(level);
      this.gameId = options.id || 'default';
      this._level = level;

      // 初始化广告
      this._reviveAd = adManager.getRewardedAd('revive');
      this._hintAd = adManager.getRewardedAd('hint');

      // 检查新手引导
      const showTutorial = !tutorial.isTutorialCompleted();

      // 社交挑战参数
      const challengeScore = parseInt(options.cs) || 0;
      const challengerName = decodeURIComponent(options.cn || '');

      this.setData({
        loading: false,
        level,
        levelInfo,
        targetScore: levelInfo.targetScore,
        timeLeft: levelInfo.timeLimit,
        gameState: 'ready',
        soundEnabled: storage.get(storage.KEYS.SOUND_ENABLED, true),
        showTutorial,
        tutorialStep: 0,
        propInventory: props.getInventory(),
        challengeScore,
        challengerName,
      });
    } catch (err) {
      console.error('game onLoad error:', err);
      this.setData({ loading: false, gameState: 'ready' });
    }
  },

  onUnload() {
    this.clearTimer();
    adManager.resetSession();
  },

  onReady() {
    this._computeBoardRect();
  },

  /** 计算棋盘像素尺寸和位置（用于 overlay 触摸坐标 → 格子映射） */
  _computeBoardRect() {
    try {
      const screenPx = wx.getWindowInfo ? wx.getWindowInfo().windowWidth : 375;
      this._pxToRpx = 750 / screenPx;

      const query = this.createSelectorQuery();
      query.select('.board').boundingClientRect((rect) => {
        if (rect) {
          this._boardRect = {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          };
          this._cellSizePx = rect.width / 8;
          this._cellSizeRpx = this._cellSizePx * this._pxToRpx;
        }
      }).exec();
    } catch (e) {
      console.warn('计算棋盘位置失败', e);
    }
  },

  /**
   * 触摸坐标 → 格子行列（基于 _boardRect）
   * 返回 { r, c } 或 null
   */
  _posToCell(x, y) {
    const rect = this._boardRect;
    if (!rect || !rect.width) return null;

    // 棋盘有 8rpx padding，需转换为 px 减去
    const paddingPx = 8 / (this._pxToRpx || 2);
    const localX = x - rect.left - paddingPx;
    const localY = y - rect.top - paddingPx;

    // 棋盘内容区宽度 = 总宽 - 2*padding
    const contentWidth = rect.width - 2 * paddingPx;
    // 每格尺寸 = 内容区 / 8（含 gap 比例）
    const cellStep = contentWidth / 8;

    const c = Math.floor(localX / cellStep);
    const r = Math.floor(localY / cellStep);

    if (Number.isNaN(r) || Number.isNaN(c) || r < 0 || r >= 8 || c < 0 || c >= 8) return null;
    return { r, c };
  },

  // ========== 隐私协议 ==========

  onPrivacyAccept() {
    privacy.onPrivacyAccepted(this);
  },

  onPrivacyReject() {
    privacy.onPrivacyRejected(this);
  },

  // ========== 新手引导 ==========

  onTutorialNext() {
    const nextStep = this.data.tutorialStep + 1;
    if (nextStep >= tutorial.STEPS.length) {
      tutorial.markTutorialCompleted();
      this.setData({ showTutorial: false, tutorialStep: 0 });
    } else {
      this.setData({ tutorialStep: nextStep });
    }
  },

  onTutorialSkip() {
    tutorial.markTutorialCompleted();
    this.setData({ showTutorial: false, tutorialStep: 0 });
  },

  // ========== 音效 ==========

  playSound(name) {
    if (!this.data.soundEnabled) return;
    audio.play(name);
  },

  toggleSound() {
    const soundEnabled = !this.data.soundEnabled;
    this.setData({ soundEnabled });
    storage.set(storage.KEYS.SOUND_ENABLED, soundEnabled);
  },

  // ========== 游戏流程 ==========

  startGame() {
    const levelInfo = this.data.levelInfo;
    const obstacles = levelInfo.obstacles;

    this._board = engine.createBoard(obstacles);
    this._animating = false;
    this._comboCount = 0;
    this._pausedElapsed = 0;
    this._popIdCounter = 0;
    this._particleIdCounter = 0;
    this._prevCellsList = null;
    this._extraTime = 0;
    this._sessionEliminated = 0;
    this._sessionSpecials = { stripes: 0, bombs: 0, rainbows: 0 };
    this._lastTickSecond = 0;
    this._undoStack = [];

    adManager.resetSession();

    const cells = engine.boardToRenderList(this._board);
    this._prevCellsList = cells;

    this.setData({
      gameState: 'playing',
      score: 0,
      combo: 0,
      maxCombo: 0,
      totalEliminated: 0,
      moves: 0,
      cells,
      selectedCell: null,
      hintCells: null,
      eliminatedSet: {},
      shakeCell: null,
      scorePops: [],
      specialEffects: [],
      particles: [],
      confetti: [],
      glowEffect: null,
      comboLabel: null,
      screenShake: false,
      swipeFrom: null,
      swipeOffsetX: 0,
      swipeOffsetY: 0,
      levelPassed: false,
      timeLeft: levelInfo.timeLimit,
      showReviveModal: false,
      reviveUsed: 0,
      hintFreeUsed: 0,
      showAdLoading: false,
      propInventory: props.getInventory(),
      showPropPanel: false,
      propMode: '',
      brokenIceCells: {},
      brokenChainCells: {},
    });

    this._startTime = Date.now();
    this.startTimer();
    this.checkDeadlock();

    // 棋盘渲染后重新计算位置（gameState 从 ready→playing，棋盘才真正渲染）
    setTimeout(() => this._computeBoardRect(), 100);

    // 棋盘渲染完成后重新计算位置
    setTimeout(() => this._computeBoardRect(), 100);
  },

  startTimer() {
    this.clearTimer();
    const duration = this.data.levelInfo.timeLimit;
    this._gameTimer = setInterval(() => {
      if (this.data.gameState !== 'playing') return;
      const elapsed = Math.floor((Date.now() - this._startTime) / 1000) + this._pausedElapsed;
      const timeLeft = Math.max(0, duration + this._extraTime - elapsed);

      if (timeLeft <= 10 && timeLeft > 0 && timeLeft !== this._lastTickSecond) {
        this._lastTickSecond = timeLeft;
        this.playSound('tick');
      }

      this.setData({ timeLeft });

      if (timeLeft <= 0) {
        this.onTimeUp();
      }
    }, 500);
  },

  clearTimer() {
    if (this._gameTimer) {
      clearInterval(this._gameTimer);
      this._gameTimer = null;
    }
  },

  togglePause() {
    if (this.data.gameState === 'playing') {
      this._pausedElapsed += Math.floor((Date.now() - this._startTime) / 1000);
      this.clearTimer();
      this.setData({ gameState: 'paused' });
    } else if (this.data.gameState === 'paused') {
      this._startTime = Date.now();
      this.startTimer();
      this.setData({ gameState: 'playing' });
    }
  },

  // ========== 时间到 → 续命 ==========

  onTimeUp() {
    this.clearTimer();
    const passed = this.data.score >= this.data.targetScore;
    if (passed) {
      this.endGame();
      return;
    }

    try {
      const canRevive = adManager.canShow(
        this._reviveAd._adUnitId,
        adManager.FREQ_CONFIG.MAX_REVIVE_PER_GAME
      );

      if (canRevive && this.data.reviveUsed < adManager.FREQ_CONFIG.MAX_REVIVE_PER_GAME) {
        this.setData({ showReviveModal: true, gameState: 'paused' });
      } else {
        this.endGame();
      }
    } catch (e) {
      this.endGame();
    }
  },

  onReviveByAd() {
    this.setData({ showAdLoading: true, adType: 'revive' });
    try {
      this._reviveAd.show({
        maxSession: adManager.FREQ_CONFIG.MAX_REVIVE_PER_GAME,
        onReward: () => this.applyRevive(),
        onFail: () => {
          this.setData({ showAdLoading: false, adType: '' });
          wx.showToast({ title: '广告加载失败，请稍后再试', icon: 'none', duration: 2000 });
        },
        onCancel: () => {
          this.setData({ showAdLoading: false, adType: '' });
          this.dismissRevive();
        },
      });
    } catch (e) {
      this.setData({ showAdLoading: false, adType: '' });
      this.applyRevive();
    }
  },

  applyRevive() {
    const reviveUsed = this.data.reviveUsed + 1;
    this._extraTime += REVIVE_EXTRA_TIME;
    this._startTime = Date.now();
    this._pausedElapsed = 0;
    this.startTimer();

    this.setData({
      showReviveModal: false,
      showAdLoading: false,
      adType: '',
      gameState: 'playing',
      reviveUsed,
      timeLeft: this.data.levelInfo.timeLimit + this._extraTime,
    });

    this.playSound('revive');
    this.addScorePop(4, 4, `+${REVIVE_EXTRA_TIME}s`, '#6BCB77');
    wx.showToast({ title: `续命成功！+${REVIVE_EXTRA_TIME}秒`, icon: 'none', duration: 1500 });
  },

  onRefuseRevive() { this.dismissRevive(); },

  dismissRevive() {
    this.setData({ showReviveModal: false, showAdLoading: false, adType: '' });
    this.endGame();
  },

  // ========== 激励视频广告：提示 ==========

  showHint() {
    if (this._animating || this.data.gameState !== 'playing') return;

    if (this.data.hintFreeUsed < 2) {
      this.setData({ hintFreeUsed: this.data.hintFreeUsed + 1 });
      this.doShowHint();
      return;
    }

    try {
      const canShowAd = adManager.canShow(
        this._hintAd._adUnitId,
        adManager.FREQ_CONFIG.MAX_HINT_PER_GAME
      );

      if (!canShowAd) {
        this.doShowHint();
        return;
      }

      wx.showModal({
        title: '查看提示',
        content: '观看一段视频即可获得提示',
        confirmText: '看视频',
        cancelText: '算了',
        success: (res) => { if (res.confirm) this.showHintAd(); },
      });
    } catch (e) {
      this.doShowHint();
    }
  },

  showHintAd() {
    this.setData({ showAdLoading: true, adType: 'hint' });
    try {
      this._hintAd.show({
        maxSession: adManager.FREQ_CONFIG.MAX_HINT_PER_GAME,
        onReward: () => {
          this.setData({ showAdLoading: false, adType: '' });
          this.doShowHint();
        },
        onFail: () => {
          this.setData({ showAdLoading: false, adType: '' });
          this.doShowHint();
        },
        onCancel: () => { this.setData({ showAdLoading: false, adType: '' }); },
      });
    } catch (e) {
      this.setData({ showAdLoading: false, adType: '' });
      this.doShowHint();
    }
  },

  doShowHint() {
    const hint = engine.findHint(this._board);
    if (hint) {
      this.setData({
        hintCells: [{ r: hint.r1, c: hint.c1 }, { r: hint.r2, c: hint.c2 }],
        selectedCell: null,
      });
      setTimeout(() => {
        if (this.data.hintCells) this.setData({ hintCells: null });
      }, 3000);
    }
  },

  // ========== 道具系统 ==========

  togglePropPanel() {
    this.setData({ showPropPanel: !this.data.showPropPanel });
  },

  closePropPanel() {
    this.setData({ showPropPanel: false, propMode: '' });
  },

  /**
   * 使用道具
   */
  onUseProp(e) {
    const { propId } = e.currentTarget.dataset;
    if (this._animating || this.data.gameState !== 'playing') return;

    if (!props.canUse(propId)) {
      // 道具不足，提示看广告获取
      wx.showModal({
        title: '道具不足',
        content: `观看视频可以获得 ${props.getPropDef(propId).name}`,
        confirmText: '看视频',
        cancelText: '取消',
        success: (res) => {
          if (res.confirm) this.watchAdForProp(propId);
        },
      });
      return;
    }

    if (propId === 'shuffle') {
      this.useShuffle();
    } else if (propId === 'addTime') {
      this.useAddTime();
    } else if (propId === 'bombHammer') {
      // 进入选择目标模式
      this.setData({ propMode: 'bombHammer', selectedCell: null, hintCells: null });
      wx.showToast({ title: '请点击要炸毁的位置', icon: 'none', duration: 1500 });
    } else if (propId === 'rainbowHammer') {
      this.setData({ propMode: 'rainbowHammer', selectedCell: null, hintCells: null });
      wx.showToast({ title: '请点击要消除颜色的方块', icon: 'none', duration: 1500 });
    } else if (propId === 'undoStep') {
      this.useUndo();
    }
  },

  /**
   * 观看广告获取道具
   */
  watchAdForProp(propId) {
    const propAd = adManager.getRewardedAd('hint'); // 复用提示广告位
    this.setData({ showAdLoading: true, adType: 'prop' });
    try {
      propAd.show({
        onReward: () => {
          props.addProp(propId, 1);
          this.setData({
            showAdLoading: false,
            adType: '',
            propInventory: props.getInventory(),
          });
          wx.showToast({ title: `获得 ${props.getPropDef(propId).name}！`, icon: 'none' });
        },
        onFail: () => {
          this.setData({ showAdLoading: false, adType: '' });
          // 开发环境兜底
          props.addProp(propId, 1);
          this.setData({ propInventory: props.getInventory() });
        },
        onCancel: () => {
          this.setData({ showAdLoading: false, adType: '' });
        },
      });
    } catch (e) {
      this.setData({ showAdLoading: false, adType: '' });
      props.addProp(propId, 1);
      this.setData({ propInventory: props.getInventory() });
    }
  },

  /** 洗牌道具 */
  useShuffle() {
    if (!props.useProp('shuffle')) return;
    this._board = engine.shuffleBoard(this._board);
    const newCells = engine.boardToRenderList(this._board);
    this.setData({
      cells: newCells,
      propInventory: props.getInventory(),
      selectedCell: null,
      hintCells: null,
      showPropPanel: false,
    });
    this._prevCellsList = newCells;
    this.playSound('swap');
    wx.showToast({ title: '洗牌完成！', icon: 'none', duration: 1000 });
  },

  /** 加时道具 */
  useAddTime() {
    if (!props.useProp('addTime')) return;
    this._extraTime += 10;
    this.setData({
      timeLeft: this.data.timeLeft + 10,
      propInventory: props.getInventory(),
      showPropPanel: false,
    });
    this.playSound('revive');
    this.addScorePop(4, 4, '+10s', '#6BCB77');
    wx.showToast({ title: '加时 10 秒！', icon: 'none', duration: 1000 });
  },

  /** 悔棋道具 */
  useUndo() {
    if (this._undoStack.length === 0) {
      wx.showToast({ title: '没有可撤销的操作', icon: 'none' });
      return;
    }
    if (!props.useProp('undoStep')) return;

    const lastState = this._undoStack.pop();
    this._board = lastState.board;
    const newCells = engine.boardToRenderList(this._board);
    this.setData({
      cells: newCells,
      score: lastState.score,
      totalEliminated: lastState.totalEliminated,
      moves: lastState.moves,
      propInventory: props.getInventory(),
      selectedCell: null,
      hintCells: null,
      showPropPanel: false,
    });
    this._prevCellsList = newCells;
    this.playSound('swap');
    wx.showToast({ title: '已撤销！', icon: 'none', duration: 1000 });
  },

  /** 保存当前状态用于悔棋 */
  _saveUndoState() {
    // 只保留最近一步
    this._undoStack = [{
      board: this._board.map(row => row.map(cell => ({ ...cell }))),
      score: this.data.score,
      totalEliminated: this.data.totalEliminated,
      moves: this.data.moves,
    }];
  },

  /**
   * 道具目标选择（炸弹锤/彩虹锤点击目标方块）
   */
  onPropTargetTap(targetData) {
    if (this._animating || this.data.gameState !== 'playing') return;
    // 兼容两种调用方式：e.currentTarget.dataset 或直接的 {r, c} 对象
    const r = targetData.r !== undefined ? targetData.r : targetData.currentTarget?.dataset?.r;
    const c = targetData.c !== undefined ? targetData.c : targetData.currentTarget?.dataset?.c;
    if (r === undefined || c === undefined) return;

    const { propMode } = this.data;

    if (propMode === 'bombHammer') {
      this.useBombHammerAt(r, c);
    } else if (propMode === 'rainbowHammer') {
      this.useRainbowHammerAt(r, c);
    }
  },

  /** 炸弹锤 */
  useBombHammerAt(r, c) {
    if (engine.isStone(this._board[r][c])) {
      wx.showToast({ title: '不能对石头使用', icon: 'none' });
      return;
    }
    if (!props.useProp('bombHammer')) return;

    const eliminated = engine.useBombHammer(this._board, r, c);

    const elimSet = {};
    for (const key of eliminated) elimSet[key.replace(',', '-')] = true;

    this.setData({
      eliminatedSet: elimSet,
      propMode: '',
      propInventory: props.getInventory(),
      showPropPanel: false,
    });

    this.playSound('bomb');
    wx.vibrateLong();

    // 冲击波粒子
    this.addParticles(particles.createShockwaveParticle(r, c));

    const count = engine.removeCells(this._board, eliminated);
    this._sessionEliminated += count;

    const scoreGain = count * 15;
    this.addScorePop(r, c, scoreGain, '#F39C12');

    this.setData({
      score: this.data.score + scoreGain,
      totalEliminated: this.data.totalEliminated + count,
    });

    if (!this.data.levelPassed && this.data.score >= this.data.targetScore) {
      this.setData({ levelPassed: true });
    }

    setTimeout(() => {
      this.setData({ eliminatedSet: {} });
      engine.applyGravity(this._board);
      engine.fillEmpty(this._board);
      const newCells = engine.boardToRenderList(this._board);
      const patch = engine.computeBoardPatch(this._prevCellsList, newCells);
      this.setData(patch);
      this._prevCellsList = newCells;
      this._animating = true;
      this.processChain();
    }, ANIM.ELIMINATE);
  },

  /** 彩虹锤 */
  useRainbowHammerAt(r, c) {
    if (engine.isEmpty(this._board[r][c]) || engine.isStone(this._board[r][c])) {
      wx.showToast({ title: '请选择有颜色的方块', icon: 'none' });
      return;
    }
    if (!props.useProp('rainbowHammer')) return;

    const eliminated = engine.useRainbowHammer(this._board, r, c);

    const elimSet = {};
    for (const key of eliminated) elimSet[key.replace(',', '-')] = true;

    this.setData({
      eliminatedSet: elimSet,
      propMode: '',
      propInventory: props.getInventory(),
      showPropPanel: false,
      specialEffects: [{ type: 'rainbow', r, c }],
    });

    this.playSound('rainbow');
    wx.vibrateLong();

    // 彩虹粒子
    this.addParticles(particles.createSparkleParticles(r, c, 'rainbow'));

    const count = engine.removeCells(this._board, eliminated);
    this._sessionEliminated += count;

    const scoreGain = count * 12;
    this.addScorePop(r, c, scoreGain, '#BB79D6');

    this.setData({
      score: this.data.score + scoreGain,
      totalEliminated: this.data.totalEliminated + count,
      specialEffects: [],
    });

    if (!this.data.levelPassed && this.data.score >= this.data.targetScore) {
      this.setData({ levelPassed: true });
    }

    setTimeout(() => {
      this.setData({ eliminatedSet: {} });
      engine.applyGravity(this._board);
      engine.fillEmpty(this._board);
      const newCells = engine.boardToRenderList(this._board);
      const patch = engine.computeBoardPatch(this._prevCellsList, newCells);
      this.setData(patch);
      this._prevCellsList = newCells;
      this._animating = true;
      this.processChain();
    }, ANIM.ELIMINATE);
  },

  /** 取消道具选择模式 */
  cancelPropMode() {
    this.setData({ propMode: '' });
  },

  // ========== 游戏结算 ==========

  async endGame() {
    this.clearTimer();
    this._animating = false;

    const passed = this.data.score >= this.data.targetScore;
    if (passed) {
      engine.unlockNextLevel(this._level);
      this.playSound('win');
      wx.vibrateLong();
      this.setData({ confetti: particles.createConfettiParticles(35) });
    } else {
      this.playSound('fail');
      wx.vibrateShort({ type: 'heavy' });
    }

    this.setData({ gameState: 'ended', levelPassed: passed });

    try {
      storage.recordGameResult({
        score: this.data.score,
        level: this._level,
        eliminated: this.data.totalEliminated,
        maxCombo: this.data.maxCombo,
        moves: this.data.moves,
        passed,
      });
    } catch (e) {}

    try {
      const newAchievements = achievements.updateStats({
        totalEliminated: this.data.totalEliminated,
        maxComboEver: this.data.maxCombo,
        stripesCreated: this._sessionSpecials.stripes,
        bombsCreated: this._sessionSpecials.bombs,
        rainbowsCreated: this._sessionSpecials.rainbows,
        maxLevel: passed ? this._level + 1 : this._level,
        totalScore: this.data.score,
        shareCount: 0,
      });

      if (newAchievements.length > 0) {
        this.showAchievementNotification(newAchievements[0]);
      }
    } catch (e) {}

    await this.delay(passed ? 2000 : 800);

    // 计算星级
    const stars = this._calculateStars(this.data.score, this._level);

    try {
      const result = await submitScore(this.gameId, this.data.score);
      wx.redirectTo({
        url: `/pages/result/result?score=${this.data.score}&best=${result.bestScore || this.data.score}&rank=${result.rank || 0}&gameId=${this.gameId}&eliminated=${this.data.totalEliminated}&maxCombo=${this.data.maxCombo}&moves=${this.data.moves}&level=${this._level}&passed=${passed ? 1 : 0}&reviveUsed=${this.data.reviveUsed}&stars=${stars}&cs=${this.data.challengeScore}&cn=${encodeURIComponent(this.data.challengerName)}`,
      });
    } catch (err) {
      wx.redirectTo({
        url: `/pages/result/result?score=${this.data.score}&best=${storage.getBestScore(this._level)}&rank=0&gameId=${this.gameId}&eliminated=${this.data.totalEliminated}&maxCombo=${this.data.maxCombo}&moves=${this.data.moves}&level=${this._level}&passed=${passed ? 1 : 0}&reviveUsed=${this.data.reviveUsed}&stars=${stars}&cs=${this.data.challengeScore}&cn=${encodeURIComponent(this.data.challengerName)}`,
      });
    }
  },

  _calculateStars(score, level) {
    const levelInfo = engine.getLevel(level);
    const target = levelInfo.targetScore;
    if (score >= target * 2) return 3;
    if (score >= target * 1.5) return 2;
    if (score >= target) return 1;
    return 0;
  },

  showAchievementNotification(achievement) {
    wx.showToast({
      title: `🏆 解锁成就: ${achievement.name}`,
      icon: 'none',
      duration: 2500,
    });
  },

  // ========== 触摸交互 — Overlay 统一处理滑动交换 + 点击选中 ==========

  /**
   * Overlay catchtouchstart — 通过坐标计算识别起始格子
   * 全尺寸 overlay 确保真机上 touchmove 不被系统截获
   */
  onOverlayTouchStart(e) {
    if (this._animating || this.data.gameState !== 'playing') return;
    if (!e.touches || !e.touches.length) return;

    // 如果棋盘位置尚未计算，尝试异步计算后放弃本次触摸（下次触摸生效）
    if (!this._boardRect) {
      this._computeBoardRect();
      return;
    }

    const touch = e.touches[0];
    const cell = this._posToCell(touch.pageX, touch.pageY);
    if (!cell) return;

    const { r, c } = cell;

    // 道具模式
    if (this.data.propMode) {
      this.onPropTargetTap({ r, c });
      return;
    }

    // 检查格子是否为空或石头
    if (!this._board || !this._board[r] || !this._board[r][c]) return;
    if (engine.isEmpty(this._board[r][c]) || engine.isStone(this._board[r][c])) return;

    this._touchStart = {
      r,
      c,
      x: touch.pageX,
      y: touch.pageY,
      time: Date.now(),
    };
    this._swiping = false;

    // 设置滑动起始状态（selectedCell 由 handleTap 在 touchend 中设置）
    this.setData({
      hintCells: null,
      swipeFrom: { r, c },
      swipeOffsetX: 0,
      swipeOffsetY: 0,
    });
  },

  /**
   * Overlay catchtouchmove — 实时追踪手指偏移，宝石跟随移动
   * overlay 全尺寸覆盖，catch 阻止系统手势截获
   */
  onOverlayTouchMove(e) {
    if (!this._touchStart || this._animating || this.data.gameState !== 'playing') return;
    if (this.data.propMode) return;
    if (!e.touches || !e.touches.length) return;

    const touch = e.touches[0];
    const dx = touch.pageX - this._touchStart.x; // px
    const dy = touch.pageY - this._touchStart.y; // px

    // px → rpx 转换
    const pxToRpx = this._pxToRpx || 2;
    const dxRpx = dx * pxToRpx;
    const dyRpx = dy * pxToRpx;

    // 限制最大偏移为 1 格
    const maxOffset = this._cellSizeRpx || 85;
    const clampX = Math.max(-maxOffset, Math.min(maxOffset, dxRpx));
    const clampY = Math.max(-maxOffset, Math.min(maxOffset, dyRpx));

    // 判断是否进入了滑动模式（8px 阈值）
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
      this._swiping = true;

      // 只沿主轴方向偏移
      if (Math.abs(dxRpx) > Math.abs(dyRpx)) {
        // 水平滑动
        this.setData({ swipeOffsetX: clampX, swipeOffsetY: 0 });
      } else {
        // 垂直滑动
        this.setData({ swipeOffsetX: 0, swipeOffsetY: clampY });
      }
    }
  },

  /**
   * Overlay catchtouchend — 判断滑动方向或点击
   */
  onOverlayTouchEnd(e) {
    if (!this._touchStart || this._animating || this.data.gameState !== 'playing') return;
    if (this.data.propMode) return;

    const startR = this._touchStart.r;
    const startC = this._touchStart.c;

    let dx = 0, dy = 0;
    if (e.changedTouches && e.changedTouches.length) {
      dx = e.changedTouches[0].pageX - this._touchStart.x;
      dy = e.changedTouches[0].pageY - this._touchStart.y;
    }

    // 清理滑动状态
    this._touchStart = null;
    this.setData({ swipeFrom: null, swipeOffsetX: 0, swipeOffsetY: 0 });

    const threshold = 15;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (absDx > threshold || absDy > threshold) {
      // === 滑动交换 ===
      let targetR = startR, targetC = startC;
      if (absDx > absDy) {
        targetC += dx > 0 ? 1 : -1;
      } else {
        targetR += dy > 0 ? 1 : -1;
      }

      if (Number.isNaN(targetR) || Number.isNaN(targetC) ||
          targetR < 0 || targetR >= engine.ROWS || targetC < 0 || targetC >= engine.COLS) {
        this.setData({ selectedCell: null });
        return;
      }

      // 取消选中，直接交换
      this.trySwap(startR, startC, targetR, targetC);
    } else {
      // === 点击操作 ===
      this.handleTap(startR, startC);
    }
  },

  /**
   * Overlay 触摸取消
   */
  onOverlayTouchCancel() {
    this._touchStart = null;
    this._swiping = false;
    // 只清除滑动状态，保留 selectedCell
    this.setData({ swipeFrom: null, swipeOffsetX: 0, swipeOffsetY: 0 });
  },

  /**
   * 点击操作 — 选中 + 交换
   */
  handleTap(r, c) {
    const { selectedCell } = this.data;

    if (!selectedCell) {
      // 首次选中
      this.setData({ selectedCell: { r, c }, hintCells: null, shakeCell: null });
      this.playSound('select');
      wx.vibrateShort({ type: 'light' });
      return;
    }

    if (selectedCell.r === r && selectedCell.c === c) {
      // 再次点击同一格子，取消选中
      this.setData({ selectedCell: null });
      return;
    }

    const dr = Math.abs(selectedCell.r - r);
    const dc = Math.abs(selectedCell.c - c);

    if ((dr === 1 && dc === 0) || (dr === 0 && dc === 1)) {
      // 点击了相邻格子，交换
      this.trySwap(selectedCell.r, selectedCell.c, r, c);
    } else {
      // 点击了非相邻格子，改为选中新的
      this.setData({ selectedCell: { r, c } });
      this.playSound('select');
      wx.vibrateShort({ type: 'light' });
    }
  },

  // ========== 核心交换逻辑 ==========

  async trySwap(r1, c1, r2, c2) {
    if (this._animating) return;
    this._animating = true;
    this.setData({ selectedCell: null, hintCells: null, shakeCell: null });

    const cell1 = this._board[r1][c1];
    const cell2 = this._board[r2][c2];

    const isRainbowSwap = (cell1.special === 'rainbow' || cell2.special === 'rainbow')
      && !(cell1.special === 'rainbow' && cell2.special === 'rainbow');

    if (isRainbowSwap) {
      await this.handleRainbowSwap(r1, c1, r2, c2);
      return;
    }

    if (!engine.isSwapValid(this._board, r1, c1, r2, c2)) {
      this.setData({ shakeCell: { r: r1, c: c1 } });
      this.playSound('invalid');
      wx.vibrateShort({ type: 'medium' });
      setTimeout(() => {
        this.setData({ shakeCell: null });
        this._animating = false;
      }, ANIM.SHAKE);
      return;
    }

    // 保存悔棋状态
    this._saveUndoState();

    engine.swap(this._board, r1, c1, r2, c2);
    this._comboCount = 0;
    this.playSound('swap');

    const newCells = engine.boardToRenderList(this._board);
    const patch = engine.computeBoardPatch(this._prevCellsList, newCells);
    patch.moves = this.data.moves + 1;
    this.setData(patch);
    this._prevCellsList = newCells;

    await this.delay(ANIM.SWAP);
    await this.processChain();
  },

  async handleRainbowSwap(r1, c1, r2, c2) {
    const rainbowCell = this._board[r1][c1].special === 'rainbow'
      ? { r: r1, c: c1 } : { r: r2, c: c2 };
    const targetR = rainbowCell.r === r1 ? r2 : r1;
    const targetC = rainbowCell.c === c1 ? c2 : c1;

    this._saveUndoState();

    engine.swap(this._board, r1, c1, r2, c2);
    const newCells = engine.boardToRenderList(this._board);
    const patch = engine.computeBoardPatch(this._prevCellsList, newCells);
    patch.moves = this.data.moves + 1;
    this.setData(patch);
    this._prevCellsList = newCells;
    this.playSound('rainbow');

    this._sessionSpecials.rainbows = (this._sessionSpecials.rainbows || 0);
    achievements.updateStats({ rainbowsCreated: 1 });

    await this.delay(ANIM.SWAP);

    const eliminated = engine.triggerRainbowSwap(this._board, rainbowCell.r, rainbowCell.c, targetR, targetC);

    this.setData({ specialEffects: [{ type: 'rainbow', r: rainbowCell.r, c: rainbowCell.c }] });

    const sparklePs = particles.createSparkleParticles(rainbowCell.r, rainbowCell.c, 'rainbow');
    this.addParticles(sparklePs);

    const elimSet = {};
    for (const key of eliminated) elimSet[key.replace(',', '-')] = true;
    this.setData({ eliminatedSet: elimSet, combo: 1 });

    await this.delay(ANIM.ELIMINATE);

    // 处理障碍
    const { brokenIce, brokenChain } = engine.processObstacles(this._board, eliminated);
    this._showObstacleEffects(brokenIce, brokenChain);

    const count = engine.removeCells(this._board, eliminated);
    const scoreGain = count * 10 * 2;
    this.addScorePop(rainbowCell.r, rainbowCell.c, scoreGain, '#BB79D6');

    this.spawnEliminationParticles(eliminated);

    this._sessionEliminated += count;

    this.setData({
      score: this.data.score + scoreGain,
      totalEliminated: this.data.totalEliminated + count,
      eliminatedSet: {},
      specialEffects: [],
      combo: 0,
    });

    engine.applyGravity(this._board);
    engine.fillEmpty(this._board);
    await this.delay(ANIM.FALL);

    const updatedCells = engine.boardToRenderList(this._board);
    const patch2 = engine.computeBoardPatch(this._prevCellsList, updatedCells);
    this.setData(patch2);
    this._prevCellsList = updatedCells;

    await this.processChain();
  },

  // ========== 消除链处理 ==========

  async processChain() {
    let hasMatch = engine.findAllMatches(this._board).length > 0;

    while (hasMatch) {
      const matches = engine.findAllMatches(this._board);
      if (matches.length === 0) break;

      this._comboCount++;

      const { specialCells, matchedSet } = engine.analyzeMatches(matches);
      const { extraCells, specialEffects } = engine.triggerSpecials(this._board, new Set(matchedSet));
      const allEliminated = new Set([...matchedSet, ...extraCells]);

      const elimSet = {};
      for (const key of allEliminated) elimSet[key.replace(',', '-')] = true;

      if (this._comboCount >= 2) {
        this.setData({ glowEffect: particles.createGlowEffect(this._comboCount)[0] });
      }

      // 屏幕震动 — 连击≥3时触发
      if (this._comboCount >= 3) {
        this.setData({ screenShake: true });
        setTimeout(() => { this.setData({ screenShake: false }); }, 300);
      }

      this.setData({
        eliminatedSet: elimSet,
        combo: this._comboCount,
        specialEffects,
      });

      if (specialEffects.some(e => e.type === 'bomb' || e.type === 'rainbow')) {
        this.playSound('bomb');
        wx.vibrateLong();
        for (const fx of specialEffects) {
          this.addParticles(particles.createShockwaveParticle(fx.r, fx.c));
        }
      } else if (this._comboCount >= 4) {
        this.playSound('combo_big');
        wx.vibrateLong();
      } else if (this._comboCount > 1) {
        this.playSound('combo');
        wx.vibrateShort({ type: 'heavy' });
      } else {
        this.playSound('match');
      }

      await this.delay(ANIM.ELIMINATE);

      // 处理障碍
      const { brokenIce, brokenChain } = engine.processObstacles(this._board, allEliminated);
      this._showObstacleEffects(brokenIce, brokenChain);

      const eliminated = engine.removeCells(this._board, allEliminated);

      this.spawnEliminationParticles(allEliminated);

      for (const sp of specialCells) {
        const match = matches.find(m => m.cells.some(c => c.r === sp.r && c.c === sp.c));
        const type = match ? match.type : 0;
        this._board[sp.r][sp.c] = engine.makeCell(type, sp.special);

        if (sp.special === 'line_h' || sp.special === 'line_v') {
          this._sessionSpecials.stripes++;
          this.addParticles(particles.createSparkleParticles(sp.r, sp.c, 'stripe'));
        } else if (sp.special === 'bomb') {
          this._sessionSpecials.bombs++;
          this.addParticles(particles.createSparkleParticles(sp.r, sp.c, 'bomb'));
        } else if (sp.special === 'rainbow') {
          this._sessionSpecials.rainbows++;
          this.addParticles(particles.createSparkleParticles(sp.r, sp.c, 'rainbow'));
        }
      }

      const comboMultiplier = Math.min(this._comboCount, 5);
      const specialBonus = specialEffects.length * 50;
      const scoreGain = eliminated * 10 * comboMultiplier + specialBonus;

      this._sessionEliminated += eliminated;

      const centerCell = this.getCenterCell(allEliminated);
      const popColor = specialEffects.length > 0 ? '#BB79D6' : '#FFE66D';
      this.addScorePop(centerCell.r, centerCell.c, scoreGain, popColor);

      this.setData({
        score: this.data.score + scoreGain,
        totalEliminated: this.data.totalEliminated + eliminated,
        maxCombo: Math.max(this.data.maxCombo, this._comboCount),
        eliminatedSet: {},
        specialEffects: [],
        glowEffect: null,
      });

      if (!this.data.levelPassed && this.data.score >= this.data.targetScore) {
        this.setData({ levelPassed: true });
      }

      engine.applyGravity(this._board);
      engine.fillEmpty(this._board);

      await this.delay(ANIM.FALL);

      const newCells = engine.boardToRenderList(this._board);
      const patch = engine.computeBoardPatch(this._prevCellsList, newCells);
      this.setData(patch);
      this._prevCellsList = newCells;

      hasMatch = engine.findAllMatches(this._board).length > 0;
    }

    if (this._comboCount >= 2) {
      const labels = ['', '', 'Good!', 'Great!', 'Excellent!', 'Amazing!'];
      const comboText = labels[Math.min(this._comboCount, 5)] || 'Incredible!';
      const comboColor = this._comboCount >= 5 ? '#FF6B6B' : this._comboCount >= 4 ? '#FFE66D' : '#6BCB77';
      this.setData({
        comboLabel: { text: comboText, color: comboColor },
      });
      setTimeout(() => {
        this.setData({ comboLabel: null });
      }, 900);
    }

    this.setData({ combo: 0 });
    this._animating = false;
    this.checkDeadlock();
  },

  // ========== 障碍特效 ==========

  _showObstacleEffects(brokenIce, brokenChain) {
    if (brokenIce.size > 0) {
      const iceCells = {};
      for (const key of brokenIce) iceCells[key.replace(',', '-')] = true;
      this.setData({ brokenIceCells: iceCells });
      this.playSound('match');
      setTimeout(() => {
        this.setData({ brokenIceCells: {} });
      }, 400);
    }
    if (brokenChain.size > 0) {
      const chainCells = {};
      for (const key of brokenChain) chainCells[key.replace(',', '-')] = true;
      this.setData({ brokenChainCells: chainCells });
      this.playSound('match');
      setTimeout(() => {
        this.setData({ brokenChainCells: {} });
      }, 400);
    }
  },

  // ========== 粒子特效 ==========

  spawnEliminationParticles(positions) {
    const allPs = [];
    for (const key of positions) {
      const [r, c] = key.split(',').map(Number);
      const cell = this._board[r] && this._board[r][c];
      const type = cell && cell.type >= 0 ? cell.type : Math.floor(Math.random() * 6);
      const ps = particles.createBurstParticles(r, c, type, 6);
      allPs.push(...ps);
    }
    const limitedPs = allPs.slice(0, 60);
    this.addParticles(limitedPs);
  },

  addParticles(newParticles) {
    if (newParticles.length === 0) return;
    const existing = this.data.particles;
    const current = existing.length > 30 ? existing.slice(-15) : existing;
    this.setData({ particles: current.concat(newParticles) });

    setTimeout(() => {
      const ids = new Set(newParticles.map(p => p.id));
      this.setData({ particles: this.data.particles.filter(p => !ids.has(p.id)) });
    }, ANIM.PARTICLE + 100);
  },

  getCenterCell(positions) {
    let sumR = 0, sumC = 0, count = 0;
    for (const key of positions) {
      const [r, c] = key.split(',').map(Number);
      sumR += r; sumC += c; count++;
    }
    return { r: Math.round(sumR / count), c: Math.round(sumC / count) };
  },

  // ========== 飘字 ==========

  addScorePop(r, c, score, color) {
    const id = ++this._popIdCounter;
    const text = typeof score === 'number' ? `+${score}` : score;
    // 连击越高字越大
    const fontSize = this._comboCount >= 4 ? 48 : this._comboCount >= 2 ? 42 : 36;
    const pop = { id, r, c, text, color, fontSize };
    const scorePops = this.data.scorePops.concat(pop);
    this.setData({ scorePops });

    setTimeout(() => {
      this.setData({ scorePops: this.data.scorePops.filter(p => p.id !== id) });
    }, ANIM.SCORE_POP);
  },

  // ========== 工具 ==========

  checkDeadlock() {
    if (!engine.hasValidMoves(this._board)) {
      wx.showModal({
        title: '无可用移动',
        content: '棋盘已无可用移动，将重新洗牌',
        showCancel: false,
        confirmText: '继续',
        success: () => {
          this._board = engine.shuffleBoard(this._board);
          const newCells = engine.boardToRenderList(this._board);
          this.setData({ cells: newCells });
          this._prevCellsList = newCells;
        },
      });
    }
  },

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  },

  // ========== 社交分享 ==========

  onShareAppMessage() {
    const { score, level } = this.data;
    try {
      achievements.updateStats({ shareCount: 1 });
    } catch (e) {}

    // 带挑战分数的分享
    return {
      title: `开心消消乐第${level}关${score}分，你能超过我吗？`,
      path: `/pages/game/game?id=${this.gameId}&level=${this._level}&cs=${score}&cn=${encodeURIComponent('我')}`,
    };
  },
});
