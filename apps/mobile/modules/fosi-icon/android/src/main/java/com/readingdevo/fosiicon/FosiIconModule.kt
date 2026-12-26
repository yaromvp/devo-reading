package com.readingdevo.fosiicon

import android.app.Activity
import android.app.Application
import android.os.Bundle
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Collections

class FosiIconModule : Module() {
  private val startedActivityIds = Collections.synchronizedSet(HashSet<Int>())
  private var registeredApp: Application? = null
  private var lifecycleCallbacks: Application.ActivityLifecycleCallbacks? = null

  override fun definition() = ModuleDefinition {
    Name("FosiIcon")

    OnCreate {
      val context = appContext.reactContext ?: return@OnCreate
      val currentActivity = appContext.currentActivity
      if (currentActivity != null) {
        startedActivityIds.add(System.identityHashCode(currentActivity))
        FosiIconController.setAppInForeground(true)
      } else {
        FosiIconController.setAppInForeground(false)
      }

      val application = context.applicationContext as? Application
      if (application != null && lifecycleCallbacks == null) {
        val callbacks = object : Application.ActivityLifecycleCallbacks {
          override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}
          override fun onActivityResumed(activity: Activity) {}
          override fun onActivityPaused(activity: Activity) {}
          override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
          override fun onActivityDestroyed(activity: Activity) {
            startedActivityIds.remove(System.identityHashCode(activity))
          }

          override fun onActivityStarted(activity: Activity) {
            startedActivityIds.add(System.identityHashCode(activity))
            FosiIconController.setAppInForeground(true)
            FosiIconScheduler.cancelDeferredFlush(activity.applicationContext)
          }

          override fun onActivityStopped(activity: Activity) {
            startedActivityIds.remove(System.identityHashCode(activity))
            if (startedActivityIds.isEmpty()) {
              FosiIconController.setAppInForeground(false)
              val appCtx = activity.applicationContext
              if (FosiIconPrefs.getPendingState(appCtx) != null) {
                FosiIconScheduler.scheduleDeferredFlush(appCtx)
              }
            }
          }
        }
        application.registerActivityLifecycleCallbacks(callbacks)
        registeredApp = application
        lifecycleCallbacks = callbacks
      }

      if (FosiIconPrefs.isDynamicEnabled(context) && FosiIconController.areAliasesInstalled(context)) {
        FosiIconScheduler.scheduleNext(context)
      }
    }

    OnDestroy {
      val app = registeredApp
      val callbacks = lifecycleCallbacks
      if (app != null && callbacks != null) {
        app.unregisterActivityLifecycleCallbacks(callbacks)
      }
      registeredApp = null
      lifecycleCallbacks = null
      startedActivityIds.clear()
    }

    Function("isSupported") {
      val context = appContext.reactContext ?: return@Function false
      FosiIconController.areAliasesInstalled(context)
    }

    Function("isAutoBackgroundSupported") {
      val context = appContext.reactContext ?: return@Function false
      FosiIconController.areAliasesInstalled(context)
    }

    AsyncFunction("getCurrentIconState") {
      val context = appContext.reactContext ?: return@AsyncFunction FosiIconState.MORNING.key
      val pending = FosiIconPrefs.getPendingState(context)
      (pending ?: FosiIconController.getCurrentAppliedState(context)).key
    }

    AsyncFunction("syncState") { lastReadDate: String?, dynamicEnabled: Boolean ->
      val context = appContext.reactContext ?: return@AsyncFunction FosiIconState.MORNING.key
      FosiIconPrefs.saveSyncConfig(context, lastReadDate, dynamicEnabled)
      val resolved = FosiIconController.reconcile(context)
      if (dynamicEnabled && FosiIconController.areAliasesInstalled(context)) {
        FosiIconScheduler.scheduleNext(context)
      } else {
        FosiIconScheduler.cancelAll(context)
      }
      resolved.key
    }

    AsyncFunction("setManualIconState") { moodKey: String ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      val target = FosiIconState.fromKey(moodKey) ?: return@AsyncFunction false
      FosiIconPrefs.saveSyncConfig(context, FosiIconPrefs.getLastReadDate(context), false)
      FosiIconScheduler.cancelAll(context)
      FosiIconController.requestState(context, target)
      true
    }
  }
}
