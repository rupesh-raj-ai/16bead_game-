import type { BoardNode, BoardState, MoveOption, PlayerId } from './types';

/**
 * Traditional Bead 16 (Sholo Guti) 37-intersection board graph.
 * Coordinates: col in [0..4], row in [0..8]
 * - Rows 0..1: Top triangular extension (6 nodes)
 * - Rows 2..6: Central 5x5 Alquerque grid (25 nodes)
 * - Rows 7..8: Bottom triangular extension (6 nodes)
 */
const RAW_COORDS: [number, number][] = [
  // Top triangle (rows 0..1) - 6 nodes
  [0, 0], [2, 0], [4, 0],
  [1, 1], [2, 1], [3, 1],
  // Central 5x5 grid (rows 2..6) - 25 nodes
  [0, 2], [1, 2], [2, 2], [3, 2], [4, 2],
  [0, 3], [1, 3], [2, 3], [3, 3], [4, 3],
  [0, 4], [1, 4], [2, 4], [3, 4], [4, 4],
  [0, 5], [1, 5], [2, 5], [3, 5], [4, 5],
  [0, 6], [1, 6], [2, 6], [3, 6], [4, 6],
  // Bottom triangle (rows 7..8) - 6 nodes
  [1, 7], [2, 7], [3, 7],
  [0, 8], [2, 8], [4, 8],
];

const COORD_TO_ID = new Map<string, number>();
RAW_COORDS.forEach(([col, row], idx) => {
  COORD_TO_ID.set(`${col},${row}`, idx);
});

export function nodeIdAt(col: number, row: number): number | undefined {
  return COORD_TO_ID.get(`${col},${row}`);
}

export const BOARD_NODES: BoardNode[] = RAW_COORDS.map(([col, row], id) => ({
  id,
  col,
  row,
  neighbors: [],
}));

export const BOARD_EDGES: [number, number][] = [];

function addEdgeByCoord(c1: number, r1: number, c2: number, r2: number): void {
  const a = nodeIdAt(c1, r1);
  const b = nodeIdAt(c2, r2);
  if (a === undefined || b === undefined) return;
  if (!BOARD_NODES[a].neighbors.includes(b)) {
    BOARD_NODES[a].neighbors.push(b);
    BOARD_NODES[b].neighbors.push(a);
    BOARD_EDGES.push([a, b]);
  }
}

// Build top triangle edges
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

// Build central 5x5 grid edges (rows 2..6, cols 0..4)
for (let r = 2; r <= 6; r++) {
  for (let c = 0; c <= 4; c++) {
    // Horizontal
    if (c < 4) addEdgeByCoord(c, r, c + 1, r);
    // Vertical
    if (r < 6) addEdgeByCoord(c, r, c, r + 1);
    // Diagonals on even-parity intersections ((r - 2) + c) % 2 === 0
    if (((r - 2) + c) % 2 === 0) {
      if (c < 4 && r < 6) addEdgeByCoord(c, r, c + 1, r + 1);
      if (c > 0 && r < 6) addEdgeByCoord(c, r, c - 1, r + 1);
      if (c < 4 && r > 2) addEdgeByCoord(c, r, c + 1, r - 1);
      if (c > 0 && r > 2) addEdgeByCoord(c, r, c - 1, r - 1);
    }
  }
}

// Build bottom triangle edges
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

export const CENTER_NODE_ID = nodeIdAt(2, 4)!;

export const NO_CAPTURE_DRAW_LIMIT = 40;

export function opponentOf(player: PlayerId): PlayerId {
  return player === 1 ? 2 : 1;
}

/**
 * Produces a canonical string hash of the board state + active player to move
 * for threefold repetition tracking.
 */
export function getPositionKey(occupants: (PlayerId | null)[], currentPlayer: PlayerId): string {
  let encoded = '';
  for (let i = 0; i < occupants.length; i++) {
    const occ = occupants[i];
    encoded += occ === 1 ? '1' : occ === 2 ? '2' : '.';
  }
  return `${currentPlayer}:${encoded}`;
}

export function isGameOver(state: BoardState): boolean {
  return state.winner !== null || state.isDraw;
}

export function createInitialBoardState(turnsEnabled = true): BoardState {
  const occupants: (PlayerId | null)[] = new Array(BOARD_NODES.length).fill(null);

  for (const node of BOARD_NODES) {
    if (node.row <= 3) {
      // Top 16 intersections -> Player 2 (Crimson)
      occupants[node.id] = 2;
    } else if (node.row >= 5) {
      // Bottom 16 intersections -> Player 1 (Ivory)
      occupants[node.id] = 1;
    } else {
      // Middle row (row === 4, including center (2,4)) starts empty
      occupants[node.id] = null;
    }
  }

  const initialKey = getPositionKey(occupants, 1);

  return {
    occupants,
    currentPlayer: 1, // Ivory moves first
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
    repetitionWarning: false,
  };
}

export function countRemaining(occupants: (PlayerId | null)[], player: PlayerId): number {
  let count = 0;
  for (let i = 0; i < occupants.length; i++) {
    if (occupants[i] === player) count++;
  }
  return count;
}

export function getStepMovesForNode(state: BoardState, nodeId: number): MoveOption[] {
  const owner = state.occupants[nodeId];
  if (!owner) return [];
  const moves: MoveOption[] = [];
  for (const nb of BOARD_NODES[nodeId].neighbors) {
    if (state.occupants[nb] === null) {
      moves.push({ type: 'step', from: nodeId, to: nb });
    }
  }
  return moves;
}

export function getJumpMovesForNode(state: BoardState, nodeId: number): MoveOption[] {
  const owner = state.occupants[nodeId];
  if (!owner) return [];
  const enemy = opponentOf(owner);
  const u = BOARD_NODES[nodeId];
  const moves: MoveOption[] = [];

  for (const midId of u.neighbors) {
    if (state.occupants[midId] !== enemy) continue;
    const v = BOARD_NODES[midId];
    const targetCol = v.col + (v.col - u.col);
    const targetRow = v.row + (v.row - u.row);
    const landId = nodeIdAt(targetCol, targetRow);
    if (landId === undefined) continue;
    if (state.occupants[landId] !== null) continue;
    // Must also have an edge connecting midId to landId so we stay on valid board lines
    if (!v.neighbors.includes(landId)) continue;
    moves.push({
      type: 'jump',
      from: nodeId,
      to: landId,
      captured: midId,
    });
  }
  return moves;
}

export function getValidMovesForNode(state: BoardState, nodeId: number): MoveOption[] {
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

export function hasAnyLegalMove(state: BoardState, player: PlayerId): boolean {
  for (let i = 0; i < BOARD_NODES.length; i++) {
    if (state.occupants[i] !== player) continue;
    if (getStepMovesForNode(state, i).length > 0) return true;
    if (getJumpMovesForNode(state, i).length > 0) return true;
  }
  return false;
}

export interface MoveResult {
  moved: boolean;
  captured: boolean;
  chainContinues: boolean;
  gameOver: boolean;
}

export function executeMove(state: BoardState, move: MoveOption): MoveResult {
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

  if (move.type === 'jump' && move.captured !== undefined) {
    state.occupants[move.captured] = null;
    state.capturedBy[mover] += 1;
    captured = true;
    // A capture is irreversible: reset no-capture counter and prior position history
    state.movesWithoutCapture = 0;
    state.positionCounts = {};
    state.repetitionWarning = false;

    // Check immediate capture victory
    if (countRemaining(state.occupants, enemy) === 0) {
      state.winner = mover;
      state.isDraw = false;
      state.winReason = 'all_captured';
      state.selectedNode = null;
      state.chainNode = null;
      return { moved: true, captured: true, chainContinues: false, gameOver: true };
    }

    // Check for multi-jump chain (only enforces chain lock when strict turns are enabled)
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
    // Free-play mode: no turn-order or draw-rule restriction; clear selection and increment move counter
    state.selectedNode = null;
    state.chainNode = null;
    state.currentPlayer = mover;
    state.turnCount += 1;
    return {
      moved: true,
      captured,
      chainContinues: false,
      gameOver: isGameOver(state),
    };
  }

  // Turn ends
  finishTurn(state, captured);
  return {
    moved: true,
    captured,
    chainContinues: false,
    gameOver: isGameOver(state),
  };
}

export function finishTurn(state: BoardState, hadCapture = false): void {
  const mover = state.currentPlayer;
  const next = opponentOf(mover);
  const turnHadCapture = hadCapture || state.chainNode !== null;
  state.selectedNode = null;
  state.chainNode = null;

  if (countRemaining(state.occupants, next) === 0) {
    state.winner = mover;
    state.isDraw = false;
    state.winReason = 'all_captured';
    return;
  }

  if (!hasAnyLegalMove(state, next)) {
    state.winner = mover;
    state.isDraw = false;
    state.winReason = 'no_moves';
    return;
  }

  state.currentPlayer = next;
  state.turnCount += 1;

  if (turnHadCapture) {
    state.movesWithoutCapture = 0;
  } else {
    state.movesWithoutCapture += 1;
  }

  // Record resulting position (board + player to move) for threefold repetition rule
  const posKey = getPositionKey(state.occupants, state.currentPlayer);
  const count = (state.positionCounts[posKey] ?? 0) + 1;
  state.positionCounts[posKey] = count;
  state.repetitionWarning = count === 2;

  if (count >= 3) {
    state.winner = null;
    state.isDraw = true;
    state.winReason = 'threefold_repetition';
    return;
  }

  if (state.movesWithoutCapture >= NO_CAPTURE_DRAW_LIMIT) {
    state.winner = null;
    state.isDraw = true;
    state.winReason = 'no_capture_limit';
    return;
  }
}
