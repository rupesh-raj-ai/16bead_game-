import 'dart:async';
import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import 'package:web_socket_channel/web_socket_channel.dart';

enum RelayState { disconnected, connecting, connected }

class MqttRelayClient {
  MqttRelayClient({
    required String clientId,
    this.brokerUrl = 'wss://hexapawn-relay.onrender.com/mqtt',
    this.onStateChange,
    required this.onMessage,
  }) : clientId = clientId.length > 23 ? clientId.substring(0, 23) : clientId;

  final String clientId;
  final String brokerUrl;
  final void Function(RelayState state)? onStateChange;
  final void Function(String topic, String payload) onMessage;

  WebSocketChannel? _channel;
  StreamSubscription<dynamic>? _sub;
  RelayState _state = RelayState.disconnected;
  final Set<String> _wantedTopics = {};
  final Set<String> _subscribedTopics = {};
  final List<_PendingPublish> _pendingPublish = [];
  Uint8List _rxBuffer = Uint8List(0);
  Timer? _connectTimeout;
  Timer? _pingTimer;
  Timer? _reconnectTimer;
  int _reconnectAttempts = 0;
  int _nextPacketId = 1;
  bool _destroyed = false;

  RelayState get state => _state;

  void ensureConnected() {
    if (_destroyed) return;
    if (_state == RelayState.disconnected && _reconnectTimer == null) {
      unawaited(_connect());
    }
  }

  void subscribe(String topic) {
    _wantedTopics.add(topic);
    ensureConnected();
    if (_state == RelayState.connected && !_subscribedTopics.contains(topic)) {
      _sendSubscribe(topic);
    }
  }

  void unsubscribe(String topic) {
    _wantedTopics.remove(topic);
    if (_state == RelayState.connected && _subscribedTopics.contains(topic)) {
      _subscribedTopics.remove(topic);
      _sendUnsubscribe(topic);
    }
  }

  void publish(String topic, String payload, {bool retain = false}) {
    ensureConnected();
    if (_state == RelayState.connected && _channel != null) {
      _sendPublish(topic, payload, retain: retain);
    } else {
      _pendingPublish.add(_PendingPublish(topic, payload, retain));
      if (_pendingPublish.length > 40) {
        _pendingPublish.removeAt(0);
      }
    }
  }

  void destroy() {
    _destroyed = true;
    _clearTimers();
    _sub?.cancel();
    _sub = null;
    final ch = _channel;
    _channel = null;
    if (ch != null) {
      try {
        if (_state == RelayState.connected) {
          ch.sink.add(Uint8List.fromList([0xE0, 0x00]));
        }
        unawaited(ch.sink.close());
      } catch (_) {}
    }
    _subscribedTopics.clear();
    _wantedTopics.clear();
    _pendingPublish.clear();
    _setState(RelayState.disconnected);
  }

  void _setState(RelayState next) {
    if (_state == next) return;
    _state = next;
    onStateChange?.call(next);
  }

  void _clearTimers() {
    _connectTimeout?.cancel();
    _connectTimeout = null;
    _pingTimer?.cancel();
    _pingTimer = null;
    _reconnectTimer?.cancel();
    _reconnectTimer = null;
  }

  Future<void> _connect() async {
    if (_destroyed) return;
    _clearTimers();
    _subscribedTopics.clear();
    _rxBuffer = Uint8List(0);
    _setState(RelayState.connecting);

    var timedOut = false;
    _connectTimeout = Timer(const Duration(seconds: 15), () {
      timedOut = true;
      if (_state != RelayState.connected) {
        final ch = _channel;
        _channel = null;
        _sub?.cancel();
        _sub = null;
        if (ch != null) {
          try {
            unawaited(ch.sink.close());
          } catch (_) {}
        }
        _scheduleReconnect();
      }
    });

    try {
      final ch = WebSocketChannel.connect(
        Uri.parse(brokerUrl),
        protocols: const ['mqtt'],
      );
      await ch.ready.timeout(const Duration(seconds: 15));

      if (_destroyed || timedOut) {
        try {
          await ch.sink.close();
        } catch (_) {}
        return;
      }

      _channel = ch;
      _sub = ch.stream.listen(
        (dynamic data) {
          if (_destroyed || _channel != ch) return;
          if (data is Uint8List) {
            _handleIncomingBytes(data);
          } else if (data is List<int>) {
            _handleIncomingBytes(Uint8List.fromList(data));
          } else if (data is ByteBuffer) {
            _handleIncomingBytes(data.asUint8List());
          }
        },
        onError: (_) {
          // onDone handles reconnect
        },
        onDone: () {
          if (_channel != ch) return;
          _channel = null;
          _sub = null;
          _subscribedTopics.clear();
          _setState(RelayState.disconnected);
          if (!_destroyed &&
              (_wantedTopics.isNotEmpty || _pendingPublish.isNotEmpty)) {
            _scheduleReconnect();
          }
        },
        cancelOnError: false,
      );

      _sendConnect();
    } catch (_) {
      if (!_destroyed) {
        _channel = null;
        _sub?.cancel();
        _sub = null;
        _scheduleReconnect();
      }
    }
  }

  void _scheduleReconnect() {
    if (_destroyed) return;
    _clearTimers();
    _setState(RelayState.disconnected);
    _reconnectAttempts++;
    final delayMs =
        min(5000, (800 * pow(1.3, min(_reconnectAttempts, 6))).round());
    _reconnectTimer = Timer(Duration(milliseconds: delayMs), () {
      _reconnectTimer = null;
      if (!_destroyed &&
          (_wantedTopics.isNotEmpty || _pendingPublish.isNotEmpty)) {
        unawaited(_connect());
      }
    });
  }

  int _allocPacketId() {
    _nextPacketId = (_nextPacketId % 65535) + 1;
    return _nextPacketId;
  }

  void _sendRaw(Uint8List bytes) {
    final ch = _channel;
    if (ch != null) {
      try {
        ch.sink.add(bytes);
      } catch (_) {}
    }
  }

  void _sendConnect() {
    final varHeader = Uint8List.fromList([
      0x00, 0x04, 0x4D, 0x51, 0x54, 0x54, // "MQTT"
      0x04, // MQTT 3.1.1
      0x02, // Clean session
      0x00, 0x1E, // Keep alive = 30s
    ]);
    final payload = _encodeString(clientId);
    _sendRaw(_buildPacket(0x10, _concat([varHeader, payload])));
  }

  void _sendSubscribe(String topic) {
    final pid = _allocPacketId();
    final varHeader = Uint8List.fromList([(pid >> 8) & 0xFF, pid & 0xFF]);
    final topicBytes = _encodeString(topic);
    final qos = Uint8List.fromList([0x00]);
    _subscribedTopics.add(topic);
    _sendRaw(_buildPacket(0x82, _concat([varHeader, topicBytes, qos])));
  }

  void _sendUnsubscribe(String topic) {
    final pid = _allocPacketId();
    final varHeader = Uint8List.fromList([(pid >> 8) & 0xFF, pid & 0xFF]);
    final topicBytes = _encodeString(topic);
    _sendRaw(_buildPacket(0xA2, _concat([varHeader, topicBytes])));
  }

  void _sendPublish(String topic, String payload, {bool retain = false}) {
    final topicBytes = _encodeString(topic);
    final payloadBytes = Uint8List.fromList(utf8.encode(payload));
    final firstByte = retain ? 0x31 : 0x30;
    _sendRaw(_buildPacket(firstByte, _concat([topicBytes, payloadBytes])));
  }

  void _startKeepalive() {
    _pingTimer?.cancel();
    _pingTimer = Timer.periodic(const Duration(seconds: 20), (_) {
      if (_state == RelayState.connected) {
        _sendRaw(Uint8List.fromList([0xC0, 0x00]));
      }
    });
  }

  void _handleIncomingBytes(Uint8List chunk) {
    _rxBuffer = _concat([_rxBuffer, chunk]);

    while (_rxBuffer.length >= 2) {
      final firstByte = _rxBuffer[0];
      var multiplier = 1;
      var remainingLength = 0;
      var pos = 1;
      var completeHeader = false;

      while (pos < _rxBuffer.length) {
        final encoded = _rxBuffer[pos++];
        remainingLength += (encoded & 0x7F) * multiplier;
        if ((encoded & 0x80) == 0) {
          completeHeader = true;
          break;
        }
        multiplier *= 128;
        if (pos > 4) {
          _rxBuffer = Uint8List(0);
          return;
        }
      }

      if (!completeHeader) return;
      final totalLen = pos + remainingLength;
      if (_rxBuffer.length < totalLen) return;

      final body = Uint8List.sublistView(_rxBuffer, pos, totalLen);
      _rxBuffer = totalLen == _rxBuffer.length
          ? Uint8List(0)
          : Uint8List.fromList(Uint8List.sublistView(_rxBuffer, totalLen));
      _handlePacket(firstByte, body);
    }
  }

  void _handlePacket(int firstByte, Uint8List body) {
    final packetType = firstByte & 0xF0;

    if (packetType == 0x20) {
      // CONNACK
      if (body.length >= 2 && body[1] == 0x00) {
        _connectTimeout?.cancel();
        _connectTimeout = null;
        _reconnectAttempts = 0;
        _setState(RelayState.connected);
        _startKeepalive();

        for (final topic in _wantedTopics) {
          _sendSubscribe(topic);
        }

        if (_pendingPublish.isNotEmpty) {
          final queued = List<_PendingPublish>.from(_pendingPublish);
          _pendingPublish.clear();
          for (final item in queued) {
            _sendPublish(item.topic, item.payload, retain: item.retain);
          }
        }
      } else {
        _scheduleReconnect();
      }
      return;
    }

    if (packetType == 0x30) {
      // PUBLISH
      if (body.length < 2) return;
      final topicLen = (body[0] << 8) | body[1];
      if (body.length < 2 + topicLen) return;
      final topic = utf8.decode(
        Uint8List.sublistView(body, 2, 2 + topicLen),
        allowMalformed: true,
      );
      final qos = (firstByte >> 1) & 0x03;
      final payloadOffset = 2 + topicLen + (qos > 0 ? 2 : 0);
      if (payloadOffset > body.length) return;
      final payload = utf8.decode(
        Uint8List.sublistView(body, payloadOffset),
        allowMalformed: true,
      );
      onMessage(topic, payload);
    }
  }

  static Uint8List _encodeString(String s) {
    final bytes = utf8.encode(s);
    final out = Uint8List(2 + bytes.length);
    out[0] = (bytes.length >> 8) & 0xFF;
    out[1] = bytes.length & 0xFF;
    out.setRange(2, out.length, bytes);
    return out;
  }

  static Uint8List _encodeRemainingLength(int len) {
    final out = <int>[];
    var x = len;
    do {
      var digit = x % 128;
      x = x ~/ 128;
      if (x > 0) digit |= 0x80;
      out.add(digit);
    } while (x > 0);
    return Uint8List.fromList(out);
  }

  static Uint8List _concat(List<Uint8List> parts) {
    var total = 0;
    for (final p in parts) {
      total += p.length;
    }
    final out = Uint8List(total);
    var offset = 0;
    for (final p in parts) {
      out.setRange(offset, offset + p.length, p);
      offset += p.length;
    }
    return out;
  }

  static Uint8List _buildPacket(int firstByte, Uint8List body) {
    final rem = _encodeRemainingLength(body.length);
    return _concat([
      Uint8List.fromList([firstByte]),
      rem,
      body,
    ]);
  }
}

class _PendingPublish {
  const _PendingPublish(this.topic, this.payload, this.retain);
  final String topic;
  final String payload;
  final bool retain;
}
