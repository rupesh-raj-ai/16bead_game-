(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // phaser-shim:phaser-global-shim
  var require_phaser_global_shim = __commonJS({
    "phaser-shim:phaser-global-shim"(exports, module) {
      module.exports = globalThis.Phaser;
    }
  });

  // src/main.ts
  var import_phaser2 = __toESM(require_phaser_global_shim());

  // src/board.ts
  var RAW_COORDS = [
    // Top triangle (rows 0..1) - 6 nodes
    [0, 0],
    [2, 0],
    [4, 0],
    [1, 1],
    [2, 1],
    [3, 1],
    // Central 5x5 grid (rows 2..6) - 25 nodes
    [0, 2],
    [1, 2],
    [2, 2],
    [3, 2],
    [4, 2],
    [0, 3],
    [1, 3],
    [2, 3],
    [3, 3],
    [4, 3],
    [0, 4],
    [1, 4],
    [2, 4],
    [3, 4],
    [4, 4],
    [0, 5],
    [1, 5],
    [2, 5],
    [3, 5],
    [4, 5],
    [0, 6],
    [1, 6],
    [2, 6],
    [3, 6],
    [4, 6],
    // Bottom triangle (rows 7..8) - 6 nodes
    [1, 7],
    [2, 7],
    [3, 7],
    [0, 8],
    [2, 8],
    [4, 8]
  ];
  var COORD_TO_ID = /* @__PURE__ */ new Map();
  RAW_COORDS.forEach(([col, row], idx) => {
    COORD_TO_ID.set(`${col},${row}`, idx);
  });
  function nodeIdAt(col, row) {
    return COORD_TO_ID.get(`${col},${row}`);
  }
  var BOARD_NODES = RAW_COORDS.map(([col, row], id) => ({
    id,
    col,
    row,
    neighbors: []
  }));
  var BOARD_EDGES = [];
  function addEdgeByCoord(c1, r1, c2, r2) {
    const a = nodeIdAt(c1, r1);
    const b = nodeIdAt(c2, r2);
    if (a === void 0 || b === void 0) return;
    if (!BOARD_NODES[a].neighbors.includes(b)) {
      BOARD_NODES[a].neighbors.push(b);
      BOARD_NODES[b].neighbors.push(a);
      BOARD_EDGES.push([a, b]);
    }
  }
  addEdgeByCoord(0, 0, 2, 0);
  addEdgeByCoord(2, 0, 4, 0);
  addEdgeByCoord(1, 1, 2, 1);
  addEdgeByCoord(2, 1, 3, 1);
  addEdgeByCoord(0, 0, 1, 1);
  addEdgeByCoord(1, 1, 2, 2);
  addEdgeByCoord(2, 0, 2, 1);
  addEdgeByCoord(2, 1, 2, 2);
  addEdgeByCoord(4, 0, 3, 1);
  addEdgeByCoord(3, 1, 2, 2);
  for (let r = 2; r <= 6; r++) {
    for (let c = 0; c <= 4; c++) {
      if (c < 4) addEdgeByCoord(c, r, c + 1, r);
      if (r < 6) addEdgeByCoord(c, r, c, r + 1);
      if ((r - 2 + c) % 2 === 0) {
        if (c < 4 && r < 6) addEdgeByCoord(c, r, c + 1, r + 1);
        if (c > 0 && r < 6) addEdgeByCoord(c, r, c - 1, r + 1);
        if (c < 4 && r > 2) addEdgeByCoord(c, r, c + 1, r - 1);
        if (c > 0 && r > 2) addEdgeByCoord(c, r, c - 1, r - 1);
      }
    }
  }
  addEdgeByCoord(1, 7, 2, 7);
  addEdgeByCoord(2, 7, 3, 7);
  addEdgeByCoord(0, 8, 2, 8);
  addEdgeByCoord(2, 8, 4, 8);
  addEdgeByCoord(2, 6, 1, 7);
  addEdgeByCoord(1, 7, 0, 8);
  addEdgeByCoord(2, 6, 2, 7);
  addEdgeByCoord(2, 7, 2, 8);
  addEdgeByCoord(2, 6, 3, 7);
  addEdgeByCoord(3, 7, 4, 8);
  var CENTER_NODE_ID = nodeIdAt(2, 4);
  var NO_CAPTURE_DRAW_LIMIT = 40;
  function opponentOf(player) {
    return player === 1 ? 2 : 1;
  }
  function getPositionKey(occupants, currentPlayer) {
    let encoded = "";
    for (let i = 0; i < occupants.length; i++) {
      const occ = occupants[i];
      encoded += occ === 1 ? "1" : occ === 2 ? "2" : ".";
    }
    return `${currentPlayer}:${encoded}`;
  }
  function isGameOver(state) {
    return state.winner !== null || state.isDraw;
  }
  function createInitialBoardState(turnsEnabled = true) {
    const occupants = new Array(BOARD_NODES.length).fill(null);
    for (const node of BOARD_NODES) {
      if (node.row <= 3) {
        occupants[node.id] = 2;
      } else if (node.row >= 5) {
        occupants[node.id] = 1;
      } else {
        occupants[node.id] = null;
      }
    }
    const initialKey = getPositionKey(occupants, 1);
    return {
      occupants,
      currentPlayer: 1,
      // Ivory moves first
      turnsEnabled,
      selectedNode: null,
      chainNode: null,
      capturedBy: { 1: 0, 2: 0 },
      turnCount: 1,
      winner: null,
      isDraw: false,
      winReason: null,
      lastMove: null,
      positionCounts: { [initialKey]: 1 },
      movesWithoutCapture: 0,
      repetitionWarning: false
    };
  }
  function countRemaining(occupants, player) {
    let count = 0;
    for (let i = 0; i < occupants.length; i++) {
      if (occupants[i] === player) count++;
    }
    return count;
  }
  function getStepMovesForNode(state, nodeId) {
    const owner = state.occupants[nodeId];
    if (!owner) return [];
    const moves = [];
    for (const nb of BOARD_NODES[nodeId].neighbors) {
      if (state.occupants[nb] === null) {
        moves.push({ type: "step", from: nodeId, to: nb });
      }
    }
    return moves;
  }
  function getJumpMovesForNode(state, nodeId) {
    const owner = state.occupants[nodeId];
    if (!owner) return [];
    const enemy = opponentOf(owner);
    const u = BOARD_NODES[nodeId];
    const moves = [];
    for (const midId of u.neighbors) {
      if (state.occupants[midId] !== enemy) continue;
      const v = BOARD_NODES[midId];
      const targetCol = v.col + (v.col - u.col);
      const targetRow = v.row + (v.row - u.row);
      const landId = nodeIdAt(targetCol, targetRow);
      if (landId === void 0) continue;
      if (state.occupants[landId] !== null) continue;
      if (!v.neighbors.includes(landId)) continue;
      moves.push({
        type: "jump",
        from: nodeId,
        to: landId,
        captured: midId
      });
    }
    return moves;
  }
  function getValidMovesForNode(state, nodeId) {
    if (isGameOver(state)) return [];
    const owner = state.occupants[nodeId];
    if (!owner) return [];
    if (state.turnsEnabled && owner !== state.currentPlayer) return [];
    if (state.turnsEnabled && state.chainNode !== null) {
      if (nodeId !== state.chainNode) return [];
      return getJumpMovesForNode(state, nodeId);
    }
    return [...getStepMovesForNode(state, nodeId), ...getJumpMovesForNode(state, nodeId)];
  }
  function hasAnyLegalMove(state, player) {
    for (let i = 0; i < BOARD_NODES.length; i++) {
      if (state.occupants[i] !== player) continue;
      if (getStepMovesForNode(state, i).length > 0) return true;
      if (getJumpMovesForNode(state, i).length > 0) return true;
    }
    return false;
  }
  function executeMove(state, move) {
    if (isGameOver(state)) {
      return { moved: false, captured: false, chainContinues: false, gameOver: true };
    }
    const mover = state.occupants[move.from];
    if (!mover) {
      return { moved: false, captured: false, chainContinues: false, gameOver: false };
    }
    if (state.turnsEnabled && mover !== state.currentPlayer) {
      return { moved: false, captured: false, chainContinues: false, gameOver: false };
    }
    state.occupants[move.from] = null;
    state.occupants[move.to] = mover;
    state.lastMove = { from: move.from, to: move.to, captured: move.captured };
    const enemy = opponentOf(mover);
    let captured = false;
    if (move.type === "jump" && move.captured !== void 0) {
      state.occupants[move.captured] = null;
      state.capturedBy[mover] += 1;
      captured = true;
      state.movesWithoutCapture = 0;
      state.positionCounts = {};
      state.repetitionWarning = false;
      if (countRemaining(state.occupants, enemy) === 0) {
        state.winner = mover;
        state.isDraw = false;
        state.winReason = "all_captured";
        state.selectedNode = null;
        state.chainNode = null;
        return { moved: true, captured: true, chainContinues: false, gameOver: true };
      }
      if (state.turnsEnabled) {
        const furtherJumps = getJumpMovesForNode(state, move.to);
        if (furtherJumps.length > 0) {
          state.chainNode = move.to;
          state.selectedNode = move.to;
          return { moved: true, captured: true, chainContinues: true, gameOver: false };
        }
      }
    }
    if (!state.turnsEnabled) {
      state.selectedNode = null;
      state.chainNode = null;
      state.currentPlayer = mover;
      state.turnCount += 1;
      return {
        moved: true,
        captured,
        chainContinues: false,
        gameOver: isGameOver(state)
      };
    }
    finishTurn(state, captured);
    return {
      moved: true,
      captured,
      chainContinues: false,
      gameOver: isGameOver(state)
    };
  }
  function finishTurn(state, hadCapture = false) {
    const mover = state.currentPlayer;
    const next = opponentOf(mover);
    const turnHadCapture = hadCapture || state.chainNode !== null;
    state.selectedNode = null;
    state.chainNode = null;
    if (countRemaining(state.occupants, next) === 0) {
      state.winner = mover;
      state.isDraw = false;
      state.winReason = "all_captured";
      return;
    }
    if (!hasAnyLegalMove(state, next)) {
      state.winner = mover;
      state.isDraw = false;
      state.winReason = "no_moves";
      return;
    }
    state.currentPlayer = next;
    state.turnCount += 1;
    if (turnHadCapture) {
      state.movesWithoutCapture = 0;
    } else {
      state.movesWithoutCapture += 1;
    }
    const posKey = getPositionKey(state.occupants, state.currentPlayer);
    const count = (state.positionCounts[posKey] ?? 0) + 1;
    state.positionCounts[posKey] = count;
    state.repetitionWarning = count === 2;
    if (count >= 3) {
      state.winner = null;
      state.isDraw = true;
      state.winReason = "threefold_repetition";
      return;
    }
    if (state.movesWithoutCapture >= NO_CAPTURE_DRAW_LIMIT) {
      state.winner = null;
      state.isDraw = true;
      state.winReason = "no_capture_limit";
      return;
    }
  }

  // src/scenes/GameScene.ts
  var import_phaser = __toESM(require_phaser_global_shim());

  // src/ai.ts
  function cloneBoardState(state) {
    return {
      occupants: state.occupants.slice(),
      currentPlayer: state.currentPlayer,
      turnsEnabled: state.turnsEnabled,
      selectedNode: state.selectedNode,
      chainNode: state.chainNode,
      capturedBy: { 1: state.capturedBy[1], 2: state.capturedBy[2] },
      turnCount: state.turnCount,
      winner: state.winner,
      isDraw: state.isDraw,
      winReason: state.winReason,
      lastMove: state.lastMove ? { ...state.lastMove } : null,
      positionCounts: { ...state.positionCounts },
      movesWithoutCapture: state.movesWithoutCapture,
      repetitionWarning: state.repetitionWarning
    };
  }
  function generateTurnSequences(state, player) {
    const results = [];
    if (isGameOver(state)) return results;
    const workingState = cloneBoardState(state);
    workingState.currentPlayer = player;
    workingState.chainNode = null;
    workingState.selectedNode = null;
    for (let nodeId = 0; nodeId < BOARD_NODES.length; nodeId++) {
      if (workingState.occupants[nodeId] !== player) continue;
      const steps = getStepMovesForNode(workingState, nodeId);
      for (const step of steps) {
        const next = cloneBoardState(workingState);
        executeMove(next, step);
        results.push({ steps: [step], endState: next, captures: 0 });
      }
      const jumps = getJumpMovesForNode(workingState, nodeId);
      for (const jump of jumps) {
        expandJumpChains(workingState, [jump], 1, results);
      }
    }
    return results;
  }
  function expandJumpChains(baseState, chainSoFar, depth, out) {
    const next = cloneBoardState(baseState);
    const lastMove = chainSoFar[chainSoFar.length - 1];
    const res = executeMove(next, lastMove);
    if (res.gameOver || !res.chainContinues || next.chainNode === null || depth >= 7) {
      if (!res.gameOver && next.chainNode !== null) {
        finishTurn(next, true);
      }
      out.push({ steps: chainSoFar.slice(), endState: next, captures: chainSoFar.length });
      return;
    }
    const furtherJumps = getJumpMovesForNode(next, next.chainNode);
    if (furtherJumps.length === 0) {
      finishTurn(next, true);
      out.push({ steps: chainSoFar.slice(), endState: next, captures: chainSoFar.length });
      return;
    }
    for (const fj of furtherJumps) {
      chainSoFar.push(fj);
      expandJumpChains(next, chainSoFar, depth + 1, out);
      chainSoFar.pop();
    }
    const stoppedState = cloneBoardState(next);
    finishTurn(stoppedState, true);
    out.push({ steps: chainSoFar.slice(), endState: stoppedState, captures: chainSoFar.length });
  }
  var NODE_WEIGHTS = BOARD_NODES.map((n) => {
    const distFromCenter = Math.abs(n.col - 2) + Math.abs(n.row - 4);
    const connectivity = n.neighbors.length;
    const inCentralGrid = n.row >= 2 && n.row <= 6 ? 10 : 0;
    return inCentralGrid + connectivity * 2.2 - distFromCenter * 2.5;
  });
  function countThreatenedPieces(state, targetPlayer) {
    const attacker = opponentOf(targetPlayer);
    const threatened = /* @__PURE__ */ new Set();
    for (let i = 0; i < BOARD_NODES.length; i++) {
      if (state.occupants[i] !== attacker) continue;
      const jumps = getJumpMovesForNode(state, i);
      for (const j of jumps) {
        if (j.captured !== void 0) threatened.add(j.captured);
      }
    }
    return threatened.size;
  }
  function evaluateBoard(state, aiPlayer) {
    const enemy = opponentOf(aiPlayer);
    if (state.winner === aiPlayer) return 1e5;
    if (state.winner === enemy) return -1e5;
    const aiCount = countRemaining(state.occupants, aiPlayer);
    const enemyCount = countRemaining(state.occupants, enemy);
    if (enemyCount === 0) return 1e5;
    if (aiCount === 0) return -1e5;
    if (state.isDraw) {
      return aiCount >= enemyCount - 2 ? -320 : 80;
    }
    let score = (aiCount - enemyCount) * 140;
    let aiMobility = 0;
    let enemyMobility = 0;
    for (let i = 0; i < BOARD_NODES.length; i++) {
      const occ = state.occupants[i];
      if (occ === null) continue;
      if (occ === aiPlayer) {
        score += NODE_WEIGHTS[i];
        const advance = aiPlayer === 2 ? BOARD_NODES[i].row : 8 - BOARD_NODES[i].row;
        score += advance * 1.4;
        aiMobility += getStepMovesForNode(state, i).length;
      } else {
        score -= NODE_WEIGHTS[i];
        const advance = enemy === 2 ? BOARD_NODES[i].row : 8 - BOARD_NODES[i].row;
        score -= advance * 1.4;
        enemyMobility += getStepMovesForNode(state, i).length;
      }
    }
    score += (aiMobility - enemyMobility) * 3.5;
    const aiThreatened = countThreatenedPieces(state, aiPlayer);
    const enemyThreatened = countThreatenedPieces(state, enemy);
    if (state.currentPlayer === enemy) {
      score -= aiThreatened * 55;
      score += enemyThreatened * 12;
    } else {
      score += enemyThreatened * 50;
      score -= aiThreatened * 15;
    }
    const posKey = getPositionKey(state.occupants, state.currentPlayer);
    const repCount = state.positionCounts[posKey] ?? 0;
    if (repCount >= 2) {
      score -= 75;
    }
    return score;
  }
  function repetitionPenalty(seq, recentAIMoves) {
    if (seq.captures > 0 || seq.endState.winner !== null) {
      return 0;
    }
    let penalty = 0;
    const endKey = getPositionKey(seq.endState.occupants, seq.endState.currentPlayer);
    const occurrences = seq.endState.positionCounts[endKey] ?? 0;
    if (seq.endState.isDraw || occurrences >= 3) {
      penalty += 340;
    } else if (occurrences === 2) {
      penalty += 155;
    }
    if (seq.steps.length === 1 && recentAIMoves.length > 0) {
      const move = seq.steps[0];
      const lastAI = recentAIMoves[recentAIMoves.length - 1];
      if (lastAI && move.from === lastAI.to && move.to === lastAI.from) {
        penalty += 95;
      } else {
        for (let i = Math.max(0, recentAIMoves.length - 4); i < recentAIMoves.length; i++) {
          const prev = recentAIMoves[i];
          if (move.from === prev.to && move.to === prev.from || move.from === prev.from && move.to === prev.to) {
            penalty += 45;
            break;
          }
        }
      }
    }
    return penalty;
  }
  function orderSequences(seqs) {
    return seqs.sort((a, b) => {
      if (b.captures !== a.captures) return b.captures - a.captures;
      const lastA = a.steps[a.steps.length - 1];
      const lastB = b.steps[b.steps.length - 1];
      return NODE_WEIGHTS[lastB.to] - NODE_WEIGHTS[lastA.to];
    });
  }
  function alphabeta(state, depth, alpha, beta, maximising, aiPlayer, deadlineMs) {
    if (depth === 0 || isGameOver(state) || performance.now() >= deadlineMs) {
      return evaluateBoard(state, aiPlayer);
    }
    const mover = state.currentPlayer;
    let seqs = generateTurnSequences(state, mover);
    if (seqs.length === 0) {
      return mover === aiPlayer ? -1e5 : 1e5;
    }
    seqs = orderSequences(seqs);
    const branchCap = depth >= 2 ? 22 : 14;
    if (seqs.length > branchCap) {
      seqs = seqs.slice(0, branchCap);
    }
    if (maximising) {
      let best = -Infinity;
      for (const seq of seqs) {
        const val = alphabeta(seq.endState, depth - 1, alpha, beta, false, aiPlayer, deadlineMs);
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
        if (performance.now() >= deadlineMs) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const seq of seqs) {
        const val = alphabeta(seq.endState, depth - 1, alpha, beta, true, aiPlayer, deadlineMs);
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
        if (performance.now() >= deadlineMs) break;
      }
      return best;
    }
  }
  function chooseAIMove(state, aiPlayer, difficulty, recentAIMoves = []) {
    if (isGameOver(state) || !hasAnyLegalMove(state, aiPlayer)) {
      return null;
    }
    const sequences = generateTurnSequences(state, aiPlayer);
    if (sequences.length === 0) return null;
    const winningSeq = sequences.find((s) => s.endState.winner === aiPlayer);
    if (winningSeq) {
      return { steps: winningSeq.steps };
    }
    if (difficulty === "easy") {
      const captureSeqs = sequences.filter((s) => s.captures > 0);
      if (captureSeqs.length > 0 && Math.random() < 0.6) {
        const pick = captureSeqs[Math.floor(Math.random() * captureSeqs.length)];
        return { steps: pick.steps };
      }
      const scored = sequences.map((seq) => ({
        seq,
        score: evaluateBoard(seq.endState, aiPlayer) - repetitionPenalty(seq, recentAIMoves) + (Math.random() - 0.5) * 90
      }));
      scored.sort((a, b) => b.score - a.score);
      const poolSize = Math.min(5, scored.length);
      const chosen = scored[Math.floor(Math.random() * poolSize)].seq;
      return { steps: chosen.steps };
    }
    if (difficulty === "medium") {
      const ordered2 = orderSequences(sequences);
      const deadline2 = performance.now() + 45;
      const candidates = [];
      for (const seq of ordered2.slice(0, 28)) {
        const val = alphabeta(seq.endState, 1, -Infinity, Infinity, false, aiPlayer, deadline2) - repetitionPenalty(seq, recentAIMoves) + (Math.random() - 0.5) * 14;
        candidates.push({ seq, score: val });
      }
      candidates.sort((a, b) => b.score - a.score);
      return { steps: candidates[0].seq.steps };
    }
    const ordered = orderSequences(sequences);
    const deadline = performance.now() + 75;
    let bestSeq = ordered[0];
    let bestScore = -Infinity;
    let alpha = -Infinity;
    for (const seq of ordered.slice(0, 30)) {
      const val = alphabeta(seq.endState, 2, alpha, Infinity, false, aiPlayer, deadline) - repetitionPenalty(seq, recentAIMoves) + (Math.random() - 0.5) * 3;
      if (val > bestScore) {
        bestScore = val;
        bestSeq = seq;
      }
      if (bestScore > alpha) alpha = bestScore;
      if (performance.now() >= deadline) break;
    }
    return { steps: bestSeq.steps };
  }

  // src/mqttRelay.ts
  var DEFAULT_BROKERS = [
    "wss://hexapawn-relay.onrender.com/mqtt"
  ];
  var encoder = new TextEncoder();
  var decoder = new TextDecoder();
  function encodeUtf8(str) {
    return encoder.encode(str);
  }
  function encodeString(str) {
    const bytes = encodeUtf8(str);
    const out = new Uint8Array(2 + bytes.length);
    out[0] = bytes.length >> 8 & 255;
    out[1] = bytes.length & 255;
    out.set(bytes, 2);
    return out;
  }
  function encodeRemainingLength(len) {
    const out = [];
    let x = len;
    do {
      let digit = x % 128;
      x = Math.floor(x / 128);
      if (x > 0) digit |= 128;
      out.push(digit);
    } while (x > 0);
    return new Uint8Array(out);
  }
  function concatBytes(parts) {
    let total = 0;
    for (const p of parts) total += p.length;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const p of parts) {
      out.set(p, offset);
      offset += p.length;
    }
    return out;
  }
  function buildPacket(firstByte, body) {
    const rem = encodeRemainingLength(body.length);
    return concatBytes([new Uint8Array([firstByte]), rem, body]);
  }
  var MqttRelayClient = class {
    constructor(options) {
      __publicField(this, "clientId");
      __publicField(this, "brokers");
      __publicField(this, "onStateChange");
      __publicField(this, "onMessage");
      __publicField(this, "slots", []);
      __publicField(this, "aggregateState", "disconnected");
      __publicField(this, "wantedTopics", /* @__PURE__ */ new Set());
      __publicField(this, "pendingPublish", []);
      __publicField(this, "nextPacketId", 1);
      __publicField(this, "destroyed", false);
      this.clientId = options.clientId.slice(0, 23);
      this.brokers = options.brokers ?? DEFAULT_BROKERS;
      this.onStateChange = options.onStateChange;
      this.onMessage = options.onMessage;
      this.slots = this.brokers.map((url) => ({
        url,
        ws: null,
        state: "disconnected",
        subscribedTopics: /* @__PURE__ */ new Set(),
        rxBuffer: new Uint8Array(0),
        connectTimeoutId: null,
        pingIntervalId: null,
        reconnectTimerId: null,
        reconnectAttempts: 0
      }));
    }
    getState() {
      return this.aggregateState;
    }
    ensureConnected() {
      if (this.destroyed) return;
      for (const slot of this.slots) {
        if (slot.state === "disconnected" && slot.reconnectTimerId === null) {
          this.connectSlot(slot);
        }
      }
    }
    subscribe(topic) {
      this.wantedTopics.add(topic);
      this.ensureConnected();
      for (const slot of this.slots) {
        if (slot.state === "connected" && !slot.subscribedTopics.has(topic)) {
          this.sendSubscribe(slot, topic);
        }
      }
    }
    unsubscribe(topic) {
      this.wantedTopics.delete(topic);
      for (const slot of this.slots) {
        if (slot.state === "connected" && slot.subscribedTopics.has(topic)) {
          slot.subscribedTopics.delete(topic);
          this.sendUnsubscribe(slot, topic);
        }
      }
    }
    publish(topic, payload, retain = false) {
      this.ensureConnected();
      let sentAtLeastOnce = false;
      for (const slot of this.slots) {
        if (slot.state === "connected" && slot.ws?.readyState === WebSocket.OPEN) {
          this.sendPublish(slot, topic, payload, retain);
          sentAtLeastOnce = true;
        }
      }
      if (!sentAtLeastOnce) {
        this.pendingPublish.push({ topic, payload, retain });
        if (this.pendingPublish.length > 40) {
          this.pendingPublish.shift();
        }
      }
    }
    destroy() {
      this.destroyed = true;
      for (const slot of this.slots) {
        this.clearSlotTimers(slot);
        if (slot.ws) {
          try {
            if (slot.ws.readyState === WebSocket.OPEN) {
              slot.ws.send(new Uint8Array([224, 0]));
            }
            slot.ws.close();
          } catch {
          }
          slot.ws = null;
        }
        slot.subscribedTopics.clear();
        slot.state = "disconnected";
      }
      this.wantedTopics.clear();
      this.pendingPublish = [];
      this.updateAggregateState();
    }
    updateAggregateState(connectedUrl) {
      let next = "disconnected";
      if (this.slots.some((s) => s.state === "connected")) {
        next = "connected";
      } else if (this.slots.some((s) => s.state === "connecting")) {
        next = "connecting";
      }
      if (this.aggregateState !== next || connectedUrl) {
        const changed = this.aggregateState !== next;
        this.aggregateState = next;
        if (changed) {
          this.onStateChange?.(next, connectedUrl);
        }
      }
    }
    clearSlotTimers(slot) {
      if (slot.connectTimeoutId !== null) {
        window.clearTimeout(slot.connectTimeoutId);
        slot.connectTimeoutId = null;
      }
      if (slot.pingIntervalId !== null) {
        window.clearInterval(slot.pingIntervalId);
        slot.pingIntervalId = null;
      }
      if (slot.reconnectTimerId !== null) {
        window.clearTimeout(slot.reconnectTimerId);
        slot.reconnectTimerId = null;
      }
    }
    connectSlot(slot) {
      if (this.destroyed || typeof WebSocket === "undefined") return;
      this.clearSlotTimers(slot);
      slot.subscribedTopics.clear();
      slot.rxBuffer = new Uint8Array(0);
      slot.state = "connecting";
      this.updateAggregateState();
      let ws;
      try {
        ws = new WebSocket(slot.url, "mqtt");
        ws.binaryType = "arraybuffer";
      } catch {
        this.scheduleSlotReconnect(slot);
        return;
      }
      slot.ws = ws;
      slot.connectTimeoutId = window.setTimeout(() => {
        if (slot.ws === ws && slot.state !== "connected") {
          try {
            ws.close();
          } catch {
          }
          this.scheduleSlotReconnect(slot);
        }
      }, 15e3);
      ws.onopen = () => {
        if (slot.ws !== ws || this.destroyed) return;
        this.sendConnect(slot);
      };
      ws.onmessage = (ev) => {
        if (slot.ws !== ws || this.destroyed) return;
        if (ev.data instanceof ArrayBuffer) {
          this.handleIncomingBytes(slot, new Uint8Array(ev.data));
        }
      };
      ws.onerror = () => {
      };
      ws.onclose = () => {
        if (slot.ws !== ws) return;
        slot.ws = null;
        slot.subscribedTopics.clear();
        slot.state = "disconnected";
        this.updateAggregateState();
        if (!this.destroyed && (this.wantedTopics.size > 0 || this.pendingPublish.length > 0)) {
          this.scheduleSlotReconnect(slot);
        }
      };
    }
    scheduleSlotReconnect(slot) {
      if (this.destroyed) return;
      this.clearSlotTimers(slot);
      slot.state = "disconnected";
      this.updateAggregateState();
      slot.reconnectAttempts++;
      const delay = Math.min(5e3, 800 * Math.pow(1.3, Math.min(slot.reconnectAttempts, 6)));
      slot.reconnectTimerId = window.setTimeout(() => {
        slot.reconnectTimerId = null;
        if (!this.destroyed && (this.wantedTopics.size > 0 || this.pendingPublish.length > 0)) {
          this.connectSlot(slot);
        }
      }, delay);
    }
    allocPacketId() {
      this.nextPacketId = this.nextPacketId % 65535 + 1;
      return this.nextPacketId;
    }
    sendRaw(slot, bytes) {
      if (slot.ws && slot.ws.readyState === WebSocket.OPEN) {
        slot.ws.send(bytes);
      }
    }
    sendConnect(slot) {
      const varHeader = new Uint8Array([
        0,
        4,
        77,
        81,
        84,
        84,
        // "MQTT"
        4,
        // MQTT 3.1.1
        2,
        // Clean Session
        0,
        30
        // Keep Alive = 30s
      ]);
      const payload = encodeString(this.clientId);
      this.sendRaw(slot, buildPacket(16, concatBytes([varHeader, payload])));
    }
    sendSubscribe(slot, topic) {
      const pid = this.allocPacketId();
      const varHeader = new Uint8Array([pid >> 8 & 255, pid & 255]);
      const topicBytes = encodeString(topic);
      const qos = new Uint8Array([0]);
      slot.subscribedTopics.add(topic);
      this.sendRaw(slot, buildPacket(130, concatBytes([varHeader, topicBytes, qos])));
    }
    sendUnsubscribe(slot, topic) {
      const pid = this.allocPacketId();
      const varHeader = new Uint8Array([pid >> 8 & 255, pid & 255]);
      const topicBytes = encodeString(topic);
      this.sendRaw(slot, buildPacket(162, concatBytes([varHeader, topicBytes])));
    }
    sendPublish(slot, topic, payload, retain) {
      const topicBytes = encodeString(topic);
      const payloadBytes = encodeUtf8(payload);
      const firstByte = retain ? 49 : 48;
      this.sendRaw(slot, buildPacket(firstByte, concatBytes([topicBytes, payloadBytes])));
    }
    startKeepalive(slot) {
      if (slot.pingIntervalId !== null) {
        window.clearInterval(slot.pingIntervalId);
      }
      slot.pingIntervalId = window.setInterval(() => {
        if (slot.state === "connected") {
          this.sendRaw(slot, new Uint8Array([192, 0]));
        }
      }, 2e4);
    }
    handleIncomingBytes(slot, chunk) {
      slot.rxBuffer = concatBytes([slot.rxBuffer, chunk]);
      while (slot.rxBuffer.length >= 2) {
        const firstByte = slot.rxBuffer[0];
        let multiplier = 1;
        let remainingLength = 0;
        let pos = 1;
        let completeHeader = false;
        while (pos < slot.rxBuffer.length) {
          const encoded = slot.rxBuffer[pos++];
          remainingLength += (encoded & 127) * multiplier;
          if ((encoded & 128) === 0) {
            completeHeader = true;
            break;
          }
          multiplier *= 128;
          if (pos > 4) {
            slot.rxBuffer = new Uint8Array(0);
            return;
          }
        }
        if (!completeHeader) return;
        const totalLen = pos + remainingLength;
        if (slot.rxBuffer.length < totalLen) return;
        const body = slot.rxBuffer.subarray(pos, totalLen);
        slot.rxBuffer = slot.rxBuffer.subarray(totalLen);
        this.handlePacket(slot, firstByte, body);
      }
    }
    handlePacket(slot, firstByte, body) {
      const packetType = firstByte & 240;
      if (packetType === 32) {
        if (body.length >= 2 && body[1] === 0) {
          if (slot.connectTimeoutId !== null) {
            window.clearTimeout(slot.connectTimeoutId);
            slot.connectTimeoutId = null;
          }
          slot.reconnectAttempts = 0;
          slot.state = "connected";
          this.startKeepalive(slot);
          for (const topic of this.wantedTopics) {
            this.sendSubscribe(slot, topic);
          }
          this.updateAggregateState(slot.url);
          if (this.pendingPublish.length > 0) {
            const queued = this.pendingPublish.splice(0, this.pendingPublish.length);
            for (const item of queued) {
              this.sendPublish(slot, item.topic, item.payload, item.retain);
            }
          }
        } else {
          this.scheduleSlotReconnect(slot);
        }
        return;
      }
      if (packetType === 48) {
        if (body.length < 2) return;
        const topicLen = body[0] << 8 | body[1];
        if (body.length < 2 + topicLen) return;
        const topic = decoder.decode(body.subarray(2, 2 + topicLen));
        const qos = firstByte >> 1 & 3;
        const payloadOffset = 2 + topicLen + (qos > 0 ? 2 : 0);
        if (payloadOffset > body.length) return;
        const payload = decoder.decode(body.subarray(payloadOffset));
        this.onMessage(topic, payload);
      }
    }
  };

  // src/online.ts
  var CHANNEL_NAME = "hexapawn_clash_online_v1";
  var STORAGE_WIRE_KEY = "hexapawn_clash_wire_v1";
  var CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var TOPIC_LOBBY = "hexapawn-clash/v1/lobby";
  var TOPIC_ROOM_PREFIX = "hexapawn-clash/v1/room/";
  var SIM_BOT_NAMES = [
    "Aarav",
    "Maya",
    "Kiran",
    "Priya",
    "Leo",
    "Dev",
    "Zara",
    "Rohan",
    "Nadia",
    "Owen"
  ];
  function normalizeRoomCode(raw) {
    return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  }
  function extractRoomCode(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return "";
    const queryMatch = trimmed.match(/[?&#](?:code|room)=([A-Za-z0-9]{4,8})/i);
    if (queryMatch?.[1]) {
      return normalizeRoomCode(queryMatch[1]);
    }
    const pathMatch = trimmed.match(/\/join\/([A-Za-z0-9]{4,8})(?:[/?#]|$)/i);
    if (pathMatch?.[1]) {
      return normalizeRoomCode(pathMatch[1]);
    }
    const labeledMatch = trimmed.match(/(?:room\s*code|code)\s*[:\-]\s*([A-Za-z0-9 ]{4,16})/i);
    if (labeledMatch?.[1]) {
      return normalizeRoomCode(labeledMatch[1]);
    }
    return normalizeRoomCode(trimmed);
  }
  function getInitialInviteCodeFromUrl() {
    try {
      const href = window.location.href;
      const match = href.match(/(?:[?&#](?:code|room)=|\/join\/)([A-Za-z0-9]{4,8})/i);
      if (match?.[1]) {
        const code = normalizeRoomCode(match[1]);
        return code.length >= 4 ? code : null;
      }
    } catch {
    }
    return null;
  }
  function buildInviteLink(roomCode) {
    const code = normalizeRoomCode(roomCode);
    try {
      const { protocol, hostname, origin, pathname } = window.location;
      if ((protocol === "http:" || protocol === "https:") && hostname !== "appassets.androidplatform.net" && hostname !== "localhost" && hostname !== "127.0.0.1" && !window.AndroidBridge) {
        return `${origin}${pathname}?code=${code}`;
      }
    } catch {
    }
    return `https://hexapawnclash.app/join?code=${code}`;
  }
  function generateRoomCode() {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    return code;
  }
  function sanitizeNickname(raw, fallback = "Player") {
    const cleaned = raw.trim().replace(/\s+/g, " ").slice(0, 16);
    return cleaned.length > 0 ? cleaned : fallback;
  }
  var OnlineManager = class {
    constructor(callbacks) {
      __publicField(this, "status", "idle");
      __publicField(this, "role", null);
      __publicField(this, "roomCode", null);
      __publicField(this, "isBotFallback", false);
      __publicField(this, "hostTurnsEnabled", true);
      __publicField(this, "localName");
      __publicField(this, "opponentName", "Opponent");
      __publicField(this, "activeTableNumber", null);
      __publicField(this, "peerId");
      __publicField(this, "opponentPeerId", null);
      __publicField(this, "channel", null);
      __publicField(this, "relay", null);
      __publicField(this, "relayState", "disconnected");
      __publicField(this, "activeRoomTopic", null);
      __publicField(this, "callbacks");
      __publicField(this, "seenMsgIds", /* @__PURE__ */ new Set());
      __publicField(this, "msgSeq", 0);
      // Group tables state (real cross-tab tables + simulated hall tables)
      __publicField(this, "realTables", /* @__PURE__ */ new Map());
      __publicField(this, "simTables", []);
      __publicField(this, "localHostedTable", null);
      __publicField(this, "joinRetryId", null);
      __publicField(this, "joinTimeoutId", null);
      __publicField(this, "hostAnnounceId", null);
      __publicField(this, "quickMatchIntervalId", null);
      __publicField(this, "autoPairFallbackId", null);
      __publicField(this, "heartbeatIntervalId", null);
      __publicField(this, "tableSweepIntervalId", null);
      __publicField(this, "lastPongAt", 0);
      __publicField(this, "beforeUnloadHandler", null);
      __publicField(this, "storageHandler", null);
      this.callbacks = callbacks;
      const tag = Math.floor(10 + Math.random() * 89);
      this.peerId = `p_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
      this.localName = `Player ${tag}`;
      this.seedSimulatedTables();
      this.initTransports();
      this.startTableSweep();
    }
    setLocalName(name) {
      this.localName = sanitizeNickname(name, this.localName);
      if (this.localHostedTable) {
        this.localHostedTable.host.name = this.localName;
        this.localHostedTable.updatedAt = Date.now();
        this.broadcastLocalTable();
        this.emitGroupTables();
      }
    }
    getLocalPlayerId() {
      return this.role === "guest" ? 2 : 1;
    }
    getActiveTableLabel() {
      if (this.activeTableNumber !== null) {
        return `Table ${this.activeTableNumber}`;
      }
      return null;
    }
    /**
     * Returns all active 2-player group tables: real cross-tab tables first,
     * followed by simulated hall tables so solo players can see and join pairs immediately.
     */
    getGroupTables() {
      const list = [];
      const seenIds = /* @__PURE__ */ new Set();
      if (this.localHostedTable) {
        list.push(this.localHostedTable);
        seenIds.add(this.localHostedTable.id);
      }
      for (const table of this.realTables.values()) {
        if (!seenIds.has(table.id)) {
          list.push(table);
          seenIds.add(table.id);
        }
      }
      for (const sim of this.simTables) {
        if (!seenIds.has(sim.id)) {
          list.push(sim);
          seenIds.add(sim.id);
        }
      }
      return list.sort((a, b) => {
        const aSim = a.isSimulated ? 1 : 0;
        const bSim = b.isSimulated ? 1 : 0;
        if (aSim !== bSim) return aSim - bSim;
        if (a.status !== b.status) return a.status === "waiting" ? -1 : 1;
        return a.tableNumber - b.tableNumber;
      });
    }
    refreshGroupLobby() {
      this.pruneStaleTables();
      this.ensureRelay().subscribe(TOPIC_LOBBY);
      this.post({ type: "group_lobby_query", from: this.peerId });
      this.emitGroupTables();
    }
    /**
     * Creates a new 2-player table in the Group Tables hall (also reachable by room code).
     */
    createGroupTable(turnsEnabled = true) {
      this.leaveSession(false);
      const code = generateRoomCode();
      const tableNumber = this.nextAvailableTableNumber();
      this.roomCode = code;
      this.role = "host";
      this.isBotFallback = false;
      this.hostTurnsEnabled = turnsEnabled;
      this.activeTableNumber = tableNumber;
      this.opponentName = "Waiting\u2026";
      const table = {
        id: code,
        tableNumber,
        status: "waiting",
        turnsEnabled,
        host: { peerId: this.peerId, name: this.localName, isBot: false },
        guest: null,
        updatedAt: Date.now(),
        isSimulated: false
      };
      this.localHostedTable = table;
      this.subscribeRoomTopic(code);
      this.ensureRelay().subscribe(TOPIC_LOBBY);
      this.setStatus("waiting_room", `Table ${tableNumber} open. Waiting for Player 2\u2026`);
      this.startHostAnnounce();
      this.broadcastLocalTable();
      this.emitGroupTables();
      return table;
    }
    /**
     * Joins an existing 2-player table from the Group Tables list.
     * Works for both real cross-tab tables and simulated waiting tables.
     */
    joinGroupTable(tableId, turnsEnabled = true) {
      const tables = this.getGroupTables();
      const target = tables.find((t) => t.id === tableId);
      if (!target) {
        this.setStatus("error", "That table is no longer available.");
        return;
      }
      if (target.host.peerId === this.peerId) {
        return;
      }
      if (target.status !== "waiting" || target.guest !== null) {
        this.setStatus("error", `Table ${target.tableNumber} already has 2 players.`);
        return;
      }
      if (target.isSimulated) {
        this.leaveSession(false);
        this.roomCode = target.id;
        this.role = "host";
        this.isBotFallback = true;
        this.hostTurnsEnabled = target.turnsEnabled;
        this.activeTableNumber = target.tableNumber;
        this.opponentPeerId = target.host.peerId;
        this.opponentName = target.host.name;
        target.guest = { peerId: this.peerId, name: this.localName, isBot: false };
        target.status = "playing";
        target.updatedAt = Date.now();
        this.emitGroupTables();
        this.setStatus("connected", `Joined Table ${target.tableNumber} vs ${target.host.name}`);
        this.callbacks.onMatchReady({
          role: "host",
          roomCode: target.id,
          isBotFallback: true,
          turnsEnabled: target.turnsEnabled,
          opponentName: target.host.name,
          tableNumber: target.tableNumber
        });
        return;
      }
      this.activeTableNumber = target.tableNumber;
      this.joinRoom(target.id, turnsEnabled, target.tableNumber);
    }
    /**
     * Auto-Pair (2-by-2):
     * 1. Immediately joins any real waiting cross-tab table if available.
     * 2. Otherwise broadcasts a brief pair-seek so two real tabs pair into a fresh table.
     * 3. If solo testing and no other tab responds within 600ms, pairs into an open group table
     *    (or creates a paired table with a waiting hall opponent) so play starts smoothly.
     */
    autoPairGroupTable(turnsEnabled = true) {
      this.pruneStaleTables();
      for (const table of this.realTables.values()) {
        if (table.status === "waiting" && table.host.peerId !== this.peerId) {
          this.joinGroupTable(table.id, turnsEnabled);
          return;
        }
      }
      this.leaveSession(false);
      this.isBotFallback = false;
      this.hostTurnsEnabled = turnsEnabled;
      this.ensureRelay().subscribe(TOPIC_LOBBY);
      this.setStatus("searching", "Auto-pairing into a 2-player table\u2026");
      const sendSeek = () => {
        if (this.status !== "searching") return;
        this.post({
          type: "quickmatch_seek",
          from: this.peerId,
          ts: Date.now(),
          turnsEnabled: this.hostTurnsEnabled,
          name: this.localName
        });
      };
      sendSeek();
      this.quickMatchIntervalId = window.setInterval(sendSeek, 300);
      this.autoPairFallbackId = window.setTimeout(() => {
        if (this.status !== "searching") return;
        const openSim = this.simTables.find((t) => t.status === "waiting" && !t.guest);
        if (openSim) {
          openSim.turnsEnabled = turnsEnabled;
          this.joinGroupTable(openSim.id, turnsEnabled);
        } else {
          const tableNumber = this.nextAvailableTableNumber();
          const botName = SIM_BOT_NAMES[Math.floor(Math.random() * SIM_BOT_NAMES.length)];
          const newSim = {
            id: generateRoomCode(),
            tableNumber,
            status: "waiting",
            turnsEnabled,
            host: { peerId: `bot_${tableNumber}`, name: botName, isBot: true },
            guest: null,
            updatedAt: Date.now(),
            isSimulated: true
          };
          this.simTables.push(newSim);
          this.joinGroupTable(newSim.id, turnsEnabled);
        }
      }, 650);
    }
    /**
     * Creates and registers a private room code (auto-generated or custom 4-8 chars).
     */
    createRoom(customCode, turnsEnabled = true) {
      this.leaveSession(false);
      const normalized = customCode ? extractRoomCode(customCode) : "";
      const code = normalized.length >= 4 ? normalized : generateRoomCode();
      this.roomCode = code;
      this.role = "host";
      this.isBotFallback = false;
      this.hostTurnsEnabled = turnsEnabled;
      this.activeTableNumber = null;
      this.opponentName = "Waiting\u2026";
      this.subscribeRoomTopic(code);
      this.setStatus("waiting_room", "Room ready. Share code or link with Player 2\u2026");
      this.startHostAnnounce();
      return code;
    }
    /**
     * Joins a room by 4-8 character code or full invite link.
     */
    joinRoom(rawCode, turnsEnabled = true, tableNumber = null) {
      const code = extractRoomCode(rawCode);
      if (code.length < 4) {
        this.setStatus("error", "Enter a valid 4\u20138 character room code or invite link.");
        return;
      }
      this.leaveSession(false);
      this.roomCode = code;
      this.role = "guest";
      this.isBotFallback = false;
      this.hostTurnsEnabled = turnsEnabled;
      this.activeTableNumber = tableNumber;
      this.subscribeRoomTopic(code);
      this.setStatus("joining", `Connecting to room ${code}\u2026`);
      const sendJoinReq = () => {
        if (this.status !== "joining" || this.roomCode !== code) return;
        this.post({
          type: "room_join_req",
          from: this.peerId,
          roomCode: code,
          guestName: this.localName
        });
      };
      sendJoinReq();
      this.joinRetryId = window.setInterval(sendJoinReq, 1200);
      this.joinTimeoutId = window.setTimeout(() => {
        if (this.status === "joining" && this.roomCode === code) {
          this.clearTimers();
          this.unsubscribeRoomTopic();
          this.roomCode = null;
          this.role = null;
          this.activeTableNumber = null;
          this.setStatus(
            "error",
            `No open room found for ${code}. Check the code/link or ask the host to create it first.`
          );
        }
      }, 25e3);
    }
    startQuickMatch(turnsEnabled = true) {
      this.leaveSession(false);
      this.isBotFallback = false;
      this.hostTurnsEnabled = turnsEnabled;
      this.activeTableNumber = null;
      this.ensureRelay().subscribe(TOPIC_LOBBY);
      this.setStatus("searching", "Searching for an opponent\u2026");
      const sendSeek = () => {
        if (this.status !== "searching") return;
        this.post({
          type: "quickmatch_seek",
          from: this.peerId,
          ts: Date.now(),
          turnsEnabled: this.hostTurnsEnabled,
          name: this.localName
        });
      };
      sendSeek();
      this.quickMatchIntervalId = window.setInterval(sendSeek, 1e3);
    }
    startPracticeBotMatch(turnsEnabled = true) {
      const keepTable = this.activeTableNumber;
      const botName = SIM_BOT_NAMES[Math.floor(Math.random() * SIM_BOT_NAMES.length)];
      this.clearTimers();
      const code = this.roomCode ?? generateRoomCode();
      this.roomCode = code;
      this.role = "host";
      this.isBotFallback = true;
      this.hostTurnsEnabled = turnsEnabled;
      this.opponentPeerId = "practice_bot";
      this.opponentName = keepTable !== null ? `${botName} (Bot)` : "Practice Bot";
      if (this.localHostedTable) {
        this.localHostedTable.guest = {
          peerId: "practice_bot",
          name: this.opponentName,
          isBot: true
        };
        this.localHostedTable.status = "playing";
        this.localHostedTable.updatedAt = Date.now();
        this.broadcastLocalTable();
        this.emitGroupTables();
      }
      this.setStatus("connected", `Connected to ${this.opponentName}`);
      this.callbacks.onMatchReady({
        role: "host",
        roomCode: code,
        isBotFallback: true,
        turnsEnabled,
        opponentName: this.opponentName,
        tableNumber: keepTable
      });
    }
    setHostTurnsEnabled(turnsEnabled) {
      this.hostTurnsEnabled = turnsEnabled;
      if (this.localHostedTable) {
        this.localHostedTable.turnsEnabled = turnsEnabled;
        this.localHostedTable.updatedAt = Date.now();
        this.broadcastLocalTable();
        this.emitGroupTables();
      }
      if (this.status === "connected" && this.roomCode && !this.isBotFallback) {
        this.post({
          type: "turns_mode",
          from: this.peerId,
          roomCode: this.roomCode,
          turnsEnabled
        });
      }
    }
    sendMove(move, turnCount) {
      if (this.status !== "connected" || !this.roomCode || this.isBotFallback) return;
      this.post({
        type: "move",
        from: this.peerId,
        roomCode: this.roomCode,
        move,
        turnCount
      });
    }
    sendEndChain(turnCount) {
      if (this.status !== "connected" || !this.roomCode || this.isBotFallback) return;
      this.post({
        type: "end_chain",
        from: this.peerId,
        roomCode: this.roomCode,
        turnCount
      });
    }
    sendRematchRequest() {
      if (this.status !== "connected" || !this.roomCode) return;
      if (this.isBotFallback) {
        window.setTimeout(() => this.callbacks.onRematchAccepted(), 350);
        return;
      }
      this.post({ type: "rematch_req", from: this.peerId, roomCode: this.roomCode });
    }
    sendRematchAccept() {
      if (this.status !== "connected" || !this.roomCode || this.isBotFallback) return;
      this.post({ type: "rematch_ack", from: this.peerId, roomCode: this.roomCode });
    }
    leaveSession(notifyPeer = true, silent = false) {
      if (notifyPeer && this.roomCode && this.status === "connected" && !this.isBotFallback) {
        this.post({ type: "leave", from: this.peerId, roomCode: this.roomCode });
      }
      if (this.localHostedTable) {
        this.post({
          type: "group_table_closed",
          from: this.peerId,
          roomCode: this.localHostedTable.id
        });
        this.localHostedTable = null;
      }
      for (const sim of this.simTables) {
        if (sim.guest?.peerId === this.peerId) {
          sim.guest = null;
          sim.status = "waiting";
          sim.updatedAt = Date.now();
        }
      }
      this.clearTimers();
      this.unsubscribeRoomTopic();
      this.roomCode = null;
      this.role = null;
      this.opponentPeerId = null;
      this.opponentName = "Opponent";
      this.activeTableNumber = null;
      this.isBotFallback = false;
      if (silent) {
        this.status = "idle";
      } else {
        this.setStatus("idle");
        this.emitGroupTables();
      }
    }
    destroy() {
      this.leaveSession(true, true);
      if (this.tableSweepIntervalId !== null) {
        window.clearInterval(this.tableSweepIntervalId);
        this.tableSweepIntervalId = null;
      }
      if (this.beforeUnloadHandler) {
        window.removeEventListener("beforeunload", this.beforeUnloadHandler);
        this.beforeUnloadHandler = null;
      }
      if (this.storageHandler) {
        window.removeEventListener("storage", this.storageHandler);
        this.storageHandler = null;
      }
      if (this.channel) {
        this.channel.close();
        this.channel = null;
      }
      this.shutdownRelay();
    }
    /**
     * Leaves the current session and closes the online connection, so that
     * local / AI play never keeps a socket (or a server) busy.
     */
    exitOnlineMode() {
      this.leaveSession(true);
      this.shutdownRelay();
    }
    shutdownRelay() {
      if (!this.relay) return;
      this.relay.destroy();
      this.relay = null;
      this.activeRoomTopic = null;
      if (this.relayState !== "disconnected") {
        this.relayState = "disconnected";
        this.callbacks.onRelayStateChange?.("disconnected");
      }
    }
    // ---------------------------------------------------------------------------
    // Internal transport & group table registry
    // ---------------------------------------------------------------------------
    seedSimulatedTables() {
      const now = Date.now();
      this.simTables = [
        {
          id: "GRP101",
          tableNumber: 1,
          status: "playing",
          turnsEnabled: true,
          host: { peerId: "sim_1a", name: "Aarav", isBot: true },
          guest: { peerId: "sim_1b", name: "Maya", isBot: true },
          updatedAt: now,
          isSimulated: true
        },
        {
          id: "GRP202",
          tableNumber: 2,
          status: "waiting",
          turnsEnabled: true,
          host: { peerId: "sim_2a", name: "Kiran", isBot: true },
          guest: null,
          updatedAt: now,
          isSimulated: true
        },
        {
          id: "GRP303",
          tableNumber: 3,
          status: "playing",
          turnsEnabled: false,
          host: { peerId: "sim_3a", name: "Priya", isBot: true },
          guest: { peerId: "sim_3b", name: "Leo", isBot: true },
          updatedAt: now,
          isSimulated: true
        },
        {
          id: "GRP404",
          tableNumber: 4,
          status: "waiting",
          turnsEnabled: false,
          host: { peerId: "sim_4a", name: "Dev", isBot: true },
          guest: null,
          updatedAt: now,
          isSimulated: true
        }
      ];
    }
    nextAvailableTableNumber() {
      const used = /* @__PURE__ */ new Set();
      if (this.localHostedTable) used.add(this.localHostedTable.tableNumber);
      for (const t of this.realTables.values()) used.add(t.tableNumber);
      for (const t of this.simTables) used.add(t.tableNumber);
      let n = 1;
      while (used.has(n)) n++;
      return n;
    }
    startTableSweep() {
      this.tableSweepIntervalId = window.setInterval(() => {
        const changed = this.pruneStaleTables();
        if (this.localHostedTable) {
          this.localHostedTable.updatedAt = Date.now();
          this.broadcastLocalTable();
        }
        if (changed) {
          this.emitGroupTables();
        }
      }, 2200);
    }
    pruneStaleTables() {
      const cutoff = Date.now() - 6500;
      let changed = false;
      for (const [id, table] of this.realTables.entries()) {
        if (table.updatedAt < cutoff) {
          this.realTables.delete(id);
          changed = true;
        }
      }
      return changed;
    }
    broadcastLocalTable() {
      if (!this.localHostedTable) return;
      this.post({
        type: "group_table_announce",
        from: this.peerId,
        table: { ...this.localHostedTable, updatedAt: Date.now(), isSimulated: false }
      });
    }
    emitGroupTables() {
      this.callbacks.onGroupTablesChange(this.getGroupTables());
    }
    subscribeRoomTopic(roomCode) {
      const topic = `${TOPIC_ROOM_PREFIX}${roomCode}`;
      if (this.activeRoomTopic && this.activeRoomTopic !== topic) {
        this.relay?.unsubscribe(this.activeRoomTopic);
      }
      this.activeRoomTopic = topic;
      this.ensureRelay().subscribe(topic);
    }
    unsubscribeRoomTopic() {
      if (this.activeRoomTopic) {
        this.relay?.unsubscribe(this.activeRoomTopic);
        this.activeRoomTopic = null;
      }
    }
    /**
     * Creates the relay client on first use. Online play is the only mode that
     * talks to a server, so the socket is opened when the player enters online
     * play and torn down again by exitOnlineMode().
     */
    ensureRelay() {
      if (this.relay) return this.relay;
      this.relay = new MqttRelayClient({
        clientId: `hxc_${this.peerId.slice(2, 16)}`,
        onStateChange: (state) => {
          this.relayState = state;
          this.callbacks.onRelayStateChange?.(state);
          if (state === "connected") {
            if (this.status === "waiting_room" && this.role === "host" && this.roomCode) {
              this.post({
                type: "room_host_ready",
                from: this.peerId,
                roomCode: this.roomCode,
                turnsEnabled: this.hostTurnsEnabled,
                hostName: this.localName,
                tableNumber: this.activeTableNumber ?? void 0
              });
            } else if (this.status === "joining" && this.role === "guest" && this.roomCode) {
              this.post({
                type: "room_join_req",
                from: this.peerId,
                roomCode: this.roomCode,
                guestName: this.localName
              });
            }
          }
        },
        onMessage: (_topic, payload) => {
          try {
            const parsed = JSON.parse(payload);
            if (parsed && typeof parsed.type === "string") {
              this.handleEnvelope(parsed);
            }
          } catch {
          }
        }
      });
      return this.relay;
    }
    initTransports() {
      if (typeof BroadcastChannel !== "undefined") {
        try {
          this.channel = new BroadcastChannel(CHANNEL_NAME);
          this.channel.onmessage = (ev) => {
            if (ev.data) this.handleEnvelope(ev.data);
          };
        } catch {
          this.channel = null;
        }
      }
      this.storageHandler = (ev) => {
        if (ev.key !== STORAGE_WIRE_KEY || !ev.newValue) return;
        try {
          const parsed = JSON.parse(ev.newValue);
          if (parsed && typeof parsed.type === "string") {
            this.handleEnvelope(parsed);
          }
        } catch {
        }
      };
      try {
        window.addEventListener("storage", this.storageHandler);
      } catch {
        this.storageHandler = null;
      }
      this.beforeUnloadHandler = () => {
        if (this.localHostedTable) {
          this.post({
            type: "group_table_closed",
            from: this.peerId,
            roomCode: this.localHostedTable.id
          });
        }
        if (this.roomCode && this.status === "connected" && !this.isBotFallback) {
          this.post({ type: "leave", from: this.peerId, roomCode: this.roomCode });
        }
      };
      window.addEventListener("beforeunload", this.beforeUnloadHandler);
    }
    clearTimers() {
      if (this.joinRetryId !== null) {
        window.clearInterval(this.joinRetryId);
        this.joinRetryId = null;
      }
      if (this.joinTimeoutId !== null) {
        window.clearTimeout(this.joinTimeoutId);
        this.joinTimeoutId = null;
      }
      if (this.hostAnnounceId !== null) {
        window.clearInterval(this.hostAnnounceId);
        this.hostAnnounceId = null;
      }
      if (this.quickMatchIntervalId !== null) {
        window.clearInterval(this.quickMatchIntervalId);
        this.quickMatchIntervalId = null;
      }
      if (this.autoPairFallbackId !== null) {
        window.clearTimeout(this.autoPairFallbackId);
        this.autoPairFallbackId = null;
      }
      if (this.heartbeatIntervalId !== null) {
        window.clearInterval(this.heartbeatIntervalId);
        this.heartbeatIntervalId = null;
      }
    }
    startHostAnnounce() {
      const announce = () => {
        if (this.status !== "waiting_room" || !this.roomCode || this.role !== "host") return;
        this.post({
          type: "room_host_ready",
          from: this.peerId,
          roomCode: this.roomCode,
          turnsEnabled: this.hostTurnsEnabled,
          hostName: this.localName,
          tableNumber: this.activeTableNumber ?? void 0
        });
        if (this.localHostedTable) {
          this.broadcastLocalTable();
        }
      };
      announce();
      this.hostAnnounceId = window.setInterval(announce, 1200);
    }
    startHeartbeat() {
      this.lastPongAt = Date.now();
      if (this.heartbeatIntervalId !== null) {
        window.clearInterval(this.heartbeatIntervalId);
      }
      this.heartbeatIntervalId = window.setInterval(() => {
        if (this.status !== "connected" || !this.roomCode || this.isBotFallback) return;
        if (Date.now() - this.lastPongAt > 15e3) {
          this.handleDisconnect();
          return;
        }
        this.post({ type: "ping", from: this.peerId, roomCode: this.roomCode });
      }, 3500);
    }
    handleDisconnect() {
      if (this.status !== "connected") return;
      this.clearTimers();
      this.opponentPeerId = null;
      if (this.localHostedTable) {
        this.post({
          type: "group_table_closed",
          from: this.peerId,
          roomCode: this.localHostedTable.id
        });
        this.localHostedTable = null;
        this.emitGroupTables();
      }
      this.setStatus("disconnected", "Opponent disconnected.");
      this.callbacks.onOpponentDisconnected();
    }
    setStatus(status, message) {
      this.status = status;
      this.callbacks.onStatusChange(status, message);
    }
    post(msg) {
      const envelope = {
        ...msg,
        msgId: `${this.peerId}_${++this.msgSeq}_${Math.random().toString(36).slice(2, 6)}`,
        sentAt: Date.now()
      };
      const serialized = JSON.stringify(envelope);
      if (this.relay) {
        const topic = "roomCode" in msg && msg.roomCode && msg.type !== "group_table_closed" ? `${TOPIC_ROOM_PREFIX}${msg.roomCode}` : TOPIC_LOBBY;
        this.relay.publish(topic, serialized, false);
      }
      if (this.channel) {
        try {
          this.channel.postMessage(envelope);
        } catch {
        }
      }
      try {
        window.localStorage.setItem(STORAGE_WIRE_KEY, serialized);
      } catch {
      }
    }
    handleEnvelope(envelope) {
      if (!envelope || envelope.from === this.peerId) return;
      if (envelope.msgId) {
        if (this.seenMsgIds.has(envelope.msgId)) return;
        this.seenMsgIds.add(envelope.msgId);
        if (this.seenMsgIds.size > 320) {
          const first = this.seenMsgIds.values().next().value;
          if (first) this.seenMsgIds.delete(first);
        }
      }
      this.handleMessage(envelope);
    }
    handleMessage(msg) {
      switch (msg.type) {
        case "group_lobby_query": {
          if (this.localHostedTable) {
            this.broadcastLocalTable();
          }
          break;
        }
        case "group_table_announce": {
          const incoming = {
            ...msg.table,
            updatedAt: Date.now(),
            isSimulated: false
          };
          this.realTables.set(incoming.id, incoming);
          this.emitGroupTables();
          break;
        }
        case "group_table_closed": {
          if (this.realTables.delete(msg.roomCode)) {
            this.emitGroupTables();
          }
          break;
        }
        case "room_host_ready": {
          if (this.roomCode !== msg.roomCode) return;
          if (this.status === "joining") {
            this.post({
              type: "room_join_req",
              from: this.peerId,
              roomCode: this.roomCode,
              guestName: this.localName
            });
          } else if (this.status === "waiting_room" && this.role === "host") {
            if (this.peerId < msg.from) {
              this.clearTimers();
              this.opponentPeerId = msg.from;
              this.opponentName = sanitizeNickname(msg.hostName, "Opponent");
              if (this.localHostedTable) {
                this.localHostedTable.guest = {
                  peerId: msg.from,
                  name: this.opponentName,
                  isBot: false
                };
                this.localHostedTable.status = "playing";
                this.broadcastLocalTable();
                this.emitGroupTables();
              }
              this.post({
                type: "room_join_ack",
                from: this.peerId,
                to: msg.from,
                roomCode: this.roomCode,
                turnsEnabled: this.hostTurnsEnabled,
                hostName: this.localName,
                tableNumber: this.activeTableNumber ?? void 0
              });
              this.setStatus("connected", "Both players ready!");
              this.startHeartbeat();
              this.callbacks.onMatchReady({
                role: "host",
                roomCode: this.roomCode,
                isBotFallback: false,
                turnsEnabled: this.hostTurnsEnabled,
                opponentName: this.opponentName,
                tableNumber: this.activeTableNumber
              });
            } else {
              this.post({
                type: "room_join_req",
                from: this.peerId,
                roomCode: this.roomCode,
                guestName: this.localName
              });
            }
          }
          break;
        }
        case "room_join_req": {
          if (this.roomCode !== msg.roomCode || this.role !== "host") return;
          if (this.status === "waiting_room") {
            this.clearTimers();
            this.opponentPeerId = msg.from;
            this.opponentName = sanitizeNickname(msg.guestName, "Player 2");
            if (this.localHostedTable) {
              this.localHostedTable.guest = {
                peerId: msg.from,
                name: this.opponentName,
                isBot: false
              };
              this.localHostedTable.status = "playing";
              this.localHostedTable.updatedAt = Date.now();
              this.broadcastLocalTable();
              this.emitGroupTables();
            }
            this.post({
              type: "room_join_ack",
              from: this.peerId,
              to: msg.from,
              roomCode: this.roomCode,
              turnsEnabled: this.hostTurnsEnabled,
              hostName: this.localName,
              tableNumber: this.activeTableNumber ?? void 0
            });
            this.setStatus("connected", `${this.opponentName} joined!`);
            this.startHeartbeat();
            this.callbacks.onMatchReady({
              role: "host",
              roomCode: this.roomCode,
              isBotFallback: false,
              turnsEnabled: this.hostTurnsEnabled,
              opponentName: this.opponentName,
              tableNumber: this.activeTableNumber
            });
          } else if (this.status === "connected") {
            if (msg.from === this.opponentPeerId) {
              this.post({
                type: "room_join_ack",
                from: this.peerId,
                to: msg.from,
                roomCode: this.roomCode,
                turnsEnabled: this.hostTurnsEnabled,
                hostName: this.localName,
                tableNumber: this.activeTableNumber ?? void 0
              });
            } else {
              this.post({
                type: "room_full",
                from: this.peerId,
                to: msg.from,
                roomCode: this.roomCode
              });
            }
          }
          break;
        }
        case "room_join_ack": {
          if (msg.to !== this.peerId || this.status !== "joining" && this.status !== "waiting_room" || this.roomCode !== msg.roomCode) {
            return;
          }
          this.clearTimers();
          this.opponentPeerId = msg.from;
          this.opponentName = sanitizeNickname(msg.hostName, "Player 1");
          this.role = "guest";
          this.hostTurnsEnabled = msg.turnsEnabled;
          if (typeof msg.tableNumber === "number") {
            this.activeTableNumber = msg.tableNumber;
          }
          this.setStatus("connected", `Connected to ${this.opponentName}!`);
          this.startHeartbeat();
          this.callbacks.onMatchReady({
            role: "guest",
            roomCode: this.roomCode,
            isBotFallback: false,
            turnsEnabled: msg.turnsEnabled,
            opponentName: this.opponentName,
            tableNumber: this.activeTableNumber
          });
          break;
        }
        case "room_full": {
          if (msg.to !== this.peerId || this.status !== "joining") return;
          this.clearTimers();
          this.roomCode = null;
          this.role = null;
          this.activeTableNumber = null;
          this.setStatus("error", "That table already has two players.");
          break;
        }
        case "quickmatch_seek": {
          if (this.status !== "searching") return;
          if (this.peerId < msg.from) {
            const code = generateRoomCode();
            const tableNumber = this.nextAvailableTableNumber();
            this.roomCode = code;
            this.subscribeRoomTopic(code);
            this.role = "host";
            this.opponentPeerId = msg.from;
            this.opponentName = sanitizeNickname(msg.name, "Opponent");
            this.activeTableNumber = tableNumber;
            this.clearTimers();
            this.localHostedTable = {
              id: code,
              tableNumber,
              status: "playing",
              turnsEnabled: this.hostTurnsEnabled,
              host: { peerId: this.peerId, name: this.localName, isBot: false },
              guest: { peerId: msg.from, name: this.opponentName, isBot: false },
              updatedAt: Date.now(),
              isSimulated: false
            };
            this.broadcastLocalTable();
            this.emitGroupTables();
            this.post({
              type: "quickmatch_offer",
              from: this.peerId,
              to: msg.from,
              roomCode: code,
              turnsEnabled: this.hostTurnsEnabled,
              hostName: this.localName,
              tableNumber
            });
          }
          break;
        }
        case "quickmatch_offer": {
          if (msg.to !== this.peerId || this.status !== "searching") return;
          this.clearTimers();
          this.roomCode = msg.roomCode;
          this.subscribeRoomTopic(msg.roomCode);
          this.role = "guest";
          this.opponentPeerId = msg.from;
          this.opponentName = sanitizeNickname(msg.hostName, "Opponent");
          this.hostTurnsEnabled = msg.turnsEnabled;
          this.activeTableNumber = typeof msg.tableNumber === "number" ? msg.tableNumber : null;
          this.post({
            type: "quickmatch_accept",
            from: this.peerId,
            to: msg.from,
            roomCode: msg.roomCode,
            guestName: this.localName
          });
          this.setStatus("connected", "Match found!");
          this.startHeartbeat();
          this.callbacks.onMatchReady({
            role: "guest",
            roomCode: msg.roomCode,
            isBotFallback: false,
            turnsEnabled: msg.turnsEnabled,
            opponentName: this.opponentName,
            tableNumber: this.activeTableNumber
          });
          break;
        }
        case "quickmatch_accept": {
          if (msg.to !== this.peerId || this.roomCode !== msg.roomCode) return;
          this.clearTimers();
          this.opponentPeerId = msg.from;
          this.opponentName = sanitizeNickname(msg.guestName, this.opponentName);
          if (this.localHostedTable) {
            this.localHostedTable.guest = {
              peerId: msg.from,
              name: this.opponentName,
              isBot: false
            };
            this.localHostedTable.status = "playing";
            this.broadcastLocalTable();
            this.emitGroupTables();
          }
          this.setStatus("connected", "Match found!");
          this.startHeartbeat();
          this.callbacks.onMatchReady({
            role: "host",
            roomCode: msg.roomCode,
            isBotFallback: false,
            turnsEnabled: this.hostTurnsEnabled,
            opponentName: this.opponentName,
            tableNumber: this.activeTableNumber
          });
          break;
        }
        case "move": {
          if (this.status !== "connected" || msg.roomCode !== this.roomCode) return;
          if (this.opponentPeerId && msg.from !== this.opponentPeerId) return;
          this.lastPongAt = Date.now();
          this.callbacks.onRemoteMove(msg.move, msg.turnCount);
          break;
        }
        case "end_chain": {
          if (this.status !== "connected" || msg.roomCode !== this.roomCode) return;
          if (this.opponentPeerId && msg.from !== this.opponentPeerId) return;
          this.lastPongAt = Date.now();
          this.callbacks.onRemoteEndChain(msg.turnCount);
          break;
        }
        case "turns_mode": {
          if (this.status !== "connected" || msg.roomCode !== this.roomCode) return;
          if (this.opponentPeerId && msg.from !== this.opponentPeerId) return;
          this.lastPongAt = Date.now();
          this.hostTurnsEnabled = msg.turnsEnabled;
          this.callbacks.onRemoteTurnsMode(msg.turnsEnabled);
          break;
        }
        case "rematch_req": {
          if (this.status !== "connected" || msg.roomCode !== this.roomCode) return;
          this.lastPongAt = Date.now();
          this.callbacks.onRematchRequested();
          break;
        }
        case "rematch_ack": {
          if (this.status !== "connected" || msg.roomCode !== this.roomCode) return;
          this.lastPongAt = Date.now();
          this.callbacks.onRematchAccepted();
          break;
        }
        case "ping": {
          if (this.status !== "connected" || msg.roomCode !== this.roomCode) return;
          this.lastPongAt = Date.now();
          this.post({ type: "pong", from: this.peerId, roomCode: this.roomCode });
          break;
        }
        case "pong": {
          if (this.status !== "connected" || msg.roomCode !== this.roomCode) return;
          this.lastPongAt = Date.now();
          break;
        }
        case "leave": {
          if (this.status !== "connected" || msg.roomCode !== this.roomCode) return;
          this.handleDisconnect();
          break;
        }
      }
    }
  };

  // src/onlineLobbyUI.ts
  var OnlineLobbyUI = class {
    constructor(handlers) {
      __publicField(this, "root");
      __publicField(this, "handlers");
      __publicField(this, "visible", false);
      __publicField(this, "activeTab", "private");
      __publicField(this, "status", "idle");
      __publicField(this, "relayState", "disconnected");
      __publicField(this, "roomCode", null);
      __publicField(this, "tableNumber", null);
      __publicField(this, "message", "");
      __publicField(this, "turnsEnabled", true);
      __publicField(this, "nickname", "Player");
      __publicField(this, "groupTables", []);
      __publicField(this, "copyFeedbackTimer", null);
      __publicField(this, "copiedKind", null);
      __publicField(this, "pendingAutoCopy", null);
      __publicField(this, "openedAt", 0);
      __publicField(this, "slowRelay", false);
      __publicField(this, "slowRelayTimer", null);
      this.handlers = handlers;
      this.root = this.ensureRoot();
    }
    ensureRoot() {
      if (this.root && document.body.contains(this.root)) {
        return this.root;
      }
      let el = document.getElementById("online-lobby-root");
      if (!el) {
        el = document.createElement("div");
        el.id = "online-lobby-root";
        el.setAttribute("aria-hidden", "true");
        const host = document.getElementById("game-root") ?? document.body;
        host.appendChild(el);
      }
      this.root = el;
      return el;
    }
    isOpen() {
      return this.visible;
    }
    getActiveTab() {
      return this.activeTab;
    }
    show(status, roomCode, message = "", turnsEnabled = true, nickname = "Player", groupTables = [], tab = "private", tableNumber = null) {
      this.visible = true;
      this.openedAt = performance.now();
      this.status = status;
      this.roomCode = roomCode;
      this.tableNumber = tableNumber;
      this.message = message;
      this.turnsEnabled = turnsEnabled;
      this.nickname = nickname;
      this.groupTables = groupTables;
      this.activeTab = tab;
      this.copiedKind = null;
      this.slowRelay = false;
      this.clearSlowRelayTimer();
      this.render();
    }
    clearSlowRelayTimer() {
      if (this.slowRelayTimer !== null) {
        window.clearTimeout(this.slowRelayTimer);
        this.slowRelayTimer = null;
      }
    }
    setRelayState(relayState) {
      const previous = this.relayState;
      this.relayState = relayState;
      if (relayState === "connected") {
        this.clearSlowRelayTimer();
        if (this.slowRelay) {
          this.slowRelay = false;
          if (this.visible) this.render();
        }
      } else if (relayState === "connecting" && !this.slowRelay && this.slowRelayTimer === null) {
        this.slowRelayTimer = window.setTimeout(() => {
          this.slowRelayTimer = null;
          if (this.relayState !== "connected") {
            this.slowRelay = true;
            if (this.visible) this.render();
          }
        }, 4e3);
      }
      if (previous !== relayState && this.visible && (this.status === "waiting_room" || this.status === "joining")) {
        this.render();
      }
    }
    relayConnectingLabel() {
      return this.slowRelay ? "Waking the game server \xB7 first match after a quiet spell can take up to a minute" : "Connecting Online Relay\u2026";
    }
    update(status, roomCode, message = "", turnsEnabled, tableNumber) {
      this.status = status;
      this.roomCode = roomCode;
      this.message = message;
      if (turnsEnabled !== void 0) {
        this.turnsEnabled = turnsEnabled;
      }
      if (tableNumber !== void 0) {
        this.tableNumber = tableNumber;
      }
      if (status === "waiting_room" && roomCode && this.pendingAutoCopy) {
        const kind = this.pendingAutoCopy;
        this.pendingAutoCopy = null;
        const text = kind === "link" ? buildInviteLink(roomCode) : roomCode;
        this.copyTextToClipboard(text, kind);
        return;
      }
      if (this.visible) {
        this.render();
      }
    }
    updateGroupTables(tables) {
      this.groupTables = tables;
      if (!this.visible || this.activeTab !== "group" || this.status !== "idle") {
        return;
      }
      const listEl = this.root?.querySelector("#lobby-tables-list");
      const summaryEl = this.root?.querySelector("#lobby-group-summary");
      if (listEl && summaryEl) {
        summaryEl.textContent = this.buildGroupSummaryText();
        listEl.innerHTML = this.renderGroupTableRowsHtml();
        this.bindTableJoinButtons(listEl);
      } else {
        this.render();
      }
    }
    setNickname(name) {
      this.nickname = name;
    }
    setTurnsEnabled(turnsEnabled) {
      this.turnsEnabled = turnsEnabled;
      if (this.visible) {
        this.render();
      }
    }
    hide() {
      this.visible = false;
      if (this.copyFeedbackTimer !== null) {
        window.clearTimeout(this.copyFeedbackTimer);
        this.copyFeedbackTimer = null;
      }
      const root = this.ensureRoot();
      if (root) {
        root.innerHTML = "";
        root.classList.remove("is-open");
        root.style.display = "none";
        root.setAttribute("aria-hidden", "true");
      }
    }
    destroy() {
      this.hide();
    }
    guardOpenClick(fn) {
      if (performance.now() - this.openedAt < 200) return;
      fn();
    }
    buildGroupSummaryText() {
      const tableCount = this.groupTables.length;
      let seated = 0;
      let openTables = 0;
      for (const t of this.groupTables) {
        seated += t.guest ? 2 : 1;
        if (t.status === "waiting" && !t.guest) openTables++;
      }
      const onlineCount = Math.max(seated + 1, 2);
      return `${onlineCount} Online \xB7 ${tableCount} Tables (${openTables} Open)`;
    }
    renderGroupTableRowsHtml() {
      if (this.groupTables.length === 0) {
        return `<div class="lobby-empty-tables">No active tables yet. Create a table or tap Auto-Pair.</div>`;
      }
      return this.groupTables.map((t) => {
        const isOpen = t.status === "waiting" && !t.guest;
        const modeChip = t.turnsEnabled ? "Standard" : "Free Play";
        const statusBadge = isOpen ? `<span class="lobby-badge-ready">1/2 Open</span>` : `<span class="lobby-badge-playing">2/2 Playing</span>`;
        const p1Name = this.escapeHtml(t.host.name);
        const p2Name = t.guest ? this.escapeHtml(t.guest.name) : "Waiting for 1 more\u2026";
        const seat2Class = t.guest ? "lobby-seat-filled" : "lobby-seat-open";
        const actionHtml = isOpen ? `<button type="button" class="lobby-btn lobby-btn-accent lobby-table-join-btn" data-table-id="${this.escapeHtml(t.id)}">Join</button>` : `<span class="lobby-table-full-pill">Full</span>`;
        return `
          <div class="lobby-table-row ${isOpen ? "is-open-seat" : "is-full"}">
            <div class="lobby-table-info">
              <div class="lobby-table-top">
                <span class="lobby-table-name">Table ${t.tableNumber}</span>
                <span class="lobby-mode-chip">${modeChip}</span>
                ${statusBadge}
              </div>
              <div class="lobby-table-seats">
                <span class="lobby-seat-filled">\u25CF ${p1Name}</span>
                <span class="lobby-seat-vs">vs</span>
                <span class="${seat2Class}">\u25CF ${p2Name}</span>
              </div>
            </div>
            <div class="lobby-table-action">
              ${actionHtml}
            </div>
          </div>
        `;
      }).join("");
    }
    bindTableJoinButtons(scope) {
      const buttons = scope.querySelectorAll(".lobby-table-join-btn");
      buttons.forEach((btn) => {
        btn.addEventListener("click", () => {
          const tableId = btn.dataset.tableId;
          if (!tableId) return;
          this.guardOpenClick(() => this.handlers.onJoinGroupTable(tableId));
        });
      });
    }
    render() {
      const root = this.ensureRoot();
      if (!root) return;
      root.classList.add("is-open");
      root.style.display = "flex";
      root.setAttribute("aria-hidden", "false");
      const turnsBtnClass = this.turnsEnabled ? "lobby-btn-secondary" : "lobby-btn-accent";
      const turnsBtnLabel = this.turnsEnabled ? "Turn Order: Standard" : "Turn Order: Free Play";
      if (this.status === "waiting_room" && this.roomCode) {
        const spacedCode = this.roomCode.split("").join(" ");
        const inviteLink = buildInviteLink(this.roomCode);
        const heading = this.tableNumber !== null ? `Table ${this.tableNumber} Open` : "Room Created";
        const subtitle = this.tableNumber !== null ? "Visible in Group Tables \xB7 or share code / link" : "Send this code or invite link to Player 2";
        const relayPillHtml = this.relayState === "connected" ? `<div class="lobby-status-pill"><span class="lobby-relay-dot"></span><span>Online Relay Connected</span></div>` : `<div class="lobby-status-pill"><span class="lobby-pulse-dot"></span><span>${this.escapeHtml(this.relayConnectingLabel())}</span></div>`;
        root.innerHTML = `
        <div class="lobby-card" role="dialog" aria-label="${this.escapeHtml(heading)}">
          <div class="lobby-header">
            <h2 class="lobby-title">${this.escapeHtml(heading)}</h2>
            <p class="lobby-subtitle">${this.escapeHtml(subtitle)}</p>
          </div>
          ${relayPillHtml}
          <div class="lobby-code-box">
            <div class="lobby-code-label">ROOM CODE</div>
            <span class="lobby-code-text">${spacedCode}</span>
          </div>
          <div class="lobby-link-box">
            <div class="lobby-code-label">INVITE LINK</div>
            <span class="lobby-link-text">${this.escapeHtml(inviteLink)}</span>
          </div>
          <div class="lobby-two-col">
            <button type="button" class="lobby-btn lobby-btn-primary lobby-btn-compact" id="lobby-btn-copy-code">
              ${this.copiedKind === "code" ? "Code Copied!" : "Copy Code"}
            </button>
            <button type="button" class="lobby-btn lobby-btn-secondary lobby-btn-compact" id="lobby-btn-copy-link">
              ${this.copiedKind === "link" ? "Link Copied!" : "Copy Link"}
            </button>
          </div>
          <button type="button" class="lobby-btn lobby-btn-accent lobby-btn-compact" id="lobby-btn-share-invite">
            ${this.copiedKind === "invite" ? "Invite Copied!" : "Send Invite (Share)"}
          </button>
          <div class="lobby-players-list">
            <div class="lobby-player-row">
              <span class="lobby-player-name">${this.escapeHtml(this.nickname)} (Ivory)</span>
              <span class="lobby-badge-ready">Ready</span>
            </div>
            <div class="lobby-player-row">
              <span class="lobby-player-name">Player 2 (Crimson)</span>
              <span class="lobby-badge-waiting"><span class="lobby-pulse-dot"></span>Waiting\u2026</span>
            </div>
          </div>
          <button type="button" class="lobby-btn ${turnsBtnClass} lobby-btn-compact" id="lobby-btn-turns">
            ${turnsBtnLabel}
          </button>
          <div class="lobby-two-col">
            <button type="button" class="lobby-btn lobby-btn-secondary lobby-btn-compact" id="lobby-btn-bot">
              Play Bot Now
            </button>
            <button type="button" class="lobby-btn lobby-btn-ghost lobby-btn-compact" id="lobby-btn-cancel">
              Cancel
            </button>
          </div>
        </div>
      `;
        root.querySelector("#lobby-btn-copy-code")?.addEventListener("click", () => {
          if (!this.roomCode) return;
          this.copyTextToClipboard(this.roomCode, "code");
        });
        root.querySelector("#lobby-btn-copy-link")?.addEventListener("click", () => {
          this.copyTextToClipboard(inviteLink, "link");
        });
        root.querySelector("#lobby-btn-share-invite")?.addEventListener("click", () => {
          if (!this.roomCode) return;
          this.shareInvite(this.roomCode, inviteLink);
        });
        root.querySelector("#lobby-btn-turns")?.addEventListener("click", () => {
          this.handlers.onToggleTurns();
        });
        root.querySelector("#lobby-btn-bot")?.addEventListener("click", () => {
          this.handlers.onPracticeBot();
        });
        root.querySelector("#lobby-btn-cancel")?.addEventListener("click", () => {
          this.handlers.onCancelWait();
        });
        return;
      }
      if (this.status === "searching") {
        root.innerHTML = `
        <div class="lobby-card" role="dialog" aria-label="Finding Match">
          <div class="lobby-header">
            <h2 class="lobby-title">Finding Pair</h2>
            <p class="lobby-subtitle">Matching players two-by-two</p>
          </div>
          <div class="lobby-status-pill">
            <span class="lobby-pulse-dot"></span>
            <span>${this.escapeHtml(this.message || "Searching for an opponent\u2026")}</span>
          </div>
          <p class="lobby-hint">Open another tab to pair live, or play a Practice Bot right away.</p>
          <div class="lobby-actions-stack">
            <button type="button" class="lobby-btn lobby-btn-accent" id="lobby-btn-bot">
              Play Practice Bot
            </button>
            <button type="button" class="lobby-btn lobby-btn-secondary" id="lobby-btn-cancel">
              Cancel Search
            </button>
          </div>
        </div>
      `;
        root.querySelector("#lobby-btn-bot")?.addEventListener("click", () => this.handlers.onPracticeBot());
        root.querySelector("#lobby-btn-cancel")?.addEventListener("click", () => this.handlers.onCancelWait());
        return;
      }
      if (this.status === "joining") {
        const relayNote = this.relayState === "connected" ? "Connected to online relay \xB7 Waiting for host\u2026" : this.relayConnectingLabel();
        root.innerHTML = `
        <div class="lobby-card" role="dialog" aria-label="Joining Room">
          <div class="lobby-header">
            <h2 class="lobby-title">Joining Room</h2>
            <p class="lobby-subtitle">${this.escapeHtml(this.message || "Connecting\u2026")}</p>
          </div>
          <div class="lobby-status-pill">
            <span class="lobby-pulse-dot"></span>
            <span>${relayNote}</span>
          </div>
          <button type="button" class="lobby-btn lobby-btn-secondary" id="lobby-btn-cancel">
            Cancel
          </button>
        </div>
      `;
        root.querySelector("#lobby-btn-cancel")?.addEventListener("click", () => this.handlers.onCancelWait());
        return;
      }
      const errorHtml = this.status === "error" && this.message ? `<div class="lobby-error">${this.escapeHtml(this.message)}</div>` : "";
      const tabBarHtml = `
      <div class="lobby-tabs" role="tablist" aria-label="Online Lobby Modes">
        <button
          type="button"
          role="tab"
          aria-selected="${this.activeTab === "private"}"
          class="lobby-tab ${this.activeTab === "private" ? "is-active" : ""}"
          id="lobby-tab-private"
        >
          Room Code &amp; Link
        </button>
        <button
          type="button"
          role="tab"
          aria-selected="${this.activeTab === "group"}"
          class="lobby-tab ${this.activeTab === "group" ? "is-active" : ""}"
          id="lobby-tab-group"
        >
          Group Tables (2\xD72)
        </button>
      </div>
    `;
      if (this.activeTab === "group") {
        root.innerHTML = `
        <div class="lobby-card lobby-card-wide" role="dialog" aria-label="Online Group Tables Lobby">
          <div class="lobby-header">
            <h2 class="lobby-title">Online Lobby</h2>
            <p class="lobby-subtitle">Play simultaneously in 2-player pairs</p>
          </div>

          ${tabBarHtml}

          <div class="lobby-group-bar">
            <div class="lobby-summary-pill" id="lobby-group-summary">
              ${this.escapeHtml(this.buildGroupSummaryText())}
            </div>
            <label class="lobby-name-wrap" aria-label="Your Nickname">
              <span class="lobby-name-label">Name</span>
              <input
                type="text"
                id="lobby-name-input"
                class="lobby-name-input"
                maxlength="16"
                value="${this.escapeHtml(this.nickname)}"
                placeholder="Player"
                spellcheck="false"
              />
            </label>
          </div>

          <div class="lobby-two-col">
            <button type="button" class="lobby-btn lobby-btn-primary" id="lobby-btn-autopair">
              Auto-Pair (2\xD72)
            </button>
            <button type="button" class="lobby-btn lobby-btn-accent" id="lobby-btn-new-table">
              Create Table
            </button>
          </div>

          ${errorHtml}

          <div class="lobby-tables-list" id="lobby-tables-list" aria-label="Active 2-Player Tables">
            ${this.renderGroupTableRowsHtml()}
          </div>

          <div class="lobby-two-col">
            <button type="button" class="lobby-btn ${turnsBtnClass} lobby-btn-compact" id="lobby-btn-turns">
              ${turnsBtnLabel}
            </button>
            <button type="button" class="lobby-btn lobby-btn-ghost lobby-btn-compact" id="lobby-btn-back">
              Back to Menu
            </button>
          </div>
        </div>
      `;
        this.bindTabButtons(root);
        const nameInput2 = root.querySelector("#lobby-name-input");
        nameInput2?.addEventListener("input", () => {
          this.nickname = nameInput2.value;
          this.handlers.onNicknameChange(nameInput2.value);
        });
        root.querySelector("#lobby-btn-autopair")?.addEventListener("click", () => {
          this.guardOpenClick(() => this.handlers.onAutoPair());
        });
        root.querySelector("#lobby-btn-new-table")?.addEventListener("click", () => {
          this.guardOpenClick(() => this.handlers.onCreateGroupTable());
        });
        root.querySelector("#lobby-btn-turns")?.addEventListener("click", () => {
          this.guardOpenClick(() => this.handlers.onToggleTurns());
        });
        root.querySelector("#lobby-btn-back")?.addEventListener("click", () => {
          this.guardOpenClick(() => this.handlers.onClose());
        });
        const listEl = root.querySelector("#lobby-tables-list");
        if (listEl) {
          this.bindTableJoinButtons(listEl);
        }
        return;
      }
      root.innerHTML = `
      <div class="lobby-card lobby-card-wide" role="dialog" aria-label="Online Room Match">
        <div class="lobby-header">
          <h2 class="lobby-title">Online Match</h2>
          <p class="lobby-subtitle">Create a room and share the code or link to play together</p>
        </div>

        ${tabBarHtml}

        <div class="lobby-group-bar">
          <div class="lobby-summary-pill">Play Anywhere Online</div>
          <label class="lobby-name-wrap" aria-label="Your Nickname">
            <span class="lobby-name-label">Name</span>
            <input
              type="text"
              id="lobby-name-input"
              class="lobby-name-input"
              maxlength="16"
              value="${this.escapeHtml(this.nickname)}"
              placeholder="Player"
              spellcheck="false"
            />
          </label>
        </div>

        <div class="lobby-two-col">
          <button type="button" class="lobby-btn lobby-btn-primary lobby-btn-compact" id="lobby-btn-create">
            Create Room (Code)
          </button>
          <button type="button" class="lobby-btn lobby-btn-accent lobby-btn-compact" id="lobby-btn-create-link">
            Create Link
          </button>
        </div>

        <div class="lobby-divider"><span>join by code or link</span></div>

        <form class="lobby-join-row" id="lobby-join-form" autocomplete="off">
          <input
            type="text"
            id="lobby-code-input"
            class="lobby-input"
            maxlength="240"
            placeholder="ENTER CODE OR PASTE LINK"
            aria-label="Room Code or Invite Link"
            spellcheck="false"
          />
          <button type="submit" class="lobby-btn lobby-btn-accent lobby-join-btn">
            Join
          </button>
        </form>
        <p class="lobby-hint">Create a room code or invite link and send it to a friend with Hexapawn Clash, or paste their code/link here to play together.</p>

        ${errorHtml}

        <div class="lobby-two-col">
          <button type="button" class="lobby-btn ${turnsBtnClass} lobby-btn-compact" id="lobby-btn-turns">
            ${turnsBtnLabel}
          </button>
          <button type="button" class="lobby-btn lobby-btn-secondary lobby-btn-compact" id="lobby-btn-quick">
            Quick Match
          </button>
        </div>

        <button type="button" class="lobby-btn lobby-btn-ghost lobby-btn-compact" id="lobby-btn-back">
          Back to Menu
        </button>
      </div>
    `;
      this.bindTabButtons(root);
      const nameInput = root.querySelector("#lobby-name-input");
      nameInput?.addEventListener("input", () => {
        this.nickname = nameInput.value;
        this.handlers.onNicknameChange(nameInput.value);
      });
      root.querySelector("#lobby-btn-create")?.addEventListener("click", () => {
        this.guardOpenClick(() => {
          this.pendingAutoCopy = "code";
          this.handlers.onCreateRoom();
        });
      });
      root.querySelector("#lobby-btn-create-link")?.addEventListener("click", () => {
        this.guardOpenClick(() => {
          this.pendingAutoCopy = "link";
          this.handlers.onCreateRoom();
        });
      });
      root.querySelector("#lobby-btn-turns")?.addEventListener("click", () => {
        this.guardOpenClick(() => this.handlers.onToggleTurns());
      });
      root.querySelector("#lobby-btn-quick")?.addEventListener("click", () => {
        this.guardOpenClick(() => this.handlers.onQuickMatch());
      });
      const form = root.querySelector("#lobby-join-form");
      const input = root.querySelector("#lobby-code-input");
      input?.addEventListener("input", () => {
        const val = input.value;
        if (val.length <= 8 && /^[A-Za-z0-9]+$/.test(val)) {
          input.value = val.toUpperCase();
        }
      });
      form?.addEventListener("submit", (e) => {
        e.preventDefault();
        const raw = input?.value ?? "";
        const extracted = extractRoomCode(raw);
        this.guardOpenClick(() => this.handlers.onJoinRoom(extracted || raw));
      });
      root.querySelector("#lobby-btn-back")?.addEventListener("click", () => {
        this.guardOpenClick(() => this.handlers.onClose());
      });
    }
    bindTabButtons(root) {
      root.querySelector("#lobby-tab-group")?.addEventListener("click", () => {
        this.guardOpenClick(() => {
          if (this.activeTab !== "group") {
            this.activeTab = "group";
            this.status = "idle";
            this.message = "";
            this.render();
          }
        });
      });
      root.querySelector("#lobby-tab-private")?.addEventListener("click", () => {
        this.guardOpenClick(() => {
          if (this.activeTab !== "private") {
            this.activeTab = "private";
            this.status = "idle";
            this.message = "";
            this.render();
          }
        });
      });
    }
    copyTextToClipboard(text, kind) {
      const finish = () => {
        this.copiedKind = kind;
        this.render();
        if (this.copyFeedbackTimer !== null) {
          window.clearTimeout(this.copyFeedbackTimer);
        }
        this.copyFeedbackTimer = window.setTimeout(() => {
          this.copiedKind = null;
          if (this.visible && this.status === "waiting_room") {
            this.render();
          }
        }, 1800);
      };
      if (window.AndroidBridge?.copyText) {
        try {
          window.AndroidBridge.copyText(text);
          finish();
          return;
        } catch {
        }
      }
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(finish, () => {
          this.fallbackExecCopy(text);
          finish();
        });
      } else {
        this.fallbackExecCopy(text);
        finish();
      }
    }
    fallbackExecCopy(text) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
      }
    }
    shareInvite(code, link) {
      const shareText = `Join my Hexapawn Clash match!
Room Code: ${code}
${link}`;
      if (window.AndroidBridge?.shareInvite) {
        try {
          window.AndroidBridge.shareInvite(shareText, "Hexapawn Clash Invite");
          return;
        } catch {
        }
      }
      if (typeof navigator.share === "function") {
        navigator.share({
          title: "Hexapawn Clash Match Invite",
          text: `Join my Hexapawn Clash match! Room Code: ${code}`,
          url: link
        }).catch(() => {
          this.copyTextToClipboard(shareText, "invite");
        });
        return;
      }
      this.copyTextToClipboard(shareText, "invite");
    }
    escapeHtml(str) {
      return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
  };

  // src/platform.ts
  var STORAGE_KEY = "hexapawn_clash_stats_v1";
  var memoryFallback = /* @__PURE__ */ new Map();
  var DEFAULT_STATS = {
    ivoryWins: 0,
    crimsonWins: 0,
    draws: 0,
    muted: false,
    preferredMode: "pass_and_play",
    preferredDifficulty: "medium",
    turnsEnabled: true,
    nickname: ""
  };
  function isValidMode(val) {
    return val === "pass_and_play" || val === "vs_computer" || val === "online";
  }
  function isValidDifficulty(val) {
    return val === "easy" || val === "medium" || val === "hard";
  }
  function safeLocalGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memoryFallback.get(key) ?? null;
    }
  }
  function safeLocalSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      memoryFallback.set(key, value);
    }
  }
  async function loadStats() {
    try {
      let raw = null;
      if (window.pillowfort?.storage?.getItem) {
        const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 600));
        raw = await Promise.race([window.pillowfort.storage.getItem(STORAGE_KEY), timeout]);
      } else {
        raw = safeLocalGet(STORAGE_KEY);
      }
      if (!raw) return { ...DEFAULT_STATS };
      const parsed = JSON.parse(raw);
      return {
        ivoryWins: typeof parsed.ivoryWins === "number" ? parsed.ivoryWins : 0,
        crimsonWins: typeof parsed.crimsonWins === "number" ? parsed.crimsonWins : 0,
        draws: typeof parsed.draws === "number" ? parsed.draws : 0,
        muted: typeof parsed.muted === "boolean" ? parsed.muted : false,
        preferredMode: isValidMode(parsed.preferredMode) ? parsed.preferredMode : "pass_and_play",
        preferredDifficulty: isValidDifficulty(parsed.preferredDifficulty) ? parsed.preferredDifficulty : "medium",
        turnsEnabled: typeof parsed.turnsEnabled === "boolean" ? parsed.turnsEnabled : true,
        nickname: typeof parsed.nickname === "string" ? parsed.nickname.slice(0, 16) : ""
      };
    } catch {
      return { ...DEFAULT_STATS };
    }
  }
  async function saveStats(stats) {
    const payload = JSON.stringify(stats);
    try {
      if (window.pillowfort?.storage?.setItem) {
        await window.pillowfort.storage.setItem(STORAGE_KEY, payload);
      } else {
        safeLocalSet(STORAGE_KEY, payload);
      }
    } catch {
      memoryFallback.set(STORAGE_KEY, payload);
    }
  }

  // src/scenes/GameScene.ts
  var FONT_DISPLAY = "'Spectral', Georgia, serif";
  var FONT_UI = "'Varela Round', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  var TEXT_RES = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
  var GameScene = class extends import_phaser.default.Scene {
    constructor() {
      super({ key: "GameScene" });
      __publicField(this, "screen", "title");
      __publicField(this, "mode", "pass_and_play");
      __publicField(this, "difficulty", "medium");
      __publicField(this, "turnsEnabled", true);
      __publicField(this, "onlineStatus", "idle");
      __publicField(this, "onlineRoomCode", null);
      __publicField(this, "onlineRole", null);
      __publicField(this, "aiThinking", false);
      __publicField(this, "boardState", createInitialBoardState(true));
      __publicField(this, "rulesOpen", false);
      __publicField(this, "quitOpen", false);
      __publicField(this, "quitMode", "match");
      __publicField(this, "stats", {
        ivoryWins: 0,
        crimsonWins: 0,
        draws: 0,
        muted: false,
        preferredMode: "pass_and_play",
        preferredDifficulty: "medium",
        turnsEnabled: true
      });
      __publicField(this, "layout");
      __publicField(this, "isAnimating", false);
      __publicField(this, "pulseTime", 0);
      __publicField(this, "bgmStarted", false);
      __publicField(this, "bgmSound", null);
      // AI & Online state
      __publicField(this, "aiTimer", null);
      __publicField(this, "aiQueuedSteps", []);
      __publicField(this, "aiRecentMoves", []);
      __publicField(this, "onlineManager");
      __publicField(this, "onlineLobbyUI");
      __publicField(this, "remoteQueue", []);
      __publicField(this, "disconnectOpen", false);
      __publicField(this, "rematchLocalRequested", false);
      __publicField(this, "rematchRemoteRequested", false);
      // Layers
      __publicField(this, "tabletopImage");
      __publicField(this, "tabletopVignette");
      __publicField(this, "boardLayer");
      __publicField(this, "boardShadowGfx");
      __publicField(this, "boardWoodImage");
      __publicField(this, "boardFrameGfx");
      __publicField(this, "boardLinesGfx");
      __publicField(this, "highlightGfx");
      __publicField(this, "beadLayer");
      __publicField(this, "fxLayer");
      // Bead visuals indexed by nodeId (0..36)
      __publicField(this, "beadVisuals", new Array(37).fill(null));
      __publicField(this, "currentValidMoves", []);
      // HUD
      __publicField(this, "hudLayer");
      __publicField(this, "modeBadgeBg");
      __publicField(this, "modeBadgeText");
      __publicField(this, "modeBadge");
      __publicField(this, "p1Card");
      __publicField(this, "p2Card");
      __publicField(this, "p1CardBg");
      __publicField(this, "p2CardBg");
      __publicField(this, "p1Icon");
      __publicField(this, "p2Icon");
      __publicField(this, "p1Title");
      __publicField(this, "p2Title");
      __publicField(this, "p1StatsText");
      __publicField(this, "p2StatsText");
      __publicField(this, "p1TurnBadge");
      __publicField(this, "p2TurnBadge");
      __publicField(this, "p1TrayGfx");
      __publicField(this, "p2TrayGfx");
      __publicField(this, "chainBanner");
      __publicField(this, "chainBannerBg");
      __publicField(this, "chainBannerText");
      // Utility buttons
      __publicField(this, "btnMenu");
      __publicField(this, "btnRules");
      __publicField(this, "btnRestart");
      __publicField(this, "btnMute");
      __publicField(this, "btnHudTurns");
      __publicField(this, "btnEndTurn");
      // Title Overlay
      __publicField(this, "titleOverlay");
      __publicField(this, "titleDim");
      __publicField(this, "titleCard");
      __publicField(this, "titleCardBg");
      __publicField(this, "titleHeading");
      __publicField(this, "titleSub");
      __publicField(this, "titleRecord");
      __publicField(this, "btnModePass");
      __publicField(this, "btnModeAI");
      __publicField(this, "btnModeOnline");
      __publicField(this, "difficultyRow");
      __publicField(this, "btnDiffEasy");
      __publicField(this, "btnDiffMedium");
      __publicField(this, "btnDiffHard");
      __publicField(this, "btnTitleTurns");
      __publicField(this, "btnPlayMatch");
      __publicField(this, "btnTitleRules");
      __publicField(this, "btnTitleExit");
      // Rules Overlay
      __publicField(this, "rulesOverlay");
      __publicField(this, "rulesDim");
      __publicField(this, "rulesCard");
      __publicField(this, "rulesCardBg");
      __publicField(this, "rulesTitle");
      __publicField(this, "rulesBody");
      __publicField(this, "btnRulesClose");
      // Victory Overlay
      __publicField(this, "victoryOverlay");
      __publicField(this, "victoryDim");
      __publicField(this, "victoryCard");
      __publicField(this, "victoryCardBg");
      __publicField(this, "victoryIcon");
      __publicField(this, "victoryTitle");
      __publicField(this, "victoryReason");
      __publicField(this, "victorySummary");
      __publicField(this, "btnPlayAgain");
      __publicField(this, "btnVictoryMenu");
      // Disconnect Overlay
      __publicField(this, "disconnectOverlay");
      __publicField(this, "disconnectDim");
      __publicField(this, "disconnectCard");
      __publicField(this, "disconnectCardBg");
      __publicField(this, "disconnectTitle");
      __publicField(this, "disconnectBody");
      __publicField(this, "btnContinueAI");
      __publicField(this, "btnDisconnectMenu");
      // Quit Match Confirmation Overlay
      __publicField(this, "quitOverlay");
      __publicField(this, "quitDim");
      __publicField(this, "quitCard");
      __publicField(this, "quitCardBg");
      __publicField(this, "quitTitle");
      __publicField(this, "quitBody");
      __publicField(this, "btnQuitConfirm");
      __publicField(this, "btnQuitResume");
      __publicField(this, "resizeHandler");
    }
    preload() {
      this.load.image("tabletop", "assets/backgrounds/tabletop.png");
      this.load.image("board_wood", "assets/backgrounds/board_wood.png");
      this.load.image("bead_ivory", "assets/sprites/bead_ivory.png");
      this.load.image("bead_crimson", "assets/sprites/bead_crimson.png");
      this.load.audio("bgm_tabletop", "assets/audio/bgm_tabletop.mp3");
      this.load.audio("sfx_select", "assets/audio/select.wav");
      this.load.audio("sfx_move", "assets/audio/move.wav");
      this.load.audio("sfx_capture", "assets/audio/capture.wav");
      this.load.audio("sfx_chain", "assets/audio/chain.wav");
      this.load.audio("sfx_victory", "assets/audio/victory.wav");
      this.load.audio("sfx_ui", "assets/audio/ui_click.wav");
    }
    create() {
      this.screen = "title";
      this.mode = "pass_and_play";
      this.difficulty = "medium";
      this.turnsEnabled = true;
      this.onlineStatus = "idle";
      this.onlineRoomCode = null;
      this.onlineRole = null;
      this.aiThinking = false;
      this.aiTimer = null;
      this.aiQueuedSteps = [];
      this.aiRecentMoves = [];
      this.remoteQueue = [];
      this.disconnectOpen = false;
      this.rematchLocalRequested = false;
      this.rematchRemoteRequested = false;
      this.boardState = createInitialBoardState(this.turnsEnabled);
      this.rulesOpen = false;
      this.quitOpen = false;
      this.isAnimating = false;
      this.pulseTime = 0;
      this.currentValidMoves = [];
      this.beadVisuals = new Array(37).fill(null);
      this.initOnlineSystems();
      this.ensureSparkTexture();
      this.buildLayers();
      this.buildHud();
      this.buildTitleOverlay();
      this.buildRulesOverlay();
      this.buildVictoryOverlay();
      this.buildDisconnectOverlay();
      this.buildQuitOverlay();
      this.layout = this.computeLayout(this.scale.width, this.scale.height);
      this.applyLayout();
      this.rebuildBeadVisuals();
      this.refreshTitleSelectionUI();
      this.refreshHud();
      this.refreshOverlays();
      this.input.on("pointerdown", (pointer) => {
        this.unlockAudio();
        if (this.screen !== "playing" || this.rulesOpen || this.quitOpen || this.disconnectOpen || this.isLobbyOpen() || this.isAnimating) {
          return;
        }
        this.handleBoardPointerDown(pointer.x, pointer.y);
      });
      this.input.keyboard?.on("keydown-ENTER", () => {
        if (this.isLobbyOpen()) return;
        this.unlockAudio();
        if (this.rulesOpen) {
          this.toggleRules(false);
        } else if (this.disconnectOpen) {
          this.returnToMenu();
        } else if (this.screen === "title") {
          this.handlePrimaryTitleAction();
        } else if (this.screen === "gameover") {
          this.handlePlayAgainClick();
        }
      });
      this.input.keyboard?.on("keydown-SPACE", () => {
        if (this.isLobbyOpen()) return;
        this.unlockAudio();
        if (this.rulesOpen) {
          this.toggleRules(false);
        } else if (this.screen === "title") {
          this.handlePrimaryTitleAction();
        } else if (this.screen === "gameover") {
          this.handlePlayAgainClick();
        } else if (this.screen === "playing" && this.boardState.chainNode !== null) {
          this.endChainTurn();
        }
      });
      this.input.keyboard?.on("keydown-ESC", () => {
        if (this.quitOpen) {
          this.toggleQuitConfirm(false);
        } else if (this.isLobbyOpen()) {
          this.closeOnlineLobby();
        } else if (this.rulesOpen) {
          this.toggleRules(false);
        } else if (this.screen === "playing") {
          this.toggleQuitConfirm(true);
        }
      });
      this.resizeHandler = (gameSize) => {
        if (!this.scene.isActive()) return;
        this.layout = this.computeLayout(gameSize.width, gameSize.height);
        this.applyLayout();
        this.syncBeadPositionsImmediate();
        this.refreshHud();
        this.refreshOverlays();
      };
      this.scale.on("resize", this.resizeHandler);
      this.events.once(import_phaser.default.Scenes.Events.SHUTDOWN, () => {
        this.cancelAI();
        if (this.resizeHandler) {
          this.scale.off("resize", this.resizeHandler);
          this.resizeHandler = void 0;
        }
        this.onlineLobbyUI?.destroy();
        this.onlineManager?.destroy();
        if (window.handleHexapawnInvite) {
          delete window.handleHexapawnInvite;
        }
        if (window.handleNativeBack) {
          delete window.handleNativeBack;
        }
        this.bgmSound?.stop();
        this.bgmSound = null;
        this.bgmStarted = false;
      });
      void loadStats().then((loaded) => {
        if (!this.scene.isActive()) return;
        this.stats = loaded;
        this.sound.mute = this.stats.muted;
        if (loaded.preferredDifficulty) {
          this.difficulty = loaded.preferredDifficulty;
        }
        if (loaded.preferredMode && loaded.preferredMode !== "online") {
          this.mode = loaded.preferredMode;
        }
        if (typeof loaded.turnsEnabled === "boolean") {
          this.turnsEnabled = loaded.turnsEnabled;
          this.boardState.turnsEnabled = loaded.turnsEnabled;
        }
        if (loaded.nickname && loaded.nickname.trim().length > 0) {
          this.onlineManager.setLocalName(loaded.nickname);
          this.onlineLobbyUI.setNickname(this.onlineManager.localName);
        }
        this.updateMuteLabel();
        this.updateTitleRecordText();
        this.refreshTitleSelectionUI();
        this.refreshHud();
        this.layoutOverlays();
        const pendingInviteCode = getInitialInviteCodeFromUrl();
        if (pendingInviteCode) {
          this.joinPrivateRoom(pendingInviteCode);
        }
      });
      window.handleHexapawnInvite = (rawCodeOrUrl) => {
        if (!this.scene.isActive()) return;
        const code = extractRoomCode(rawCodeOrUrl);
        if (code.length >= 4) {
          this.joinPrivateRoom(code);
        }
      };
      window.handleNativeBack = () => {
        if (!this.scene.isActive()) return false;
        if (this.quitOpen) {
          this.toggleQuitConfirm(false);
          return true;
        }
        if (this.rulesOpen) {
          this.toggleRules(false);
          return true;
        }
        if (this.isLobbyOpen()) {
          this.closeOnlineLobby();
          return true;
        }
        if (this.disconnectOpen) {
          this.returnToMenu();
          return true;
        }
        if (this.screen === "playing") {
          this.toggleQuitConfirm(true);
          return true;
        }
        if (this.screen === "gameover") {
          this.returnToMenu();
          return true;
        }
        return false;
      };
    }
    update(_time, delta) {
      this.pulseTime += delta * 4e-3;
      if (this.screen === "playing") {
        this.drawHighlights();
      }
    }
    // ---------------------------------------------------------------------------
    // Online Multiplayer Integration
    // ---------------------------------------------------------------------------
    initOnlineSystems() {
      this.onlineManager = new OnlineManager({
        onStatusChange: (status, message) => {
          this.onlineStatus = status;
          this.onlineRoomCode = this.onlineManager.roomCode;
          this.onlineRole = this.onlineManager.role;
          this.onlineLobbyUI.update(
            status,
            this.onlineManager.roomCode,
            message ?? "",
            this.turnsEnabled,
            this.onlineManager.activeTableNumber
          );
          if (this.screen === "playing" && this.scene.isActive()) {
            this.refreshHud();
          }
        },
        onRelayStateChange: (relayState) => {
          this.onlineLobbyUI.setRelayState(relayState);
        },
        onMatchReady: (info) => {
          this.onlineRole = info.role;
          this.onlineRoomCode = info.roomCode;
          this.onlineStatus = "connected";
          this.mode = "online";
          if (typeof info.turnsEnabled === "boolean") {
            this.turnsEnabled = info.turnsEnabled;
          }
          this.onlineLobbyUI.hide();
          this.startOnlineMatch(Boolean(info.isBotFallback));
        },
        onGroupTablesChange: (tables) => {
          this.onlineLobbyUI.updateGroupTables(tables);
        },
        onRemoteMove: (move) => {
          this.handleRemoteAction({ kind: "move", move });
        },
        onRemoteEndChain: () => {
          this.handleRemoteAction({ kind: "end_chain" });
        },
        onRemoteTurnsMode: (turnsEnabled) => {
          this.setTurnsEnabled(turnsEnabled, false);
        },
        onRematchRequested: () => {
          this.rematchRemoteRequested = true;
          if (this.rematchLocalRequested) {
            this.onlineManager.sendRematchAccept();
            this.startOnlineMatch(this.onlineManager.isBotFallback);
          } else if (this.screen === "gameover") {
            this.refreshVictoryModal();
          }
        },
        onRematchAccepted: () => {
          this.startOnlineMatch(this.onlineManager.isBotFallback);
        },
        onOpponentDisconnected: () => {
          if (this.screen === "playing" || this.screen === "gameover") {
            this.cancelAI();
            this.quitOpen = false;
            this.disconnectOpen = true;
            this.refreshOverlays();
          }
        }
      });
      this.onlineLobbyUI = new OnlineLobbyUI({
        onQuickMatch: () => {
          this.unlockAudio();
          this.playSfx("sfx_ui");
          this.onlineManager.startQuickMatch(this.turnsEnabled);
        },
        onCreateRoom: () => {
          this.unlockAudio();
          this.playSfx("sfx_ui");
          this.onlineManager.createRoom(void 0, this.turnsEnabled);
        },
        onJoinRoom: (code) => {
          this.unlockAudio();
          this.playSfx("sfx_ui");
          this.onlineManager.joinRoom(code, this.turnsEnabled);
        },
        onCreateGroupTable: () => {
          this.unlockAudio();
          this.playSfx("sfx_ui");
          this.onlineManager.createGroupTable(this.turnsEnabled);
        },
        onJoinGroupTable: (tableId) => {
          this.unlockAudio();
          this.playSfx("sfx_ui");
          this.onlineManager.joinGroupTable(tableId, this.turnsEnabled);
        },
        onAutoPair: () => {
          this.unlockAudio();
          this.playSfx("sfx_ui");
          this.onlineManager.autoPairGroupTable(this.turnsEnabled);
        },
        onNicknameChange: (name) => {
          this.onlineManager.setLocalName(name);
          this.stats.nickname = this.onlineManager.localName;
          void saveStats(this.stats);
        },
        onToggleTurns: () => {
          this.toggleTurnsEnabled();
        },
        onPracticeBot: () => {
          this.unlockAudio();
          this.playSfx("sfx_ui");
          this.onlineManager.startPracticeBotMatch(this.turnsEnabled);
        },
        onCancelWait: () => {
          this.playSfx("sfx_ui");
          this.onlineManager.leaveSession(true);
        },
        onClose: () => {
          this.closeOnlineLobby();
        }
      });
    }
    isLobbyOpen() {
      return this.onlineLobbyUI?.isOpen() ?? false;
    }
    getLobbyTab() {
      return this.onlineLobbyUI?.getActiveTab() ?? "group";
    }
    getGroupTableCount() {
      return this.onlineManager?.getGroupTables().length ?? 0;
    }
    getActiveTableName() {
      return this.onlineManager?.getActiveTableLabel() ?? null;
    }
    openOnlineLobby(tab = "private") {
      this.unlockAudio();
      this.playSfx("sfx_ui");
      this.mode = "online";
      this.rulesOpen = false;
      this.disconnectOpen = false;
      this.refreshTitleSelectionUI();
      this.onlineManager.leaveSession(false);
      this.onlineManager.refreshGroupLobby();
      this.onlineLobbyUI.setRelayState(this.onlineManager.relayState);
      this.onlineLobbyUI.show(
        "idle",
        null,
        "",
        this.turnsEnabled,
        this.onlineManager.localName,
        this.onlineManager.getGroupTables(),
        tab,
        null
      );
      this.refreshOverlays();
    }
    closeOnlineLobby() {
      this.playSfx("sfx_ui");
      this.onlineManager.exitOnlineMode();
      this.onlineLobbyUI.hide();
      this.refreshOverlays();
    }
    createPrivateRoom(customCode) {
      this.unlockAudio();
      this.playSfx("sfx_ui");
      this.mode = "online";
      this.rulesOpen = false;
      this.disconnectOpen = false;
      this.refreshTitleSelectionUI();
      if (!this.isLobbyOpen()) {
        this.onlineLobbyUI.show(
          "idle",
          null,
          "",
          this.turnsEnabled,
          this.onlineManager.localName,
          this.onlineManager.getGroupTables(),
          "private",
          null
        );
      }
      const code = this.onlineManager.createRoom(customCode, this.turnsEnabled);
      this.refreshOverlays();
      return code;
    }
    joinPrivateRoom(code) {
      this.unlockAudio();
      this.playSfx("sfx_ui");
      this.mode = "online";
      this.rulesOpen = false;
      this.disconnectOpen = false;
      this.refreshTitleSelectionUI();
      if (!this.isLobbyOpen()) {
        this.onlineLobbyUI.show(
          "idle",
          null,
          "",
          this.turnsEnabled,
          this.onlineManager.localName,
          this.onlineManager.getGroupTables(),
          "private",
          null
        );
      }
      this.onlineManager.joinRoom(code, this.turnsEnabled);
      this.refreshOverlays();
    }
    createGroupTable() {
      this.unlockAudio();
      this.playSfx("sfx_ui");
      this.mode = "online";
      this.rulesOpen = false;
      this.disconnectOpen = false;
      this.refreshTitleSelectionUI();
      if (!this.isLobbyOpen()) {
        this.onlineLobbyUI.show(
          "idle",
          null,
          "",
          this.turnsEnabled,
          this.onlineManager.localName,
          this.onlineManager.getGroupTables(),
          "group",
          null
        );
      }
      const table = this.onlineManager.createGroupTable(this.turnsEnabled);
      this.refreshOverlays();
      return table;
    }
    joinGroupTable(tableId) {
      this.unlockAudio();
      this.playSfx("sfx_ui");
      this.mode = "online";
      this.rulesOpen = false;
      this.disconnectOpen = false;
      this.refreshTitleSelectionUI();
      if (!this.isLobbyOpen()) {
        this.onlineLobbyUI.show(
          "idle",
          null,
          "",
          this.turnsEnabled,
          this.onlineManager.localName,
          this.onlineManager.getGroupTables(),
          "group",
          null
        );
      }
      this.onlineManager.joinGroupTable(tableId, this.turnsEnabled);
      this.refreshOverlays();
    }
    autoPairGroupTable() {
      this.unlockAudio();
      this.playSfx("sfx_ui");
      this.mode = "online";
      this.rulesOpen = false;
      this.disconnectOpen = false;
      this.refreshTitleSelectionUI();
      if (!this.isLobbyOpen()) {
        this.onlineLobbyUI.show(
          "idle",
          null,
          "",
          this.turnsEnabled,
          this.onlineManager.localName,
          this.onlineManager.getGroupTables(),
          "group",
          null
        );
      }
      this.onlineManager.autoPairGroupTable(this.turnsEnabled);
      this.refreshOverlays();
    }
    startOnlineMatch(_isBotFallback) {
      this.cancelAI();
      this.aiRecentMoves = [];
      this.remoteQueue = [];
      this.rematchLocalRequested = false;
      this.rematchRemoteRequested = false;
      this.disconnectOpen = false;
      this.quitOpen = false;
      this.rulesOpen = false;
      this.screen = "playing";
      this.boardState = createInitialBoardState(this.turnsEnabled);
      this.currentValidMoves = [];
      this.isAnimating = false;
      this.tweens.killAll();
      this.rebuildBeadVisuals();
      this.drawHighlights();
      this.refreshHud();
      this.refreshOverlays();
      this.playSfx("sfx_ui");
    }
    handleRemoteAction(action) {
      if (this.screen !== "playing" || this.mode !== "online") return;
      if (this.isAnimating) {
        this.remoteQueue.push(action);
        return;
      }
      this.applyRemoteAction(action);
    }
    applyRemoteAction(action) {
      if (this.screen !== "playing") return;
      if (action.kind === "move") {
        const legalMoves = getValidMovesForNode(this.boardState, action.move.from);
        const matched = legalMoves.find(
          (m) => m.to === action.move.to && m.type === action.move.type
        );
        if (matched) {
          this.performMoveAnimated(matched, true);
        }
      } else if (action.kind === "end_chain") {
        if (this.boardState.chainNode !== null) {
          this.playSfx("sfx_ui");
          finishTurn(this.boardState);
          this.currentValidMoves = [];
          this.drawHighlights();
          this.refreshHud();
          if (isGameOver(this.boardState)) {
            this.handleVictory();
          }
        }
      }
    }
    drainRemoteQueue() {
      if (this.remoteQueue.length === 0 || this.isAnimating) return;
      const next = this.remoteQueue.shift();
      if (next) {
        this.applyRemoteAction(next);
      }
    }
    // ---------------------------------------------------------------------------
    // Public API (also wired to window.game)
    // ---------------------------------------------------------------------------
    setMode(mode) {
      this.unlockAudio();
      this.playSfx("sfx_ui");
      this.mode = mode;
      if (mode !== "online") {
        this.stats.preferredMode = mode;
        void saveStats(this.stats);
      }
      this.refreshTitleSelectionUI();
      this.layoutOverlays();
    }
    setDifficulty(difficulty) {
      this.unlockAudio();
      this.playSfx("sfx_ui");
      this.difficulty = difficulty;
      this.stats.preferredDifficulty = difficulty;
      void saveStats(this.stats);
      this.refreshTitleSelectionUI();
    }
    setTurnsEnabled(enabled, broadcast = true) {
      this.unlockAudio();
      this.playSfx("sfx_ui");
      this.turnsEnabled = enabled;
      this.boardState.turnsEnabled = enabled;
      this.stats.turnsEnabled = enabled;
      void saveStats(this.stats);
      if (!enabled) {
        this.boardState.chainNode = null;
        this.boardState.selectedNode = null;
        this.currentValidMoves = [];
        this.resetBeadLifts();
        this.cancelAI();
      }
      if (broadcast) {
        this.onlineManager.setHostTurnsEnabled(enabled);
      }
      this.onlineLobbyUI.setTurnsEnabled(enabled);
      this.refreshTitleSelectionUI();
      this.refreshHud();
      if (this.screen === "playing") {
        this.drawHighlights();
        if (enabled) {
          this.maybeTriggerAITurn();
        }
      }
    }
    toggleTurnsEnabled() {
      this.setTurnsEnabled(!this.turnsEnabled, true);
    }
    handlePrimaryTitleAction() {
      if (this.mode === "online") {
        this.openOnlineLobby();
      } else {
        this.startGame();
      }
    }
    startGame() {
      if (this.mode === "online" && this.onlineStatus !== "connected") {
        this.openOnlineLobby();
        return;
      }
      this.unlockAudio();
      this.playSfx("sfx_ui");
      this.cancelAI();
      this.aiRecentMoves = [];
      this.remoteQueue = [];
      this.disconnectOpen = false;
      this.quitOpen = false;
      this.screen = "playing";
      this.rulesOpen = false;
      this.boardState = createInitialBoardState(this.turnsEnabled);
      this.currentValidMoves = [];
      this.isAnimating = false;
      this.tweens.killAll();
      this.rebuildBeadVisuals();
      this.drawHighlights();
      this.refreshHud();
      this.refreshOverlays();
      this.maybeTriggerAITurn();
    }
    restartGame() {
      if (this.mode === "online" && !this.onlineManager.isBotFallback) {
        if (this.screen === "gameover") {
          this.handlePlayAgainClick();
          return;
        }
        this.toggleQuitConfirm(true);
        return;
      }
      this.unlockAudio();
      this.playSfx("sfx_ui");
      this.cancelAI();
      this.aiRecentMoves = [];
      this.remoteQueue = [];
      this.disconnectOpen = false;
      this.quitOpen = false;
      this.screen = "playing";
      this.rulesOpen = false;
      this.boardState = createInitialBoardState(this.turnsEnabled);
      this.currentValidMoves = [];
      this.isAnimating = false;
      this.tweens.killAll();
      this.rebuildBeadVisuals();
      this.drawHighlights();
      this.refreshHud();
      this.refreshOverlays();
      this.maybeTriggerAITurn();
    }
    returnToMenu() {
      this.unlockAudio();
      this.playSfx("sfx_ui");
      this.cancelAI();
      this.aiRecentMoves = [];
      this.remoteQueue = [];
      this.disconnectOpen = false;
      this.quitOpen = false;
      this.rulesOpen = false;
      this.rematchLocalRequested = false;
      this.rematchRemoteRequested = false;
      this.onlineLobbyUI.hide();
      this.onlineManager.exitOnlineMode();
      this.screen = "title";
      this.isAnimating = false;
      this.tweens.killAll();
      this.boardState = createInitialBoardState(this.turnsEnabled);
      this.currentValidMoves = [];
      this.rebuildBeadVisuals();
      this.highlightGfx.clear();
      this.refreshTitleSelectionUI();
      this.layoutOverlays();
      this.refreshOverlays();
    }
    continueVsComputerAfterDisconnect() {
      this.playSfx("sfx_ui");
      this.onlineManager.leaveSession(false);
      this.disconnectOpen = false;
      this.mode = "vs_computer";
      this.refreshHud();
      this.refreshOverlays();
      this.maybeTriggerAITurn();
    }
    handlePlayAgainClick() {
      if (this.mode === "online" && !this.onlineManager.isBotFallback) {
        if (this.onlineStatus !== "connected") {
          this.returnToMenu();
          return;
        }
        this.playSfx("sfx_ui");
        if (this.rematchRemoteRequested) {
          this.onlineManager.sendRematchAccept();
          this.startOnlineMatch(false);
        } else if (!this.rematchLocalRequested) {
          this.rematchLocalRequested = true;
          this.onlineManager.sendRematchRequest();
          this.refreshVictoryModal();
        }
        return;
      }
      this.restartGame();
    }
    toggleRules(open) {
      this.unlockAudio();
      this.playSfx("sfx_ui");
      this.rulesOpen = open !== void 0 ? open : !this.rulesOpen;
      this.refreshOverlays();
    }
    toggleQuitConfirm(open) {
      this.unlockAudio();
      this.playSfx("sfx_ui");
      const next = open !== void 0 ? open : !this.quitOpen;
      if (next && this.screen === "gameover") {
        this.returnToMenu();
        return;
      }
      this.quitOpen = next;
      if (this.quitOpen) {
        this.quitMode = this.screen === "title" ? "app" : "match";
        if (this.quitMode === "app") {
          this.quitTitle?.setText("Quit Game?");
          this.quitBody?.setText("Are you sure you want to exit Hexapawn Clash?");
          this.btnQuitConfirm?.label.setText("Quit Game");
          this.btnQuitResume?.label.setText("Stay");
        } else {
          const isLiveOnline = this.mode === "online" && !this.onlineManager.isBotFallback;
          this.quitTitle?.setText("Quit Match?");
          this.quitBody?.setText(
            isLiveOnline ? "Quit this online match and return to the Home Page? Your opponent will be notified." : "Quit this match and return to the Home Page?"
          );
          this.btnQuitConfirm?.label.setText("Quit to Home");
          this.btnQuitResume?.label.setText("Resume Match");
        }
      }
      this.refreshOverlays();
    }
    confirmQuitAction() {
      if (this.quitMode === "app") {
        this.playSfx("sfx_ui");
        if (window.AndroidBridge?.exitApp) {
          window.AndroidBridge.exitApp();
          return;
        }
        window.close();
        this.quitTitle?.setText("Game Closed");
        this.quitBody?.setText("You can now close this browser tab, or tap Stay to return Home.");
        return;
      }
      this.returnToMenu();
    }
    toggleMute() {
      this.unlockAudio();
      this.stats.muted = !this.stats.muted;
      this.sound.mute = this.stats.muted;
      if (!this.stats.muted) {
        this.playSfx("sfx_ui");
        this.ensureBgmPlaying();
      }
      this.updateMuteLabel();
      void saveStats(this.stats);
    }
    isLocalPlayersTurn() {
      if (!this.turnsEnabled) {
        if (this.mode === "online") {
          return this.onlineStatus === "connected";
        }
        return true;
      }
      if (this.mode === "pass_and_play") return true;
      if (this.mode === "vs_computer") return this.boardState.currentPlayer === 1;
      if (this.mode === "online") {
        if (this.onlineStatus !== "connected") return false;
        return this.boardState.currentPlayer === this.onlineManager.getLocalPlayerId();
      }
      return true;
    }
    isAIControlledTurn() {
      if (!this.turnsEnabled) return false;
      if (this.screen !== "playing" || isGameOver(this.boardState)) return false;
      if (this.mode === "vs_computer") {
        return this.boardState.currentPlayer === 2;
      }
      if (this.mode === "online" && this.onlineManager.isBotFallback) {
        return this.boardState.currentPlayer === 2;
      }
      return false;
    }
    endChainTurn() {
      if (this.screen !== "playing" || this.isAnimating || this.disconnectOpen) return false;
      if (!this.turnsEnabled) return false;
      if (!this.isLocalPlayersTurn()) return false;
      if (this.boardState.chainNode === null) return false;
      this.playSfx("sfx_ui");
      const currentTurnCount = this.boardState.turnCount;
      finishTurn(this.boardState);
      if (this.mode === "online") {
        this.onlineManager.sendEndChain(currentTurnCount);
      }
      this.currentValidMoves = [];
      this.drawHighlights();
      this.refreshHud();
      if (isGameOver(this.boardState)) {
        this.handleVictory();
      } else {
        this.maybeTriggerAITurn();
      }
      return true;
    }
    selectNode(nodeId) {
      if (this.screen !== "playing" || this.rulesOpen || this.quitOpen || this.disconnectOpen || this.isLobbyOpen() || this.isAnimating) {
        return false;
      }
      if (!this.isLocalPlayersTurn()) return false;
      if (nodeId < 0 || nodeId >= BOARD_NODES.length) return false;
      const state = this.boardState;
      if (state.selectedNode !== null) {
        const chosenMove = this.currentValidMoves.find((m) => m.to === nodeId);
        if (chosenMove) {
          if (this.mode === "online") {
            this.onlineManager.sendMove(chosenMove, state.turnCount);
          }
          this.performMoveAnimated(chosenMove, false);
          return true;
        }
      }
      if (state.turnsEnabled && state.chainNode !== null) {
        if (nodeId === state.chainNode) {
          state.selectedNode = nodeId;
          this.currentValidMoves = getValidMovesForNode(state, nodeId);
          this.playSfx("sfx_select");
          this.drawHighlights();
          return true;
        }
        return false;
      }
      const occ = state.occupants[nodeId];
      if (occ !== null && (!state.turnsEnabled || occ === state.currentPlayer)) {
        if (state.selectedNode === nodeId) {
          state.selectedNode = null;
          this.currentValidMoves = [];
          this.resetBeadLifts();
          this.drawHighlights();
          return true;
        }
        const moves = getValidMovesForNode(state, nodeId);
        state.selectedNode = nodeId;
        this.currentValidMoves = moves;
        this.playSfx("sfx_select");
        this.resetBeadLifts();
        this.liftSelectedBead(nodeId);
        this.drawHighlights();
        return true;
      }
      if (state.selectedNode !== null) {
        state.selectedNode = null;
        this.currentValidMoves = [];
        this.resetBeadLifts();
        this.drawHighlights();
      }
      return false;
    }
    // ---------------------------------------------------------------------------
    // AI Turn Controller
    // ---------------------------------------------------------------------------
    cancelAI() {
      if (this.aiTimer) {
        this.aiTimer.remove(false);
        this.aiTimer = null;
      }
      this.aiQueuedSteps = [];
      this.aiThinking = false;
    }
    maybeTriggerAITurn() {
      if (!this.isAIControlledTurn() || this.isAnimating || this.disconnectOpen) return;
      this.cancelAI();
      this.aiThinking = true;
      this.refreshHud();
      const activeDiff = this.mode === "online" && this.onlineManager.isBotFallback ? "medium" : this.difficulty;
      const thinkDelayMs = activeDiff === "easy" ? 600 : activeDiff === "medium" ? 720 : 820;
      this.aiTimer = this.time.delayedCall(thinkDelayMs, () => {
        this.aiTimer = null;
        if (!this.isAIControlledTurn() || this.isAnimating) {
          this.aiThinking = false;
          this.refreshHud();
          return;
        }
        const plan = chooseAIMove(this.boardState, 2, activeDiff, this.aiRecentMoves);
        if (!plan || plan.steps.length === 0) {
          this.aiThinking = false;
          this.refreshHud();
          return;
        }
        const [firstStep, ...restSteps] = plan.steps;
        if (firstStep.type === "jump") {
          this.aiRecentMoves = [];
        } else {
          this.aiRecentMoves.push({ from: firstStep.from, to: firstStep.to });
          if (this.aiRecentMoves.length > 10) {
            this.aiRecentMoves.shift();
          }
        }
        this.aiQueuedSteps = restSteps;
        this.performMoveAnimated(firstStep, false);
      });
    }
    continueAIChainIfNeeded() {
      if (!this.isAIControlledTurn()) {
        this.aiThinking = false;
        this.aiQueuedSteps = [];
        return;
      }
      if (this.aiQueuedSteps.length > 0) {
        const nextStep = this.aiQueuedSteps.shift();
        this.aiTimer = this.time.delayedCall(380, () => {
          this.aiTimer = null;
          if (!this.isAIControlledTurn() || this.isAnimating) return;
          this.performMoveAnimated(nextStep, false);
        });
        return;
      }
      if (this.boardState.chainNode !== null) {
        this.aiTimer = this.time.delayedCall(300, () => {
          this.aiTimer = null;
          if (this.screen !== "playing" || this.boardState.chainNode === null) return;
          finishTurn(this.boardState);
          this.aiThinking = false;
          this.currentValidMoves = [];
          this.drawHighlights();
          this.refreshHud();
          if (isGameOver(this.boardState)) {
            this.handleVictory();
          }
        });
        return;
      }
      this.aiThinking = false;
    }
    // ---------------------------------------------------------------------------
    // Audio
    // ---------------------------------------------------------------------------
    unlockAudio() {
      const soundMgr = this.sound;
      if (soundMgr.context && soundMgr.context.state === "suspended") {
        void soundMgr.context.resume();
      }
      this.ensureBgmPlaying();
    }
    ensureBgmPlaying() {
      if (this.bgmStarted || this.stats.muted) return;
      if (!this.cache.audio.exists("bgm_tabletop")) return;
      try {
        this.bgmSound = this.sound.add("bgm_tabletop", { loop: true, volume: 0.24 });
        this.bgmSound.play();
        this.bgmStarted = true;
      } catch {
      }
    }
    playSfx(key, volume = 0.72) {
      if (this.stats.muted) return;
      if (!this.cache.audio.exists(key)) return;
      try {
        this.sound.play(key, { volume });
      } catch {
      }
    }
    // ---------------------------------------------------------------------------
    // Board Interaction & Animation
    // ---------------------------------------------------------------------------
    handleBoardPointerDown(x, y) {
      if (!this.isLocalPlayersTurn()) return;
      let closestId = -1;
      let closestDistSq = this.layout.hitRadius * this.layout.hitRadius;
      for (const node of BOARD_NODES) {
        const pos = this.nodeScreenPos(node.id);
        const dx = x - pos.x;
        const dy = y - pos.y;
        const dSq = dx * dx + dy * dy;
        if (dSq <= closestDistSq) {
          closestDistSq = dSq;
          closestId = node.id;
        }
      }
      if (closestId !== -1) {
        this.selectNode(closestId);
      }
    }
    performMoveAnimated(move, isRemote) {
      const visual = this.beadVisuals[move.from];
      if (!visual) return;
      this.isAnimating = true;
      this.currentValidMoves = [];
      this.highlightGfx.clear();
      const startPos = this.nodeScreenPos(move.from);
      const endPos = this.nodeScreenPos(move.to);
      const isJump = move.type === "jump" && move.captured !== void 0;
      const duration = isJump ? 300 : 210;
      this.beadLayer.bringToTop(visual.container);
      const capturedId = move.captured;
      const capturedVisual = capturedId !== void 0 ? this.beadVisuals[capturedId] : null;
      let capturePopped = false;
      const result = executeMove(this.boardState, move);
      this.beadVisuals[move.from] = null;
      this.beadVisuals[move.to] = visual;
      visual.nodeId = move.to;
      if (capturedId !== void 0) {
        this.beadVisuals[capturedId] = null;
      }
      const baseScale = this.layout.beadDiameter / 256;
      const arcHeight = isJump ? this.layout.step * 0.48 : this.layout.step * 0.08;
      this.tweens.addCounter({
        from: 0,
        to: 1,
        duration,
        ease: isJump ? "Sine.easeInOut" : "Cubic.easeOut",
        onUpdate: (tween) => {
          const t = tween.getValue() ?? 0;
          const lift = Math.sin(Math.PI * t);
          const curX = import_phaser.default.Math.Linear(startPos.x, endPos.x, t);
          const curY = import_phaser.default.Math.Linear(startPos.y, endPos.y, t);
          visual.container.setPosition(curX, curY);
          visual.sprite.setY(-lift * arcHeight);
          visual.sprite.setScale(baseScale * (1 + lift * (isJump ? 0.22 : 0.05)));
          visual.shadow.setPosition(3 + lift * 8, 5 + lift * 10);
          visual.shadow.setAlpha(0.42 - lift * 0.14);
          if (isJump && !capturePopped && t >= 0.48 && capturedVisual && capturedId !== void 0) {
            capturePopped = true;
            this.animateCaptureBurst(capturedVisual, capturedId);
          }
        },
        onComplete: () => {
          visual.container.setPosition(endPos.x, endPos.y);
          visual.sprite.setPosition(0, 0);
          visual.sprite.setScale(baseScale);
          visual.shadow.setPosition(3, 5);
          visual.shadow.setAlpha(0.42);
          if (isJump && !capturePopped && capturedVisual && capturedId !== void 0) {
            this.animateCaptureBurst(capturedVisual, capturedId);
          }
          this.playSfx(isJump ? "sfx_capture" : "sfx_move");
          this.isAnimating = false;
          if (result.gameOver) {
            this.cancelAI();
            this.handleVictory();
          } else if (result.chainContinues && this.boardState.chainNode !== null) {
            if (this.isAIControlledTurn()) {
              this.playSfx("sfx_chain", 0.55);
              this.continueAIChainIfNeeded();
            } else if (this.isLocalPlayersTurn()) {
              this.currentValidMoves = getValidMovesForNode(
                this.boardState,
                this.boardState.chainNode
              );
              this.liftSelectedBead(this.boardState.chainNode);
              this.playSfx("sfx_chain", 0.55);
            } else {
              this.currentValidMoves = [];
              this.playSfx("sfx_chain", 0.55);
            }
          } else {
            this.currentValidMoves = [];
            if (!this.isAIControlledTurn()) {
              this.aiThinking = false;
              this.aiQueuedSteps = [];
            } else {
              this.maybeTriggerAITurn();
            }
          }
          this.drawHighlights();
          this.refreshHud();
          if (isRemote || this.remoteQueue.length > 0) {
            this.drainRemoteQueue();
          }
        }
      });
    }
    animateCaptureBurst(capturedVisual, capturedNodeId) {
      const pos = this.nodeScreenPos(capturedNodeId);
      const tintColors = capturedVisual.player === 1 ? [16246724, 15254650, 16777215] : [14235706, 15906891, 9181211];
      this.cameras.main.shake(95, 22e-4);
      const emitter = this.add.particles(pos.x, pos.y, "spark", {
        speed: { min: 55, max: 165 },
        angle: { min: 0, max: 360 },
        scale: { start: 0.75, end: 0 },
        alpha: { start: 0.95, end: 0 },
        lifespan: { min: 260, max: 460 },
        tint: tintColors,
        quantity: 16,
        emitting: false
      });
      this.fxLayer.add(emitter);
      emitter.explode(16);
      this.time.delayedCall(520, () => emitter.destroy());
      this.tweens.add({
        targets: capturedVisual.container,
        scaleX: 0.15,
        scaleY: 0.15,
        alpha: 0,
        duration: 200,
        ease: "Back.easeIn",
        onComplete: () => capturedVisual.container.destroy()
      });
    }
    handleVictory() {
      this.screen = "gameover";
      this.rematchLocalRequested = false;
      this.rematchRemoteRequested = false;
      this.playSfx("sfx_victory", this.boardState.isDraw ? 0.55 : 0.8);
      if (this.boardState.isDraw) {
        this.stats.draws = (this.stats.draws ?? 0) + 1;
      } else if (this.boardState.winner === 1) {
        this.stats.ivoryWins += 1;
      } else if (this.boardState.winner === 2) {
        this.stats.crimsonWins += 1;
      }
      void saveStats(this.stats);
      this.updateTitleRecordText();
      this.refreshVictoryModal();
      this.refreshOverlays();
    }
    // ---------------------------------------------------------------------------
    // Visual Construction
    // ---------------------------------------------------------------------------
    ensureSparkTexture() {
      if (this.textures.exists("spark")) return;
      const canvasTex = this.textures.createCanvas("spark", 24, 24);
      if (!canvasTex) return;
      const ctx = canvasTex.getContext();
      const grad = ctx.createRadialGradient(12, 12, 1, 12, 12, 11);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(0.5, "rgba(255,235,180,0.75)");
      grad.addColorStop(1, "rgba(255,200,120,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 24, 24);
      canvasTex.refresh();
    }
    buildLayers() {
      this.tabletopImage = this.add.image(0, 0, "tabletop").setOrigin(0.5, 0.5);
      this.tabletopVignette = this.add.graphics();
      this.boardLayer = this.add.container(0, 0);
      this.boardShadowGfx = this.add.graphics();
      this.boardWoodImage = this.add.image(0, 0, "board_wood").setOrigin(0.5, 0.5);
      this.boardFrameGfx = this.add.graphics();
      this.boardLinesGfx = this.add.graphics();
      this.highlightGfx = this.add.graphics();
      this.boardLayer.add([
        this.boardShadowGfx,
        this.boardWoodImage,
        this.boardFrameGfx,
        this.boardLinesGfx,
        this.highlightGfx
      ]);
      this.beadLayer = this.add.container(0, 0);
      this.fxLayer = this.add.container(0, 0);
    }
    buildHud() {
      this.hudLayer = this.add.container(0, 0);
      this.modeBadgeBg = this.add.graphics();
      this.modeBadgeText = this.add.text(0, 0, "Pass & Play", {
        fontFamily: FONT_UI,
        fontSize: "13px",
        color: "#f2d9a6",
        resolution: TEXT_RES
      }).setOrigin(0.5, 0.5);
      this.modeBadge = this.add.container(0, 0, [this.modeBadgeBg, this.modeBadgeText]);
      this.p1CardBg = this.add.graphics();
      this.p1Icon = this.add.image(0, 0, "bead_ivory");
      this.p1Title = this.add.text(0, 0, "Ivory (P1)", {
        fontFamily: FONT_UI,
        fontSize: "15px",
        color: "#f8ebd2",
        resolution: TEXT_RES
      });
      this.p1StatsText = this.add.text(0, 0, "16 left, 0 captured", {
        fontFamily: FONT_UI,
        fontSize: "13px",
        color: "#d9c39e",
        resolution: TEXT_RES
      });
      this.p1TurnBadge = this.add.text(0, 0, "YOUR TURN", {
        fontFamily: FONT_UI,
        fontSize: "11px",
        color: "#1f1208",
        backgroundColor: "#e6b85c",
        padding: { x: 9, y: 4 },
        resolution: TEXT_RES
      }).setLetterSpacing(0.8);
      this.p1TrayGfx = this.add.graphics();
      this.p1Card = this.add.container(0, 0, [
        this.p1CardBg,
        this.p1Icon,
        this.p1Title,
        this.p1StatsText,
        this.p1TurnBadge,
        this.p1TrayGfx
      ]);
      this.p2CardBg = this.add.graphics();
      this.p2Icon = this.add.image(0, 0, "bead_crimson");
      this.p2Title = this.add.text(0, 0, "Crimson (P2)", {
        fontFamily: FONT_UI,
        fontSize: "15px",
        color: "#f8ebd2",
        resolution: TEXT_RES
      });
      this.p2StatsText = this.add.text(0, 0, "16 left, 0 captured", {
        fontFamily: FONT_UI,
        fontSize: "13px",
        color: "#d9c39e",
        resolution: TEXT_RES
      });
      this.p2TurnBadge = this.add.text(0, 0, "YOUR TURN", {
        fontFamily: FONT_UI,
        fontSize: "11px",
        color: "#1f1208",
        backgroundColor: "#e6b85c",
        padding: { x: 9, y: 4 },
        resolution: TEXT_RES
      }).setLetterSpacing(0.8);
      this.p2TrayGfx = this.add.graphics();
      this.p2Card = this.add.container(0, 0, [
        this.p2CardBg,
        this.p2Icon,
        this.p2Title,
        this.p2StatsText,
        this.p2TurnBadge,
        this.p2TrayGfx
      ]);
      this.chainBannerBg = this.add.graphics();
      this.chainBannerText = this.add.text(0, 0, "Chain Jump Ready", {
        fontFamily: FONT_UI,
        fontSize: "14px",
        color: "#fff4d6",
        resolution: TEXT_RES
      }).setOrigin(0.5, 0.5);
      this.chainBanner = this.add.container(0, 0, [this.chainBannerBg, this.chainBannerText]);
      this.chainBanner.setVisible(false);
      this.btnMenu = this.createButton("Home", 88, 44, "secondary", () => {
        if (this.screen === "playing") {
          this.toggleQuitConfirm(true);
        } else {
          this.returnToMenu();
        }
      });
      this.btnRules = this.createButton("Rules", 88, 44, "secondary", () => this.toggleRules(true));
      this.btnRestart = this.createButton("Restart", 88, 44, "secondary", () => this.restartGame());
      this.btnMute = this.createButton("Sound", 96, 44, "secondary", () => this.toggleMute());
      this.btnHudTurns = this.createButton(
        "Turn Order: On",
        180,
        44,
        "secondary",
        () => this.toggleTurnsEnabled()
      );
      this.btnEndTurn = this.createButton("End Turn", 136, 44, "accent", () => {
        this.endChainTurn();
      });
      this.btnEndTurn.container.setVisible(false);
      this.hudLayer.add([
        this.modeBadge,
        this.p1Card,
        this.p2Card,
        this.chainBanner,
        this.btnMenu.container,
        this.btnRules.container,
        this.btnRestart.container,
        this.btnMute.container,
        this.btnHudTurns.container,
        this.btnEndTurn.container
      ]);
    }
    buildTitleOverlay() {
      this.titleDim = this.add.rectangle(0, 0, 100, 100, 1050627, 0.66).setOrigin(0, 0).setInteractive();
      this.titleCardBg = this.add.graphics();
      this.titleHeading = this.add.text(0, 0, "HEXAPAWN CLASH", {
        fontFamily: FONT_DISPLAY,
        fontSize: "32px",
        fontStyle: "bold",
        color: "#f8e6be",
        stroke: "#261206",
        strokeThickness: 4,
        resolution: TEXT_RES
      }).setLetterSpacing(1.2).setOrigin(0.5, 0.5);
      this.titleSub = this.add.text(0, 0, "Bead 16 Strategy", {
        fontFamily: FONT_UI,
        fontSize: "15px",
        color: "#e0c492",
        resolution: TEXT_RES
      }).setLetterSpacing(0.6).setOrigin(0.5, 0.5);
      this.titleRecord = this.add.text(0, 0, "Choose a game mode", {
        fontFamily: FONT_UI,
        fontSize: "13px",
        color: "#c7aa7c",
        resolution: TEXT_RES
      }).setOrigin(0.5, 0.5);
      this.btnModePass = this.createButton(
        "Pass & Play",
        310,
        42,
        "selected",
        () => this.setMode("pass_and_play")
      );
      this.btnModeAI = this.createButton(
        "vs Computer",
        310,
        42,
        "secondary",
        () => this.setMode("vs_computer")
      );
      this.btnModeOnline = this.createButton(
        "Online Match",
        310,
        42,
        "secondary",
        () => this.setMode("online")
      );
      this.btnDiffEasy = this.createButton(
        "Easy",
        96,
        36,
        "secondary",
        () => this.setDifficulty("easy")
      );
      this.btnDiffMedium = this.createButton(
        "Medium",
        96,
        36,
        "selected",
        () => this.setDifficulty("medium")
      );
      this.btnDiffHard = this.createButton(
        "Hard",
        96,
        36,
        "secondary",
        () => this.setDifficulty("hard")
      );
      this.difficultyRow = this.add.container(0, 0, [
        this.btnDiffEasy.container,
        this.btnDiffMedium.container,
        this.btnDiffHard.container
      ]);
      this.btnTitleTurns = this.createButton(
        "Turn Order: Standard",
        310,
        40,
        "secondary",
        () => this.toggleTurnsEnabled()
      );
      this.btnPlayMatch = this.createButton(
        "Play Match",
        240,
        46,
        "primary",
        () => this.handlePrimaryTitleAction()
      );
      this.btnTitleRules = this.createButton(
        "How to Play",
        150,
        40,
        "secondary",
        () => this.toggleRules(true)
      );
      this.btnTitleExit = this.createButton(
        "Quit Game",
        150,
        40,
        "secondary",
        () => this.toggleQuitConfirm(true)
      );
      this.titleCard = this.add.container(0, 0, [
        this.titleCardBg,
        this.titleHeading,
        this.titleSub,
        this.titleRecord,
        this.btnModePass.container,
        this.btnModeAI.container,
        this.btnModeOnline.container,
        this.difficultyRow,
        this.btnTitleTurns.container,
        this.btnPlayMatch.container,
        this.btnTitleRules.container,
        this.btnTitleExit.container
      ]);
      this.titleOverlay = this.add.container(0, 0, [this.titleDim, this.titleCard]);
    }
    buildRulesOverlay() {
      this.rulesDim = this.add.rectangle(0, 0, 100, 100, 853506, 0.74).setOrigin(0, 0).setInteractive();
      this.rulesCardBg = this.add.graphics();
      this.rulesTitle = this.add.text(0, -145, "How to Play", {
        fontFamily: FONT_DISPLAY,
        fontSize: "26px",
        fontStyle: "bold",
        color: "#f8e6be",
        resolution: TEXT_RES
      }).setLetterSpacing(0.8).setOrigin(0.5, 0.5);
      const rulesCopy = [
        "\u2022 Goal: Capture all 16 opponent beads, or leave them with no legal moves.",
        "\u2022 Move: Select a bead, then tap an adjacent empty point along any line.",
        "\u2022 Capture: Jump straight over an adjacent opponent bead into the empty point beyond.",
        "\u2022 Chain Jumps: After capturing, keep jumping with the same bead or tap End Turn.",
        "\u2022 Threefold Repetition: Repeating the exact same board position (with the same player to move) 3 times immediately ends the match in a Draw.",
        `\u2022 No-Capture Draw: If ${NO_CAPTURE_DRAW_LIMIT} consecutive moves occur without a capture, the match ends in a Draw.`,
        "\u2022 Free Play: Switch Turn Order to Free Play to move any bead without turn limits."
      ].join("\n\n");
      this.rulesBody = this.add.text(0, -10, rulesCopy, {
        fontFamily: FONT_UI,
        fontSize: "14px",
        color: "#efe0c6",
        lineSpacing: 4,
        wordWrap: { width: 340 },
        resolution: TEXT_RES
      }).setOrigin(0.5, 0.5);
      this.btnRulesClose = this.createButton(
        "Got It",
        152,
        44,
        "primary",
        () => this.toggleRules(false)
      );
      this.btnRulesClose.container.setPosition(0, 148);
      this.rulesCard = this.add.container(0, 0, [
        this.rulesCardBg,
        this.rulesTitle,
        this.rulesBody,
        this.btnRulesClose.container
      ]);
      this.rulesOverlay = this.add.container(0, 0, [this.rulesDim, this.rulesCard]);
      this.rulesOverlay.setVisible(false);
    }
    buildVictoryOverlay() {
      this.victoryDim = this.add.rectangle(0, 0, 100, 100, 853506, 0.76).setOrigin(0, 0).setInteractive();
      this.victoryCardBg = this.add.graphics();
      this.victoryIcon = this.add.image(0, -114, "bead_ivory").setDisplaySize(58, 58);
      this.victoryTitle = this.add.text(0, -58, "Ivory Wins!", {
        fontFamily: FONT_DISPLAY,
        fontSize: "30px",
        fontStyle: "bold",
        color: "#f8e6be",
        resolution: TEXT_RES
      }).setLetterSpacing(0.6).setOrigin(0.5, 0.5);
      this.victoryReason = this.add.text(0, -8, "All 16 opponent beads captured", {
        fontFamily: FONT_UI,
        fontSize: "14px",
        color: "#e6c88e",
        align: "center",
        lineSpacing: 3,
        wordWrap: { width: 340 },
        resolution: TEXT_RES
      }).setOrigin(0.5, 0.5);
      this.victorySummary = this.add.text(0, 34, "Turn 0", {
        fontFamily: FONT_UI,
        fontSize: "13px",
        color: "#cbb28a",
        resolution: TEXT_RES
      }).setOrigin(0.5, 0.5);
      this.btnPlayAgain = this.createButton(
        "Play Again",
        210,
        46,
        "primary",
        () => this.handlePlayAgainClick()
      );
      this.btnPlayAgain.container.setPosition(0, 82);
      this.btnVictoryMenu = this.createButton(
        "Home Page",
        210,
        42,
        "secondary",
        () => this.returnToMenu()
      );
      this.btnVictoryMenu.container.setPosition(0, 136);
      this.victoryCard = this.add.container(0, 0, [
        this.victoryCardBg,
        this.victoryIcon,
        this.victoryTitle,
        this.victoryReason,
        this.victorySummary,
        this.btnPlayAgain.container,
        this.btnVictoryMenu.container
      ]);
      this.victoryOverlay = this.add.container(0, 0, [this.victoryDim, this.victoryCard]);
      this.victoryOverlay.setVisible(false);
    }
    buildDisconnectOverlay() {
      this.disconnectDim = this.add.rectangle(0, 0, 100, 100, 853506, 0.76).setOrigin(0, 0).setInteractive();
      this.disconnectCardBg = this.add.graphics();
      this.disconnectTitle = this.add.text(0, -76, "Opponent Disconnected", {
        fontFamily: FONT_DISPLAY,
        fontSize: "25px",
        fontStyle: "bold",
        color: "#f8e6be",
        resolution: TEXT_RES
      }).setOrigin(0.5, 0.5);
      this.disconnectBody = this.add.text(
        0,
        -24,
        "Your opponent left the match. Continue against the Computer or return to the main menu.",
        {
          fontFamily: FONT_UI,
          fontSize: "14px",
          color: "#efe0c6",
          align: "center",
          lineSpacing: 4,
          wordWrap: { width: 320 },
          resolution: TEXT_RES
        }
      ).setOrigin(0.5, 0.5);
      this.btnContinueAI = this.createButton(
        "Continue vs Computer",
        236,
        46,
        "primary",
        () => this.continueVsComputerAfterDisconnect()
      );
      this.btnContinueAI.container.setPosition(0, 44);
      this.btnDisconnectMenu = this.createButton(
        "Home Page",
        236,
        42,
        "secondary",
        () => this.returnToMenu()
      );
      this.btnDisconnectMenu.container.setPosition(0, 98);
      this.disconnectCard = this.add.container(0, 0, [
        this.disconnectCardBg,
        this.disconnectTitle,
        this.disconnectBody,
        this.btnContinueAI.container,
        this.btnDisconnectMenu.container
      ]);
      this.disconnectOverlay = this.add.container(0, 0, [this.disconnectDim, this.disconnectCard]);
      this.disconnectOverlay.setVisible(false);
    }
    buildQuitOverlay() {
      this.quitDim = this.add.rectangle(0, 0, 100, 100, 853506, 0.78).setOrigin(0, 0).setInteractive();
      this.quitCardBg = this.add.graphics();
      this.quitTitle = this.add.text(0, -76, "Quit Match?", {
        fontFamily: FONT_DISPLAY,
        fontSize: "26px",
        fontStyle: "bold",
        color: "#f8e6be",
        resolution: TEXT_RES
      }).setOrigin(0.5, 0.5);
      this.quitBody = this.add.text(0, -24, "Quit this match and return to the Home Page?", {
        fontFamily: FONT_UI,
        fontSize: "14px",
        color: "#efe0c6",
        align: "center",
        lineSpacing: 4,
        wordWrap: { width: 320 },
        resolution: TEXT_RES
      }).setOrigin(0.5, 0.5);
      this.btnQuitConfirm = this.createButton(
        "Quit to Home",
        236,
        46,
        "primary",
        () => this.confirmQuitAction()
      );
      this.btnQuitConfirm.container.setPosition(0, 44);
      this.btnQuitResume = this.createButton(
        "Resume Match",
        236,
        42,
        "secondary",
        () => this.toggleQuitConfirm(false)
      );
      this.btnQuitResume.container.setPosition(0, 98);
      this.quitCard = this.add.container(0, 0, [
        this.quitCardBg,
        this.quitTitle,
        this.quitBody,
        this.btnQuitConfirm.container,
        this.btnQuitResume.container
      ]);
      this.quitOverlay = this.add.container(0, 0, [this.quitDim, this.quitCard]);
      this.quitOverlay.setVisible(false);
    }
    createButton(text, width, height, style, onClick) {
      const bg = this.add.graphics();
      const label = this.add.text(0, 0, text, {
        fontFamily: FONT_UI,
        fontSize: style === "primary" ? "17px" : "15px",
        color: this.textColorForStyle(style),
        resolution: TEXT_RES
      }).setLetterSpacing(0.4).setOrigin(0.5, 0.5);
      const container = this.add.container(0, 0, [bg, label]);
      container.setSize(width, height);
      container.setInteractive({ useHandCursor: true });
      const btn = {
        container,
        bg,
        label,
        width,
        height,
        style,
        onClick,
        hovered: false
      };
      this.drawButtonBg(btn);
      container.on("pointerover", () => {
        btn.hovered = true;
        this.drawButtonBg(btn);
      });
      container.on("pointerout", () => {
        btn.hovered = false;
        this.drawButtonBg(btn);
      });
      container.on("pointerdown", (pointer) => {
        pointer.event?.stopPropagation?.();
        this.tweens.add({
          targets: container,
          scaleX: 0.96,
          scaleY: 0.96,
          duration: 60,
          yoyo: true
        });
        btn.onClick();
      });
      return btn;
    }
    textColorForStyle(style) {
      if (style === "primary" || style === "accent") return "#1f1005";
      if (style === "selected") return "#fff4d4";
      return "#f7e9ce";
    }
    setButtonStyle(btn, style) {
      btn.style = style;
      btn.label.setColor(this.textColorForStyle(style));
      this.drawButtonBg(btn);
    }
    drawButtonBg(btn) {
      const g = btn.bg;
      const w = btn.width;
      const h = btn.height;
      const r = 10;
      g.clear();
      g.fillStyle(0, 0.34);
      g.fillRoundedRect(-w / 2, -h / 2 + 3, w, h, r);
      if (btn.style === "primary") {
        g.fillStyle(btn.hovered ? 15911540 : 14461262, 1);
        g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
        g.lineStyle(2, 16773316, 0.9);
        g.strokeRoundedRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, r - 1);
      } else if (btn.style === "accent") {
        g.fillStyle(btn.hovered ? 6480794 : 4572285, 1);
        g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
        g.lineStyle(2, 13107166, 0.85);
        g.strokeRoundedRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, r - 1);
      } else if (btn.style === "selected") {
        g.fillStyle(btn.hovered ? 6502685 : 5516822, 0.98);
        g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
        g.lineStyle(2.5, 15910251, 0.98);
        g.strokeRoundedRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, r - 1);
      } else {
        g.fillStyle(btn.hovered ? 4860439 : 3349519, 0.95);
        g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
        g.lineStyle(1.5, 13212760, 0.72);
        g.strokeRoundedRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, r - 1);
      }
    }
    resizeButton(btn, width, height) {
      btn.width = width;
      btn.height = height;
      btn.container.setSize(width, height);
      const hitArea = btn.container.input?.hitArea;
      if (hitArea) {
        hitArea.setTo(0, 0, width, height);
      }
      this.drawButtonBg(btn);
    }
    refreshTitleSelectionUI() {
      this.setButtonStyle(
        this.btnModePass,
        this.mode === "pass_and_play" ? "selected" : "secondary"
      );
      this.setButtonStyle(this.btnModeAI, this.mode === "vs_computer" ? "selected" : "secondary");
      this.setButtonStyle(this.btnModeOnline, this.mode === "online" ? "selected" : "secondary");
      this.difficultyRow.setVisible(this.mode === "vs_computer");
      this.setButtonStyle(
        this.btnDiffEasy,
        this.difficulty === "easy" ? "selected" : "secondary"
      );
      this.setButtonStyle(
        this.btnDiffMedium,
        this.difficulty === "medium" ? "selected" : "secondary"
      );
      this.setButtonStyle(
        this.btnDiffHard,
        this.difficulty === "hard" ? "selected" : "secondary"
      );
      if (this.turnsEnabled) {
        this.btnTitleTurns.label.setText("Turn Order: Standard");
        this.setButtonStyle(this.btnTitleTurns, "secondary");
      } else {
        this.btnTitleTurns.label.setText("Turn Order: Free Play");
        this.setButtonStyle(this.btnTitleTurns, "accent");
      }
      if (this.mode === "online") {
        this.btnPlayMatch.label.setText("Online Lobby");
      } else {
        this.btnPlayMatch.label.setText("Play Match");
      }
    }
    // ---------------------------------------------------------------------------
    // Responsive Layout & Drawing
    // ---------------------------------------------------------------------------
    computeLayout(width, height) {
      const isPortrait = height >= width * 1.02;
      let step;
      let boardCx;
      let boardCy;
      if (isPortrait) {
        const topReserve = 132;
        const bottomReserve = 86;
        const availW = Math.max(220, width - 24);
        const availH = Math.max(260, height - topReserve - bottomReserve);
        step = Math.min(availH / 9.25, availW / 5.4);
        boardCx = width * 0.5;
        boardCy = topReserve + availH * 0.5;
      } else {
        const sideReserve = Math.min(256, Math.max(196, Math.floor(width * 0.24)));
        const availW = Math.max(240, width - sideReserve * 2 - 24);
        const availH = Math.max(280, height - 32);
        step = Math.min(availH / 9.25, availW / 5.4);
        boardCx = width * 0.5;
        boardCy = height * 0.5;
      }
      const boardW = step * 5.36;
      const boardH = step * 9.2;
      const beadDiameter = Math.max(24, step * 0.72);
      const hitRadius = Math.max(22, step * 0.48);
      return {
        width,
        height,
        isPortrait,
        step,
        boardCx,
        boardCy,
        boardW,
        boardH,
        beadDiameter,
        hitRadius
      };
    }
    nodeScreenPos(nodeId) {
      const node = BOARD_NODES[nodeId];
      const x = this.layout.boardCx + (node.col - 2) * this.layout.step;
      const y = this.layout.boardCy + (node.row - 4) * this.layout.step;
      return { x, y };
    }
    applyLayout() {
      const { width, height, boardCx, boardCy, boardW, boardH, isPortrait } = this.layout;
      this.tabletopImage.setPosition(width / 2, height / 2);
      const scaleX = width / this.tabletopImage.width;
      const scaleY = height / this.tabletopImage.height;
      this.tabletopImage.setScale(Math.max(scaleX, scaleY));
      this.tabletopVignette.clear();
      this.tabletopVignette.fillStyle(787971, 0.22);
      this.tabletopVignette.fillRect(0, 0, width, height);
      this.boardShadowGfx.clear();
      this.boardShadowGfx.fillStyle(0, 0.52);
      this.boardShadowGfx.fillRoundedRect(
        boardCx - boardW / 2 + 8,
        boardCy - boardH / 2 + 12,
        boardW,
        boardH,
        20
      );
      this.boardWoodImage.setPosition(boardCx, boardCy);
      this.boardWoodImage.setDisplaySize(boardW - 10, boardH - 10);
      this.boardFrameGfx.clear();
      this.boardFrameGfx.lineStyle(12, 3874574, 1);
      this.boardFrameGfx.strokeRoundedRect(
        boardCx - boardW / 2 + 4,
        boardCy - boardH / 2 + 4,
        boardW - 8,
        boardH - 8,
        16
      );
      this.boardFrameGfx.lineStyle(2.5, 1969669, 0.95);
      this.boardFrameGfx.strokeRoundedRect(
        boardCx - boardW / 2,
        boardCy - boardH / 2,
        boardW,
        boardH,
        18
      );
      this.boardFrameGfx.lineStyle(1.8, 13935705, 0.72);
      this.boardFrameGfx.strokeRoundedRect(
        boardCx - boardW / 2 + 11,
        boardCy - boardH / 2 + 11,
        boardW - 22,
        boardH - 22,
        11
      );
      const inset = 19;
      const corners = [
        [boardCx - boardW / 2 + inset, boardCy - boardH / 2 + inset],
        [boardCx + boardW / 2 - inset, boardCy - boardH / 2 + inset],
        [boardCx - boardW / 2 + inset, boardCy + boardH / 2 - inset],
        [boardCx + boardW / 2 - inset, boardCy + boardH / 2 - inset]
      ];
      for (const [cx, cy] of corners) {
        this.boardFrameGfx.fillStyle(2166533, 0.8);
        this.boardFrameGfx.fillCircle(cx + 1, cy + 1, 4.5);
        this.boardFrameGfx.fillStyle(14463076, 0.95);
        this.boardFrameGfx.fillCircle(cx, cy, 3.6);
        this.boardFrameGfx.fillStyle(16773577, 0.8);
        this.boardFrameGfx.fillCircle(cx - 1, cy - 1, 1.3);
      }
      this.drawBoardLines();
      this.layoutHud(isPortrait);
      this.layoutOverlays();
    }
    drawBoardLines() {
      const g = this.boardLinesGfx;
      g.clear();
      g.lineStyle(5.2, 2494982, 0.52);
      for (const [a, b] of BOARD_EDGES) {
        const pa = this.nodeScreenPos(a);
        const pb = this.nodeScreenPos(b);
        g.beginPath();
        g.moveTo(pa.x, pa.y);
        g.lineTo(pb.x, pb.y);
        g.strokePath();
      }
      g.lineStyle(2.6, 1772291, 0.92);
      for (const [a, b] of BOARD_EDGES) {
        const pa = this.nodeScreenPos(a);
        const pb = this.nodeScreenPos(b);
        g.beginPath();
        g.moveTo(pa.x, pa.y);
        g.lineTo(pb.x, pb.y);
        g.strokePath();
      }
      g.lineStyle(1, 14989676, 0.36);
      for (const [a, b] of BOARD_EDGES) {
        const pa = this.nodeScreenPos(a);
        const pb = this.nodeScreenPos(b);
        g.beginPath();
        g.moveTo(pa.x + 0.8, pa.y + 0.8);
        g.lineTo(pb.x + 0.8, pb.y + 0.8);
        g.strokePath();
      }
      const center = this.nodeScreenPos(CENTER_NODE_ID);
      const medR = this.layout.step * 0.28;
      g.lineStyle(2, 14463076, 0.65);
      g.strokeCircle(center.x, center.y, medR);
      g.lineStyle(1, 2494982, 0.7);
      g.strokeCircle(center.x, center.y, medR + 2);
      const dotR = Math.max(4, this.layout.step * 0.088);
      for (const node of BOARD_NODES) {
        const p = this.nodeScreenPos(node.id);
        g.fillStyle(14198876, 0.45);
        g.fillCircle(p.x, p.y, dotR + 1.5);
        g.fillStyle(2166533, 0.85);
        g.fillCircle(p.x, p.y, dotR);
      }
    }
    drawHighlights() {
      const g = this.highlightGfx;
      g.clear();
      if (this.screen !== "playing") return;
      const pulse = 0.5 + 0.5 * Math.sin(this.pulseTime * 2.4);
      const { step, beadDiameter } = this.layout;
      if (this.boardState.lastMove) {
        const fromPos = this.nodeScreenPos(this.boardState.lastMove.from);
        const toPos = this.nodeScreenPos(this.boardState.lastMove.to);
        g.lineStyle(2, 15912837, 0.35);
        g.strokeCircle(fromPos.x, fromPos.y, step * 0.19);
        g.lineStyle(2, 15912837, 0.48);
        g.strokeCircle(toPos.x, toPos.y, beadDiameter * 0.53);
      }
      if (this.boardState.selectedNode !== null) {
        const selPos = this.nodeScreenPos(this.boardState.selectedNode);
        const ringR = beadDiameter * (0.55 + pulse * 0.04);
        const isChain = this.boardState.chainNode !== null;
        g.lineStyle(4, isChain ? 5431437 : 16765806, 0.88);
        g.strokeCircle(selPos.x, selPos.y, ringR);
        g.fillStyle(isChain ? 5431437 : 16765806, 0.16);
        g.fillCircle(selPos.x, selPos.y, ringR);
      }
      for (const move of this.currentValidMoves) {
        const toPos = this.nodeScreenPos(move.to);
        if (move.type === "jump" && move.captured !== void 0) {
          const capPos = this.nodeScreenPos(move.captured);
          g.lineStyle(3, 16739159, 0.65 + pulse * 0.3);
          g.strokeCircle(capPos.x, capPos.y, beadDiameter * 0.54);
          const targetR = step * (0.24 + pulse * 0.05);
          g.fillStyle(4972682, 0.3 + pulse * 0.16);
          g.fillCircle(toPos.x, toPos.y, targetR);
          g.lineStyle(3.2, 7533993, 0.95);
          g.strokeCircle(toPos.x, toPos.y, targetR);
          g.fillStyle(16777215, 0.85);
          g.fillCircle(toPos.x, toPos.y, 4.5);
        } else {
          const targetR = step * (0.2 + pulse * 0.04);
          g.fillStyle(16108920, 0.28 + pulse * 0.14);
          g.fillCircle(toPos.x, toPos.y, targetR);
          g.lineStyle(2.6, 16770209, 0.92);
          g.strokeCircle(toPos.x, toPos.y, targetR);
        }
      }
    }
    getLandscapeCardMetrics() {
      const { width, height, boardCx, boardW } = this.layout;
      const boardLeft = boardCx - boardW / 2;
      const boardRight = boardCx + boardW / 2;
      const leftSpace = boardLeft - 24;
      const rightSpace = width - boardRight - 24;
      const cardW = Math.min(232, Math.max(172, Math.min(leftSpace, rightSpace) - 12));
      const compact = height < 480;
      const btnH = compact ? 38 : 44;
      const btnGap = compact ? 6 : 8;
      const utilGap = compact ? 10 : 14;
      const utilTotalH = utilGap + btnH * 3 + btnGap * 2;
      const cardH = Math.min(192, Math.max(114, height - utilTotalH - 32));
      return { cardW, cardH, btnH, btnGap, utilGap };
    }
    layoutHud(isPortrait) {
      const { width, height, boardCx, boardW } = this.layout;
      if (isPortrait) {
        const btnH = 44;
        const gap = 5;
        const leftEdge = 10;
        const rightEdge = width - 10;
        const homeW = Math.min(68, Math.floor(width * 0.19));
        const availRowW = Math.max(200, rightEdge - (leftEdge + homeW + 8));
        const turnsW = Math.min(72, Math.floor(availRowW * 0.28));
        const muteW = Math.min(58, Math.floor(availRowW * 0.24));
        const restartW = Math.min(56, Math.floor(availRowW * 0.24));
        const rulesW = Math.min(54, Math.floor(availRowW * 0.24));
        this.resizeButton(this.btnMute, muteW, btnH);
        this.resizeButton(this.btnRestart, restartW, btnH);
        this.resizeButton(this.btnHudTurns, turnsW, btnH);
        this.resizeButton(this.btnRules, rulesW, btnH);
        this.resizeButton(this.btnMenu, homeW, btnH);
        this.btnMute.label.setFontSize(12);
        this.btnRestart.label.setFontSize(12);
        this.btnHudTurns.label.setFontSize(12);
        this.btnRules.label.setFontSize(12);
        this.btnMenu.label.setFontSize(12);
        this.btnMenu.label.setText("Home");
        this.btnRestart.label.setText("Reset");
        const topBtnY = 30;
        this.btnMenu.container.setPosition(leftEdge + homeW / 2, topBtnY);
        let cursorX = rightEdge;
        this.btnMute.container.setPosition(cursorX - muteW / 2, topBtnY);
        cursorX -= muteW + gap;
        this.btnRestart.container.setPosition(cursorX - restartW / 2, topBtnY);
        cursorX -= restartW + gap;
        this.btnHudTurns.container.setPosition(cursorX - turnsW / 2, topBtnY);
        cursorX -= turnsW + gap;
        this.btnRules.container.setPosition(cursorX - rulesW / 2, topBtnY);
        this.modeBadge.setVisible(false);
        const cardW = width - 24;
        const cardH = 60;
        this.p2Card.setPosition(12, 60);
        this.layoutHorizontalPlayerCard(
          this.p2CardBg,
          this.p2Icon,
          this.p2Title,
          this.p2StatsText,
          this.p2TurnBadge,
          this.p2TrayGfx,
          cardW,
          cardH
        );
        this.p1Card.setPosition(12, height - cardH - 12);
        this.layoutHorizontalPlayerCard(
          this.p1CardBg,
          this.p1Icon,
          this.p1Title,
          this.p1StatsText,
          this.p1TurnBadge,
          this.p1TrayGfx,
          cardW,
          cardH
        );
        this.resizeButton(this.btnEndTurn, 104, 42);
        this.btnEndTurn.label.setFontSize(13);
        const endY = this.boardState.currentPlayer === 1 ? height - cardH / 2 - 12 : 60 + cardH / 2;
        this.btnEndTurn.container.setPosition(width - 12 - 60, endY);
        this.chainBanner.setVisible(false);
      } else {
        const boardLeft = boardCx - boardW / 2;
        const boardRight = boardCx + boardW / 2;
        const { cardW, cardH, btnH, btnGap, utilGap } = this.getLandscapeCardMetrics();
        const leftX = Math.max(16, (boardLeft - cardW) / 2);
        const rightX = Math.min(width - cardW - 16, boardRight + (width - boardRight - cardW) / 2);
        const p1Y = Math.max(52, height * 0.5 - cardH * 0.5);
        this.p1Card.setPosition(leftX, p1Y);
        this.layoutVerticalPlayerCard(
          this.p1CardBg,
          this.p1Icon,
          this.p1Title,
          this.p1StatsText,
          this.p1TurnBadge,
          this.p1TrayGfx,
          cardW,
          cardH
        );
        this.modeBadge.setVisible(true);
        this.modeBadge.setPosition(leftX + cardW / 2, p1Y - 24);
        this.modeBadgeBg.clear();
        this.modeBadgeBg.fillStyle(2626827, 0.94);
        this.modeBadgeBg.fillRoundedRect(-cardW / 2, -15, cardW, 30, 8);
        this.modeBadgeBg.lineStyle(1.2, 13212760, 0.72);
        this.modeBadgeBg.strokeRoundedRect(-cardW / 2, -15, cardW, 30, 8);
        const rightTotalH = cardH + utilGap + btnH * 3 + btnGap * 2;
        const p2Y = Math.max(16, Math.floor((height - rightTotalH) / 2));
        this.p2Card.setPosition(rightX, p2Y);
        this.layoutVerticalPlayerCard(
          this.p2CardBg,
          this.p2Icon,
          this.p2Title,
          this.p2StatsText,
          this.p2TurnBadge,
          this.p2TrayGfx,
          cardW,
          cardH
        );
        const utilTop = p2Y + cardH + utilGap;
        const halfBtnW = Math.floor((cardW - 8) / 2);
        const utilFontSize = btnH < 42 ? 13 : 14;
        this.btnMenu.label.setFontSize(utilFontSize);
        this.btnRules.label.setFontSize(utilFontSize);
        this.btnRestart.label.setFontSize(utilFontSize);
        this.btnMute.label.setFontSize(utilFontSize);
        this.btnHudTurns.label.setFontSize(utilFontSize);
        this.btnMenu.label.setText("Home");
        this.btnRestart.label.setText("Restart");
        this.resizeButton(this.btnMenu, halfBtnW, btnH);
        this.resizeButton(this.btnRules, halfBtnW, btnH);
        this.resizeButton(this.btnRestart, halfBtnW, btnH);
        this.resizeButton(this.btnMute, halfBtnW, btnH);
        this.resizeButton(this.btnHudTurns, cardW, btnH);
        const row1Y = utilTop + btnH / 2;
        const row2Y = row1Y + btnH + btnGap;
        const row3Y = row2Y + btnH + btnGap;
        this.btnMenu.container.setPosition(rightX + halfBtnW / 2, row1Y);
        this.btnRules.container.setPosition(rightX + cardW - halfBtnW / 2, row1Y);
        this.btnRestart.container.setPosition(rightX + halfBtnW / 2, row2Y);
        this.btnMute.container.setPosition(rightX + cardW - halfBtnW / 2, row2Y);
        this.btnHudTurns.container.setPosition(rightX + cardW / 2, row3Y);
        this.resizeButton(this.btnEndTurn, cardW, btnH);
        this.btnEndTurn.label.setFontSize(14);
        this.chainBannerBg.clear();
        this.chainBannerBg.fillStyle(2051378, 0.94);
        this.chainBannerBg.fillRoundedRect(-cardW / 2, -16, cardW, 32, 8);
        this.chainBannerBg.lineStyle(1.5, 7137438, 0.85);
        this.chainBannerBg.strokeRoundedRect(-cardW / 2, -16, cardW, 32, 8);
        const chainY = Math.min(height - btnH - 28, p1Y + cardH + 24);
        this.chainBanner.setPosition(leftX + cardW / 2, chainY);
        this.btnEndTurn.container.setPosition(leftX + cardW / 2, chainY + 24 + btnH / 2);
      }
      this.updateMuteLabel();
    }
    layoutHorizontalPlayerCard(_bg, icon, title, stats, badge, _tray, w, h) {
      icon.setPosition(28, h / 2).setDisplaySize(34, 34);
      title.setPosition(54, 10).setFontSize(15);
      stats.setPosition(54, 33).setFontSize(13);
      badge.setOrigin(1, 0.5).setPosition(w - 12, h / 2);
    }
    layoutVerticalPlayerCard(_bg, icon, title, stats, badge, _tray, w, _h) {
      icon.setPosition(28, 32).setDisplaySize(34, 34);
      title.setPosition(52, 14).setFontSize(15);
      stats.setPosition(52, 36).setFontSize(12);
      badge.setOrigin(0.5, 0.5).setPosition(w / 2, 78);
    }
    layoutOverlays() {
      const { width, height, isPortrait } = this.layout;
      const safeW = Math.max(260, width - 28);
      const safeH = Math.max(240, height - 28);
      this.titleDim.setSize(width, height);
      this.titleCard.setPosition(width / 2, height / 2);
      const tW = Math.min(416, safeW);
      const showDiff = this.mode === "vs_computer";
      const tH = showDiff ? 470 : 424;
      this.titleCardBg.clear();
      this.titleCardBg.fillStyle(0, 0.5);
      this.titleCardBg.fillRoundedRect(-tW / 2 + 5, -tH / 2 + 7, tW, tH, 16);
      this.titleCardBg.fillStyle(2823948, 0.97);
      this.titleCardBg.fillRoundedRect(-tW / 2, -tH / 2, tW, tH, 16);
      this.titleCardBg.lineStyle(2.2, 14395736, 0.94);
      this.titleCardBg.strokeRoundedRect(-tW / 2 + 2, -tH / 2 + 2, tW - 4, tH - 4, 15);
      this.titleCardBg.lineStyle(1, 7358501, 0.65);
      this.titleCardBg.strokeRoundedRect(-tW / 2 + 9, -tH / 2 + 9, tW - 18, tH - 18, 11);
      const top = -tH / 2;
      this.titleHeading.setPosition(0, top + 36).setFontSize(isPortrait ? 26 : 31);
      this.titleSub.setPosition(0, top + 66).setFontSize(14);
      this.titleRecord.setPosition(0, top + 89).setFontSize(13);
      const modeBtnW = Math.min(324, tW - 44);
      this.resizeButton(this.btnModePass, modeBtnW, 42);
      this.resizeButton(this.btnModeAI, modeBtnW, 42);
      this.resizeButton(this.btnModeOnline, modeBtnW, 42);
      this.resizeButton(this.btnTitleTurns, modeBtnW, 40);
      this.btnModePass.container.setPosition(0, top + 128);
      this.btnModeAI.container.setPosition(0, top + 178);
      this.btnModeOnline.container.setPosition(0, top + 228);
      if (showDiff) {
        const diffGap = 8;
        const diffW = Math.floor((modeBtnW - diffGap * 2) / 3);
        this.resizeButton(this.btnDiffEasy, diffW, 36);
        this.resizeButton(this.btnDiffMedium, diffW, 36);
        this.resizeButton(this.btnDiffHard, diffW, 36);
        this.btnDiffEasy.label.setFontSize(14);
        this.btnDiffMedium.label.setFontSize(14);
        this.btnDiffHard.label.setFontSize(14);
        this.btnDiffEasy.container.setPosition(-(diffW + diffGap), 0);
        this.btnDiffMedium.container.setPosition(0, 0);
        this.btnDiffHard.container.setPosition(diffW + diffGap, 0);
        this.difficultyRow.setPosition(0, top + 275);
        this.btnTitleTurns.container.setPosition(0, top + 322);
        this.resizeButton(this.btnPlayMatch, Math.min(244, modeBtnW), 46);
        this.btnPlayMatch.container.setPosition(0, top + 377);
        const bottomGap = 8;
        const bottomBtnW = Math.floor((modeBtnW - bottomGap) / 2);
        this.resizeButton(this.btnTitleRules, bottomBtnW, 40);
        this.resizeButton(this.btnTitleExit, bottomBtnW, 40);
        this.btnTitleRules.label.setFontSize(14);
        this.btnTitleExit.label.setFontSize(14);
        this.btnTitleRules.container.setPosition(-(bottomBtnW + bottomGap) / 2, top + 430);
        this.btnTitleExit.container.setPosition((bottomBtnW + bottomGap) / 2, top + 430);
      } else {
        this.btnTitleTurns.container.setPosition(0, top + 278);
        this.resizeButton(this.btnPlayMatch, Math.min(244, modeBtnW), 46);
        this.btnPlayMatch.container.setPosition(0, top + 333);
        const bottomGap = 8;
        const bottomBtnW = Math.floor((modeBtnW - bottomGap) / 2);
        this.resizeButton(this.btnTitleRules, bottomBtnW, 40);
        this.resizeButton(this.btnTitleExit, bottomBtnW, 40);
        this.btnTitleRules.label.setFontSize(14);
        this.btnTitleExit.label.setFontSize(14);
        this.btnTitleRules.container.setPosition(-(bottomBtnW + bottomGap) / 2, top + 386);
        this.btnTitleExit.container.setPosition((bottomBtnW + bottomGap) / 2, top + 386);
      }
      const titleScale = Math.min(1, safeH / tH, safeW / tW);
      this.titleCard.setScale(titleScale);
      this.rulesDim.setSize(width, height);
      this.rulesCard.setPosition(width / 2, height / 2);
      const rW = Math.min(448, safeW);
      this.rulesBody.setFontSize(isPortrait ? 13 : 14).setWordWrapWidth(rW - 48);
      const bodyH = this.rulesBody.height;
      const rH = Math.max(300, Math.ceil(bodyH + 148));
      this.rulesCardBg.clear();
      this.rulesCardBg.fillStyle(0, 0.5);
      this.rulesCardBg.fillRoundedRect(-rW / 2 + 5, -rH / 2 + 7, rW, rH, 16);
      this.rulesCardBg.fillStyle(2758155, 0.97);
      this.rulesCardBg.fillRoundedRect(-rW / 2, -rH / 2, rW, rH, 16);
      this.rulesCardBg.lineStyle(2.2, 14395736, 0.92);
      this.rulesCardBg.strokeRoundedRect(-rW / 2 + 2, -rH / 2 + 2, rW - 4, rH - 4, 14);
      this.rulesTitle.setPosition(0, -rH / 2 + 34).setFontSize(isPortrait ? 22 : 25);
      this.rulesBody.setPosition(0, -rH / 2 + 62 + bodyH / 2);
      this.btnRulesClose.container.setPosition(0, rH / 2 - 38);
      this.rulesCard.setScale(Math.min(1, safeH / rH, safeW / rW));
      this.victoryDim.setSize(width, height);
      this.victoryCard.setPosition(width / 2, height / 2);
      const vW = Math.min(404, safeW);
      const vH = 362;
      this.victoryCardBg.clear();
      this.victoryCardBg.fillStyle(0, 0.5);
      this.victoryCardBg.fillRoundedRect(-vW / 2 + 5, -vH / 2 + 7, vW, vH, 16);
      this.victoryCardBg.fillStyle(2758155, 0.97);
      this.victoryCardBg.fillRoundedRect(-vW / 2, -vH / 2, vW, vH, 16);
      this.victoryCardBg.lineStyle(2.2, 15252582, 0.95);
      this.victoryCardBg.strokeRoundedRect(-vW / 2 + 2, -vH / 2 + 2, vW - 4, vH - 4, 15);
      this.victoryReason.setWordWrapWidth(vW - 44);
      this.victoryCard.setScale(Math.min(1, safeH / vH, safeW / vW));
      this.disconnectDim.setSize(width, height);
      this.disconnectCard.setPosition(width / 2, height / 2);
      const dW = Math.min(392, safeW);
      const dH = 280;
      this.disconnectCardBg.clear();
      this.disconnectCardBg.fillStyle(0, 0.5);
      this.disconnectCardBg.fillRoundedRect(-dW / 2 + 5, -dH / 2 + 7, dW, dH, 16);
      this.disconnectCardBg.fillStyle(2758155, 0.97);
      this.disconnectCardBg.fillRoundedRect(-dW / 2, -dH / 2, dW, dH, 16);
      this.disconnectCardBg.lineStyle(2.2, 14706008, 0.92);
      this.disconnectCardBg.strokeRoundedRect(-dW / 2 + 2, -dH / 2 + 2, dW - 4, dH - 4, 15);
      this.disconnectBody.setWordWrapWidth(dW - 44);
      this.disconnectCard.setScale(Math.min(1, safeH / dH, safeW / dW));
      this.quitDim.setSize(width, height);
      this.quitCard.setPosition(width / 2, height / 2);
      const qW = Math.min(392, safeW);
      const qH = 280;
      this.quitCardBg.clear();
      this.quitCardBg.fillStyle(0, 0.5);
      this.quitCardBg.fillRoundedRect(-qW / 2 + 5, -qH / 2 + 7, qW, qH, 16);
      this.quitCardBg.fillStyle(2758155, 0.97);
      this.quitCardBg.fillRoundedRect(-qW / 2, -qH / 2, qW, qH, 16);
      this.quitCardBg.lineStyle(2.2, 14395736, 0.94);
      this.quitCardBg.strokeRoundedRect(-qW / 2 + 2, -qH / 2 + 2, qW - 4, qH - 4, 15);
      this.quitBody.setWordWrapWidth(qW - 44);
      this.quitCard.setScale(Math.min(1, safeH / qH, safeW / qW));
    }
    // ---------------------------------------------------------------------------
    // Bead Visual Management & HUD Sync
    // ---------------------------------------------------------------------------
    rebuildBeadVisuals() {
      for (let i = 0; i < this.beadVisuals.length; i++) {
        this.beadVisuals[i]?.container.destroy();
        this.beadVisuals[i] = null;
      }
      const baseScale = this.layout.beadDiameter / 256;
      for (let id = 0; id < BOARD_NODES.length; id++) {
        const owner = this.boardState.occupants[id];
        if (!owner) continue;
        const pos = this.nodeScreenPos(id);
        const shadow = this.add.ellipse(
          3,
          5,
          this.layout.beadDiameter * 0.94,
          this.layout.beadDiameter * 0.9,
          0,
          0.42
        );
        const texKey = owner === 1 ? "bead_ivory" : "bead_crimson";
        const sprite = this.add.image(0, 0, texKey).setScale(baseScale);
        const container = this.add.container(pos.x, pos.y, [shadow, sprite]);
        this.beadLayer.add(container);
        this.beadVisuals[id] = {
          container,
          shadow,
          sprite,
          player: owner,
          nodeId: id
        };
      }
    }
    syncBeadPositionsImmediate() {
      const baseScale = this.layout.beadDiameter / 256;
      for (let id = 0; id < this.beadVisuals.length; id++) {
        const v = this.beadVisuals[id];
        if (!v) continue;
        const pos = this.nodeScreenPos(id);
        v.container.setPosition(pos.x, pos.y);
        v.sprite.setScale(baseScale);
        v.shadow.setSize(this.layout.beadDiameter * 0.94, this.layout.beadDiameter * 0.9);
      }
      if (this.boardState.selectedNode !== null) {
        this.liftSelectedBead(this.boardState.selectedNode);
      }
    }
    resetBeadLifts() {
      const baseScale = this.layout.beadDiameter / 256;
      for (const v of this.beadVisuals) {
        if (!v) continue;
        v.sprite.setPosition(0, 0);
        v.sprite.setScale(baseScale);
        v.shadow.setPosition(3, 5);
      }
    }
    liftSelectedBead(nodeId) {
      const v = this.beadVisuals[nodeId];
      if (!v) return;
      const baseScale = this.layout.beadDiameter / 256;
      this.beadLayer.bringToTop(v.container);
      v.sprite.setPosition(0, -4);
      v.sprite.setScale(baseScale * 1.07);
      v.shadow.setPosition(5, 8);
    }
    difficultyLabel(diff) {
      return diff === "easy" ? "Easy" : diff === "medium" ? "Medium" : "Hard";
    }
    refreshHud() {
      const { isPortrait, width, height } = this.layout;
      const state = this.boardState;
      const p1Rem = countRemaining(state.occupants, 1);
      const p2Rem = countRemaining(state.occupants, 2);
      const p1Cap = state.capturedBy[1];
      const p2Cap = state.capturedBy[2];
      if (isPortrait) {
        this.btnHudTurns.label.setText(this.turnsEnabled ? "Turns" : "Free");
      } else {
        this.btnHudTurns.label.setText(
          this.turnsEnabled ? "Turn Order: Standard" : "Turn Order: Free Play"
        );
      }
      this.setButtonStyle(this.btnHudTurns, this.turnsEnabled ? "secondary" : "accent");
      if (this.mode === "pass_and_play") {
        this.modeBadgeText.setText(this.turnsEnabled ? "Pass & Play" : "Pass & Play (Free)");
        this.p1Title.setText("Ivory (P1)");
        this.p2Title.setText("Crimson (P2)");
        this.p1TurnBadge.setText(this.turnsEnabled ? "YOUR TURN" : "FREE PLAY");
        this.p2TurnBadge.setText(this.turnsEnabled ? "YOUR TURN" : "FREE PLAY");
      } else if (this.mode === "vs_computer") {
        const diffLbl = this.difficultyLabel(this.difficulty);
        this.modeBadgeText.setText(
          this.turnsEnabled ? `vs Computer (${diffLbl})` : "vs Computer (Free)"
        );
        this.p1Title.setText("You (Ivory)");
        this.p2Title.setText(`Computer (${diffLbl})`);
        this.p1TurnBadge.setText(this.turnsEnabled ? "YOUR TURN" : "FREE PLAY");
        this.p2TurnBadge.setText(
          !this.turnsEnabled ? "FREE PLAY" : this.aiThinking ? "THINKING\u2026" : "AI TURN"
        );
      } else {
        const tableLabel = this.onlineManager.getActiveTableLabel();
        const codeStr = this.onlineRoomCode ? ` (${this.onlineRoomCode})` : "";
        const freeSuffix = this.turnsEnabled ? "" : " \xB7 Free";
        if (tableLabel) {
          this.modeBadgeText.setText(`${tableLabel}${freeSuffix}`);
        } else {
          this.modeBadgeText.setText(
            this.onlineManager.isBotFallback ? `Online Bot${freeSuffix}` : `Online${codeStr}${freeSuffix}`
          );
        }
        const oppName = this.onlineManager.opponentName || "Opponent";
        if (this.onlineRole === "guest") {
          this.p1Title.setText(`${oppName} (Ivory)`);
          this.p2Title.setText("You (Crimson)");
          this.p1TurnBadge.setText(this.turnsEnabled ? "OPPONENT" : "FREE PLAY");
          this.p2TurnBadge.setText(this.turnsEnabled ? "YOUR TURN" : "FREE PLAY");
        } else {
          this.p1Title.setText("You (Ivory)");
          this.p2Title.setText(`${oppName} (Crimson)`);
          this.p1TurnBadge.setText(this.turnsEnabled ? "YOUR TURN" : "FREE PLAY");
          this.p2TurnBadge.setText(
            !this.turnsEnabled ? "FREE PLAY" : this.onlineManager.isBotFallback && this.aiThinking ? "THINKING\u2026" : "OPPONENT"
          );
        }
      }
      this.p1StatsText.setText(`${p1Rem} left, ${p1Cap} captured`);
      this.p2StatsText.setText(`${p2Rem} left, ${p2Cap} captured`);
      const p1Active = this.screen === "playing" && (!this.turnsEnabled || state.currentPlayer === 1);
      const p2Active = this.screen === "playing" && (!this.turnsEnabled || state.currentPlayer === 2);
      const localChainActive = this.screen === "playing" && this.turnsEnabled && state.chainNode !== null && this.isLocalPlayersTurn();
      if (isPortrait) {
        const cardW = width - 24;
        const cardH = 60;
        this.drawPlayerCardFrame(this.p1CardBg, cardW, cardH, p1Active);
        this.drawPlayerCardFrame(this.p2CardBg, cardW, cardH, p2Active);
        this.p1TrayGfx.clear();
        this.p2TrayGfx.clear();
        this.p1TurnBadge.setVisible(p1Active && !localChainActive);
        this.p2TurnBadge.setVisible(p2Active && !localChainActive);
        this.btnEndTurn.container.setVisible(localChainActive);
        if (localChainActive) {
          const endY = state.currentPlayer === 1 ? height - cardH / 2 - 12 : 60 + cardH / 2;
          this.btnEndTurn.container.setPosition(width - 12 - 60, endY);
        }
        this.chainBanner.setVisible(false);
      } else {
        const { cardW, cardH } = this.getLandscapeCardMetrics();
        this.drawPlayerCardFrame(this.p1CardBg, cardW, cardH, p1Active);
        this.drawPlayerCardFrame(this.p2CardBg, cardW, cardH, p2Active);
        this.drawCapturedTray(this.p1TrayGfx, cardW, cardH, p1Cap, 12067880, 15250019);
        this.drawCapturedTray(this.p2TrayGfx, cardW, cardH, p2Cap, 15918018, 12885082);
        this.p1TurnBadge.setVisible(p1Active);
        this.p2TurnBadge.setVisible(p2Active);
        this.btnEndTurn.container.setVisible(localChainActive);
        const showRepWarning = this.screen === "playing" && this.turnsEnabled && !localChainActive && state.repetitionWarning;
        if (localChainActive) {
          this.chainBannerBg.clear();
          this.chainBannerBg.fillStyle(2051378, 0.94);
          this.chainBannerBg.fillRoundedRect(-cardW / 2, -16, cardW, 32, 8);
          this.chainBannerBg.lineStyle(1.5, 7137438, 0.85);
          this.chainBannerBg.strokeRoundedRect(-cardW / 2, -16, cardW, 32, 8);
          this.chainBannerText.setText("Chain Jump Ready").setColor("#fff4d6");
          this.chainBanner.setVisible(true);
        } else if (showRepWarning) {
          this.chainBannerBg.clear();
          this.chainBannerBg.fillStyle(5387279, 0.95);
          this.chainBannerBg.fillRoundedRect(-cardW / 2, -16, cardW, 32, 8);
          this.chainBannerBg.lineStyle(1.5, 15907927, 0.9);
          this.chainBannerBg.strokeRoundedRect(-cardW / 2, -16, cardW, 32, 8);
          this.chainBannerText.setText("Repeated 2x \u2014 3rd is Draw").setColor("#ffe7b0");
          this.chainBanner.setVisible(true);
        } else {
          this.chainBanner.setVisible(false);
        }
      }
    }
    drawPlayerCardFrame(g, w, h, active) {
      g.clear();
      g.fillStyle(0, 0.36);
      g.fillRoundedRect(3, 4, w, h, 12);
      g.fillStyle(active ? 3875089 : 2495755, 0.94);
      g.fillRoundedRect(0, 0, w, h, 12);
      g.lineStyle(active ? 2.5 : 1.5, active ? 15778404 : 9397816, active ? 0.95 : 0.6);
      g.strokeRoundedRect(1, 1, w - 2, h - 2, 11);
    }
    drawCapturedTray(g, cardW, cardH, capturedCount, beadColor, ringColor) {
      g.clear();
      const trayY = 102;
      const trayH = cardH - trayY - 12;
      if (trayH < 36) return;
      const trayX = 14;
      const trayW = cardW - 28;
      g.fillStyle(1510149, 0.72);
      g.fillRoundedRect(trayX, trayY, trayW, trayH, 8);
      g.lineStyle(1, 7556649, 0.5);
      g.strokeRoundedRect(trayX, trayY, trayW, trayH, 8);
      const cols = 8;
      const spacingX = (trayW - 20) / (cols - 1);
      const rowSpacing = Math.min(26, trayH * 0.42);
      const startY = trayY + (trayH - rowSpacing) / 2;
      const pipR = Math.min(7, spacingX * 0.35, rowSpacing * 0.36);
      for (let i = 0; i < 16; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const px = trayX + 10 + col * spacingX;
        const py = startY + row * rowSpacing;
        if (i < capturedCount) {
          g.fillStyle(beadColor, 1);
          g.fillCircle(px, py, pipR);
          g.lineStyle(1, ringColor, 0.85);
          g.strokeCircle(px, py, pipR * 0.55);
        } else {
          g.fillStyle(3809554, 0.45);
          g.fillCircle(px, py, pipR * 0.52);
        }
      }
    }
    refreshVictoryModal() {
      const isDraw = this.boardState.isDraw;
      const winner = this.boardState.winner;
      if (!isDraw && !winner) return;
      if (isDraw) {
        this.victoryIcon.setVisible(false);
        this.victoryTitle.setPosition(0, -86).setText("Match Drawn");
        const drawReasonText = this.boardState.winReason === "no_capture_limit" ? `Draw \u2014 ${NO_CAPTURE_DRAW_LIMIT} moves without a capture` : "Draw by Threefold Repetition \u2014 repeating the same position 3 times is not allowed";
        this.victoryReason.setPosition(0, -24).setText(drawReasonText);
      } else if (winner) {
        let winnerName = winner === 1 ? "Ivory Wins!" : "Crimson Wins!";
        if (this.mode === "vs_computer") {
          winnerName = winner === 1 ? "You Win!" : "Computer Wins!";
        } else if (this.mode === "online") {
          const localId = this.onlineManager.getLocalPlayerId();
          winnerName = winner === localId ? "You Win!" : "Opponent Wins!";
        }
        this.victoryIcon.setVisible(true).setTexture(winner === 1 ? "bead_ivory" : "bead_crimson");
        this.victoryTitle.setPosition(0, -58).setText(winnerName);
        const reasonText = this.boardState.winReason === "no_moves" ? `${opponentOf(winner) === 1 ? "Ivory" : "Crimson"} has no legal moves` : "All 16 opponent beads captured";
        this.victoryReason.setPosition(0, -8).setText(reasonText);
      }
      const p1Cap = this.boardState.capturedBy[1];
      const p2Cap = this.boardState.capturedBy[2];
      if (this.mode === "online" && !this.onlineManager.isBotFallback) {
        if (this.rematchRemoteRequested) {
          this.victorySummary.setText("Opponent requested a rematch");
          this.btnPlayAgain.label.setText("Accept Rematch");
        } else if (this.rematchLocalRequested) {
          this.victorySummary.setText("Waiting for opponent\u2026");
          this.btnPlayAgain.label.setText("Waiting\u2026");
        } else {
          this.victorySummary.setText(
            `Ivory ${p1Cap} \u2014 Crimson ${p2Cap}  |  Turn ${this.boardState.turnCount}`
          );
          this.btnPlayAgain.label.setText("Rematch");
        }
      } else {
        this.victorySummary.setText(
          `Ivory ${p1Cap} \u2014 Crimson ${p2Cap}  |  Turn ${this.boardState.turnCount}`
        );
        this.btnPlayAgain.label.setText("Play Again");
      }
    }
    refreshOverlays() {
      const lobbyOpen = this.isLobbyOpen();
      this.titleOverlay.setVisible(
        this.screen === "title" && !this.rulesOpen && !lobbyOpen && !this.quitOpen
      );
      this.rulesOverlay.setVisible(this.rulesOpen);
      this.victoryOverlay.setVisible(
        this.screen === "gameover" && !this.rulesOpen && !this.disconnectOpen
      );
      this.disconnectOverlay.setVisible(this.disconnectOpen && !this.rulesOpen);
      this.quitOverlay.setVisible(
        this.quitOpen && (this.screen === "playing" || this.screen === "title") && !this.rulesOpen
      );
      this.hudLayer.setVisible(this.screen !== "title");
    }
    updateMuteLabel() {
      this.btnMute.label.setText(this.stats.muted ? "Muted" : "Sound");
    }
    updateTitleRecordText() {
      const draws = this.stats.draws ?? 0;
      const total = this.stats.ivoryWins + this.stats.crimsonWins + draws;
      if (total > 0) {
        const drawPart = draws > 0 ? ` \u2014 Draws ${draws}` : "";
        this.titleRecord.setText(
          `Wins: Ivory ${this.stats.ivoryWins} \u2014 Crimson ${this.stats.crimsonWins}${drawPart}`
        );
      } else {
        this.titleRecord.setText("Choose a game mode");
      }
    }
  };

  // src/main.ts
  async function waitForFonts() {
    if (!("fonts" in document)) return;
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 600))
      ]);
    } catch {
    }
  }
  async function boot() {
    await waitForFonts();
    const gameScene = new GameScene();
    const config = {
      type: import_phaser2.default.AUTO,
      parent: "game-root",
      backgroundColor: "#1c110a",
      scale: {
        mode: import_phaser2.default.Scale.RESIZE,
        width: window.innerWidth,
        height: window.innerHeight,
        autoCenter: import_phaser2.default.Scale.NO_CENTER
      },
      render: {
        antialias: true,
        mipmapFilter: "LINEAR_MIPMAP_LINEAR",
        roundPixels: false
      },
      scene: [gameScene]
    };
    const game = new import_phaser2.default.Game(config);
    game.events.once(import_phaser2.default.Core.Events.READY, () => {
      const canvas = game.canvas;
      if (canvas) {
        canvas.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
        });
      }
    });
    const handle = {
      get state() {
        const bs = gameScene.boardState;
        const ivoryRem = countRemaining(bs.occupants, 1);
        const crimsonRem = countRemaining(bs.occupants, 2);
        const posKey = getPositionKey(bs.occupants, bs.currentPlayer);
        return {
          screen: gameScene.screen,
          mode: gameScene.mode,
          difficulty: gameScene.difficulty,
          turnsEnabled: gameScene.turnsEnabled,
          onlineStatus: gameScene.onlineStatus,
          onlineRoomCode: gameScene.onlineRoomCode,
          onlineRole: gameScene.onlineRole,
          lobbyTab: gameScene.getLobbyTab(),
          groupTableCount: gameScene.getGroupTableCount(),
          activeTableName: gameScene.getActiveTableName(),
          score: bs.capturedBy[1] + bs.capturedBy[2],
          lives: bs.currentPlayer === 1 ? ivoryRem : crimsonRem,
          player: {
            currentTurn: bs.currentPlayer,
            ivoryRemaining: ivoryRem,
            crimsonRemaining: crimsonRem,
            ivoryCaptured: bs.capturedBy[1],
            crimsonCaptured: bs.capturedBy[2],
            chainActive: bs.chainNode !== null,
            selectedNode: bs.selectedNode
          },
          winner: bs.winner,
          isDraw: bs.isDraw,
          winReason: bs.winReason,
          turnCount: bs.turnCount,
          movesWithoutCapture: bs.movesWithoutCapture,
          repetitionCount: bs.positionCounts[posKey] ?? 0,
          repetitionWarning: bs.repetitionWarning,
          muted: gameScene.stats.muted,
          rulesOpen: gameScene.rulesOpen,
          lobbyOpen: gameScene.isLobbyOpen(),
          aiThinking: gameScene.aiThinking
        };
      },
      sim(seconds) {
        const steps = Math.max(1, Math.round(seconds * 60));
        const dt = 1e3 / 60;
        for (let i = 0; i < steps; i++) {
          game.loop.step(performance.now() + i * dt);
        }
      },
      pause() {
        game.scene.pause("GameScene");
      },
      resume() {
        game.scene.resume("GameScene");
      },
      startGame() {
        gameScene.startGame();
      },
      restartGame() {
        gameScene.restartGame();
      },
      returnToMenu() {
        gameScene.returnToMenu();
      },
      setMode(mode) {
        gameScene.setMode(mode);
      },
      setDifficulty(difficulty) {
        gameScene.setDifficulty(difficulty);
      },
      setTurnsEnabled(enabled) {
        gameScene.setTurnsEnabled(enabled);
      },
      toggleTurnsEnabled() {
        gameScene.toggleTurnsEnabled();
      },
      openOnlineLobby() {
        gameScene.openOnlineLobby();
      },
      closeOnlineLobby() {
        gameScene.closeOnlineLobby();
      },
      createPrivateRoom(customCode) {
        return gameScene.createPrivateRoom(customCode);
      },
      joinPrivateRoom(code) {
        gameScene.joinPrivateRoom(code);
      },
      createGroupTable() {
        return gameScene.createGroupTable();
      },
      joinGroupTable(tableId) {
        gameScene.joinGroupTable(tableId);
      },
      autoPairGroupTable() {
        gameScene.autoPairGroupTable();
      },
      selectNode(nodeId) {
        return gameScene.selectNode(nodeId);
      },
      endChainTurn() {
        return gameScene.endChainTurn();
      },
      toggleRules(open) {
        gameScene.toggleRules(open);
      },
      toggleMute() {
        gameScene.toggleMute();
      }
    };
    window.game = handle;
  }
  void boot();
})();
