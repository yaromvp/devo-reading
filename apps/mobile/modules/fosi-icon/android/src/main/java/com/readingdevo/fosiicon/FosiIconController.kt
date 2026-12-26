package com.readingdevo.fosiicon

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.util.Log
import java.util.concurrent.atomic.AtomicBoolean

object FosiIconController {
  private const val TAG = "FosiIconController"
  private val appInForeground = AtomicBoolean(false)

  fun setAppInForeground(inForeground: Boolean) {
    appInForeground.set(inForeground)
  }

  fun isAppInForeground(): Boolean = appInForeground.get()

  /**
   * Comprueba si los `<activity-alias>` de Fósi existen en el AndroidManifest compilado.
   */
  fun areAliasesInstalled(context: Context): Boolean {
    val pm = context.packageManager
    val packageName = context.packageName
    return try {
      val component = ComponentName(packageName, "$packageName${FosiIconState.MORNING.aliasSuffix}")
      pm.getActivityInfo(component, PackageManager.MATCH_DISABLED_COMPONENTS)
      true
    } catch (_: Exception) {
      false
    }
  }

  /**
   * Devuelve el estado actualmente habilitado en PackageManager.
   */
  fun getCurrentAppliedState(context: Context): FosiIconState {
    val pm = context.packageManager
    val packageName = context.packageName

    for (state in FosiIconState.values()) {
      val component = ComponentName(packageName, "$packageName${state.aliasSuffix}")
      val setting = try {
        pm.getComponentEnabledSetting(component)
      } catch (_: Exception) {
        continue
      }
      if (setting == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
        return state
      }
    }

    // Por defecto el manifest declara `.FosiIconMorning` con `android:enabled="true"`.
    return FosiIconState.MORNING
  }

  /**
   * Reconcilia el ícono de Android según las preferencias guardadas y la hora actual.
   * Si la app está en primer plano, difiere el cambio de alias hasta `onStop` para evitar
   * que Android cierre o reinicie la sesión activa del usuario.
   */
  fun reconcile(context: Context): FosiIconState {
    val appCtx = context.applicationContext
    val target = FosiIconState.resolveForNow(
      lastReadDateIso = FosiIconPrefs.getLastReadDate(appCtx),
      dynamicEnabled = FosiIconPrefs.isDynamicEnabled(appCtx)
    )
    requestState(appCtx, target)
    return target
  }

  fun requestState(context: Context, target: FosiIconState) {
    val appCtx = context.applicationContext
    if (!areAliasesInstalled(appCtx)) {
      return
    }

    val current = getCurrentAppliedState(appCtx)
    if (current == target) {
      FosiIconPrefs.setPendingState(appCtx, null)
      return
    }

    if (isAppInForeground()) {
      FosiIconPrefs.setPendingState(appCtx, target)
      return
    }

    applyStateNow(appCtx, target)
  }

  fun flushPendingIfBackground(context: Context) {
    val appCtx = context.applicationContext
    if (isAppInForeground()) return
    val pending = FosiIconPrefs.getPendingState(appCtx) ?: return
    applyStateNow(appCtx, pending)
  }

  @Synchronized
  fun applyStateNow(context: Context, target: FosiIconState): Boolean {
    val appCtx = context.applicationContext
    if (!areAliasesInstalled(appCtx)) {
      return false
    }

    val pm = appCtx.packageManager
    val packageName = appCtx.packageName

    return try {
      // 1. Habilitar primero el alias destino para que nunca existan 0 íconos activos.
      val targetComponent = ComponentName(packageName, "$packageName${target.aliasSuffix}")
      pm.setComponentEnabledSetting(
        targetComponent,
        PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
        PackageManager.DONT_KILL_APP
      )

      // 2. Deshabilitar únicamente los demás alias que estén realmente activos (2 IPCs en vez de 5).
      for (state in FosiIconState.values()) {
        if (state == target) continue
        val otherComponent = ComponentName(packageName, "$packageName${state.aliasSuffix}")
        val setting = pm.getComponentEnabledSetting(otherComponent)
        val isCurrentlyEnabled =
          setting == PackageManager.COMPONENT_ENABLED_STATE_ENABLED ||
            (state == FosiIconState.MORNING && setting == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT)
        if (isCurrentlyEnabled) {
          pm.setComponentEnabledSetting(
            otherComponent,
            PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP
          )
        }
      }

      FosiIconPrefs.setPendingState(appCtx, null)
      true
    } catch (e: Exception) {
      Log.w(TAG, "No se pudo cambiar el ícono de Fósi a ${target.key}", e)
      false
    }
  }
}
