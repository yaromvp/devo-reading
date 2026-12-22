import ExpoModulesCore
import UIKit

public class FosiIconModule: Module {
  private static let moodToIconName: [String: String?] = [
    "morning": nil,
    "afternoon": "FosiAfternoon",
    "evening": "FosiEvening",
    "late_night": "FosiLateNight",
    "completed": "FosiCompleted"
  ]

  private static let iconNameToMood: [String: String] = [
    "FosiAfternoon": "afternoon",
    "FosiEvening": "evening",
    "FosiLateNight": "late_night",
    "FosiCompleted": "completed"
  ]

  public func definition() -> ModuleDefinition {
    Name("FosiIcon")

    Function("isSupported") { () -> Bool in
      if Thread.isMainThread {
        return UIApplication.shared.supportsAlternateIcons
      }
      return DispatchQueue.main.sync {
        UIApplication.shared.supportsAlternateIcons
      }
    }

    Function("isAutoBackgroundSupported") { () -> Bool in
      return false
    }

    AsyncFunction("getCurrentIconState") { (promise: Promise) in
      DispatchQueue.main.async {
        guard UIApplication.shared.supportsAlternateIcons else {
          promise.resolve("morning")
          return
        }
        guard let currentName = UIApplication.shared.alternateIconName else {
          promise.resolve("morning")
          return
        }
        promise.resolve(Self.iconNameToMood[currentName] ?? "morning")
      }
    }

    AsyncFunction("syncState") { (_ lastReadDate: String?, _ dynamicEnabled: Bool, promise: Promise) in
      // En iOS el cambio de ícono es manual desde Perfil para evitar alertas inesperadas del sistema.
      DispatchQueue.main.async {
        let currentName = UIApplication.shared.alternateIconName
        let currentMood = currentName.flatMap { Self.iconNameToMood[$0] } ?? "morning"
        promise.resolve(currentMood)
      }
    }

    AsyncFunction("setManualIconState") { (mood: String, promise: Promise) in
      guard let targetEntry = Self.moodToIconName[mood] else {
        promise.reject("ERR_INVALID_MOOD", "Estado de Fósi inválido: \(mood)")
        return
      }

      DispatchQueue.main.async {
        guard UIApplication.shared.supportsAlternateIcons else {
          promise.resolve(false)
          return
        }

        if UIApplication.shared.alternateIconName == targetEntry {
          promise.resolve(true)
          return
        }

        UIApplication.shared.setAlternateIconName(targetEntry) { error in
          if let error = error {
            promise.reject("ERR_SET_ICON", error.localizedDescription)
          } else {
            promise.resolve(true)
          }
        }
      }
    }
  }
}
