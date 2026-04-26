import Foundation
import Vision
import AppKit
import PDFKit

struct OcrLine: Encodable {
    let text: String
    let confidence: Double
    let midY: Double
    let minX: Double
    let maxX: Double
}

struct Payload: Encodable {
    let lines: [OcrLine]
}

func loadCGImage(from url: URL) -> CGImage? {
    if url.pathExtension.lowercased() == "pdf" {
        guard let document = PDFDocument(url: url), let page = document.page(at: 0) else {
            return nil
        }

        let thumbnail = page.thumbnail(of: NSSize(width: 1800, height: 2400), for: .mediaBox)
        var rect = CGRect(origin: .zero, size: thumbnail.size)
        return thumbnail.cgImage(forProposedRect: &rect, context: nil, hints: nil)
    }

    guard let image = NSImage(contentsOf: url) else {
        return nil
    }

    var rect = CGRect(origin: .zero, size: image.size)
    return image.cgImage(forProposedRect: &rect, context: nil, hints: nil)
}

guard CommandLine.arguments.count >= 2 else {
    fputs("Missing receipt path\n", stderr)
    exit(1)
}

let inputURL = URL(fileURLWithPath: CommandLine.arguments[1])

guard let cgImage = loadCGImage(from: inputURL) else {
    fputs("Could not open receipt image\n", stderr)
    exit(1)
}

let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.usesLanguageCorrection = true
request.recognitionLanguages = ["en-US"]

let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])

do {
    try handler.perform([request])
} catch {
    fputs("Vision OCR failed: \(error)\n", stderr)
    exit(1)
}

let observations = (request.results ?? []).compactMap { $0 as? VNRecognizedTextObservation }
let lines = observations.sorted(by: { $0.boundingBox.midY > $1.boundingBox.midY }).compactMap { observation -> OcrLine? in
    guard let candidate = observation.topCandidates(1).first else {
        return nil
    }

    let text = candidate.string.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !text.isEmpty else {
        return nil
    }

    return OcrLine(
        text: text,
        confidence: Double(candidate.confidence),
        midY: Double(observation.boundingBox.midY),
        minX: Double(observation.boundingBox.minX),
        maxX: Double(observation.boundingBox.maxX)
    )
}

let payload = Payload(lines: lines)
let encoder = JSONEncoder()
encoder.outputFormatting = [.withoutEscapingSlashes]
let data = try encoder.encode(payload)
FileHandle.standardOutput.write(data)
