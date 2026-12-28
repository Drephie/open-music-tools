// Reads the QR codes of shared/qr.js back with macOS's own reader, every size. From the repo root:
//
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/tools/qr-codes.js | swift tests/tools/qr-check.swift
//
// Run it after changing shared/qr.js. Prints one line, exits non-zero on failure.
import CoreImage
import Foundation

var lines: [String] = []
while let line = readLine() { lines.append(line) }
let reader = CIDetector(ofType: CIDetectorTypeQRCode, context: nil, options: [CIDetectorAccuracy: CIDetectorAccuracyHigh])!
var failed = 0, checked = 0, sizes = Set<Int>()
for i in stride(from: 0, to: lines.count - 1, by: 2) {
  let rows = lines[i + 1].split(separator: " ").map { Array($0.utf8) }, scale = 8, side = (rows.count + 8) * scale
  var pixels = [UInt8](repeating: 255, count: side * side)
  for (y, row) in rows.enumerated() { for (x, dark) in row.enumerated() where dark == 49 {
    for dy in 0..<scale { for dx in 0..<scale { pixels[((y + 4) * scale + dy) * side + (x + 4) * scale + dx] = 0 } }
  } }
  let image = CGImage(width: side, height: side, bitsPerComponent: 8, bitsPerPixel: 8, bytesPerRow: side, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGBitmapInfo(rawValue: 0),
                      provider: CGDataProvider(data: Data(pixels) as CFData)!, decode: nil, shouldInterpolate: false, intent: .defaultIntent)!
  let read = (reader.features(in: CIImage(cgImage: image)).first as? CIQRCodeFeature)?.messageString
  checked += 1
  sizes.insert(rows.count)
  if read != lines[i] { failed += 1; print("FAIL  \(rows.count) squares, \(lines[i].count) characters: \(read ?? "not read")") }
}
print("\(failed == 0 ? "PASS" : "FAIL"): \(checked) codes read back, \(sizes.count) sizes, \(failed) wrong")
exit(failed == 0 && checked > 0 ? 0 : 1)
