import Foundation

enum ZipSafetyError: LocalizedError {
    case invalidArchive
    case archiveTooLarge
    case multiDiskArchive
    case zip64Unsupported
    case tooManyEntries
    case invalidCentralDirectory
    case unsafePath(String)
    case pathTooLong
    case duplicatePath(String)
    case entryTooLarge(String)
    case expandedArchiveTooLarge

    var errorDescription: String? {
        switch self {
        case .invalidArchive: return "ZIP rejeitado: estrutura inválida ou incompleta."
        case .archiveTooLarge: return "ZIP rejeitado: arquivo compactado excede 2 GiB."
        case .multiDiskArchive: return "ZIP rejeitado: arquivos ZIP divididos em vários volumes não são suportados."
        case .zip64Unsupported: return "ZIP rejeitado: ZIP64 ainda não é suportado neste importador."
        case .tooManyEntries: return "ZIP rejeitado: mais de 50.000 arquivos."
        case .invalidCentralDirectory: return "ZIP rejeitado: diretório central inválido."
        case .unsafePath(let path): return "ZIP rejeitado: caminho inseguro em \(path)"
        case .pathTooLong: return "ZIP rejeitado: caminho excessivamente longo."
        case .duplicatePath(let path): return "ZIP rejeitado: caminho duplicado sem diferenciar maiúsculas/minúsculas: \(path)"
        case .entryTooLarge(let path): return "ZIP rejeitado: arquivo individual excede 512 MiB: \(path)"
        case .expandedArchiveTooLarge: return "ZIP rejeitado: conteúdo descompactado excede 2 GiB."
        }
    }
}

struct ZipSafetySummary {
    let entryCount: Int
    let expandedBytes: UInt64
}

/// Validates ZIP central-directory paths and declared expansion sizes before an archive is stored.
enum ZipSafetyValidator {
    private static let maximumArchiveBytes: UInt64 = 2_147_483_648
    private static let maximumEntryBytes: UInt64 = 536_870_912
    private static let maximumExpandedBytes: UInt64 = 2_147_483_648
    private static let maximumEntries = 50_000
    private static let maximumCentralDirectoryBytes: UInt64 = 67_108_864

    private static func u16(_ data: Data, _ offset: Int) -> UInt16 {
        UInt16(data[offset]) | (UInt16(data[offset + 1]) << 8)
    }

    private static func u32(_ data: Data, _ offset: Int) -> UInt32 {
        UInt32(data[offset]) |
        (UInt32(data[offset + 1]) << 8) |
        (UInt32(data[offset + 2]) << 16) |
        (UInt32(data[offset + 3]) << 24)
    }

    static func validate(url: URL) throws -> ZipSafetySummary {
        let attributes = try FileManager.default.attributesOfItem(atPath: url.path)
        guard let sizeNumber = attributes[.size] as? NSNumber else { throw ZipSafetyError.invalidArchive }
        let fileSize = sizeNumber.uint64Value
        guard fileSize <= maximumArchiveBytes else { throw ZipSafetyError.archiveTooLarge }
        guard fileSize >= 22 else { throw ZipSafetyError.invalidArchive }

        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }

        let tailCount = Int(min(fileSize, 65_557))
        try handle.seek(toOffset: fileSize - UInt64(tailCount))
        guard let tail = try handle.read(upToCount: tailCount), tail.count == tailCount else {
            throw ZipSafetyError.invalidArchive
        }

        var endRecord: Int?
        for index in stride(from: tail.count - 22, through: 0, by: -1) {
            guard u32(tail, index) == 0x06054b50 else { continue }
            let commentLength = Int(u16(tail, index + 20))
            if index + 22 + commentLength == tail.count {
                endRecord = index
                break
            }
        }
        guard let end = endRecord else { throw ZipSafetyError.invalidArchive }

        let diskNumber = u16(tail, end + 4)
        let centralDisk = u16(tail, end + 6)
        let entriesOnDisk = u16(tail, end + 8)
        let totalEntries = u16(tail, end + 10)
        let centralSize32 = u32(tail, end + 12)
        let centralOffset32 = u32(tail, end + 16)

        guard diskNumber == 0, centralDisk == 0, entriesOnDisk == totalEntries else {
            throw ZipSafetyError.multiDiskArchive
        }
        guard totalEntries != UInt16.max,
              centralSize32 != UInt32.max,
              centralOffset32 != UInt32.max else {
            throw ZipSafetyError.zip64Unsupported
        }
        let entryCount = Int(totalEntries)
        guard entryCount <= maximumEntries else { throw ZipSafetyError.tooManyEntries }

        let centralSize = UInt64(centralSize32)
        let centralOffset = UInt64(centralOffset32)
        guard centralSize <= maximumCentralDirectoryBytes,
              centralOffset <= fileSize,
              centralSize <= fileSize - centralOffset else {
            throw ZipSafetyError.invalidCentralDirectory
        }

        try handle.seek(toOffset: centralOffset)
        guard let directory = try handle.read(upToCount: Int(centralSize)),
              directory.count == Int(centralSize) else {
            throw ZipSafetyError.invalidCentralDirectory
        }

        var cursor = 0
        var expandedBytes: UInt64 = 0
        var seenPaths = Set<String>()

        for _ in 0..<entryCount {
            guard cursor + 46 <= directory.count,
                  u32(directory, cursor) == 0x02014b50 else {
                throw ZipSafetyError.invalidCentralDirectory
            }

            let compressedSize = u32(directory, cursor + 20)
            let expandedSize = u32(directory, cursor + 24)
            let nameLength = Int(u16(directory, cursor + 28))
            let extraLength = Int(u16(directory, cursor + 30))
            let commentLength = Int(u16(directory, cursor + 32))
            let diskStart = u16(directory, cursor + 34)
            guard diskStart == 0 else { throw ZipSafetyError.multiDiskArchive }
            guard compressedSize != UInt32.max, expandedSize != UInt32.max else {
                throw ZipSafetyError.zip64Unsupported
            }
            let recordLength = 46 + nameLength + extraLength + commentLength
            guard nameLength > 0, cursor + recordLength <= directory.count else {
                throw ZipSafetyError.invalidCentralDirectory
            }

            let nameData = directory.subdata(in: (cursor + 46)..<(cursor + 46 + nameLength))
            guard let originalName = String(data: nameData, encoding: .utf8) else {
                throw ZipSafetyError.invalidCentralDirectory
            }
            let portable = originalName.replacingOccurrences(of: "\\", with: "/")
            guard !portable.isEmpty,
                  !portable.hasPrefix("/"),
                  portable.range(of: "^[A-Za-z]:", options: .regularExpression) == nil,
                  !portable.contains("\0"),
                  !portable.split(separator: "/", omittingEmptySubsequences: false).contains("..") else {
                throw ZipSafetyError.unsafePath(originalName)
            }
            guard portable.utf8.count <= 1_024 else { throw ZipSafetyError.pathTooLong }

            let normalized = portable.lowercased()
            guard seenPaths.insert(normalized).inserted else {
                throw ZipSafetyError.duplicatePath(originalName)
            }

            let expanded = UInt64(expandedSize)
            guard expanded <= maximumEntryBytes else { throw ZipSafetyError.entryTooLarge(originalName) }
            let (nextTotal, overflow) = expandedBytes.addingReportingOverflow(expanded)
            guard !overflow, nextTotal <= maximumExpandedBytes else {
                throw ZipSafetyError.expandedArchiveTooLarge
            }
            expandedBytes = nextTotal
            cursor += recordLength
        }

        guard cursor == directory.count else { throw ZipSafetyError.invalidCentralDirectory }
        return ZipSafetySummary(entryCount: entryCount, expandedBytes: expandedBytes)
    }
}
