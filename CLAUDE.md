# 游戏中心微信小程序

开心消消乐（三消游戏）- 微信小程序 + 微信云开发

## 技术栈

- **前端**：微信小程序原生（WXML + WXSS + JavaScript）
- **后端**：微信云开发（云函数 + 云数据库）
- **UI 库**：WeUI（微信官方扩展库）
- **运行时**：Node.js（云函数侧）
- **包管理**：npm（仅 cloudfunctions/ 子目录）

## 项目结构

```
├── miniprogram/              # 小程序前端代码
│   ├── app.js                # 应用入口
│   ├── app.json              # 应用配置
│   ├── app.wxss              # 全局样式
│   ├── pages/                # 主包页面
│   │   ├── index/            # 首页
│   │   ├── game/             # 游戏页
│   │   ├── rank/             # 排行榜
│   │   ├── result/           # 结果页
│   │   └── profile/          # 个人中心
│   ├── components/           # 公共组件
│   │   ├── game-card/        # 游戏卡片
│   │   ├── modal/            # 弹窗
│   │   ├── share-button/     # 分享按钮
│   │   └── privacy-popup/    # 隐私弹窗
│   ├── utils/                # 工具模块
│   │   ├── game-engine.js    # 游戏引擎（8×8棋盘）
│   │   ├── cloud.js          # 云开发懒初始化
│   │   ├── analytics.js      # 数据埋点
│   │   ├── particles.js      # 粒子特效
│   │   ├── audio.js          # 合成音效
│   │   └── ...
│   ├── services/             # 业务服务
│   └── styles/               # 样式变量
├── cloudfunctions/           # 云函数
│   ├── game-api/             # 游戏核心 API
│   ├── login/                # 登录
│   ├── rank/                 # 排行榜
│   ├── share/                # 分享
│   └── db-init/              # 数据库初始化
├── scripts/                  # 本地脚本
└── project.config.json       # 微信开发者工具配置
```

## 常用命令

```bash
# 安装云函数依赖
cd cloudfunctions/game-api && npm install
cd cloudfunctions/login && npm install
cd cloudfunctions/rank && npm install
cd cloudfunctions/share && npm install
cd cloudfunctions/db-init && npm install
```

> 注意：该小程序使用微信开发者工具进行编译和预览，无独立 CLI 构建命令。

## 架构要点

- **游戏引擎**: 8×8 棋盘，6 种宝石，支持条纹/炸弹/彩虹特殊方块
- **数据层**: 云数据库优先，本地 storage 降级兜底
- **云开发**: 懒初始化模式，无云环境不崩溃
- **性能**: computeBoardPatch 差异更新，避免全量 setData
- **广告**: 激励视频 + Banner + 插屏，广告失败自动兜底
- **隐私合规**: `__usePrivacyCheck__: true`，全流程授权管理

## 代码规范

- 使用 `const` / `let`（不使用 `var`）
- 函数名使用 camelCase
- 组件名使用 kebab-case
- 样式变量集中定义在 `styles/variables.wxss`
- 云函数返回统一格式：`{ code, data, message }`
