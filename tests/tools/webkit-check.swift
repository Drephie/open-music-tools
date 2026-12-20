// The sound and microphone rules in real WebKit, the engine of Safari, on this Mac
// (shared/audio-session.js, shared/pitch.js). A made-up microphone, an off-screen
// window, nothing heard by anyone. It needs no Xcode app, only its command line
// tools. It shows what WebKit does, not what an iPhone does. From the repo root,
// with the site running on port 8000:
//
//   printf '<plist version="1.0"><dict><key>CFBundleIdentifier</key><string>omt.check</string><key>NSMicrophoneUsageDescription</key><string>test</string></dict></plist>' > /tmp/omt-check.plist
//   swiftc -o /tmp/omt-check tests/tools/webkit-check.swift -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker /tmp/omt-check.plist
//   /tmp/omt-check http://localhost:8000/
import Cocoa
import WebKit

final class Allow: NSObject, WKUIDelegate {
  func webView(_ view: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) { decisionHandler(.grant) }
}
func set(_ object: NSObject, _ name: String, _ value: Bool) {   // a WebKit switch with no public name
  let selector = NSSelectorFromString(name)
  guard object.responds(to: selector) else { print("note  this WebKit has no \(name)"); return }
  typealias Setter = @convention(c) (AnyObject, Selector, Bool) -> Void
  unsafeBitCast(object.method(for: selector), to: Setter.self)(object, selector, value)
}

setbuf(stdout, nil)
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let settings = WKWebViewConfiguration()
settings.mediaTypesRequiringUserActionForPlayback = []
set(settings.preferences, "_setMockCaptureDevicesEnabled:", true)
set(settings.preferences, "_setMediaCaptureRequiresSecureConnection:", false)
let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 390, height: 844), configuration: settings)
let allow = Allow()
view.uiDelegate = allow
let window = NSWindow(contentRect: NSRect(x: -3000, y: 0, width: 390, height: 844), styleMask: [.borderless], backing: .buffered, defer: false)
window.contentView = view
window.orderFrontRegardless()
set(view, "_setWindowOcclusionDetectionEnabled:", false)   // off the screen, and still a visible page

let site = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "http://localhost:8000/"
var failed = 0
func check(_ name: String, _ ok: Bool, _ got: Any = "") { failed += ok ? 0 : 1; print((ok ? "pass  " : "FAIL  ") + name + (ok ? "" : ": \(got)")) }
func js(_ code: String) async -> String {
  do { return "\(try await view.callAsyncJavaScript(code, arguments: [:], in: nil, contentWorld: .page) ?? "")" } catch { return "error: \(error)" }
}
func wait(_ seconds: Double) async { try? await Task.sleep(nanoseconds: UInt64(seconds * 1e9)) }
@MainActor func open(_ path: String) async { view.load(URLRequest(url: URL(string: site + path)!)); await wait(3) }

Task { @MainActor in
  let card = "return !!document.querySelector('#mic-notice')", type = "return navigator.audioSession.type"
  let level = "return Number(document.querySelector('#listen-btn').style.getPropertyValue('--level')) > 0.3"
  await open("vocal-tuner/")
  _ = await js("document.querySelector('#listen-btn').click()")
  await wait(3)
  var got = [await js(level), await js(type)]
  check("Pitch Detection listens, and its session records", got == ["1", "play-and-record"], got)
  await view.setMicrophoneCaptureState(.muted)
  await wait(5)
  got = [await js(level), await js(card), "\(view.microphoneCaptureState.rawValue)"]
  check("the browser mutes the microphone: asked for again, and it hears", got == ["1", "0", "1"], got)
  await view.setMicrophoneCaptureState(.muted)
  await wait(3)
  got = [await js(card), await js(type), "\(view.microphoneCaptureState.rawValue)"]
  check("muted again: the card, and the microphone is closed", got == ["1", "auto", "0"], got)
  _ = await js("document.querySelector('#mic-notice .again').click()")
  await wait(3)
  got = [await js(level), await js(card)]
  check("Try again: it hears", got == ["1", "0"], got)
  await open("metronome/")
  check("leaving closes the microphone", view.microphoneCaptureState == .none)

  let ask = "try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop()); return 'given'; } catch (e) { return e.name; }"
  got = [await js(type), await js(ask)]
  check("WebKit refuses the microphone to a page whose session is 'playback'", got == ["playback", "InvalidStateError"], got)

  let state = "return [Tone.context.state, document.querySelector('#start-btn').getAttribute('aria-pressed'), navigator.audioSession.type].join()"
  _ = await js("window.mark = 7; addEventListener('pagehide', () => setTimeout(() => { window.left = Tone.context.state; }, 0)); document.querySelector('#start-btn').click()")
  await wait(1.5)
  got = [await js(state)]
  check("the metronome plays", got == ["running,true,playback"], got)
  await open("privacy/")
  view.goBack()
  await wait(2)
  got = [await js("return window.mark"), await js(state)]
  check("left and brought back from memory: stopped, with the sound ready", got == ["7", "running,false,playback"], got)
  _ = await js("window.before = Tone.context.currentTime; document.querySelector('#start-btn').click()")
  await wait(1.5)
  got = [await js(state), await js("return Tone.context.currentTime > before + 1")]
  check("and it plays at the next tap", got == ["running,true,playback", "1"], got)
  print(failed > 0 ? "\n\(failed) check(s) failed." : "\nAll WebKit checks pass.")
  exit(failed > 0 ? 1 : 0)
}
app.run()
