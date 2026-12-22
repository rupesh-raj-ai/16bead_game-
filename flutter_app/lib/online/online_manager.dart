import 'dart:async';
import 'dart:convert';
import 'dart:math';

import '../game/models.dart';
import 'mqtt_relay.dart';

const String _codeAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const String _topicLobby = 'hexapawn-clash/v1/lobby';
const String _topicRoomPrefix = 'hexapawn-clash/v1/room/';

const List<String> _simBotNames = [
  'Aarav',
  'Maya',
  'Kiran',
  'Priya',
  'Leo',
  'Dev',
  'Zara',
  'Rohan',
  'Nadia',
  'Owen',
];

String normalizeRoomCode(String raw) {
  final cleaned = raw.trim().toUpperCase().replaceAll(RegExp(r'[^A-Z0-9]'), '');
  return cleaned.length > 8 ? cleaned.substring(0, 8) : cleaned;
}

String extractRoomCode(String raw) {
  final trimmed = raw.trim();
  if (trimmed.isEmpty) return '';
  final queryMatch =
      RegExp(r'[?&#](?:code|room)=([A-Za-z0-9]{4,8})', caseSensitive: false)
          .firstMatch(trimmed);
  if (queryMatch != null && queryMatch.group(1) != null) {
    return normalizeRoomCode(queryMatch.group(1)!);
  }
  final pathMatch =
      RegExp(r'/join/([A-Za-z0-9]{4,8})(?:[/?#]|$)', caseSensitive: false)
          .firstMatch(trimmed);
  if (pathMatch != null && pathMatch.group(1) != null) {
    return normalizeRoomCode(pathMatch.group(1)!);
  }
  final labelMatch = RegExp(
    r'(?:room\s*code|code)\s*[:\-]\s*([A-Za-z0-9 ]{4,16})',
    caseSensitive: false,
  ).firstMatch(trimmed);
  if (labelMatch != null && labelMatch.group(1) != null) {
    return normalizeRoomCode(labelMatch.group(1)!);
  }
  return normalizeRoomCode(trimmed);
}

String buildInviteLink(String roomCode) =>
    'https://hexapawnclash.app/join?code=${normalizeRoomCode(roomCode)}';

String generateRoomCode() {
  final rng = Random.secure();
  final sb = StringBuffer();
  for (var i = 0; i < 6; i++) {
    sb.write(_codeAlphabet[rng.nextInt(_codeAlphabet.length)]);
  }
  return sb.toString();
}

String sanitizeNickname(String raw, {String fallback = 'Player'}) {
  final cleaned = raw.trim().replaceAll(RegExp(r'\s+'), ' ');
  if (cleaned.isEmpty) return fallback;
  return cleaned.length > 16 ? cleaned.substring(0, 16) : cleaned;
}

const int maxChatLength = 120;

String sanitizeChatText(String raw) {
  final cleaned = raw
      .replaceAll(RegExp(r'[\u0000-\u001F\u007F]'), ' ')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();
  if (cleaned.isEmpty) return '';
  return cleaned.length > maxChatLength
      ? cleaned.substring(0, maxChatLength)
      : cleaned;
}

class OnlineCallbacks {
  const OnlineCallbacks({
    required this.onStatusChange,
    required this.onRelayStateChange,
    required this.onMatchReady,
    required this.onGroupTablesChange,
    required this.onRemoteMove,
    required this.onRemoteEndChain,
    required this.onRemoteTurnsMode,
    this.onRemoteChat,
    required this.onRematchRequested,
    required this.onRematchAccepted,
    required this.onOpponentDisconnected,
  });

  final void Function(OnlineStatus status, String message) onStatusChange;
  final void Function(RelayState state) onRelayStateChange;
  final void Function(MatchReadyInfo info) onMatchReady;
  final void Function(List<GroupTable> tables) onGroupTablesChange;
  final void Function(MoveOption move, int turnCount) onRemoteMove;
  final void Function(int turnCount) onRemoteEndChain;
  final void Function(bool turnsEnabled) onRemoteTurnsMode;
  final void Function(String senderName, String text)? onRemoteChat;
  final void Function() onRematchRequested;
  final void Function() onRematchAccepted;
  final void Function() onOpponentDisconnected;
}

class OnlineManager {
  OnlineManager({required this.callbacks}) {
    final rng = Random();
    final tag = 10 + rng.nextInt(89);
    final randPart = List.generate(
      8,
      (_) => 'abcdefghijklmnopqrstuvwxyz0123456789'[rng.nextInt(36)],
    ).join();
    _peerId = 'p_${randPart}_${DateTime.now().millisecondsSinceEpoch.toRadixString(36)}';
    localName = 'Player $tag';
    _seedSimulatedTables();
    _startTableSweep();
  }

  final OnlineCallbacks callbacks;
  late final String _peerId;
  final Random _rng = Random();

  OnlineStatus status = OnlineStatus.idle;
  OnlineRole? role;
  String? roomCode;
  bool isBotFallback = false;
  bool hostTurnsEnabled = true;
  late String localName;
  String opponentName = 'Opponent';
  int? activeTableNumber;
  RelayState relayState = RelayState.disconnected;

  String? _opponentPeerId;
  MqttRelayClient? _relay;
  String? _activeRoomTopic;
  final Set<String> _seenMsgIds = {};
  final List<String> _seenOrder = [];
  int _msgSeq = 0;

  final Map<String, GroupTable> _realTables = {};
  List<GroupTable> _simTables = [];
  GroupTable? _localHostedTable;

  Timer? _joinRetryTimer;
  Timer? _joinTimeoutTimer;
  Timer? _hostAnnounceTimer;
  Timer? _quickMatchTimer;
  Timer? _autoPairFallbackTimer;
  Timer? _heartbeatTimer;
  Timer? _tableSweepTimer;
  int _lastPongAt = 0;

  void setLocalName(String name) {
    localName = sanitizeNickname(name, fallback: localName);
    final hosted = _localHostedTable;
    if (hosted != null) {
      final updatedHost = GroupTable(
        id: hosted.id,
        tableNumber: hosted.tableNumber,
        status: hosted.status,
        turnsEnabled: hosted.turnsEnabled,
        host: GroupTableSeat(peerId: _peerId, name: localName, isBot: false),
        guest: hosted.guest,
        updatedAt: DateTime.now().millisecondsSinceEpoch,
      );
      _localHostedTable = updatedHost;
      _broadcastLocalTable();
      _emitGroupTables();
    }
  }

  PlayerId getLocalPlayerId() =>
      role == OnlineRole.guest ? PlayerId.crimson : PlayerId.ivory;

  String? getActiveTableLabel() =>
      activeTableNumber != null ? 'Table $activeTableNumber' : null;

  List<GroupTable> getGroupTables() {
    final list = <GroupTable>[];
    final seen = <String>{};

    if (_localHostedTable != null) {
      list.add(_localHostedTable!);
      seen.add(_localHostedTable!.id);
    }
    for (final t in _realTables.values) {
      if (seen.add(t.id)) list.add(t);
    }
    for (final s in _simTables) {
      if (seen.add(s.id)) list.add(s);
    }

    list.sort((a, b) {
      final aSim = a.isSimulated ? 1 : 0;
      final bSim = b.isSimulated ? 1 : 0;
      if (aSim != bSim) return aSim.compareTo(bSim);
      if (a.status != b.status) {
        return a.status == GroupTableStatus.waiting ? -1 : 1;
      }
      return a.tableNumber.compareTo(b.tableNumber);
    });
    return list;
  }

  void refreshGroupLobby() {
    _pruneStaleTables();
    _ensureRelay().subscribe(_topicLobby);
    _post({'type': 'group_lobby_query', 'from': _peerId});
    _emitGroupTables();
  }

  GroupTable createGroupTable({bool turnsEnabled = true}) {
    leaveSession(notifyPeer: false);
    final code = generateRoomCode();
    final tableNumber = _nextAvailableTableNumber();
    roomCode = code;
    role = OnlineRole.host;
    isBotFallback = false;
    hostTurnsEnabled = turnsEnabled;
    activeTableNumber = tableNumber;
    opponentName = 'Waiting…';

    final table = GroupTable(
      id: code,
      tableNumber: tableNumber,
      status: GroupTableStatus.waiting,
      turnsEnabled: turnsEnabled,
      host: GroupTableSeat(peerId: _peerId, name: localName, isBot: false),
      updatedAt: DateTime.now().millisecondsSinceEpoch,
    );
    _localHostedTable = table;
    _subscribeRoomTopic(code);
    _ensureRelay().subscribe(_topicLobby);
    _setStatus(
      OnlineStatus.waitingRoom,
      'Table $tableNumber open. Waiting for Player 2…',
    );
    _startHostAnnounce();
    _broadcastLocalTable();
    _emitGroupTables();
    return table;
  }

  void joinGroupTable(String tableId, {bool turnsEnabled = true}) {
    final tables = getGroupTables();
    final target = tables.where((t) => t.id == tableId).firstOrNull;
    if (target == null) {
      _setStatus(OnlineStatus.error, 'That table is no longer available.');
      return;
    }
    if (target.host.peerId == _peerId) return;
    if (target.status != GroupTableStatus.waiting || target.guest != null) {
      _setStatus(
        OnlineStatus.error,
        'Table ${target.tableNumber} already has 2 players.',
      );
      return;
    }

    if (target.isSimulated) {
      leaveSession(notifyPeer: false);
      roomCode = target.id;
      role = OnlineRole.host;
      isBotFallback = true;
      hostTurnsEnabled = target.turnsEnabled;
      activeTableNumber = target.tableNumber;
      _opponentPeerId = target.host.peerId;
      opponentName = target.host.name;

      target.guest = GroupTableSeat(peerId: _peerId, name: localName, isBot: false);
      target.status = GroupTableStatus.playing;
      target.updatedAt = DateTime.now().millisecondsSinceEpoch;
      _emitGroupTables();

      _setStatus(
        OnlineStatus.connected,
        'Joined Table ${target.tableNumber} vs ${target.host.name}',
      );
      callbacks.onMatchReady(MatchReadyInfo(
        role: OnlineRole.host,
        roomCode: target.id,
        isBotFallback: true,
        turnsEnabled: target.turnsEnabled,
        opponentName: target.host.name,
        tableNumber: target.tableNumber,
      ));
      return;
    }

    activeTableNumber = target.tableNumber;
    joinRoom(
      target.id,
      turnsEnabled: turnsEnabled,
      tableNumber: target.tableNumber,
    );
  }

  void autoPairGroupTable({bool turnsEnabled = true}) {
    _pruneStaleTables();
    for (final t in _realTables.values) {
      if (t.status == GroupTableStatus.waiting && t.host.peerId != _peerId) {
        joinGroupTable(t.id, turnsEnabled: turnsEnabled);
        return;
      }
    }

    leaveSession(notifyPeer: false);
    isBotFallback = false;
    hostTurnsEnabled = turnsEnabled;
    _ensureRelay().subscribe(_topicLobby);
    _setStatus(OnlineStatus.searching, 'Auto-pairing into a 2-player table…');

    void sendSeek() {
      if (status != OnlineStatus.searching) return;
      _post({
        'type': 'quickmatch_seek',
        'from': _peerId,
        'ts': DateTime.now().millisecondsSinceEpoch,
        'turnsEnabled': hostTurnsEnabled,
        'name': localName,
      });
    }

    sendSeek();
    _quickMatchTimer = Timer.periodic(
      const Duration(milliseconds: 300),
      (_) => sendSeek(),
    );

    _autoPairFallbackTimer = Timer(const Duration(milliseconds: 650), () {
      if (status != OnlineStatus.searching) return;
      final openSim = _simTables
          .where((t) => t.status == GroupTableStatus.waiting && t.guest == null)
          .firstOrNull;
      if (openSim != null) {
        openSim.turnsEnabled = turnsEnabled;
        joinGroupTable(openSim.id, turnsEnabled: turnsEnabled);
      } else {
        final tableNumber = _nextAvailableTableNumber();
        final botName = _simBotNames[_rng.nextInt(_simBotNames.length)];
        final newSim = GroupTable(
          id: generateRoomCode(),
          tableNumber: tableNumber,
          status: GroupTableStatus.waiting,
          turnsEnabled: turnsEnabled,
          host: GroupTableSeat(
            peerId: 'bot_$tableNumber',
            name: botName,
            isBot: true,
          ),
          updatedAt: DateTime.now().millisecondsSinceEpoch,
          isSimulated: true,
        );
        _simTables.add(newSim);
        joinGroupTable(newSim.id, turnsEnabled: turnsEnabled);
      }
    });
  }

  String createRoom({String? customCode, bool turnsEnabled = true}) {
    leaveSession(notifyPeer: false);
    final normalized = customCode != null ? extractRoomCode(customCode) : '';
    final code = normalized.length >= 4 ? normalized : generateRoomCode();
    roomCode = code;
    role = OnlineRole.host;
    isBotFallback = false;
    hostTurnsEnabled = turnsEnabled;
    activeTableNumber = null;
    opponentName = 'Waiting…';
    _subscribeRoomTopic(code);
    _setStatus(
      OnlineStatus.waitingRoom,
      'Room ready. Share code or link with Player 2…',
    );
    _startHostAnnounce();
    return code;
  }

  void joinRoom(
    String rawCode, {
    bool turnsEnabled = true,
    int? tableNumber,
  }) {
    final code = extractRoomCode(rawCode);
    if (code.length < 4) {
      _setStatus(
        OnlineStatus.error,
        'Enter a valid 4–8 character room code or invite link.',
      );
      return;
    }

    leaveSession(notifyPeer: false);
    roomCode = code;
    role = OnlineRole.guest;
    isBotFallback = false;
    hostTurnsEnabled = turnsEnabled;
    activeTableNumber = tableNumber;
    _subscribeRoomTopic(code);
    _setStatus(OnlineStatus.joining, 'Connecting to room $code…');

    void sendJoinReq() {
      if (status != OnlineStatus.joining || roomCode != code) return;
      _post({
        'type': 'room_join_req',
        'from': _peerId,
        'roomCode': code,
        'guestName': localName,
      });
    }

    sendJoinReq();
    _joinRetryTimer = Timer.periodic(
      const Duration(milliseconds: 1200),
      (_) => sendJoinReq(),
    );

    _joinTimeoutTimer = Timer(const Duration(seconds: 25), () {
      if (status == OnlineStatus.joining && roomCode == code) {
        _clearTimers();
        _unsubscribeRoomTopic();
        roomCode = null;
        role = null;
        activeTableNumber = null;
        _setStatus(
          OnlineStatus.error,
          'No open room found for $code. Check the code/link or ask the host to create it first.',
        );
      }
    });
  }

  void startQuickMatch({bool turnsEnabled = true}) {
    leaveSession(notifyPeer: false);
    isBotFallback = false;
    hostTurnsEnabled = turnsEnabled;
    activeTableNumber = null;
    _ensureRelay().subscribe(_topicLobby);
    _setStatus(OnlineStatus.searching, 'Searching for an opponent…');

    void sendSeek() {
      if (status != OnlineStatus.searching) return;
      _post({
        'type': 'quickmatch_seek',
        'from': _peerId,
        'ts': DateTime.now().millisecondsSinceEpoch,
        'turnsEnabled': hostTurnsEnabled,
        'name': localName,
      });
    }

    sendSeek();
    _quickMatchTimer = Timer.periodic(
      const Duration(seconds: 1),
      (_) => sendSeek(),
    );
  }

  void startPracticeBotMatch({bool turnsEnabled = true}) {
    final keepTable = activeTableNumber;
    final botName = _simBotNames[_rng.nextInt(_simBotNames.length)];
    _clearTimers();
    final code = roomCode ?? generateRoomCode();
    roomCode = code;
    role = OnlineRole.host;
    isBotFallback = true;
    hostTurnsEnabled = turnsEnabled;
    _opponentPeerId = 'practice_bot';
    opponentName = keepTable != null ? '$botName (Bot)' : 'Practice Bot';

    if (_localHostedTable != null) {
      _localHostedTable!.guest = GroupTableSeat(
        peerId: 'practice_bot',
        name: opponentName,
        isBot: true,
      );
      _localHostedTable!.status = GroupTableStatus.playing;
      _localHostedTable!.updatedAt = DateTime.now().millisecondsSinceEpoch;
      _broadcastLocalTable();
      _emitGroupTables();
    }

    _setStatus(OnlineStatus.connected, 'Connected to $opponentName');
    callbacks.onMatchReady(MatchReadyInfo(
      role: OnlineRole.host,
      roomCode: code,
      isBotFallback: true,
      turnsEnabled: turnsEnabled,
      opponentName: opponentName,
      tableNumber: keepTable,
    ));
  }

  void setHostTurnsEnabled(bool turnsEnabled) {
    hostTurnsEnabled = turnsEnabled;
    if (_localHostedTable != null) {
      _localHostedTable!.turnsEnabled = turnsEnabled;
      _localHostedTable!.updatedAt = DateTime.now().millisecondsSinceEpoch;
      _broadcastLocalTable();
      _emitGroupTables();
    }
    if (status == OnlineStatus.connected && roomCode != null && !isBotFallback) {
      _post({
        'type': 'turns_mode',
        'from': _peerId,
        'roomCode': roomCode,
        'turnsEnabled': turnsEnabled,
      });
    }
  }

  void sendMove(MoveOption move, int turnCount) {
    if (status != OnlineStatus.connected || roomCode == null || isBotFallback) {
      return;
    }
    _post({
      'type': 'move',
      'from': _peerId,
      'roomCode': roomCode,
      'move': move.toJson(),
      'turnCount': turnCount,
    });
  }

  void sendEndChain(int turnCount) {
    if (status != OnlineStatus.connected || roomCode == null || isBotFallback) {
      return;
    }
    _post({
      'type': 'end_chain',
      'from': _peerId,
      'roomCode': roomCode,
      'turnCount': turnCount,
    });
  }

  /// Sends a transient, non-retained chat message to the opponent in this room.
  /// Returns the sanitized text sent, or null if skipped.
  String? sendChat(String rawText) {
    if (status != OnlineStatus.connected || roomCode == null || isBotFallback) {
      return null;
    }
    final text = sanitizeChatText(rawText);
    if (text.isEmpty) return null;
    _post({
      'type': 'chat',
      'from': _peerId,
      'roomCode': roomCode,
      'senderName': localName,
      'text': text,
    });
    return text;
  }

  void sendRematchRequest() {
    if (status != OnlineStatus.connected || roomCode == null) return;
    if (isBotFallback) {
      Timer(const Duration(milliseconds: 350), callbacks.onRematchAccepted);
      return;
    }
    _post({'type': 'rematch_req', 'from': _peerId, 'roomCode': roomCode});
  }

  void sendRematchAccept() {
    if (status != OnlineStatus.connected || roomCode == null || isBotFallback) {
      return;
    }
    _post({'type': 'rematch_ack', 'from': _peerId, 'roomCode': roomCode});
  }

  void leaveSession({bool notifyPeer = true, bool silent = false}) {
    if (notifyPeer &&
        roomCode != null &&
        status == OnlineStatus.connected &&
        !isBotFallback) {
      _post({'type': 'leave', 'from': _peerId, 'roomCode': roomCode});
    }
    if (_localHostedTable != null) {
      _post({
        'type': 'group_table_closed',
        'from': _peerId,
        'roomCode': _localHostedTable!.id,
      });
      _localHostedTable = null;
    }
    for (final sim in _simTables) {
      if (sim.guest?.peerId == _peerId) {
        sim.guest = null;
        sim.status = GroupTableStatus.waiting;
        sim.updatedAt = DateTime.now().millisecondsSinceEpoch;
      }
    }

    _clearTimers();
    _unsubscribeRoomTopic();
    roomCode = null;
    role = null;
    _opponentPeerId = null;
    opponentName = 'Opponent';
    activeTableNumber = null;
    isBotFallback = false;
    if (silent) {
      status = OnlineStatus.idle;
    } else {
      _setStatus(OnlineStatus.idle);
      _emitGroupTables();
    }
  }

  void exitOnlineMode() {
    leaveSession(notifyPeer: true);
    _shutdownRelay();
  }

  void destroy() {
    leaveSession(notifyPeer: true, silent: true);
    _tableSweepTimer?.cancel();
    _tableSweepTimer = null;
    _shutdownRelay();
  }

  void _shutdownRelay() {
    final relay = _relay;
    if (relay == null) return;
    relay.destroy();
    _relay = null;
    _activeRoomTopic = null;
    if (relayState != RelayState.disconnected) {
      relayState = RelayState.disconnected;
      callbacks.onRelayStateChange(RelayState.disconnected);
    }
  }

  void _seedSimulatedTables() {
    final now = DateTime.now().millisecondsSinceEpoch;
    _simTables = [
      GroupTable(
        id: 'GRP101',
        tableNumber: 1,
        status: GroupTableStatus.playing,
        turnsEnabled: true,
        host: const GroupTableSeat(
          peerId: 'sim_1a',
          name: 'Aarav (Bot)',
          isBot: true,
        ),
        guest: const GroupTableSeat(
          peerId: 'sim_1b',
          name: 'Maya (Bot)',
          isBot: true,
        ),
        updatedAt: now,
        isSimulated: true,
      ),
      GroupTable(
        id: 'GRP202',
        tableNumber: 2,
        status: GroupTableStatus.waiting,
        turnsEnabled: true,
        host: const GroupTableSeat(
          peerId: 'sim_2a',
          name: 'Kiran (Bot)',
          isBot: true,
        ),
        updatedAt: now,
        isSimulated: true,
      ),
      GroupTable(
        id: 'GRP303',
        tableNumber: 3,
        status: GroupTableStatus.playing,
        turnsEnabled: true,
        host: const GroupTableSeat(
          peerId: 'sim_3a',
          name: 'Priya (Bot)',
          isBot: true,
        ),
        guest: const GroupTableSeat(
          peerId: 'sim_3b',
          name: 'Leo (Bot)',
          isBot: true,
        ),
        updatedAt: now,
        isSimulated: true,
      ),
      GroupTable(
        id: 'GRP404',
        tableNumber: 4,
        status: GroupTableStatus.waiting,
        turnsEnabled: true,
        host: const GroupTableSeat(
          peerId: 'sim_4a',
          name: 'Dev (Bot)',
          isBot: true,
        ),
        updatedAt: now,
        isSimulated: true,
      ),
    ];
  }

  int _nextAvailableTableNumber() {
    final used = <int>{};
    if (_localHostedTable != null) used.add(_localHostedTable!.tableNumber);
    for (final t in _realTables.values) {
      used.add(t.tableNumber);
    }
    for (final t in _simTables) {
      used.add(t.tableNumber);
    }
    var n = 1;
    while (used.contains(n)) {
      n++;
    }
    return n;
  }

  void _startTableSweep() {
    _tableSweepTimer = Timer.periodic(const Duration(seconds: 5), (_) {
      final changed = _pruneStaleTables();
      if (_localHostedTable != null) {
        _localHostedTable!.updatedAt = DateTime.now().millisecondsSinceEpoch;
        _broadcastLocalTable();
      }
      if (changed) _emitGroupTables();
    });
  }

  bool _pruneStaleTables() {
    final cutoff = DateTime.now().millisecondsSinceEpoch - 6500;
    final staleKeys = _realTables.entries
        .where((e) => e.value.updatedAt < cutoff)
        .map((e) => e.key)
        .toList();
    for (final k in staleKeys) {
      _realTables.remove(k);
    }
    return staleKeys.isNotEmpty;
  }

  void _broadcastLocalTable() {
    final hosted = _localHostedTable;
    if (hosted == null) return;
    _post({
      'type': 'group_table_announce',
      'from': _peerId,
      'table': hosted
          .copyWith(
            updatedAt: DateTime.now().millisecondsSinceEpoch,
            isSimulated: false,
          )
          .toJson(),
    });
  }

  void _emitGroupTables() {
    callbacks.onGroupTablesChange(getGroupTables());
  }

  void _subscribeRoomTopic(String code) {
    final topic = '$_topicRoomPrefix$code';
    if (_activeRoomTopic != null && _activeRoomTopic != topic) {
      _relay?.unsubscribe(_activeRoomTopic!);
    }
    _activeRoomTopic = topic;
    _ensureRelay().subscribe(topic);
  }

  void _unsubscribeRoomTopic() {
    if (_activeRoomTopic != null) {
      _relay?.unsubscribe(_activeRoomTopic!);
      _activeRoomTopic = null;
    }
  }

  MqttRelayClient _ensureRelay() {
    if (_relay != null) return _relay!;
    final end = _peerId.length < 16 ? _peerId.length : 16;
    _relay = MqttRelayClient(
      clientId: 'hxc_${_peerId.substring(2, end)}',
      onStateChange: (state) {
        relayState = state;
        callbacks.onRelayStateChange(state);
        if (state == RelayState.connected) {
          if (status == OnlineStatus.waitingRoom &&
              role == OnlineRole.host &&
              roomCode != null) {
            _post({
              'type': 'room_host_ready',
              'from': _peerId,
              'roomCode': roomCode,
              'turnsEnabled': hostTurnsEnabled,
              'hostName': localName,
              if (activeTableNumber != null) 'tableNumber': activeTableNumber,
            });
          } else if (status == OnlineStatus.joining &&
              role == OnlineRole.guest &&
              roomCode != null) {
            _post({
              'type': 'room_join_req',
              'from': _peerId,
              'roomCode': roomCode,
              'guestName': localName,
            });
          }
        }
      },
      onMessage: (topic, payload) {
        try {
          final parsed = jsonDecode(payload);
          if (parsed is Map<String, dynamic> && parsed['type'] is String) {
            _handleEnvelope(parsed);
          }
        } catch (_) {}
      },
    );
    return _relay!;
  }

  void _clearTimers() {
    _joinRetryTimer?.cancel();
    _joinRetryTimer = null;
    _joinTimeoutTimer?.cancel();
    _joinTimeoutTimer = null;
    _hostAnnounceTimer?.cancel();
    _hostAnnounceTimer = null;
    _quickMatchTimer?.cancel();
    _quickMatchTimer = null;
    _autoPairFallbackTimer?.cancel();
    _autoPairFallbackTimer = null;
    _heartbeatTimer?.cancel();
    _heartbeatTimer = null;
  }

  void _startHostAnnounce() {
    void announce() {
      if (status != OnlineStatus.waitingRoom ||
          roomCode == null ||
          role != OnlineRole.host) {
        return;
      }
      _post({
        'type': 'room_host_ready',
        'from': _peerId,
        'roomCode': roomCode,
        'turnsEnabled': hostTurnsEnabled,
        'hostName': localName,
        if (activeTableNumber != null) 'tableNumber': activeTableNumber,
      });
      if (_localHostedTable != null) {
        _broadcastLocalTable();
      }
    }

    announce();
    _hostAnnounceTimer = Timer.periodic(
      const Duration(seconds: 3),
      (_) => announce(),
    );
  }

  void _startHeartbeat() {
    _lastPongAt = DateTime.now().millisecondsSinceEpoch;
    _heartbeatTimer?.cancel();
    _heartbeatTimer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (status != OnlineStatus.connected ||
          roomCode == null ||
          isBotFallback) {
        return;
      }
      if (DateTime.now().millisecondsSinceEpoch - _lastPongAt > 30000) {
        _handleDisconnect();
        return;
      }
      _post({'type': 'ping', 'from': _peerId, 'roomCode': roomCode});
    });
  }

  void _handleDisconnect() {
    if (status != OnlineStatus.connected) return;
    _clearTimers();
    _opponentPeerId = null;
    if (_localHostedTable != null) {
      _post({
        'type': 'group_table_closed',
        'from': _peerId,
        'roomCode': _localHostedTable!.id,
      });
      _localHostedTable = null;
      _emitGroupTables();
    }
    _setStatus(OnlineStatus.disconnected, 'Opponent disconnected.');
    callbacks.onOpponentDisconnected();
  }

  void _setStatus(OnlineStatus next, [String message = '']) {
    status = next;
    callbacks.onStatusChange(next, message);
  }

  void _post(Map<String, dynamic> msg) {
    final relay = _relay;
    if (relay == null) return;
    final msgId =
        '${_peerId}_${++_msgSeq}_${_rng.nextInt(99999).toRadixString(36)}';
    final envelope = <String, dynamic>{
      ...msg,
      'msgId': msgId,
      'sentAt': DateTime.now().millisecondsSinceEpoch,
    };
    final type = msg['type'] as String?;
    final rc = msg['roomCode'] as String?;
    final topic = (rc != null && rc.isNotEmpty && type != 'group_table_closed')
        ? '$_topicRoomPrefix$rc'
        : _topicLobby;
    relay.publish(topic, jsonEncode(envelope));
  }

  void _handleEnvelope(Map<String, dynamic> envelope) {
    final from = envelope['from'] as String?;
    if (from == null || from == _peerId) return;
    final msgId = envelope['msgId'] as String?;
    if (msgId != null) {
      if (_seenMsgIds.contains(msgId)) return;
      _seenMsgIds.add(msgId);
      _seenOrder.add(msgId);
      if (_seenOrder.length > 320) {
        _seenMsgIds.remove(_seenOrder.removeAt(0));
      }
    }
    _handleMessage(envelope);
  }

  void _handleMessage(Map<String, dynamic> msg) {
    final type = msg['type'] as String;
    final from = msg['from'] as String;

    switch (type) {
      case 'group_lobby_query':
        if (_localHostedTable != null) _broadcastLocalTable();
        break;

      case 'group_table_announce':
        final tableRaw = msg['table'];
        if (tableRaw is Map<String, dynamic>) {
          final incoming = GroupTable.fromJson(tableRaw).copyWith(
            updatedAt: DateTime.now().millisecondsSinceEpoch,
            isSimulated: false,
          );
          _realTables[incoming.id] = incoming;
          _emitGroupTables();
        }
        break;

      case 'group_table_closed':
        final rc = msg['roomCode'] as String?;
        if (rc != null && _realTables.remove(rc) != null) {
          _emitGroupTables();
        }
        break;

      case 'room_host_ready':
        final rc = msg['roomCode'] as String?;
        if (rc != roomCode) return;
        if (status == OnlineStatus.joining) {
          _post({
            'type': 'room_join_req',
            'from': _peerId,
            'roomCode': roomCode,
            'guestName': localName,
          });
        } else if (status == OnlineStatus.waitingRoom && role == OnlineRole.host) {
          if (_peerId.compareTo(from) < 0) {
            _clearTimers();
            _opponentPeerId = from;
            opponentName =
                sanitizeNickname((msg['hostName'] as String?) ?? 'Opponent');
            if (_localHostedTable != null) {
              _localHostedTable!.guest = GroupTableSeat(
                peerId: from,
                name: opponentName,
                isBot: false,
              );
              _localHostedTable!.status = GroupTableStatus.playing;
              _broadcastLocalTable();
              _emitGroupTables();
            }
            _post({
              'type': 'room_join_ack',
              'from': _peerId,
              'to': from,
              'roomCode': roomCode,
              'turnsEnabled': hostTurnsEnabled,
              'hostName': localName,
              if (activeTableNumber != null) 'tableNumber': activeTableNumber,
            });
            _setStatus(OnlineStatus.connected, 'Both players ready!');
            _startHeartbeat();
            callbacks.onMatchReady(MatchReadyInfo(
              role: OnlineRole.host,
              roomCode: roomCode!,
              isBotFallback: false,
              turnsEnabled: hostTurnsEnabled,
              opponentName: opponentName,
              tableNumber: activeTableNumber,
            ));
          } else {
            _post({
              'type': 'room_join_req',
              'from': _peerId,
              'roomCode': roomCode,
              'guestName': localName,
            });
          }
        }
        break;

      case 'room_join_req':
        final rc = msg['roomCode'] as String?;
        if (rc != roomCode || role != OnlineRole.host) return;
        if (status == OnlineStatus.waitingRoom) {
          _clearTimers();
          _opponentPeerId = from;
          opponentName =
              sanitizeNickname((msg['guestName'] as String?) ?? 'Player 2');
          if (_localHostedTable != null) {
            _localHostedTable!.guest = GroupTableSeat(
              peerId: from,
              name: opponentName,
              isBot: false,
            );
            _localHostedTable!.status = GroupTableStatus.playing;
            _localHostedTable!.updatedAt =
                DateTime.now().millisecondsSinceEpoch;
            _broadcastLocalTable();
            _emitGroupTables();
          }
          _post({
            'type': 'room_join_ack',
            'from': _peerId,
            'to': from,
            'roomCode': roomCode,
            'turnsEnabled': hostTurnsEnabled,
            'hostName': localName,
            if (activeTableNumber != null) 'tableNumber': activeTableNumber,
          });
          _setStatus(OnlineStatus.connected, '$opponentName joined!');
          _startHeartbeat();
          callbacks.onMatchReady(MatchReadyInfo(
            role: OnlineRole.host,
            roomCode: roomCode!,
            isBotFallback: false,
            turnsEnabled: hostTurnsEnabled,
            opponentName: opponentName,
            tableNumber: activeTableNumber,
          ));
        } else if (status == OnlineStatus.connected) {
          if (from == _opponentPeerId) {
            _post({
              'type': 'room_join_ack',
              'from': _peerId,
              'to': from,
              'roomCode': roomCode,
              'turnsEnabled': hostTurnsEnabled,
              'hostName': localName,
              if (activeTableNumber != null) 'tableNumber': activeTableNumber,
            });
          } else {
            _post({
              'type': 'room_full',
              'from': _peerId,
              'to': from,
              'roomCode': roomCode,
            });
          }
        }
        break;

      case 'room_join_ack':
        final to = msg['to'] as String?;
        final rc = msg['roomCode'] as String?;
        if (to != _peerId ||
            (status != OnlineStatus.joining &&
                status != OnlineStatus.waitingRoom) ||
            rc != roomCode) {
          return;
        }
        _clearTimers();
        _opponentPeerId = from;
        opponentName =
            sanitizeNickname((msg['hostName'] as String?) ?? 'Player 1');
        role = OnlineRole.guest;
        hostTurnsEnabled = (msg['turnsEnabled'] as bool?) ?? true;
        if (msg['tableNumber'] is num) {
          activeTableNumber = (msg['tableNumber'] as num).toInt();
        }
        _setStatus(OnlineStatus.connected, 'Connected to $opponentName!');
        _startHeartbeat();
        callbacks.onMatchReady(MatchReadyInfo(
          role: OnlineRole.guest,
          roomCode: roomCode!,
          isBotFallback: false,
          turnsEnabled: hostTurnsEnabled,
          opponentName: opponentName,
          tableNumber: activeTableNumber,
        ));
        break;

      case 'room_full':
        if (msg['to'] != _peerId || status != OnlineStatus.joining) return;
        _clearTimers();
        roomCode = null;
        role = null;
        activeTableNumber = null;
        _setStatus(OnlineStatus.error, 'That table already has two players.');
        break;

      case 'quickmatch_seek':
        if (status != OnlineStatus.searching) return;
        if (_peerId.compareTo(from) < 0) {
          final code = generateRoomCode();
          final tableNumber = _nextAvailableTableNumber();
          roomCode = code;
          _subscribeRoomTopic(code);
          role = OnlineRole.host;
          _opponentPeerId = from;
          opponentName =
              sanitizeNickname((msg['name'] as String?) ?? 'Opponent');
          activeTableNumber = tableNumber;
          _clearTimers();
          _localHostedTable = GroupTable(
            id: code,
            tableNumber: tableNumber,
            status: GroupTableStatus.playing,
            turnsEnabled: hostTurnsEnabled,
            host: GroupTableSeat(peerId: _peerId, name: localName, isBot: false),
            guest: GroupTableSeat(
              peerId: from,
              name: opponentName,
              isBot: false,
            ),
            updatedAt: DateTime.now().millisecondsSinceEpoch,
          );
          _broadcastLocalTable();
          _emitGroupTables();
          _post({
            'type': 'quickmatch_offer',
            'from': _peerId,
            'to': from,
            'roomCode': code,
            'turnsEnabled': hostTurnsEnabled,
            'hostName': localName,
            'tableNumber': tableNumber,
          });
        }
        break;

      case 'quickmatch_offer':
        if (msg['to'] != _peerId || status != OnlineStatus.searching) return;
        final rc = msg['roomCode'] as String?;
        if (rc == null) return;
        _clearTimers();
        roomCode = rc;
        _subscribeRoomTopic(rc);
        role = OnlineRole.guest;
        _opponentPeerId = from;
        opponentName =
            sanitizeNickname((msg['hostName'] as String?) ?? 'Opponent');
        hostTurnsEnabled = (msg['turnsEnabled'] as bool?) ?? true;
        activeTableNumber =
            msg['tableNumber'] is num ? (msg['tableNumber'] as num).toInt() : null;
        _post({
          'type': 'quickmatch_accept',
          'from': _peerId,
          'to': from,
          'roomCode': rc,
          'guestName': localName,
        });
        _setStatus(OnlineStatus.connected, 'Match found!');
        _startHeartbeat();
        callbacks.onMatchReady(MatchReadyInfo(
          role: OnlineRole.guest,
          roomCode: rc,
          isBotFallback: false,
          turnsEnabled: hostTurnsEnabled,
          opponentName: opponentName,
          tableNumber: activeTableNumber,
        ));
        break;

      case 'quickmatch_accept':
        if (msg['to'] != _peerId || msg['roomCode'] != roomCode) return;
        _clearTimers();
        _opponentPeerId = from;
        opponentName =
            sanitizeNickname((msg['guestName'] as String?) ?? opponentName);
        if (_localHostedTable != null) {
          _localHostedTable!.guest = GroupTableSeat(
            peerId: from,
            name: opponentName,
            isBot: false,
          );
          _localHostedTable!.status = GroupTableStatus.playing;
          _broadcastLocalTable();
          _emitGroupTables();
        }
        _setStatus(OnlineStatus.connected, 'Match found!');
        _startHeartbeat();
        callbacks.onMatchReady(MatchReadyInfo(
          role: OnlineRole.host,
          roomCode: roomCode!,
          isBotFallback: false,
          turnsEnabled: hostTurnsEnabled,
          opponentName: opponentName,
          tableNumber: activeTableNumber,
        ));
        break;

      case 'move':
        if (status != OnlineStatus.connected || msg['roomCode'] != roomCode) {
          return;
        }
        if (_opponentPeerId != null && from != _opponentPeerId) return;
        _lastPongAt = DateTime.now().millisecondsSinceEpoch;
        final moveRaw = msg['move'];
        if (moveRaw is Map<String, dynamic>) {
          final turnCount = (msg['turnCount'] as num?)?.toInt() ?? 0;
          callbacks.onRemoteMove(MoveOption.fromJson(moveRaw), turnCount);
        }
        break;

      case 'end_chain':
        if (status != OnlineStatus.connected || msg['roomCode'] != roomCode) {
          return;
        }
        if (_opponentPeerId != null && from != _opponentPeerId) return;
        _lastPongAt = DateTime.now().millisecondsSinceEpoch;
        callbacks.onRemoteEndChain((msg['turnCount'] as num?)?.toInt() ?? 0);
        break;

      case 'chat':
        if (status != OnlineStatus.connected || msg['roomCode'] != roomCode) {
          return;
        }
        if (_opponentPeerId != null && from != _opponentPeerId) return;
        _lastPongAt = DateTime.now().millisecondsSinceEpoch;
        final text = sanitizeChatText((msg['text'] as String?) ?? '');
        if (text.isNotEmpty) {
          final sender = sanitizeNickname(
            (msg['senderName'] as String?) ?? opponentName,
            fallback: opponentName,
          );
          callbacks.onRemoteChat?.call(sender, text);
        }
        break;

      case 'turns_mode':
        if (status != OnlineStatus.connected || msg['roomCode'] != roomCode) {
          return;
        }
        if (_opponentPeerId != null && from != _opponentPeerId) return;
        _lastPongAt = DateTime.now().millisecondsSinceEpoch;
        final enabled = (msg['turnsEnabled'] as bool?) ?? true;
        hostTurnsEnabled = enabled;
        callbacks.onRemoteTurnsMode(enabled);
        break;

      case 'rematch_req':
        if (status != OnlineStatus.connected || msg['roomCode'] != roomCode) {
          return;
        }
        _lastPongAt = DateTime.now().millisecondsSinceEpoch;
        callbacks.onRematchRequested();
        break;

      case 'rematch_ack':
        if (status != OnlineStatus.connected || msg['roomCode'] != roomCode) {
          return;
        }
        _lastPongAt = DateTime.now().millisecondsSinceEpoch;
        callbacks.onRematchAccepted();
        break;

      case 'ping':
        if (status != OnlineStatus.connected || msg['roomCode'] != roomCode) {
          return;
        }
        _lastPongAt = DateTime.now().millisecondsSinceEpoch;
        _post({'type': 'pong', 'from': _peerId, 'roomCode': roomCode});
        break;

      case 'pong':
        if (status != OnlineStatus.connected || msg['roomCode'] != roomCode) {
          return;
        }
        _lastPongAt = DateTime.now().millisecondsSinceEpoch;
        break;

      case 'leave':
        if (status != OnlineStatus.connected || msg['roomCode'] != roomCode) {
          return;
        }
        _handleDisconnect();
        break;
    }
  }
}
