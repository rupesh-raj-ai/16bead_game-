import 'dart:math';

import 'board.dart';
import 'models.dart';

class AiTurnPlan {
  const AiTurnPlan(this.steps);
  final List<MoveOption> steps;
}

class RecentMoveRecord {
  const RecentMoveRecord({required this.from, required this.to});
  final int from;
  final int to;
}

class _TurnSequence {
  const _TurnSequence({
    required this.steps,
    required this.endState,
    required this.captures,
  });

  final List<MoveOption> steps;
  final BoardState endState;
  final int captures;
}

final List<double> _nodeWeights = [
  for (final n in boardNodes)
    (n.row >= 2 && n.row <= 6 ? 10.0 : 0.0) +
        n.neighbors.length * 2.2 -
        ((n.col - 2).abs() + (n.row - 4).abs()) * 2.5,
];

final Random _rng = Random();

List<_TurnSequence> _generateTurnSequences(BoardState state, PlayerId player) {
  final results = <_TurnSequence>[];
  if (isGameOver(state)) return results;

  final working = state.clone()
    ..currentPlayer = player
    ..chainNode = null
    ..selectedNode = null;

  for (var nodeId = 0; nodeId < boardNodes.length; nodeId++) {
    if (working.occupants[nodeId] != player) continue;

    for (final step in getStepMovesForNode(working, nodeId)) {
      final next = working.clone();
      executeMove(next, step);
      results.add(_TurnSequence(steps: [step], endState: next, captures: 0));
    }

    for (final jump in getJumpMovesForNode(working, nodeId)) {
      _expandJumpChains(working, [jump], 1, results);
    }
  }
  return results;
}

void _expandJumpChains(
  BoardState baseState,
  List<MoveOption> chainSoFar,
  int depth,
  List<_TurnSequence> out,
) {
  final next = baseState.clone();
  final lastMove = chainSoFar.last;
  final res = executeMove(next, lastMove);

  if (res.gameOver || !res.chainContinues || next.chainNode == null || depth >= 7) {
    if (!res.gameOver && next.chainNode != null) {
      finishTurn(next, hadCapture: true);
    }
    out.add(_TurnSequence(
      steps: List<MoveOption>.from(chainSoFar),
      endState: next,
      captures: chainSoFar.length,
    ));
    return;
  }

  final furtherJumps = getJumpMovesForNode(next, next.chainNode!);
  if (furtherJumps.isEmpty) {
    finishTurn(next, hadCapture: true);
    out.add(_TurnSequence(
      steps: List<MoveOption>.from(chainSoFar),
      endState: next,
      captures: chainSoFar.length,
    ));
    return;
  }

  for (final fj in furtherJumps) {
    chainSoFar.add(fj);
    _expandJumpChains(next, chainSoFar, depth + 1, out);
    chainSoFar.removeLast();
  }

  final stopped = next.clone();
  finishTurn(stopped, hadCapture: true);
  out.add(_TurnSequence(
    steps: List<MoveOption>.from(chainSoFar),
    endState: stopped,
    captures: chainSoFar.length,
  ));
}

int _countThreatenedPieces(BoardState state, PlayerId targetPlayer) {
  final attacker = targetPlayer.opponent;
  final threatened = <int>{};
  for (var i = 0; i < boardNodes.length; i++) {
    if (state.occupants[i] != attacker) continue;
    for (final j in getJumpMovesForNode(state, i)) {
      if (j.captured != null) threatened.add(j.captured!);
    }
  }
  return threatened.length;
}

double _evaluateBoard(BoardState state, PlayerId aiPlayer) {
  final enemy = aiPlayer.opponent;
  if (state.winner == aiPlayer) return 100000;
  if (state.winner == enemy) return -100000;

  final aiCount = countRemaining(state.occupants, aiPlayer);
  final enemyCount = countRemaining(state.occupants, enemy);
  if (enemyCount == 0) return 100000;
  if (aiCount == 0) return -100000;

  if (state.isDraw) {
    return aiCount >= enemyCount - 2 ? -320 : 80;
  }

  var score = (aiCount - enemyCount) * 140.0;
  var aiMobility = 0;
  var enemyMobility = 0;

  for (var i = 0; i < boardNodes.length; i++) {
    final occ = state.occupants[i];
    if (occ == null) continue;
    if (occ == aiPlayer) {
      score += _nodeWeights[i];
      final advance = aiPlayer == PlayerId.crimson
          ? boardNodes[i].row
          : 8 - boardNodes[i].row;
      score += advance * 1.4;
      aiMobility += getStepMovesForNode(state, i).length;
    } else {
      score -= _nodeWeights[i];
      final advance = enemy == PlayerId.crimson
          ? boardNodes[i].row
          : 8 - boardNodes[i].row;
      score -= advance * 1.4;
      enemyMobility += getStepMovesForNode(state, i).length;
    }
  }

  score += (aiMobility - enemyMobility) * 3.5;

  final aiThreatened = _countThreatenedPieces(state, aiPlayer);
  final enemyThreatened = _countThreatenedPieces(state, enemy);
  if (state.currentPlayer == enemy) {
    score -= aiThreatened * 55;
    score += enemyThreatened * 12;
  } else {
    score += enemyThreatened * 50;
    score -= aiThreatened * 15;
  }

  final posKey = getPositionKey(state.occupants, state.currentPlayer);
  if ((state.positionCounts[posKey] ?? 0) >= 2) {
    score -= 75;
  }

  return score;
}

double _repetitionPenalty(
  _TurnSequence seq,
  List<RecentMoveRecord> recentAiMoves,
) {
  if (seq.captures > 0 || seq.endState.winner != null) return 0;

  var penalty = 0.0;
  final endKey = getPositionKey(seq.endState.occupants, seq.endState.currentPlayer);
  final occurrences = seq.endState.positionCounts[endKey] ?? 0;

  if (seq.endState.isDraw || occurrences >= 3) {
    penalty += 340;
  } else if (occurrences == 2) {
    penalty += 155;
  }

  if (seq.steps.length == 1 && recentAiMoves.isNotEmpty) {
    final move = seq.steps.first;
    final lastAi = recentAiMoves.last;
    if (move.from == lastAi.to && move.to == lastAi.from) {
      penalty += 95;
    } else {
      final start = max(0, recentAiMoves.length - 4);
      for (var i = start; i < recentAiMoves.length; i++) {
        final prev = recentAiMoves[i];
        if ((move.from == prev.to && move.to == prev.from) ||
            (move.from == prev.from && move.to == prev.to)) {
          penalty += 45;
          break;
        }
      }
    }
  }

  return penalty;
}

List<_TurnSequence> _orderSequences(List<_TurnSequence> seqs) {
  final copy = List<_TurnSequence>.from(seqs);
  copy.sort((a, b) {
    if (b.captures != a.captures) return b.captures.compareTo(a.captures);
    return _nodeWeights[b.steps.last.to].compareTo(_nodeWeights[a.steps.last.to]);
  });
  return copy;
}

double _alphabeta(
  BoardState state,
  int depth,
  double alpha,
  double beta,
  bool maximising,
  PlayerId aiPlayer,
  Stopwatch watch,
  int budgetMs,
) {
  if (depth == 0 || isGameOver(state) || watch.elapsedMilliseconds >= budgetMs) {
    return _evaluateBoard(state, aiPlayer);
  }

  final mover = state.currentPlayer;
  var seqs = _generateTurnSequences(state, mover);
  if (seqs.isEmpty) {
    return mover == aiPlayer ? -100000 : 100000;
  }

  seqs = _orderSequences(seqs);
  final branchCap = depth >= 2 ? 22 : 14;
  if (seqs.length > branchCap) {
    seqs = seqs.sublist(0, branchCap);
  }

  if (maximising) {
    var best = double.negativeInfinity;
    for (final seq in seqs) {
      final val = _alphabeta(
        seq.endState,
        depth - 1,
        alpha,
        beta,
        false,
        aiPlayer,
        watch,
        budgetMs,
      );
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha || watch.elapsedMilliseconds >= budgetMs) break;
    }
    return best;
  } else {
    var best = double.infinity;
    for (final seq in seqs) {
      final val = _alphabeta(
        seq.endState,
        depth - 1,
        alpha,
        beta,
        true,
        aiPlayer,
        watch,
        budgetMs,
      );
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha || watch.elapsedMilliseconds >= budgetMs) break;
    }
    return best;
  }
}

AiTurnPlan? chooseAiMove(
  BoardState state,
  PlayerId aiPlayer,
  AiDifficulty difficulty, [
  List<RecentMoveRecord> recentAiMoves = const [],
]) {
  if (isGameOver(state) || !hasAnyLegalMove(state, aiPlayer)) {
    return null;
  }

  final sequences = _generateTurnSequences(state, aiPlayer);
  if (sequences.isEmpty) return null;

  for (final s in sequences) {
    if (s.endState.winner == aiPlayer) {
      return AiTurnPlan(s.steps);
    }
  }

  if (difficulty == AiDifficulty.easy) {
    final captureSeqs = sequences.where((s) => s.captures > 0).toList();
    if (captureSeqs.isNotEmpty && _rng.nextDouble() < 0.6) {
      return AiTurnPlan(captureSeqs[_rng.nextInt(captureSeqs.length)].steps);
    }
    final scored = [
      for (final seq in sequences)
        (
          seq,
          _evaluateBoard(seq.endState, aiPlayer) -
              _repetitionPenalty(seq, recentAiMoves) +
              (_rng.nextDouble() - 0.5) * 90,
        ),
    ]..sort((a, b) => b.$2.compareTo(a.$2));
    final pool = min(5, scored.length);
    return AiTurnPlan(scored[_rng.nextInt(pool)].$1.steps);
  }

  final watch = Stopwatch()..start();

  if (difficulty == AiDifficulty.medium) {
    final ordered = _orderSequences(sequences);
    final candidates = <(_TurnSequence, double)>[];
    for (final seq in ordered.take(28)) {
      final val = _alphabeta(
            seq.endState,
            1,
            double.negativeInfinity,
            double.infinity,
            false,
            aiPlayer,
            watch,
            45,
          ) -
          _repetitionPenalty(seq, recentAiMoves) +
          (_rng.nextDouble() - 0.5) * 14;
      candidates.add((seq, val));
    }
    candidates.sort((a, b) => b.$2.compareTo(a.$2));
    return AiTurnPlan(candidates.first.$1.steps);
  }

  // Hard: 3-ply alpha-beta with 75ms budget
  final ordered = _orderSequences(sequences);
  var bestSeq = ordered.first;
  var bestScore = double.negativeInfinity;
  var alpha = double.negativeInfinity;

  for (final seq in ordered.take(30)) {
    final val = _alphabeta(
          seq.endState,
          2,
          alpha,
          double.infinity,
          false,
          aiPlayer,
          watch,
          75,
        ) -
        _repetitionPenalty(seq, recentAiMoves) +
        (_rng.nextDouble() - 0.5) * 3;
    if (val > bestScore) {
      bestScore = val;
      bestSeq = seq;
    }
    if (bestScore > alpha) alpha = bestScore;
    if (watch.elapsedMilliseconds >= 75) break;
  }

  return AiTurnPlan(bestSeq.steps);
}
