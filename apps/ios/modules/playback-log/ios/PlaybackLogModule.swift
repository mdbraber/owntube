import AVFoundation
import ExpoModulesCore

/// Keeps AVPlayer's error-log entries (every player item in the app), so a
/// failure can say which request failed and how: expo-video only passes on
/// the item's final error, which for HLS rarely names the playlist or segment.
public class PlaybackLogModule: Module {
  private static let lock = NSLock()
  private static var entries: [[String: Any]] = []
  private static var observer: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("PlaybackLog")

    OnCreate {
      Self.lock.lock()
      defer { Self.lock.unlock() }
      guard Self.observer == nil else { return }
      Self.observer = NotificationCenter.default.addObserver(
        forName: AVPlayerItem.newErrorLogEntryNotification,
        object: nil,
        queue: nil
      ) { note in
        guard let item = note.object as? AVPlayerItem,
          let event = item.errorLog()?.events.last
        else { return }
        Self.add(event)
      }
    }

    /// Error-log entries since `sinceMs` (Unix ms), oldest first.
    Function("errorsSince") { (sinceMs: Double) -> [[String: Any]] in
      Self.lock.lock()
      defer { Self.lock.unlock() }
      return Self.entries.filter { ($0["at"] as? Double ?? 0) >= sinceMs }
    }
  }

  private static func add(_ event: AVPlayerItemErrorLogEvent) {
    var entry: [String: Any] = [
      "at": (event.date ?? Date()).timeIntervalSince1970 * 1000,
      "status": event.errorStatusCode,
      "domain": event.errorDomain,
    ]
    if let uri = event.uri { entry["uri"] = uri }
    if let comment = event.errorComment { entry["comment"] = comment }
    if let server = event.serverAddress { entry["server"] = server }
    lock.lock()
    defer { lock.unlock() }
    entries.append(entry)
    if entries.count > 50 { entries.removeFirst(entries.count - 50) }
  }
}
