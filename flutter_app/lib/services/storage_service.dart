import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import '../game/models.dart';

const String _storageKey = 'hexapawn_clash_stats_v1';

class StorageService {
  static Future<SavedStats> loadStats() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_storageKey);
      if (raw == null || raw.isEmpty) return SavedStats();
      final parsed = jsonDecode(raw);
      if (parsed is! Map<String, dynamic>) return SavedStats();
      final prefMode = GameMode.fromWire(parsed['preferredMode'] as String?);
      return SavedStats(
        ivoryWins: (parsed['ivoryWins'] as num?)?.toInt() ?? 0,
        crimsonWins: (parsed['crimsonWins'] as num?)?.toInt() ?? 0,
        draws: (parsed['draws'] as num?)?.toInt() ?? 0,
        muted: (parsed['muted'] as bool?) ?? false,
        preferredMode:
            prefMode == GameMode.online ? GameMode.passAndPlay : prefMode,
        preferredDifficulty:
            AiDifficulty.fromWire(parsed['preferredDifficulty'] as String?),
        turnsEnabled: true,
        nickname: ((parsed['nickname'] as String?) ?? '').length > 16
            ? ((parsed['nickname'] as String).substring(0, 16))
            : ((parsed['nickname'] as String?) ?? ''),
      );
    } catch (_) {
      return SavedStats();
    }
  }

  static Future<void> saveStats(SavedStats stats) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final payload = jsonEncode({
        'ivoryWins': stats.ivoryWins,
        'crimsonWins': stats.crimsonWins,
        'draws': stats.draws,
        'muted': stats.muted,
        'preferredMode': stats.preferredMode.wireValue,
        'preferredDifficulty': stats.preferredDifficulty.wireValue,
        'turnsEnabled': stats.turnsEnabled,
        'nickname': stats.nickname,
      });
      await prefs.setString(_storageKey, payload);
    } catch (_) {
      // Ignore storage write failures
    }
  }
}
