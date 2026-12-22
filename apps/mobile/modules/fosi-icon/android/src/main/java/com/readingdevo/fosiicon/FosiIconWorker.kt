package com.readingdevo.fosiicon

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

class FosiIconWorker(
  appContext: Context,
  workerParams: WorkerParameters
) : Worker(appContext, workerParams) {
  override fun doWork(): Result {
    FosiIconController.reconcile(applicationContext)
    if (FosiIconPrefs.isDynamicEnabled(applicationContext)) {
      FosiIconScheduler.scheduleNext(applicationContext)
    }
    return Result.success()
  }
}
