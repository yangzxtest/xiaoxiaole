/**
 * utils/game-engine.js - 开心消消乐游戏引擎 v3
 * 纯逻辑层，不涉及任何 UI 和 setData
 *
 * 棋盘数据结构升级：
 * board[r][c] = {
 *   type: 0~5 | -1,                   // 方块颜色，-1 表示空位
 *   special: 'none'|'line_h'|'line_v'|'bomb'|'rainbow',
 *   obstacle: 'none'|'ice'|'chain'|'stone',   // 障碍类型
 *   iceHP: 0~2,                       // 冰块生命值（被消除1次减1）
 * }
 *
 * 障碍方块：
 * - ice: 冰块，需要相邻方块被消除1次才能击碎（iceHP=1）
 * - chain: 锁链，包裹方块使其不能被交换，需要同色消除来解除
 * - stone: 石头，不可消除、不可交换、不可下落的固定障碍
 *
 * 道具支持：
 * - shuffle: 洗牌
 * - addTime: 加时
 * - bombHammer: 炸弹锤（消除 3×3）
 * - rainbowHammer: 彩虹锤（消除同色）
 * - undoStep: 悔棋
 */

const ROWS = 8;
const COLS = 8;
const TYPES = 6;

const COLORS = [
  { name: 'red',    bg: '#FF6B6B', light: '#FF9B9B' },
  { name: 'blue',   bg: '#4ECDC4', light: '#7EDDD6' },
  { name: 'yellow', bg: '#FFE66D', light: '#FFF09D' },
  { name: 'green',  bg: '#6BCB77', light: '#9BDBA7' },
  { name: 'purple', bg: '#9B59B6', light: '#BB79D6' },
  { name: 'orange', bg: '#F39C12', light: '#F5B74C' },
];

// ========== 方块工具 ==========

function makeCell(type, special = 'none', obstacle = 'none', iceHP = 0) {
  return { type, special, obstacle, iceHP };
}

function isEmpty(cell) {
  return !cell || cell.type < 0;
}

function isSpecial(cell) {
  return cell && cell.special && cell.special !== 'none';
}

function isObstacle(cell) {
  return cell && cell.obstacle && cell.obstacle !== 'none';
}

function isStone(cell) {
  return cell && cell.obstacle === 'stone';
}

function isChained(cell) {
  return cell && cell.obstacle === 'chain';
}

function isIced(cell) {
  return cell && cell.obstacle === 'ice';
}

function isSameColor(a, b) {
  return a.type >= 0 && b.type >= 0 && a.type === b.type;
}

function randomType() {
  return Math.floor(Math.random() * TYPES);
}

// ========== 棋盘创建 ==========

function createBoard(obstaclesMap) {
  const board = [];
  for (let r = 0; r < ROWS; r++) {
    board[r] = [];
    for (let c = 0; c < COLS; c++) {
      const obs = obstaclesMap ? (obstaclesMap[`${r},${c}`] || 'none') : 'none';

      // 石头位置放空，不参与匹配
      if (obs === 'stone') {
        board[r][c] = makeCell(-1, 'none', 'stone');
        continue;
      }

      let type;
      do {
        type = randomType();
      } while (wouldMatch(board, r, c, type));

      if (obs === 'ice') {
        board[r][c] = makeCell(type, 'none', 'ice', 1);
      } else if (obs === 'chain') {
        board[r][c] = makeCell(type, 'none', 'chain');
      } else {
        board[r][c] = makeCell(type);
      }
    }
  }
  return board;
}

function wouldMatch(board, r, c, type) {
  if (c >= 2) {
    const p1 = board[r][c - 1], p2 = board[r][c - 2];
    if (p1 && p2 && p1.type === type && p2.type === type) return true;
  }
  if (r >= 2) {
    const p1 = board[r - 1]?.[c], p2 = board[r - 2]?.[c];
    if (p1 && p2 && p1.type === type && p2.type === type) return true;
  }
  return false;
}

// ========== 交换 ==========

function swap(board, r1, c1, r2, c2) {
  const temp = board[r1][c1];
  board[r1][c1] = board[r2][c2];
  board[r2][c2] = temp;
}

function isSwapValid(board, r1, c1, r2, c2) {
  const dr = Math.abs(r1 - r2);
  const dc = Math.abs(c1 - c2);
  if (!((dr === 1 && dc === 0) || (dr === 0 && dc === 1))) return false;

  const cell1 = board[r1][c1];
  const cell2 = board[r2][c2];

  // 锁链方块不能被交换
  if (isChained(cell1) || isChained(cell2)) return false;
  // 石头不能被交换
  if (isStone(cell1) || isStone(cell2)) return false;

  // 彩虹方块可以和任何相邻方块交换
  if (cell1.special === 'rainbow' || cell2.special === 'rainbow') return true;

  swap(board, r1, c1, r2, c2);
  const matches = findAllMatches(board);
  swap(board, r1, c1, r2, c2);
  return matches.length > 0;
}

// ========== 匹配检测 ==========

/**
 * 查找所有基础匹配（三连及以上）
 * 返回 [{ cells, type, length, direction: 'h'|'v' }]
 */
function findAllMatches(board) {
  const matches = [];

  // 横向扫描
  for (let r = 0; r < ROWS; r++) {
    let c = 0;
    while (c < COLS) {
      const cell = board[r][c];
      if (isEmpty(cell) || isStone(cell)) { c++; continue; }
      let end = c + 1;
      while (end < COLS && !isEmpty(board[r][end]) && !isStone(board[r][end]) && board[r][end].type === cell.type) end++;
      if (end - c >= 3) {
        const cells = [];
        for (let i = c; i < end; i++) cells.push({ r, c: i });
        matches.push({ cells, type: cell.type, length: end - c, direction: 'h' });
      }
      c = end;
    }
  }

  // 纵向扫描
  for (let c = 0; c < COLS; c++) {
    let r = 0;
    while (r < ROWS) {
      const cell = board[r][c];
      if (isEmpty(cell) || isStone(cell)) { r++; continue; }
      let end = r + 1;
      while (end < ROWS && !isEmpty(board[end][c]) && !isStone(board[end][c]) && board[end][c].type === cell.type) end++;
      if (end - r >= 3) {
        const cells = [];
        for (let i = r; i < end; i++) cells.push({ r: i, c });
        matches.push({ cells, type: cell.type, length: end - r, direction: 'v' });
      }
      r = end;
    }
  }

  return matches;
}

/**
 * 分析匹配生成特殊方块
 * 返回 { specialCells: [{r, c, special}], matchedSet: Set<"r,c"> }
 */
function analyzeMatches(matches) {
  const specialCells = [];
  const matchedSet = new Set();

  // 记录所有消除位置
  for (const m of matches) {
    for (const cell of m.cells) {
      matchedSet.add(`${cell.r},${cell.c}`);
    }
  }

  // 按位置分组，看哪些位置被多次匹配（交叉点）
  const cellMatchCount = {};
  const cellDirections = {};
  for (const m of matches) {
    for (const cell of m.cells) {
      const key = `${cell.r},${cell.c}`;
      cellMatchCount[key] = (cellMatchCount[key] || 0) + 1;
      if (!cellDirections[key]) cellDirections[key] = new Set();
      cellDirections[key].add(m.direction);
    }
  }

  // 已被标记生成特殊方块的位置
  const usedPositions = new Set();

  for (const m of matches) {
    // 5 连 → 彩虹
    if (m.length >= 5) {
      const mid = m.cells[Math.floor(m.cells.length / 2)];
      const key = `${mid.r},${mid.c}`;
      if (!usedPositions.has(key)) {
        specialCells.push({ r: mid.r, c: mid.c, special: 'rainbow' });
        usedPositions.add(key);
      }
      continue;
    }

    // 检查交叉匹配（L/T 形）→ 炸弹
    const crossCells = m.cells.filter(cell => {
      const key = `${cell.r},${cell.c}`;
      return cellMatchCount[key] >= 2 && cellDirections[key].size >= 2;
    });

    if (crossCells.length > 0 && m.length >= 3) {
      const pos = crossCells[0];
      const key = `${pos.r},${pos.c}`;
      if (!usedPositions.has(key)) {
        specialCells.push({ r: pos.r, c: pos.c, special: 'bomb' });
        usedPositions.add(key);
        continue;
      }
    }

    // 4 连 → 条纹方块
    if (m.length === 4) {
      let pos = m.cells[1];
      const key = `${pos.r},${pos.c}`;
      if (usedPositions.has(key)) {
        pos = m.cells[2];
      }
      if (!usedPositions.has(`${pos.r},${pos.c}`)) {
        const special = m.direction === 'h' ? 'line_v' : 'line_h';
        specialCells.push({ r: pos.r, c: pos.c, special });
        usedPositions.add(`${pos.r},${pos.c}`);
      }
    }
  }

  return { specialCells, matchedSet };
}

// ========== 障碍方块处理 ==========

/**
 * 处理消除时对障碍的影响
 * - 冰块：相邻方块被消除时，冰块 HP-1，HP=0 时冰块消除
 * - 锁链：该方块参与同色消除时，锁链解除
 * - 石头：不受影响
 * 返回 { brokenIce: Set<"r,c">, brokenChain: Set<"r,c"> }
 */
function processObstacles(board, eliminatedPositions) {
  const brokenIce = new Set();
  const brokenChain = new Set();

  // 处理锁链：被消除的位置如果带有锁链，解除锁链
  for (const key of eliminatedPositions) {
    const [r, c] = key.split(',').map(Number);
    const cell = board[r][c];
    if (cell && isChained(cell)) {
      cell.obstacle = 'none';
      brokenChain.add(key);
    }
  }

  // 处理冰块：检查被消除位置周围的冰块
  const checkedIce = new Set();
  for (const key of eliminatedPositions) {
    const [r, c] = key.split(',').map(Number);
    // 检查上下左右
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [dr, dc] of dirs) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
      const iceKey = `${nr},${nc}`;
      if (checkedIce.has(iceKey)) continue;
      checkedIce.add(iceKey);

      const neighbor = board[nr][nc];
      if (neighbor && isIced(neighbor)) {
        neighbor.iceHP--;
        if (neighbor.iceHP <= 0) {
          neighbor.obstacle = 'none';
          neighbor.iceHP = 0;
          brokenIce.add(iceKey);
        }
      }
    }
  }

  // 被直接消除位置的冰块也消除
  for (const key of eliminatedPositions) {
    const [r, c] = key.split(',').map(Number);
    const cell = board[r][c];
    if (cell && isIced(cell)) {
      cell.obstacle = 'none';
      cell.iceHP = 0;
      brokenIce.add(key);
    }
  }

  return { brokenIce, brokenChain };
}

// ========== 特殊方块触发 ==========

/**
 * 触发特殊方块效果，收集额外需要消除的位置
 * 返回 { extraCells: Set<"r,c">, specialEffects: [{type, r, c}] }
 */
function triggerSpecials(board, eliminatedPositions) {
  const extraCells = new Set();
  const specialEffects = [];
  const processed = new Set();

  const toProcess = [...eliminatedPositions];

  while (toProcess.length > 0) {
    const key = toProcess.shift();
    if (processed.has(key)) continue;
    processed.add(key);

    const [r, c] = key.split(',').map(Number);
    const cell = board[r][c];
    if (!cell || isEmpty(cell)) continue;

    if (cell.special === 'line_h') {
      specialEffects.push({ type: 'line_h', r, c });
      for (let cc = 0; cc < COLS; cc++) {
        const k = `${r},${cc}`;
        if (!eliminatedPositions.has(k)) {
          extraCells.add(k);
          toProcess.push(k);
        }
        eliminatedPositions.add(k);
      }
    } else if (cell.special === 'line_v') {
      specialEffects.push({ type: 'line_v', r, c });
      for (let rr = 0; rr < ROWS; rr++) {
        const k = `${rr},${c}`;
        if (!eliminatedPositions.has(k)) {
          extraCells.add(k);
          toProcess.push(k);
        }
        eliminatedPositions.add(k);
      }
    } else if (cell.special === 'bomb') {
      specialEffects.push({ type: 'bomb', r, c });
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
            const k = `${nr},${nc}`;
            if (!eliminatedPositions.has(k)) {
              extraCells.add(k);
              toProcess.push(k);
            }
            eliminatedPositions.add(k);
          }
        }
      }
    } else if (cell.special === 'rainbow') {
      specialEffects.push({ type: 'rainbow', r, c });
      const targetColor = findMostCommonColor(board, r, c);
      if (targetColor >= 0) {
        for (let rr = 0; rr < ROWS; rr++) {
          for (let cc = 0; cc < COLS; cc++) {
            if (board[rr][cc].type === targetColor) {
              const k = `${rr},${cc}`;
              if (!eliminatedPositions.has(k)) {
                extraCells.add(k);
                toProcess.push(k);
              }
              eliminatedPositions.add(k);
            }
          }
        }
      }
    }
  }

  return { extraCells, specialEffects };
}

function findMostCommonColor(board, excludeR, excludeC) {
  const counts = new Array(TYPES).fill(0);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (r === excludeR && c === excludeC) continue;
      const cell = board[r][c];
      if (!isEmpty(cell) && !isStone(cell)) counts[cell.type]++;
    }
  }
  let maxType = -1, maxCount = 0;
  for (let i = 0; i < TYPES; i++) {
    if (counts[i] > maxCount) { maxCount = counts[i]; maxType = i; }
  }
  return maxType;
}

/**
 * 彩虹方块主动交换
 */
function triggerRainbowSwap(board, rainbowR, rainbowC, targetR, targetC) {
  const targetColor = board[targetR][targetC].type;
  const eliminated = new Set();

  if (targetColor >= 0) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (board[r][c].type === targetColor && !isStone(board[r][c])) {
          eliminated.add(`${r},${c}`);
        }
      }
    }
  }

  eliminated.add(`${rainbowR},${rainbowC}`);
  return eliminated;
}

// ========== 消除与下落 ==========

function removeCells(board, positions) {
  let count = 0;
  for (const key of positions) {
    const [r, c] = key.split(',').map(Number);
    if (isStone(board[r][c])) continue; // 石头不可消除
    if (!isEmpty(board[r][c])) {
      board[r][c] = makeCell(-1);
      count++;
    }
  }
  return count;
}

function applyGravity(board) {
  const moves = [];
  for (let c = 0; c < COLS; c++) {
    let writePos = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      // 石头位置是固定的，不能下落
      if (isStone(board[r][c])) {
        writePos = r - 1;
        continue;
      }
      if (!isEmpty(board[r][c])) {
        // 找到最下方的非石头空位
        while (writePos > r && isStone(board[writePos][c])) {
          writePos--;
        }
        if (r !== writePos) {
          moves.push({ fromR: r, fromC: c, toR: writePos, toC: c });
          board[writePos][c] = board[r][c];
          board[r][c] = makeCell(-1);
        }
        writePos--;
      }
    }
  }
  return moves;
}

function fillEmpty(board) {
  const newCells = [];
  for (let c = 0; c < COLS; c++) {
    // 计算该列顶部空位数量（跳过石头位置）
    let emptyCount = 0;
    let topStoneRow = -1;
    for (let r = 0; r < ROWS; r++) {
      if (isStone(board[r][c])) {
        topStoneRow = r;
        break;
      }
      if (isEmpty(board[r][c])) emptyCount++;
    }

    // 只填充石头上方的空位
    const fillLimit = topStoneRow >= 0 ? topStoneRow : ROWS;
    for (let r = fillLimit - 1; r >= 0; r--) {
      if (isEmpty(board[r][c])) {
        const type = randomType();
        board[r][c] = makeCell(type);
        newCells.push({ r, c, type, isNew: true });
      }
    }
  }
  return newCells;
}

// ========== 主处理流程 ==========

function processBoard(board) {
  const steps = [];
  let totalEliminated = 0;
  let comboLevel = 0;

  while (true) {
    const matches = findAllMatches(board);
    if (matches.length === 0) break;

    comboLevel++;

    const { specialCells, matchedSet } = analyzeMatches(matches);

    let allEliminated = new Set(matchedSet);

    const { extraCells, specialEffects } = triggerSpecials(board, allEliminated);

    // 处理障碍
    const { brokenIce, brokenChain } = processObstacles(board, allEliminated);

    const eliminated = removeCells(board, allEliminated);
    totalEliminated += eliminated;

    for (const sp of specialCells) {
      const match = matches.find(m => m.cells.some(c => c.r === sp.r && c.c === sp.c));
      const type = match ? match.type : 0;
      board[sp.r][sp.c] = makeCell(type, sp.special);
    }

    const comboMultiplier = Math.min(comboLevel, 5);
    const specialBonus = specialEffects.length * 50;
    const scoreGain = eliminated * 10 * comboMultiplier + specialBonus;

    steps.push({
      eliminated,
      scoreGain,
      comboLevel,
      specialEffects,
      cells: [...allEliminated],
      brokenIce: [...brokenIce],
      brokenChain: [...brokenChain],
    });

    applyGravity(board);
    fillEmpty(board);
  }

  return {
    totalEliminated,
    totalScore: steps.reduce((sum, s) => sum + s.scoreGain, 0),
    maxCombo: comboLevel,
    steps,
  };
}

// ========== 死局检测与洗牌 ==========

function hasValidMoves(board) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (isChained(board[r][c]) || isStone(board[r][c])) continue;
      if (c < COLS - 1 && isSwapValid(board, r, c, r, c + 1)) return true;
      if (r < ROWS - 1 && isSwapValid(board, r, c, r + 1, c)) return true;
    }
  }
  return false;
}

function shuffleBoard(board) {
  const cells = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!isStone(board[r][c])) {
        cells.push(board[r][c].type);
      }
    }
  }
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  let idx = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!isStone(board[r][c])) {
        board[r][c] = makeCell(cells[idx++], board[r][c].special, board[r][c].obstacle, board[r][c].iceHP || 0);
      }
    }
  }
  if (findAllMatches(board).length > 0 || !hasValidMoves(board)) {
    return createBoard();
  }
  return board;
}

function findHint(board) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (isChained(board[r][c]) || isStone(board[r][c])) continue;
      if (c < COLS - 1 && isSwapValid(board, r, c, r, c + 1)) {
        return { r1: r, c1: c, r2: r, c2: c + 1 };
      }
      if (r < ROWS - 1 && isSwapValid(board, r, c, r + 1, c)) {
        return { r1: r, c1: c, r2: r + 1, c2: c };
      }
    }
  }
  return null;
}

// ========== 道具效果 ==========

/**
 * 炸弹锤：消除指定位置及 3×3 范围
 * 返回 Set<"r,c"> 被消除的位置
 */
function useBombHammer(board, r, c) {
  const eliminated = new Set();
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && !isStone(board[nr][nc])) {
        eliminated.add(`${nr},${nc}`);
      }
    }
  }
  return eliminated;
}

/**
 * 彩虹锤：消除指定位置同色的所有方块
 * 返回 Set<"r,c"> 被消除的位置
 */
function useRainbowHammer(board, r, c) {
  const targetType = board[r][c].type;
  if (targetType < 0) return new Set();

  const eliminated = new Set();
  for (let rr = 0; rr < ROWS; rr++) {
    for (let cc = 0; cc < COLS; cc++) {
      if (board[rr][cc].type === targetType && !isStone(board[rr][cc])) {
        eliminated.add(`${rr},${cc}`);
      }
    }
  }
  return eliminated;
}

// ========== 渲染辅助 ==========

function boardToRenderList(board) {
  const list = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = board[r][c];
      const type = cell ? cell.type : -1;
      const special = cell ? cell.special : 'none';
      const obstacle = cell ? cell.obstacle : 'none';
      const iceHP = cell ? (cell.iceHP || 0) : 0;
      list.push({
        id: `${r}-${c}`,
        r,
        c,
        type,
        special,
        obstacle,
        iceHP,
        color: type >= 0 ? COLORS[type] : null,
        isEmpty: type < 0 && obstacle === 'none',
        isSpecial: special !== 'none',
        isObstacle: obstacle !== 'none',
        isStone: obstacle === 'stone',
        isIce: obstacle === 'ice',
        isChain: obstacle === 'chain',
      });
    }
  }
  return list;
}

/**
 * 高效更新：只更新变化的格子
 */
function computeBoardPatch(oldList, newList) {
  const patch = {};
  for (let i = 0; i < oldList.length; i++) {
    const o = oldList[i], n = newList[i];
    if (o.type !== n.type || o.special !== n.special || o.isEmpty !== n.isEmpty ||
        o.obstacle !== n.obstacle || o.iceHP !== n.iceHP) {
      patch[`cells[${i}]`] = n;
    }
  }
  return patch;
}

// ========== 关卡系统（含障碍配置）==========

const LEVELS = [];
for (let i = 1; i <= 50; i++) {
  LEVELS.push({
    level: i,
    targetScore: 500 + i * 300,
    timeLimit: Math.max(60, 100 - i * 2),
    label: i <= 10 ? '简单' : i <= 25 ? '普通' : i <= 40 ? '困难' : '地狱',
    // 障碍配置（11关开始引入障碍）
    obstacles: generateObstacles(i),
  });
}

/**
 * 根据关卡等级生成障碍配置
 * 返回 { "r,c": "ice"|"chain"|"stone" } 或 null
 */
function generateObstacles(level) {
  if (level <= 10) return null; // 前10关无障碍

  const obs = {};

  if (level <= 20) {
    // 11-20关：冰块
    const count = Math.min(level - 10, 6);
    for (let i = 0; i < count; i++) {
      const r = 2 + Math.floor(i / 4);
      const c = 1 + (i % 4) * 2;
      obs[`${r},${c}`] = 'ice';
    }
  } else if (level <= 35) {
    // 21-35关：冰块 + 锁链
    const iceCount = Math.min(level - 20, 4);
    const chainCount = Math.min(level - 22, 4);
    for (let i = 0; i < iceCount; i++) {
      const r = 2 + i;
      const c = 1 + (i % 2) * 3;
      obs[`${r},${c}`] = 'ice';
    }
    for (let i = 0; i < chainCount; i++) {
      const r = 4 + i;
      const c = 3 + (i % 2) * 2;
      obs[`${r},${c}`] = 'chain';
    }
  } else {
    // 36-50关：冰块 + 锁链 + 石头
    const iceCount = Math.min(level - 35, 5);
    const chainCount = 3;
    const stoneCount = Math.min(level - 38, 4);
    for (let i = 0; i < iceCount; i++) {
      obs[`${1 + i},${2 + (i % 2) * 3}`] = 'ice';
    }
    for (let i = 0; i < chainCount; i++) {
      obs[`${3 + i},${1 + (i % 2) * 4}`] = 'chain';
    }
    for (let i = 0; i < stoneCount; i++) {
      obs[`${4 + Math.floor(i / 2)},${2 + (i % 2) * 4}`] = 'stone';
    }
  }

  return Object.keys(obs).length > 0 ? obs : null;
}

function getLevel(levelNum) {
  return LEVELS[Math.min(levelNum - 1, LEVELS.length - 1)];
}

function getMaxUnlockedLevel() {
  return wx.getStorageSync('max_unlocked_level') || 1;
}

function unlockNextLevel(currentLevel) {
  const maxLevel = getMaxUnlockedLevel();
  if (currentLevel >= maxLevel) {
    wx.setStorageSync('max_unlocked_level', currentLevel + 1);
  }
}

module.exports = {
  ROWS, COLS, TYPES, COLORS,
  makeCell, isEmpty, isSpecial, isSameColor, randomType,
  isObstacle, isStone, isChained, isIced,
  createBoard, swap, isSwapValid,
  findAllMatches, analyzeMatches,
  triggerSpecials, triggerRainbowSwap,
  processObstacles,
  removeCells, applyGravity, fillEmpty,
  processBoard,
  hasValidMoves, shuffleBoard, findHint,
  useBombHammer, useRainbowHammer,
  boardToRenderList, computeBoardPatch,
  getLevel, getMaxUnlockedLevel, unlockNextLevel,
  generateObstacles,
  LEVELS,
};
