package com.readingdevo.fosiicon

import android.content.Context
import android.content.SharedPreferences

object FosiIconPrefs {
  private const val PREFS_NAME = "fosi_icon_prefs"
  private const val KEY_LAST_READ_DATE = "last_read_date"
  private const val KEY_DYNAMIC_ENABLED = "dynamic_enabled"
  private const val KEY_PENDING_STATE = "pending_state"

  private fun prefs(context: Context): SharedPreferences {
    return context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
  }

  fun getLastReadDate(context: Context): String? {
    val raw = prefs(context).getString(KEY_LAST_READ_DATE, null)
    return if (raw.isNullOrBlank()) null else raw
  }

  fun isDynamicEnabled(context: Context): Boolean {
    return prefs(context).getBoolean(KEY_DYNAMIC_ENABLED, true)
  }

  fun saveSyncConfig(context: Context, lastReadDate: String?, dynamicEnabled: Boolean) {
    prefs(context).edit()
      .putString(KEY_LAST_READ_DATE, lastReadDate ?: "")
      .putBoolean(KEY_DYNAMIC_ENABLED, dynamicEnabled)
      .apply()
  }

  fun getPendingState(context: Context): FosiIconState? {
    return FosiIconState.fromKey(prefs(context).getString(KEY_PENDING_STATE, null))
  }

  fun setPendingState(context: Context, state: FosiIconState?) {
    val editor = prefs(context).edit()
    if (state == null) {
      editor.remove(KEY_PENDING_STATE)
    } else {
      editor.putString(KEY_PENDING_STATE, state.key)
    }
    editor.apply()
  }
}
