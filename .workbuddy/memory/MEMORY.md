# Project Memory

## 项目信息
- **类型**：游戏类微信小程序 - 开心消消乐（三消游戏）
- **技术栈**：原生 WXML/WXSS/JS + 微信云开发
- **目标**：2 周内快速上线 MVP

## 架构决策
- 使用微信云开发（云函数 + 云数据库）避免后端运维，加速上线
- 深色游戏风格 UI 设计体系，CSS 变量驱动
- 社交裂变为核心增长策略：结果页分享挑战、排行榜对比
- 使用 WeUI 扩展库 (useExtendedLib) 减少包体积
- 本地数据持久化层 (storage.js) 作为云端不可用时的降级方案
- `__usePrivacyCheck__: true` 隐私检查声明（审核必需）
- **cloud.js 懒初始化**：db/command 不在模块级创建，通过 isCloudAvailable() 安全检测，确保无云环境也不崩溃

## 游戏引擎 v2 (utils/game-engine.js)
- 8×8 棋盘，6 种宝石颜色
- 数据结构：cell = { type, special }
- 特殊方块：4连→条纹(line_h/line_v)、L/T→炸弹(bomb)、5连→彩虹(rainbow)
- 特殊方块连锁触发 + computeBoardPatch 差异更新
- 50关关卡系统：目标分数递增、时间递减

## 游戏交互 v5→v4 (pages/game/game.js)
- 点击选中/滑动交换两种操作
- **v4 关键架构（Overlay 方案 — 真机兼容）**：
  - 全尺寸透明 `.touch-overlay` 覆盖棋盘（board-wrapper 内，z-index:20）
  - overlay 上 catchtouchstart/move/end/cancel — 大元素确保真机 catchtouchmove 可靠触发
  - `_posToCell(x,y)` 基于 `_boardRect`（boundingClientRect）映射触摸坐标→格子行列
  - `_computeBoardRect()` 在 startGame 后 setTimeout 100ms 调用，确保棋盘渲染后再计算
  - touchstart 不设置 selectedCell（避免 touchend 的 handleTap 反选同一格子）
  - selectedCell 由 handleTap 在 touchend 中设置
- **粒子特效系统** (utils/particles.js)：消除碎片、特殊方块闪光、炸弹冲击波、连击边缘发光、通关撒花
- 得分飘字动画 + 特殊方块特效
- 合成音效系统 + 成就检测 + 新手引导 + 隐私弹窗
- 续命广告(2次/局) + 提示广告(前2次免费) + 倒计时tick音效
- 全流程 try-catch 错误保护，广告失败自动兜底

## v5 新增模块
- **privacy.js** - 隐私合规管理：隐私协议弹窗、API授权前置检查、版本化同意记录
- **particles.js** - 粒子特效系统：burst碎片/sparkle闪光/confetti撒花/shockwave冲击波/glow发光
- **daily-challenge.js** - 每日挑战：种子随机确定性棋盘、限定步数/限时模式、加成倍率、奖励领取
- **analytics.js** - 数据分析埋点：6大分类(system/game/social/ad/retention/funnel)、批量云函数上报、离线缓存补发
- **插屏广告** - ad-manager.js 新增 InterstitialAd 类，通关后自动展示

## 新增页面
- **daily-challenge** - 每日挑战页：规则展示、结果统计、奖励领取

## 新增组件
- **privacy-popup** - 隐私协议弹窗：个人信息/游戏数据/广告服务说明，同意/拒绝按钮

## 关键配置更新
- app.json: `__usePrivacyCheck__: true`
- app.js: 集成 analytics.init() + 全局错误处理（onError/onPageNotFound/onUnhandledRejection）
- result.js: 通关后自动展示插屏广告 + 埋点
- index.js: 每日挑战入口卡片 + 埋点

## 已完成
- [x] 完整项目结构和所有页面/组件/云函数代码
- [x] 特殊方块系统（条纹/炸弹/彩虹）
- [x] setData 性能优化（computeBoardPatch 差异更新）
- [x] 得分飘字动画
- [x] 关卡目标系统（50关递增难度）
- [x] 激励视频广告系统（续命/提示/双倍得分）
- [x] Banner 广告（首页/个人中心）
- [x] 插屏广告（通关后自动展示）
- [x] 合成音效系统（无需外部音频文件）
- [x] 每日签到系统（7天周期递增奖励）
- [x] 成就系统（22个成就6大类）
- [x] 新手引导（6步遮罩式）
- [x] Canvas分享卡片
- [x] 本地数据持久化层
- [x] 排行榜本地兜底
- [x] 个人中心全面升级（签到+成就+统计）
- [x] **隐私合规弹窗与授权流程**
- [x] **粒子特效系统（5种特效）**
- [x] **每日挑战模式（确定性棋盘+限定步数）**
- [x] **数据分析埋点系统（6分类+漏斗）**
- [x] **插屏广告（关卡间）**
- [x] **全局错误处理与白屏防护**
- [x] **云开发懒初始化 + 无云环境降级（cloud.js/services/game.js/app.js/analytics.js/profile.js）**

## 待办
- [ ] 替换 AD_UNIT_IDS 中的占位符为真实广告位 ID
- [ ] 替换 project.config.json 中的 appid 为正式 appid
- [ ] 替换 app.js 中的云开发环境 ID
- [ ] 部署云函数并执行 db-init
- [ ] 在云开发控制台设置集合权限
- [ ] tabBar 图标替换为正式设计稿图标
- [ ] 开通流量主（需累计独立访客 UV >= 1000）
