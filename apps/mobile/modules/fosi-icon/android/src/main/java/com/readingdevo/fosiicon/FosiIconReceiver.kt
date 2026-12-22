package com.readingdevo.fosiicon

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class FosiIconReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val action = intent?.action ?: return
    val isHandledAction = action == FosiIconScheduler.ACTION_UPDATE_ICON ||
      action == Intent.ACTION_BOOT_COMPLETED ||
      action == Intent.ACTION_TIME_CHANGED ||
      action == Intent.ACTION_TIMEZONE_CHANGED ||
      action == Intent.ACTION_MY_PACKAGE_REPLACED

    if (!isHandledAction) return

    val appCtx = context.applicationContext
    FosiIconController.reconcile(appCtx)
    if (FosiIconPrefs.isDynamicEnabled(appCtx)) {
      FosiIconScheduler.scheduleNext(appCtx)
    } else {
      FosiIconScheduler.cancelAll(appCtx)
    }
  }
}
