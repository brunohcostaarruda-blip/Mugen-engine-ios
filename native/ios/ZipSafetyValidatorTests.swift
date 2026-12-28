import Foundation

@main
struct ZipSafetyValidatorTests {
    struct Entry {
        let name: String
        let data: Data
        let declaredSize: UInt32?
    }

    static func append16(_ value: UInt16, to data: inout Data) {
        data.append(UInt8(value & 0xff))
        data.append(UInt8((value >> 8) & 0xff))
    }

    static func append32(_ value: UInt32, to data: inout Data) {
        data.append(UInt8(value & 0xff))
        data.append(UInt8((value >> 8) & 0xff))
        data.append(UInt8((value >> 16) & 0xff))
        data.append(UInt8((value >> 24) & 0xff))
    }

    static func crc32(_ data: Data) -> UInt32 {
        var crc: UInt32 = 0xffff_ffff
        for byte in data {
            crc ^= UInt32(byte)
            for _ in 0..<8 {
                crc = (crc & 1) == 1 ? (crc >> 1) ^ 0xedb8_8320 : crc >> 1
            }
        }
        return crc ^ 0xffff_ffff
    }

    static func makeZip(_ entries: [Entry]) -> Data {
        var output = Data()
        var central = Data()
        for entry in entries {
            let name = Data(entry.name.utf8)
            let checksum = crc32(entry.data)
            let actualSize = UInt32(entry.data.count)
            let declaredSize = entry.declaredSize ?? actualSize
            let localOffset = UInt32(output.count)

            append32(0x04034b50, to: &output)
            append16(20, to: &output)
            append16(0, to: &output)
            append16(0, to: &output)
            append16(0, to: &output)
            append16(0, to: &output)
            append32(checksum, to: &output)
            append32(actualSize, to: &output)
            append32(actualSize, to: &output)
            append16(UInt16(name.count), to: &output)
            append16(0, to: &output)
            output.append(name)
            output.append(entry.data)

            append32(0x02014b50, to: &central)
            append16(20, to: &central)
            append16(20, to: &central)
            append16(0, to: &central)
            append16(0, to: &central)
            append16(0, to: &central)
            append16(0, to: &central)
            append32(checksum, to: &central)
            append32(actualSize, to: &central)
            append32(declaredSize, to: &central)
            append16(UInt16(name.count), to: &central)
            append16(0, to: &central)
            append16(0, to: &central)
            append16(0, to: &central)
            append16(0, to: &central)
            append32(0, to: &central)
            append32(localOffset, to: &central)
            central.append(name)
        }

        let centralOffset = UInt32(output.count)
        let centralSize = UInt32(central.count)
        output.append(central)
        append32(0x06054b50, to: &output)
        append16(0, to: &output)
        append16(0, to: &output)
        append16(UInt16(entries.count), to: &output)
        append16(UInt16(entries.count), to: &output)
        append32(centralSize, to: &output)
        append32(centralOffset, to: &output)
        append16(0, to: &output)
        return output
    }

    static func withArchive<T>(_ entries: [Entry], _ body: (URL) throws -> T) throws -> T {
        let url = FileManager.default.temporaryDirectory
            .appendingPathComponent("fwe-zip-test-\(UUID().uuidString).zip")
        try makeZip(entries).write(to: url)
        defer { try? FileManager.default.removeItem(at: url) }
        return try body(url)
    }

    static func expectRejected(_ entries: [Entry], label: String) throws {
        try withArchive(entries) { url in
            do {
                _ = try ZipSafetyValidator.validate(url: url)
                throw NSError(domain: "ZipSafetyValidatorTests", code: 1,
                              userInfo: [NSLocalizedDescriptionKey: "Expected rejection: \(label)"])
            } catch let error as ZipSafetyError {
                _ = error
            }
        }
    }

    static func main() throws {
        let safe = try withArchive([Entry(name: "fighter/kfm.def", data: Data("ok".utf8), declaredSize: nil)]) {
            try ZipSafetyValidator.validate(url: $0)
        }
        precondition(safe.entryCount == 1 && safe.expandedBytes == 2)

        try expectRejected([Entry(name: "../escape.def", data: Data(), declaredSize: nil)], label: "traversal")
        try expectRejected([Entry(name: "C:\\escape.def", data: Data(), declaredSize: nil)], label: "drive path")
        try expectRejected([
            Entry(name: "Fighter.def", data: Data(), declaredSize: nil),
            Entry(name: "fighter.def", data: Data(), declaredSize: nil)
        ], label: "case-insensitive duplicate")
        try expectRejected([
            Entry(name: "large.bin", data: Data(), declaredSize: 536_870_913)
        ], label: "oversized expanded entry")

        print("ZIP safety validator: 5 tests passed")
    }
}
