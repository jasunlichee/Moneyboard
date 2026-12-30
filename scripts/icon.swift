import AppKit

// Draw the same M for the standalone icon and the inline first letter.
let heights = [120, 187, 254]
let image = NSImage(size: NSSize(width: 512, height: 512))
image.lockFocus()
NSColor(srgbRed: 0.08, green: 0.2, blue: 0.18, alpha: 1).setFill()
NSBezierPath(roundedRect: NSRect(x: 30, y: 30, width: 452, height: 452),
             xRadius: 104, yRadius: 104).fill()
NSColor(srgbRed: 0.73, green: 0.94, blue: 0.49, alpha: 1).setFill()
var svg = ##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 254" fill="#baf07d">"##
for (i, height) in heights.enumerated() {
    let x = 93 * i
    NSBezierPath(roundedRect: NSRect(x: 128 + x, y: 133, width: 70, height: height),
                 xRadius: 30, yRadius: 30).fill()
    svg += "\n  <rect x=\"\(x)\" y=\"\(254-height)\" width=\"70\" height=\"\(height)\" rx=\"30\"/>"
}
image.unlockFocus()
let bitmap = NSBitmapImageRep(data: image.tiffRepresentation!)!
try bitmap.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "icons/icon.png"))
try (svg + "\n</svg>\n").write(toFile: "ui/mark.svg", atomically: true, encoding: .utf8)
