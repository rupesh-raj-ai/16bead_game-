package com.hexapawnclash.app

import android.content.res.AssetFileDescriptor
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.SoundPool
import io.flutter.FlutterInjector
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    companion object {
        private const val AUDIO_CHANNEL = "com.hexapawnclash.app/audio"
        private const val BGM_VOLUME = 0.24f
    }

    private var soundPool: SoundPool? = null
    private val sfxIds = mutableMapOf<String, Int>()
    private var bgmPlayer: MediaPlayer? = null
    private var isMuted = false
    private var bgmWanted = false
    private var audioInitialized = false

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, AUDIO_CHANNEL)
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "init" -> {
                        val muted = call.argument<Boolean>("muted") ?: false
                        isMuted = muted
                        ensureAudioInitialized()
                        result.success(true)
                    }
                    "playSfx" -> {
                        val key = call.argument<String>("key") ?: ""
                        val volume = (call.argument<Double>("volume") ?: 0.72).toFloat()
                        playSfx(key, volume)
                        result.success(true)
                    }
                    "startBgm" -> {
                        bgmWanted = true
                        startBgm()
                        result.success(true)
                    }
                    "stopBgm" -> {
                        bgmWanted = false
                        stopBgm()
                        result.success(true)
                    }
                    "setMuted" -> {
                        val muted = call.argument<Boolean>("muted") ?: false
                        setMuted(muted)
                        result.success(true)
                    }
                    else -> result.notImplemented()
                }
            }
    }

    private fun ensureAudioInitialized() {
        if (audioInitialized) return
        audioInitialized = true
        try {
            val attrs = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
            val pool = SoundPool.Builder()
                .setMaxStreams(6)
                .setAudioAttributes(attrs)
                .build()
            soundPool = pool

            val loader = FlutterInjector.instance().flutterLoader()
            val sfxFiles = mapOf(
                "select" to "assets/audio/select.wav",
                "move" to "assets/audio/move.wav",
                "capture" to "assets/audio/capture.wav",
                "chain" to "assets/audio/chain.wav",
                "victory" to "assets/audio/victory.wav",
                "ui_click" to "assets/audio/ui_click.wav",
            )
            for ((key, path) in sfxFiles) {
                try {
                    val lookup = loader.getLookupKeyForAsset(path)
                    val afd: AssetFileDescriptor = assets.openFd(lookup)
                    sfxIds[key] = pool.load(afd, 1)
                    afd.close()
                } catch (_: Exception) {
                    // Ignore missing optional SFX asset
                }
            }
        } catch (_: Exception) {
            soundPool = null
        }
    }

    private fun playSfx(key: String, volume: Float) {
        if (isMuted) return
        ensureAudioInitialized()
        val pool = soundPool ?: return
        val soundId = sfxIds[key] ?: return
        val v = volume.coerceIn(0f, 1f)
        try {
            pool.play(soundId, v, v, 1, 0, 1f)
        } catch (_: Exception) {
            // Ignore playback failure
        }
    }

    private fun startBgm() {
        if (isMuted || !bgmWanted) return
        try {
            val existing = bgmPlayer
            if (existing != null) {
                if (!existing.isPlaying) {
                    existing.start()
                }
                return
            }
            val loader = FlutterInjector.instance().flutterLoader()
            val lookup = loader.getLookupKeyForAsset("assets/audio/bgm_tabletop.mp3")
            val afd = assets.openFd(lookup)
            val player = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_GAME)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build()
                )
                setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                isLooping = true
                setVolume(BGM_VOLUME, BGM_VOLUME)
                prepare()
                start()
            }
            afd.close()
            bgmPlayer = player
        } catch (_: Exception) {
            // Ignore BGM init errors
        }
    }

    private fun stopBgm() {
        try {
            bgmPlayer?.let {
                if (it.isPlaying) it.pause()
                it.seekTo(0)
            }
        } catch (_: Exception) {
            // Ignore
        }
    }

    private fun setMuted(muted: Boolean) {
        isMuted = muted
        if (muted) {
            try {
                bgmPlayer?.let {
                    if (it.isPlaying) it.pause()
                }
            } catch (_: Exception) {
                // Ignore
            }
        } else if (bgmWanted) {
            startBgm()
        }
    }

    override fun onPause() {
        super.onPause()
        try {
            bgmPlayer?.let {
                if (it.isPlaying) it.pause()
            }
        } catch (_: Exception) {
            // Ignore
        }
    }

    override fun onResume() {
        super.onResume()
        if (!isMuted && bgmWanted) {
            try {
                bgmPlayer?.let {
                    if (!it.isPlaying) it.start()
                }
            } catch (_: Exception) {
                // Ignore
            }
        }
    }

    override fun onDestroy() {
        try {
            bgmPlayer?.release()
            bgmPlayer = null
        } catch (_: Exception) {
            // Ignore
        }
        try {
            soundPool?.release()
            soundPool = null
        } catch (_: Exception) {
            // Ignore
        }
        sfxIds.clear()
        super.onDestroy()
    }
}
