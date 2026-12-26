package com.readingdevo.fosiicon

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

enum class FosiIconState(
  val key: String,
  val aliasSuffix: String
) {
  MORNING("morning", ".FosiIconMorning"),
  AFTERNOON("afternoon", ".FosiIconAfternoon"),
  EVENING("evening", ".FosiIconEvening"),
  LATE_NIGHT("late_night", ".FosiIconLateNight"),
  COMPLETED("completed", ".FosiIconCompleted");

  companion object {
    const val HOUR_AFTERNOON = 13
    const val HOUR_EVENING = 18
    const val HOUR_LATE_NIGHT = 21

    fun fromKey(key: String?): FosiIconState? {
      if (key.isNullOrBlank()) return null
      return values().firstOrNull { it.key == key }
    }

    fun formatLocalDateIso(calendar: Calendar = Calendar.getInstance()): String {
      val formatter = SimpleDateFormat("yyyy-MM-dd", Locale.US)
      formatter.timeZone = calendar.timeZone
      return formatter.format(Date(calendar.timeInMillis))
    }

    fun resolveForNow(
      lastReadDateIso: String?,
      dynamicEnabled: Boolean,
      calendar: Calendar = Calendar.getInstance()
    ): FosiIconState {
      if (!dynamicEnabled) {
        return MORNING
      }

      val todayIso = formatLocalDateIso(calendar)
      if (!lastReadDateIso.isNullOrBlank() && lastReadDateIso == todayIso) {
        return COMPLETED
      }

      val hour = calendar.get(Calendar.HOUR_OF_DAY)
      return when {
        hour < HOUR_AFTERNOON -> MORNING
        hour < HOUR_EVENING -> AFTERNOON
        hour < HOUR_LATE_NIGHT -> EVENING
        else -> LATE_NIGHT
      }
    }

    fun nextTransitionTimeMillis(
      lastReadDateIso: String? = null,
      now: Calendar = Calendar.getInstance()
    ): Long {
      val next = (now.clone() as Calendar).apply {
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }

      // Si el usuario ya leyó hoy, el ícono permanece en `completed` hasta la medianoche local.
      val todayIso = formatLocalDateIso(now)
      if (!lastReadDateIso.isNullOrBlank() && lastReadDateIso == todayIso) {
        next.add(Calendar.DAY_OF_MONTH, 1)
        next.set(Calendar.HOUR_OF_DAY, 0)
        return next.timeInMillis + 3_000L
      }

      val hour = now.get(Calendar.HOUR_OF_DAY)
      when {
        hour < HOUR_AFTERNOON -> next.set(Calendar.HOUR_OF_DAY, HOUR_AFTERNOON)
        hour < HOUR_EVENING -> next.set(Calendar.HOUR_OF_DAY, HOUR_EVENING)
        hour < HOUR_LATE_NIGHT -> next.set(Calendar.HOUR_OF_DAY, HOUR_LATE_NIGHT)
        else -> {
          next.add(Calendar.DAY_OF_MONTH, 1)
          next.set(Calendar.HOUR_OF_DAY, 0)
        }
      }

      // Pequeño margen (+3 s) para evitar disparos anticipados en el segundo exacto del límite.
      return next.timeInMillis + 3_000L
    }
  }
}
