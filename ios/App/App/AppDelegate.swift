import UIKit
import AVFoundation
import WebKit
import Capacitor

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    // 12/5 iosaudio1205 App Store のレビュー(12/3 星4)「通知が来ると音が出なくなる」の iOS 側の直し。
    //   通知・電話・Siri などで音が割り込まれると、アプリの AVAudioSession が非アクティブのまま残り、
    //   JS の AudioContext.resume()(audioresume1205)だけでは音が戻らないことがある。
    //   割り込みが終わった時と、割り込みのあとアプリが前に戻った時に setActive(true) し直し、
    //   そのあと WKWebView に JS を流してゲームの AudioContext を起こす(js/audio.js の window.__bpAudioKick)。
    //   カテゴリ(消音スイッチでの扱い・ほかのアプリの音楽との混ざり方)は設定しない・変えない。
    //   割り込みが無かった時は setActive を呼ばない(起動直後に既定のカテゴリで有効にして、ほかのアプリの音楽を止めないため)。
    private let audioQueue = DispatchQueue(label: "jp.bokuranoballpark.audio-session")
    private var audioNeedsReactivate = false   // メインのスレッドだけで読み書きする

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(audioSessionInterrupted(_:)),
                           name: AVAudioSession.interruptionNotification,
                           object: AVAudioSession.sharedInstance())
        // シーンを使っているので applicationDidBecomeActive は呼ばれない。知らせの方で受ける(sceneDidBecomeActive と同じ時に来る)
        center.addObserver(self, selector: #selector(appDidBecomeActive(_:)),
                           name: UIApplication.didBecomeActiveNotification,
                           object: nil)
        return true
    }

    // 割り込みの始まり・終わり(届くスレッドは決まっていないので、メインに移して扱う)
    @objc private func audioSessionInterrupted(_ note: Notification) {
        guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
              let type = AVAudioSession.InterruptionType(rawValue: raw) else { return }
        DispatchQueue.main.async {
            switch type {
            case .began:
                self.audioNeedsReactivate = true
            case .ended:
                self.audioNeedsReactivate = true
                self.reactivateAudioSession()   // 裏にいる時は何もせず、前に戻った時に行う
            @unknown default:
                break
            }
        }
    }

    // アプリが前に戻った時(通知センター・コントロールセンター・Siri・電話の画面から戻った時も含む)
    @objc private func appDidBecomeActive(_ note: Notification) {
        if audioNeedsReactivate {
            reactivateAudioSession()
        } else {
            kickWebAudio()
        }
    }

    private func reactivateAudioSession() {
        guard UIApplication.shared.applicationState == .active else { return }
        audioNeedsReactivate = false
        // setActive は時間がかかることがあるので、メインのスレッドの外で呼ぶ
        audioQueue.async {
            var ok = true
            do {
                try AVAudioSession.sharedInstance().setActive(true)
            } catch {
                ok = false
                NSLog("[iosaudio1205] AVAudioSession setActive(true) failed: \(error)")
            }
            DispatchQueue.main.async {
                if !ok { self.audioNeedsReactivate = true }   // 次に前に戻った時にもう一度
                self.kickWebAudio()
            }
        }
    }

    // ゲームの音の台(AudioContext)を起こす。window.__bpAudioKick は js/audio.js の Sound.kick
    //   (running でなく、裏に回っていない時だけ resume する)。割り込みの終わり直後は断られることがあるので、少しあけてもう2回。
    private static let kickJS =
        "(function(){try{var k=function(){try{if(typeof window.__bpAudioKick==='function')window.__bpAudioKick();}catch(e){}};"
        + "k();setTimeout(k,400);setTimeout(k,1500);}catch(e){}})();void 0;"

    private func kickWebAudio() {
        guard let webView = bridgeWebView() else { return }
        webView.evaluateJavaScript(AppDelegate.kickJS, completionHandler: nil)
    }

    private func bridgeWebView() -> WKWebView? {
        for scene in UIApplication.shared.connectedScenes {
            guard let windowScene = scene as? UIWindowScene else { continue }
            for win in windowScene.windows {
                if let vc = win.rootViewController as? CAPBridgeViewController, let webView = vc.webView {
                    return webView
                }
            }
        }
        return nil
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}
