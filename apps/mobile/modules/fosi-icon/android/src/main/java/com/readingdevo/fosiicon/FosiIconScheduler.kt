package com.readingdevo.fosiicon

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

object FosiIconScheduler {
  private const val TAG = "FosiIconScheduler"
  const val ACTION_UPDATE_ICON = "com.readingdevo.fosiicon.ACTION_UPDATE_ICON"
  private const val ALARM_REQUEST_CODE = 40510
  private const val PERIODIC_WORK_NAME = "fosi_dynamic_icon_reconcile"
  private const val DEFERRED_FLUSH_WORK_NAME = "fosi_dynamic_icon_deferred_flush"
  private const val DEFERRED_FLUSH_DELAY_SECONDS = 6L

  private fun buildPendingIntent(context: Context): PendingIntent {
    val intent = Intent(context.applicationContext, FosiIconReceiver::class.java).apply {
      action = ACTION_UPDATE_ICON
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    return PendingIntent.getBroadcast(
      context.applicationContext,
      ALARM_REQUEST_CODE,
      intent,
      flags
    )
  }

  fun scheduleDeferredFlush(context: Context) {
    val appCtx = context.applicationContext
    try {
      val workRequest = OneTimeWorkRequestBuilder<FosiIconWorker>()
        .setInitialDelay(DEFERRED_FLUSH_DELAY_SECONDS, TimeUnit.SECONDS)
        .build()
      WorkManager.getInstance(appCtx).enqueueUniqueWork(
        DEFERRED_FLUSH_WORK_NAME,
        ExistingWorkPolicy.REPLACE,
        workRequest
      )
    } catch (e: Exception) {
      Log.w(TAG, "No se pudo programar flush diferido del ícono de Fósi", e)
    }
  }

  fun cancelDeferredFlush(context: Context) {
    val appCtx = context.applicationContext
    try {
      WorkManager.getInstance(appCtx).cancelUniqueWork(DEFERRED_FLUSH_WORK_NAME)
    } catch (e: Exception) {
      Log.w(TAG, "Error cancelando flush diferido de Fósi", e)
    }
  }

  fun scheduleNext(context: Context) {
    val appCtx = context.applicationContext
    if (!FosiIconPrefs.isDynamicEnabled(appCtx)) {
      cancelAll(appCtx)
      return
    }

    // 1. Alarma inexacta (sin permisos especiales) hacia la próxima frontera horaria (13:00, 18:00, 21:00, 00:00)
    try {
      val alarmManager = appCtx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
      val triggerAtMillis = FosiIconState.nextTransitionTimeMillis(
        lastReadDateIso = FosiIconPrefs.getLastReadDate(appCtx)
      )
      val pendingIntent = buildPendingIntent(appCtx)

      if (alarmManager != null) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
          alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
        } else {
          alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
        }
      }
    } catch (e: Exception) {
      Log.w(TAG, "No se pudo programar AlarmManager para Fósi", e)
    }

    // 2. Respaldo ligero periódico con WorkManager cada 1 hora (resiliente ante reinicios/Doze)
    try {
      val workRequest = PeriodicWorkRequestBuilder<FosiIconWorker>(1, TimeUnit.HOURS).build()
      WorkManager.getInstance(appCtx).enqueueUniquePeriodicWork(
        PERIODIC_WORK_NAME,
        ExistingPeriodicWorkPolicy.KEEP,
        workRequest
      )
    } catch (e: Exception) {
      Log.w(TAG, "No se pudo programar WorkManager para Fósi", e)
    }
  }

  fun cancelAll(context: Context) {
    val appCtx = context.applicationContext
    try {
      val alarmManager = appCtx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
      alarmManager?.cancel(buildPendingIntent(appCtx))
    } catch (e: Exception) {
      Log.w(TAG, "Error cancelando AlarmManager de Fósi", e)
    }

    try {
      WorkManager.getInstance(appCtx).cancelUniqueWork(PERIODIC_WORK_NAME)
    } catch (e: Exception) {
      Log.w(TAG, "Error cancelando WorkManager de Fósi", e)
    }
  }
}
