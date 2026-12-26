package com.readingdevo.fosiicon

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

class FosiIconWorker(
  appContext: Context,
  workerParams: WorkerParameters
) : Worker(appContext, workerParams) {
  override fun doWork(): Result {
    if (FosiIconPrefs.isDynamicEnabled(applicationContext)) {
      FosiIconController.reconcile(applicationContext)
      FosiIconScheduler.scheduleNext(applicationContext)
    } else {
      FosiIconController.flushPendingIfBackground(applicationContext)
      FosiIconScheduler.cancelAll(applicationContext)
    }
    return Result.success()
  }
}
