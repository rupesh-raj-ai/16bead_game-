import {
  BOARD_NODES,
  countRemaining,
  executeMove,
  finishTurn,
  getJumpMovesForNode,
  getPositionKey,
  getStepMovesForNode,
  hasAnyLegalMove,
  isGameOver,
  opponentOf,
} from './board';
import type { AIDifficulty, BoardState, MoveOption, PlayerId } from './types';

export interface AITurnPlan {
  steps: MoveOption[];
}

export interface RecentMoveRecord {
  from: number;
  to: number;
}

interface TurnSequence {
  steps: MoveOption[];
  endState: BoardState;
  captures: number;
}

function cloneBoardState(state: BoardState): BoardState {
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
    repetitionWarning: state.repetitionWarning,
  };
}

/**
 * Generates all legal full-turn sequences for `player` from `state`,
 * including single steps, single captures, and multi-jump capture chains.
 */
function generateTurnSequences(state: BoardState, player: PlayerId): TurnSequence[] {
  const results: TurnSequence[] = [];
  if (isGameOver(state)) return results;

  const workingState = cloneBoardState(state);
  workingState.currentPlayer = player;
  workingState.chainNode = null;
  workingState.selectedNode = null;

  for (let nodeId = 0; nodeId < BOARD_NODES.length; nodeId++) {
    if (workingState.occupants[nodeId] !== player) continue;

    // 1. Step moves
    const steps = getStepMovesForNode(workingState, nodeId);
    for (const step of steps) {
      const next = cloneBoardState(workingState);
      executeMove(next, step);
      results.push({ steps: [step], endState: next, captures: 0 });
    }

    // 2. Jump moves and multi-jump chains
    const jumps = getJumpMovesForNode(workingState, nodeId);
    for (const jump of jumps) {
      expandJumpChains(workingState, [jump], 1, results);
    }
  }

  return results;
}

function expandJumpChains(
  baseState: BoardState,
  chainSoFar: MoveOption[],
  depth: number,
  out: TurnSequence[]
): void {
  const next = cloneBoardState(baseState);
  const lastMove = chainSoFar[chainSoFar.length - 1];
  const res = executeMove(next, lastMove);

  if (res.gameOver || !res.chainContinues || next.chainNode === null || depth >= 7) {
    // If chain ended naturally or hit cap, make sure turn is finished
    if (!res.gameOver && next.chainNode !== null) {
      finishTurn(next, true);
    }
    out.push({ steps: chainSoFar.slice(), endState: next, captures: chainSoFar.length });
    return;
  }

  // Explore further jumps in the chain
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

  // Also allow voluntarily stopping the chain if stopping might be safer (only consider if depth >= 1)
  const stoppedState = cloneBoardState(next);
  finishTurn(stoppedState, true);
  out.push({ steps: chainSoFar.slice(), endState: stoppedState, captures: chainSoFar.length });
}

/**
 * Positional weight for each intersection on the 37-point Bead 16 board.
 * Rewards central 5x5 control and high-connectivity intersections.
 */
const NODE_WEIGHTS: number[] = BOARD_NODES.map((n) => {
  const distFromCenter = Math.abs(n.col - 2) + Math.abs(n.row - 4);
  const connectivity = n.neighbors.length;
  const inCentralGrid = n.row >= 2 && n.row <= 6 ? 10 : 0;
  return inCentralGrid + connectivity * 2.2 - distFromCenter * 2.5;
});

function countThreatenedPieces(state: BoardState, targetPlayer: PlayerId): number {
  const attacker = opponentOf(targetPlayer);
  const threatened = new Set<number>();
  for (let i = 0; i < BOARD_NODES.length; i++) {
    if (state.occupants[i] !== attacker) continue;
    const jumps = getJumpMovesForNode(state, i);
    for (const j of jumps) {
      if (j.captured !== undefined) threatened.add(j.captured);
    }
  }
  return threatened.size;
}

function evaluateBoard(state: BoardState, aiPlayer: PlayerId): number {
  const enemy = opponentOf(aiPlayer);

  if (state.winner === aiPlayer) return 100000;
  if (state.winner === enemy) return -100000;

  const aiCount = countRemaining(state.occupants, aiPlayer);
  const enemyCount = countRemaining(state.occupants, enemy);

  if (enemyCount === 0) return 100000;
  if (aiCount === 0) return -100000;

  // Strongly discourage repetition / no-capture draws unless heavily behind in material
  if (state.isDraw) {
    return aiCount >= enemyCount - 2 ? -320 : 80;
  }

  let score = (aiCount - enemyCount) * 140;

  // Positional & connectivity score
  let aiMobility = 0;
  let enemyMobility = 0;

  for (let i = 0; i < BOARD_NODES.length; i++) {
    const occ = state.occupants[i];
    if (occ === null) continue;
    if (occ === aiPlayer) {
      score += NODE_WEIGHTS[i];
      // Slight encouragement to advance towards opponent's half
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

  // Immediate tactical threats
  const aiThreatened = countThreatenedPieces(state, aiPlayer);
  const enemyThreatened = countThreatenedPieces(state, enemy);
  if (state.currentPlayer === enemy) {
    // Enemy is about to move: our threatened pieces are in grave danger
    score -= aiThreatened * 55;
    score += enemyThreatened * 12;
  } else {
    // AI is about to move: enemy threatened pieces are ripe targets
    score += enemyThreatened * 50;
    score -= aiThreatened * 15;
  }

  // Discourage repeating a position that has already occurred
  const posKey = getPositionKey(state.occupants, state.currentPlayer);
  const repCount = state.positionCounts[posKey] ?? 0;
  if (repCount >= 2) {
    score -= 75;
  }

  return score;
}

/**
 * Computes a root-level repetition & anti-shuffling penalty for a candidate AI turn.
 * Strongly penalises repeating previously seen board positions or reversing recent quiet moves.
 */
function repetitionPenalty(
  seq: TurnSequence,
  recentAIMoves: RecentMoveRecord[]
): number {
  if (seq.captures > 0 || seq.endState.winner !== null) {
    return 0;
  }

  let penalty = 0;
  const endKey = getPositionKey(seq.endState.occupants, seq.endState.currentPlayer);
  const occurrences = seq.endState.positionCounts[endKey] ?? 0;

  if (seq.endState.isDraw || occurrences >= 3) {
    // Would immediately trigger a draw by repetition or no-capture limit
    penalty += 340;
  } else if (occurrences === 2) {
    // Repeats a previously seen board position (puts match 1 repeat away from draw)
    penalty += 155;
  }

  // Penalise shuffling the same bead back and forth even when opponent moves elsewhere
  if (seq.steps.length === 1 && recentAIMoves.length > 0) {
    const move = seq.steps[0];
    const lastAI = recentAIMoves[recentAIMoves.length - 1];
    if (lastAI && move.from === lastAI.to && move.to === lastAI.from) {
      penalty += 95;
    } else {
      // Check if this exact move or its reverse was played in the last few AI turns
      for (let i = Math.max(0, recentAIMoves.length - 4); i < recentAIMoves.length; i++) {
        const prev = recentAIMoves[i];
        if (
          (move.from === prev.to && move.to === prev.from) ||
          (move.from === prev.from && move.to === prev.to)
        ) {
          penalty += 45;
          break;
        }
      }
    }
  }

  return penalty;
}

function orderSequences(seqs: TurnSequence[]): TurnSequence[] {
  return seqs.sort((a, b) => {
    if (b.captures !== a.captures) return b.captures - a.captures;
    const lastA = a.steps[a.steps.length - 1];
    const lastB = b.steps[b.steps.length - 1];
    return NODE_WEIGHTS[lastB.to] - NODE_WEIGHTS[lastA.to];
  });
}

function alphabeta(
  state: BoardState,
  depth: number,
  alpha: number,
  beta: number,
  maximising: boolean,
  aiPlayer: PlayerId,
  deadlineMs: number
): number {
  if (depth === 0 || isGameOver(state) || performance.now() >= deadlineMs) {
    return evaluateBoard(state, aiPlayer);
  }

  const mover = state.currentPlayer;
  let seqs = generateTurnSequences(state, mover);
  if (seqs.length === 0) {
    return mover === aiPlayer ? -100000 : 100000;
  }

  seqs = orderSequences(seqs);
  // Limit branching factor at deeper plies to keep search crisp and responsive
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

/**
 * Computes the AI's turn plan (single step, capture, or multi-jump capture chain).
 */
export function chooseAIMove(
  state: BoardState,
  aiPlayer: PlayerId,
  difficulty: AIDifficulty,
  recentAIMoves: RecentMoveRecord[] = []
): AITurnPlan | null {
  if (isGameOver(state) || !hasAnyLegalMove(state, aiPlayer)) {
    return null;
  }

  const sequences = generateTurnSequences(state, aiPlayer);
  if (sequences.length === 0) return null;

  // Immediate win check (all difficulties take a winning move if available)
  const winningSeq = sequences.find((s) => s.endState.winner === aiPlayer);
  if (winningSeq) {
    return { steps: winningSeq.steps };
  }

  if (difficulty === 'easy') {
    // Easy: takes captures ~60% of the time, otherwise picks a casual semi-random non-repeating move
    const captureSeqs = sequences.filter((s) => s.captures > 0);
    if (captureSeqs.length > 0 && Math.random() < 0.6) {
      const pick = captureSeqs[Math.floor(Math.random() * captureSeqs.length)];
      return { steps: pick.steps };
    }
    const scored = sequences.map((seq) => ({
      seq,
      score:
        evaluateBoard(seq.endState, aiPlayer) -
        repetitionPenalty(seq, recentAIMoves) +
        (Math.random() - 0.5) * 90,
    }));
    scored.sort((a, b) => b.score - a.score);
    const poolSize = Math.min(5, scored.length);
    const chosen = scored[Math.floor(Math.random() * poolSize)].seq;
    return { steps: chosen.steps };
  }

  if (difficulty === 'medium') {
    // Medium: 2-ply lookahead (our turn + opponent's best reply) with mild tie-breaking variety
    const ordered = orderSequences(sequences);
    const deadline = performance.now() + 45;
    const candidates: { seq: TurnSequence; score: number }[] = [];

    for (const seq of ordered.slice(0, 28)) {
      const val =
        alphabeta(seq.endState, 1, -Infinity, Infinity, false, aiPlayer, deadline) -
        repetitionPenalty(seq, recentAIMoves) +
        (Math.random() - 0.5) * 14;
      candidates.push({ seq, score: val });
    }

    candidates.sort((a, b) => b.score - a.score);
    return { steps: candidates[0].seq.steps };
  }

  // Hard: 3-ply alpha-beta search with move ordering and strict 75ms time budget
  const ordered = orderSequences(sequences);
  const deadline = performance.now() + 75;
  let bestSeq = ordered[0];
  let bestScore = -Infinity;
  let alpha = -Infinity;

  for (const seq of ordered.slice(0, 30)) {
    const val =
      alphabeta(seq.endState, 2, alpha, Infinity, false, aiPlayer, deadline) -
      repetitionPenalty(seq, recentAIMoves) +
      (Math.random() - 0.5) * 3;
    if (val > bestScore) {
      bestScore = val;
      bestSeq = seq;
    }
    if (bestScore > alpha) alpha = bestScore;
    if (performance.now() >= deadline) break;
  }

  return { steps: bestSeq.steps };
}
