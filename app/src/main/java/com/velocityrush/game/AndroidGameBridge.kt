package com.velocityrush.game

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.webkit.JavascriptInterface
import java.io.File

class AndroidGameBridge(
    private val context: Context,
    private val onReadyCallback: () -> Unit,
    private val onExitCallback: () -> Unit
) {
    private val saveDir: File by lazy {
        File(context.filesDir, "saves").apply { if (!exists()) mkdirs() }
    }

    @JavascriptInterface
    fun saveGame(slot: String, jsonPayload: String): Boolean {
        return try {
            val safeSlot = slot.replace(Regex("[^a-zA-Z0-9_-]"), "_")
            val file = File(saveDir, "$safeSlot.json")
            val tmp = File(saveDir, "$safeSlot.json.tmp")
            tmp.writeText(jsonPayload, Charsets.UTF_8)
            tmp.renameTo(file)
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun loadGame(slot: String): String {
        return try {
            val safeSlot = slot.replace(Regex("[^a-zA-Z0-9_-]"), "_")
            val file = File(saveDir, "$safeSlot.json")
            if (file.exists()) file.readText(Charsets.UTF_8) else ""
        } catch (_: Exception) {
            ""
        }
    }

    @JavascriptInterface
    fun hasSave(slot: String): Boolean {
        val safeSlot = slot.replace(Regex("[^a-zA-Z0-9_-]"), "_")
        return File(saveDir, "$safeSlot.json").exists()
    }

    @JavascriptInterface
    fun deleteSave(slot: String): Boolean {
        val safeSlot = slot.replace(Regex("[^a-zA-Z0-9_-]"), "_")
        val file = File(saveDir, "$safeSlot.json")
        return !file.exists() || file.delete()
    }

    @JavascriptInterface
    fun vibrate(durationMs: Int, intensity: Int) {
        try {
            val ms = durationMs.coerceIn(10, 400).toLong()
            val amp = intensity.coerceIn(1, 255)
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val mgr = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                mgr?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
            vibrator?.vibrate(VibrationEffect.createOneShot(ms, amp))
        } catch (_: Exception) {
        }
    }

    @JavascriptInterface
    fun onEngineReady() {
        onReadyCallback()
    }

    @JavascriptInterface
    fun exitApp() {
        onExitCallback()
    }
}
