package com.readingdevo.fosiicon

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FosiIconModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FosiIcon")

    OnCreate {
      val context = appContext.reactContext ?: return@OnCreate
      FosiIconController.setAppInForeground(appContext.currentActivity != null)
      if (FosiIconPrefs.isDynamicEnabled(context) && FosiIconController.areAliasesInstalled(context)) {
        FosiIconScheduler.scheduleNext(context)
      }
    }

    OnActivityEntersForeground {
      FosiIconController.setAppInForeground(true)
    }

    OnActivityEntersBackground {
      FosiIconController.setAppInForeground(false)
      val context = appContext.reactContext ?: return@OnActivityEntersBackground
      FosiIconController.flushPendingIfBackground(context)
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
      FosiIconController.requestState(context, target)
      true
    }
  }
}
