import 'models.dart';

const int noCaptureDrawLimit = 40;

const List<List<int>> _rawCoords = [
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

final Map<String, int> _coordToId = () {
  final map = <String, int>{};
  for (var i = 0; i < _rawCoords.length; i++) {
    map['${_rawCoords[i][0]},${_rawCoords[i][1]}'] = i;
  }
  return map;
}();

int? nodeIdAt(int col, int row) => _coordToId['$col,$row'];

final _BoardGraph _graph = _buildGraph();

List<BoardNode> get boardNodes => _graph.nodes;
List<(int, int)> get boardEdges => _graph.edges;
final int centerNodeId = nodeIdAt(2, 4)!;

class _BoardGraph {
  _BoardGraph(this.nodes, this.edges);
  final List<BoardNode> nodes;
  final List<(int, int)> edges;
}

_BoardGraph _buildGraph() {
  final nodes = <BoardNode>[
    for (var i = 0; i < _rawCoords.length; i++)
      BoardNode(id: i, col: _rawCoords[i][0], row: _rawCoords[i][1]),
  ];
  final edges = <(int, int)>[];

  void addEdge(int c1, int r1, int c2, int r2) {
    final a = nodeIdAt(c1, r1);
    final b = nodeIdAt(c2, r2);
    if (a == null || b == null) return;
    if (!nodes[a].neighbors.contains(b)) {
      nodes[a].neighbors.add(b);
      nodes[b].neighbors.add(a);
      edges.add((a, b));
    }
  }

  // Top triangle
  addEdge(0, 0, 2, 0);
  addEdge(2, 0, 4, 0);
  addEdge(1, 1, 2, 1);
  addEdge(2, 1, 3, 1);
  addEdge(0, 0, 1, 1);
  addEdge(1, 1, 2, 2);
  addEdge(2, 0, 2, 1);
  addEdge(2, 1, 2, 2);
  addEdge(4, 0, 3, 1);
  addEdge(3, 1, 2, 2);

  // Central 5x5 Alquerque grid
  for (var r = 2; r <= 6; r++) {
    for (var c = 0; c <= 4; c++) {
      if (c < 4) addEdge(c, r, c + 1, r);
      if (r < 6) addEdge(c, r, c, r + 1);
      if (((r - 2) + c) % 2 == 0) {
        if (c < 4 && r < 6) addEdge(c, r, c + 1, r + 1);
        if (c > 0 && r < 6) addEdge(c, r, c - 1, r + 1);
        if (c < 4 && r > 2) addEdge(c, r, c + 1, r - 1);
        if (c > 0 && r > 2) addEdge(c, r, c - 1, r - 1);
      }
    }
  }

  // Bottom triangle
  addEdge(1, 7, 2, 7);
  addEdge(2, 7, 3, 7);
  addEdge(0, 8, 2, 8);
  addEdge(2, 8, 4, 8);
  addEdge(2, 6, 1, 7);
  addEdge(1, 7, 0, 8);
  addEdge(2, 6, 2, 7);
  addEdge(2, 7, 2, 8);
  addEdge(2, 6, 3, 7);
  addEdge(3, 7, 4, 8);

  return _BoardGraph(nodes, edges);
}

String getPositionKey(List<PlayerId?> occupants, PlayerId currentPlayer) {
  final sb = StringBuffer()..write('${currentPlayer.value}:');
  for (final occ in occupants) {
    sb.write(occ == PlayerId.ivory
        ? '1'
        : occ == PlayerId.crimson
            ? '2'
            : '.');
  }
  return sb.toString();
}

bool isGameOver(BoardState state) => state.winner != null || state.isDraw;

BoardState createInitialBoardState({bool turnsEnabled = true}) {
  final occupants = List<PlayerId?>.filled(boardNodes.length, null);
  for (final node in boardNodes) {
    if (node.row <= 3) {
      occupants[node.id] = PlayerId.crimson;
    } else if (node.row >= 5) {
      occupants[node.id] = PlayerId.ivory;
    }
  }

  final initialKey = getPositionKey(occupants, PlayerId.ivory);
  return BoardState(
    occupants: occupants,
    currentPlayer: PlayerId.ivory,
    turnsEnabled: turnsEnabled,
    positionCounts: {initialKey: 1},
  );
}

int countRemaining(List<PlayerId?> occupants, PlayerId player) {
  var count = 0;
  for (final occ in occupants) {
    if (occ == player) count++;
  }
  return count;
}

List<MoveOption> getStepMovesForNode(BoardState state, int nodeId) {
  final owner = state.occupants[nodeId];
  if (owner == null) return const [];
  final moves = <MoveOption>[];
  for (final nb in boardNodes[nodeId].neighbors) {
    if (state.occupants[nb] == null) {
      moves.add(MoveOption(type: 'step', from: nodeId, to: nb));
    }
  }
  return moves;
}

List<MoveOption> getJumpMovesForNode(BoardState state, int nodeId) {
  final owner = state.occupants[nodeId];
  if (owner == null) return const [];
  final enemy = owner.opponent;
  final u = boardNodes[nodeId];
  final moves = <MoveOption>[];

  for (final midId in u.neighbors) {
    if (state.occupants[midId] != enemy) continue;
    final v = boardNodes[midId];
    final targetCol = v.col + (v.col - u.col);
    final targetRow = v.row + (v.row - u.row);
    final landId = nodeIdAt(targetCol, targetRow);
    if (landId == null) continue;
    if (state.occupants[landId] != null) continue;
    if (!v.neighbors.contains(landId)) continue;
    moves.add(MoveOption(type: 'jump', from: nodeId, to: landId, captured: midId));
  }
  return moves;
}

List<MoveOption> getValidMovesForNode(BoardState state, int nodeId) {
  if (isGameOver(state)) return const [];
  final owner = state.occupants[nodeId];
  if (owner == null) return const [];
  if (state.turnsEnabled && owner != state.currentPlayer) return const [];

  if (state.turnsEnabled && state.chainNode != null) {
    if (nodeId != state.chainNode) return const [];
    return getJumpMovesForNode(state, nodeId);
  }

  return [
    ...getStepMovesForNode(state, nodeId),
    ...getJumpMovesForNode(state, nodeId),
  ];
}

bool hasAnyLegalMove(BoardState state, PlayerId player) {
  for (var i = 0; i < boardNodes.length; i++) {
    if (state.occupants[i] != player) continue;
    if (getStepMovesForNode(state, i).isNotEmpty) return true;
    if (getJumpMovesForNode(state, i).isNotEmpty) return true;
  }
  return false;
}

class MoveResult {
  const MoveResult({
    required this.moved,
    required this.captured,
    required this.chainContinues,
    required this.gameOver,
  });

  final bool moved;
  final bool captured;
  final bool chainContinues;
  final bool gameOver;
}

MoveResult executeMove(BoardState state, MoveOption move) {
  if (isGameOver(state)) {
    return const MoveResult(
      moved: false,
      captured: false,
      chainContinues: false,
      gameOver: true,
    );
  }
  final mover = state.occupants[move.from];
  if (mover == null) {
    return const MoveResult(
      moved: false,
      captured: false,
      chainContinues: false,
      gameOver: false,
    );
  }
  if (state.turnsEnabled && mover != state.currentPlayer) {
    return const MoveResult(
      moved: false,
      captured: false,
      chainContinues: false,
      gameOver: false,
    );
  }

  state.occupants[move.from] = null;
  state.occupants[move.to] = mover;
  state.lastMove = LastMoveRecord(
    from: move.from,
    to: move.to,
    captured: move.captured,
  );

  final enemy = mover.opponent;
  var captured = false;

  if (move.type == 'jump' && move.captured != null) {
    state.occupants[move.captured!] = null;
    state.capturedBy[mover] = (state.capturedBy[mover] ?? 0) + 1;
    captured = true;
    state.movesWithoutCapture = 0;
    state.positionCounts = {};
    state.repetitionWarning = false;

    if (countRemaining(state.occupants, enemy) == 0) {
      state.winner = mover;
      state.isDraw = false;
      state.winReason = WinReason.allCaptured;
      state.selectedNode = null;
      state.chainNode = null;
      return const MoveResult(
        moved: true,
        captured: true,
        chainContinues: false,
        gameOver: true,
      );
    }

    if (state.turnsEnabled) {
      final furtherJumps = getJumpMovesForNode(state, move.to);
      if (furtherJumps.isNotEmpty) {
        state.chainNode = move.to;
        state.selectedNode = move.to;
        return const MoveResult(
          moved: true,
          captured: true,
          chainContinues: true,
          gameOver: false,
        );
      }
    }
  }

  if (!state.turnsEnabled) {
    state.selectedNode = null;
    state.chainNode = null;
    state.currentPlayer = mover;
    state.turnCount += 1;
    return MoveResult(
      moved: true,
      captured: captured,
      chainContinues: false,
      gameOver: isGameOver(state),
    );
  }

  finishTurn(state, hadCapture: captured);
  return MoveResult(
    moved: true,
    captured: captured,
    chainContinues: false,
    gameOver: isGameOver(state),
  );
}

void finishTurn(BoardState state, {bool hadCapture = false}) {
  final mover = state.currentPlayer;
  final next = mover.opponent;
  final turnHadCapture = hadCapture || state.chainNode != null;
  state.selectedNode = null;
  state.chainNode = null;

  if (countRemaining(state.occupants, next) == 0) {
    state.winner = mover;
    state.isDraw = false;
    state.winReason = WinReason.allCaptured;
    return;
  }

  if (!hasAnyLegalMove(state, next)) {
    state.winner = mover;
    state.isDraw = false;
    state.winReason = WinReason.noMoves;
    return;
  }

  state.currentPlayer = next;
  state.turnCount += 1;

  if (turnHadCapture) {
    state.movesWithoutCapture = 0;
  } else {
    state.movesWithoutCapture += 1;
  }

  final posKey = getPositionKey(state.occupants, state.currentPlayer);
  final count = (state.positionCounts[posKey] ?? 0) + 1;
  state.positionCounts[posKey] = count;
  state.repetitionWarning = count == 2;

  if (count >= 3) {
    state.winner = null;
    state.isDraw = true;
    state.winReason = WinReason.threefoldRepetition;
    return;
  }

  if (state.movesWithoutCapture >= noCaptureDrawLimit) {
    state.winner = null;
    state.isDraw = true;
    state.winReason = WinReason.noCaptureLimit;
    return;
  }
}
