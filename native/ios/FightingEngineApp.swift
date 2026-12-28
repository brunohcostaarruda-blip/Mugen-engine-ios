import SwiftUI
import WebKit

@main
struct FightingEngineApp: App {
    var body: some Scene {
        WindowGroup {
            EngineWebView()
                .ignoresSafeArea(edges: .bottom)
                .preferredColorScheme(.dark)
        }
    }
}

struct EngineWebView: View {
    var body: some View {
        Group {
            if let url = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "dist") {
                BundledGameWebView(url: url)
                    .background(Color(red: 0.035, green: 0.043, blue: 0.071))
            } else {
                ContentUnavailableView(
                    "Build web não encontrado",
                    systemImage: "exclamationmark.triangle",
                    description: Text("O pacote experimental não incluiu os arquivos do jogo. Gere novamente o IPA pelo workflow.")
                )
            }
        }
    }
}

struct BundledGameWebView: UIViewRepresentable {
    let url: URL

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 0.035, green: 0.043, blue: 0.071, alpha: 1)
        webView.scrollView.backgroundColor = webView.backgroundColor
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = true
        webView.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}
}
