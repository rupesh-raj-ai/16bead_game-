enum PlayerId {
  ivory(1),
  crimson(2);

  const PlayerId(this.value);
  final int value;

  PlayerId get opponent => this == PlayerId.ivory ? PlayerId.crimson : PlayerId.ivory;

  static PlayerId? fromValue(int? v) {
    if (v == 1) return PlayerId.ivory;
    if (v == 2) return PlayerId.crimson;
    return null;
  }
}

enum GameScreen { title, playing, gameover }

enum GameMode {
  passAndPlay('pass_and_play'),
  vsComputer('vs_computer'),
  online('online');

  const GameMode(this.wireValue);
  final String wireValue;

  static GameMode fromWire(String? v) {
    return switch (v) {
      'vs_computer' => GameMode.vsComputer,
      'online' => GameMode.online,
      _ => GameMode.passAndPlay,
    };
  }
}

enum AiDifficulty {
  easy('easy', 'Easy'),
  medium('medium', 'Medium'),
  hard('hard', 'Hard');

  const AiDifficulty(this.wireValue, this.label);
  final String wireValue;
  final String label;

  static AiDifficulty fromWire(String? v) {
    return switch (v) {
      'easy' => AiDifficulty.easy,
      'hard' => AiDifficulty.hard,
      _ => AiDifficulty.medium,
    };
  }
}

enum OnlineStatus {
  idle,
  waitingRoom,
  joining,
  searching,
  connected,
  disconnected,
  error,
}

enum OnlineRole { host, guest }

enum OnlineLobbyTab { group, private }

enum GroupTableStatus { waiting, playing }

class GroupTableSeat {
  const GroupTableSeat({
    required this.peerId,
    required this.name,
    required this.isBot,
  });

  final String peerId;
  final String name;
  final bool isBot;

  Map<String, dynamic> toJson() => {
        'peerId': peerId,
        'name': name,
        'isBot': isBot,
      };

  factory GroupTableSeat.fromJson(Map<String, dynamic> json) => GroupTableSeat(
        peerId: (json['peerId'] as String?) ?? '',
        name: (json['name'] as String?) ?? 'Player',
        isBot: (json['isBot'] as bool?) ?? false,
      );
}

class GroupTable {
  GroupTable({
    required this.id,
    required this.tableNumber,
    required this.status,
    required this.turnsEnabled,
    required this.host,
    this.guest,
    required this.updatedAt,
    this.isSimulated = false,
  });

  final String id;
  final int tableNumber;
  GroupTableStatus status;
  bool turnsEnabled;
  final GroupTableSeat host;
  GroupTableSeat? guest;
  int updatedAt;
  final bool isSimulated;

  GroupTable copyWith({
    GroupTableStatus? status,
    bool? turnsEnabled,
    GroupTableSeat? guest,
    bool clearGuest = false,
    int? updatedAt,
    bool? isSimulated,
  }) {
    return GroupTable(
      id: id,
      tableNumber: tableNumber,
      status: status ?? this.status,
      turnsEnabled: turnsEnabled ?? this.turnsEnabled,
      host: host,
      guest: clearGuest ? null : (guest ?? this.guest),
      updatedAt: updatedAt ?? this.updatedAt,
      isSimulated: isSimulated ?? this.isSimulated,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'tableNumber': tableNumber,
        'status': status == GroupTableStatus.waiting ? 'waiting' : 'playing',
        'turnsEnabled': turnsEnabled,
        'host': host.toJson(),
        'guest': guest?.toJson(),
        'updatedAt': updatedAt,
        'isSimulated': isSimulated,
      };

  factory GroupTable.fromJson(Map<String, dynamic> json) {
    final guestRaw = json['guest'];
    return GroupTable(
      id: (json['id'] as String?) ?? '',
      tableNumber: (json['tableNumber'] as num?)?.toInt() ?? 1,
      status: json['status'] == 'playing'
          ? GroupTableStatus.playing
          : GroupTableStatus.waiting,
      turnsEnabled: (json['turnsEnabled'] as bool?) ?? true,
      host: json['host'] is Map<String, dynamic>
          ? GroupTableSeat.fromJson(json['host'] as Map<String, dynamic>)
          : const GroupTableSeat(peerId: '', name: 'Player 1', isBot: false),
      guest: guestRaw is Map<String, dynamic>
          ? GroupTableSeat.fromJson(guestRaw)
          : null,
      updatedAt: (json['updatedAt'] as num?)?.toInt() ??
          DateTime.now().millisecondsSinceEpoch,
      isSimulated: (json['isSimulated'] as bool?) ?? false,
    );
  }
}

enum WinReason {
  allCaptured,
  noMoves,
  threefoldRepetition,
  noCaptureLimit,
}

class BoardNode {
  BoardNode({
    required this.id,
    required this.col,
    required this.row,
    List<int>? neighbors,
  }) : neighbors = neighbors ?? [];

  final int id;
  final int col;
  final int row;
  final List<int> neighbors;
}

class MoveOption {
  const MoveOption({
    required this.type,
    required this.from,
    required this.to,
    this.captured,
  });

  final String type; // 'step' or 'jump'
  final int from;
  final int to;
  final int? captured;

  bool get isJump => type == 'jump' && captured != null;

  Map<String, dynamic> toJson() => {
        'type': type,
        'from': from,
        'to': to,
        if (captured != null) 'captured': captured,
      };

  factory MoveOption.fromJson(Map<String, dynamic> json) => MoveOption(
        type: (json['type'] as String?) ?? 'step',
        from: (json['from'] as num?)?.toInt() ?? -1,
        to: (json['to'] as num?)?.toInt() ?? -1,
        captured: (json['captured'] as num?)?.toInt(),
      );
}

class LastMoveRecord {
  const LastMoveRecord({
    required this.from,
    required this.to,
    this.captured,
  });

  final int from;
  final int to;
  final int? captured;
}

class BoardState {
  BoardState({
    required this.occupants,
    required this.currentPlayer,
    required this.turnsEnabled,
    this.selectedNode,
    this.chainNode,
    Map<PlayerId, int>? capturedBy,
    this.turnCount = 1,
    this.winner,
    this.isDraw = false,
    this.winReason,
    this.lastMove,
    Map<String, int>? positionCounts,
    this.movesWithoutCapture = 0,
    this.repetitionWarning = false,
  })  : capturedBy = capturedBy ?? {PlayerId.ivory: 0, PlayerId.crimson: 0},
        positionCounts = positionCounts ?? {};

  final List<PlayerId?> occupants;
  PlayerId currentPlayer;
  bool turnsEnabled;
  int? selectedNode;
  int? chainNode;
  final Map<PlayerId, int> capturedBy;
  int turnCount;
  PlayerId? winner;
  bool isDraw;
  WinReason? winReason;
  LastMoveRecord? lastMove;
  Map<String, int> positionCounts;
  int movesWithoutCapture;
  bool repetitionWarning;

  BoardState clone() => BoardState(
        occupants: List<PlayerId?>.from(occupants),
        currentPlayer: currentPlayer,
        turnsEnabled: turnsEnabled,
        selectedNode: selectedNode,
        chainNode: chainNode,
        capturedBy: {
          PlayerId.ivory: capturedBy[PlayerId.ivory] ?? 0,
          PlayerId.crimson: capturedBy[PlayerId.crimson] ?? 0,
        },
        turnCount: turnCount,
        winner: winner,
        isDraw: isDraw,
        winReason: winReason,
        lastMove: lastMove == null
            ? null
            : LastMoveRecord(
                from: lastMove!.from,
                to: lastMove!.to,
                captured: lastMove!.captured,
              ),
        positionCounts: Map<String, int>.from(positionCounts),
        movesWithoutCapture: movesWithoutCapture,
        repetitionWarning: repetitionWarning,
      );
}

class SavedStats {
  SavedStats({
    this.ivoryWins = 0,
    this.crimsonWins = 0,
    this.draws = 0,
    this.muted = false,
    this.preferredMode = GameMode.passAndPlay,
    this.preferredDifficulty = AiDifficulty.medium,
    this.turnsEnabled = true,
    this.nickname = '',
  });

  int ivoryWins;
  int crimsonWins;
  int draws;
  bool muted;
  GameMode preferredMode;
  AiDifficulty preferredDifficulty;
  bool turnsEnabled;
  String nickname;
}

class MatchReadyInfo {
  const MatchReadyInfo({
    required this.role,
    required this.roomCode,
    required this.isBotFallback,
    required this.turnsEnabled,
    required this.opponentName,
    this.tableNumber,
  });

  final OnlineRole role;
  final String roomCode;
  final bool isBotFallback;
  final bool turnsEnabled;
  final String opponentName;
  final int? tableNumber;
}

class ChatMessage {
  const ChatMessage({
    required this.id,
    required this.senderName,
    required this.text,
    required this.isLocal,
    required this.sentAt,
  });

  final String id;
  final String senderName;
  final String text;
  final bool isLocal;
  final DateTime sentAt;
}
