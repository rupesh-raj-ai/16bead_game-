import 'package:flutter/services.dart';

class AudioService {
  static const MethodChannel _channel = MethodChannel('com.hexapawnclash.app/audio');

  bool _muted = false;
  bool _bgmStarted = false;

  Future<void> init({required bool muted}) async {
    _muted = muted;
    try {
      await _channel.invokeMethod<void>('init', {'muted': muted});
    } catch (_) {
      // Safe fallback in widget tests or non-Android platforms
    }
  }

  Future<void> setMuted(bool muted) async {
    _muted = muted;
    try {
      await _channel.invokeMethod<void>('setMuted', {'muted': muted});
      if (!muted && !_bgmStarted) {
        await startBgm();
      }
    } catch (_) {}
  }

  Future<void> startBgm() async {
    if (_muted || _bgmStarted) return;
    _bgmStarted = true;
    try {
      await _channel.invokeMethod<void>('startBgm');
    } catch (_) {}
  }

  Future<void> playSfx(String key, {double volume = 0.72}) async {
    if (_muted) return;
    try {
      await _channel.invokeMethod<void>('playSfx', {
        'key': key,
        'volume': volume,
      });
    } catch (_) {}
  }
}
