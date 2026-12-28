import SwiftUI
import UniformTypeIdentifiers

@main
struct FightingEngineApp: App {
    var body: some Scene {
        WindowGroup {
            EngineHomeView().preferredColorScheme(.dark)
        }
    }
}

struct EngineHomeView: View {
    @State private var showingImporter = false
    @State private var characters: [URL] = []
    @State private var status = "Importe um ZIP de personagem MUGEN para começar."
    @State private var isError = false

    private var charactersDirectory: URL {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Characters", isDirectory: true)
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 18) {
                Image(systemName: "gamecontroller.fill")
                    .font(.system(size: 48))
                    .foregroundStyle(.green)
                Text("FIGHTING ENGINE")
                    .font(.largeTitle.bold())
                Text("Biblioteca MUGEN • Engine nativa")
                    .foregroundStyle(.secondary)

                Button {
                    showingImporter = true
                } label: {
                    Label("Importar personagem (.zip)", systemImage: "archivebox")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .tint(.green)

                Text("Os arquivos ficam em Arquivos > No meu iPhone > Fighting Engine > Characters.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)

                if characters.isEmpty {
                    ContentUnavailableView(
                        "Biblioteca vazia",
                        systemImage: "shippingbox",
                        description: Text("Importe um ZIP. Você também pode copiar pastas de personagens para a pasta Characters pelo app Arquivos.")
                    )
                } else {
                    List {
                        ForEach(characters, id: \.absoluteString) { url in
                            Label(url.deletingPathExtension().lastPathComponent,
                                  systemImage: "figure.martial.arts")
                        }
                    }
                    .listStyle(.insetGrouped)
                }

                Text(status)
                    .font(.footnote)
                    .foregroundStyle(isError ? .red : .secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Spacer(minLength: 0)
            }
            .padding()
            .navigationTitle("Início")
            .fileImporter(
                isPresented: $showingImporter,
                allowedContentTypes: [UTType(filenameExtension: "zip") ?? .archive],
                allowsMultipleSelection: false
            ) { result in
                importArchive(result)
            }
            .onAppear(perform: refreshLibrary)
        }
    }

    private func refreshLibrary() {
        do {
            try FileManager.default.createDirectory(
                at: charactersDirectory,
                withIntermediateDirectories: true
            )
            characters = try FileManager.default.contentsOfDirectory(
                at: charactersDirectory,
                includingPropertiesForKeys: nil
            )
            .filter { !$0.lastPathComponent.hasPrefix(".") }
            .sorted { $0.lastPathComponent.localizedCaseInsensitiveCompare($1.lastPathComponent) == .orderedAscending }
        } catch {
            status = "Não foi possível abrir a biblioteca: \(error.localizedDescription)"
            isError = true
        }
    }

    private func importArchive(_ result: Result<[URL], Error>) {
        do {
            guard let source = try result.get().first else { return }
            let didAccess = source.startAccessingSecurityScopedResource()
            defer {
                if didAccess { source.stopAccessingSecurityScopedResource() }
            }

            try FileManager.default.createDirectory(
                at: charactersDirectory,
                withIntermediateDirectories: true
            )

            guard source.pathExtension.lowercased() == "zip" else {
                throw ZipSafetyError.invalidArchive
            }
            let validation = try ZipSafetyValidator.validate(url: source)

            let baseName = source.deletingPathExtension().lastPathComponent
            var destination = charactersDirectory.appendingPathComponent(source.lastPathComponent)
            var suffix = 2
            while FileManager.default.fileExists(atPath: destination.path) {
                destination = charactersDirectory.appendingPathComponent("\(baseName)-\(suffix).zip")
                suffix += 1
            }
            try FileManager.default.copyItem(at: source, to: destination)
            status = "ZIP armazenado e validado estruturalmente: \(destination.lastPathComponent) · \(validation.entryCount) entradas · \(validation.expandedBytes / 1_048_576) MiB descompactados declarados. O carregamento do personagem no motor nativo ainda não está integrado."
            isError = false
            refreshLibrary()
        } catch {
            status = "Falha ao importar: \(error.localizedDescription)"
            isError = true
        }
    }
}
