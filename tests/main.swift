import Foundation
let data = try! Data(contentsOf:URL(fileURLWithPath:CommandLine.arguments[1]))
data.withUnsafeBytes { print(String(cString:extract($0.baseAddress!.assumingMemoryBound(to:UInt8.self),data.count)!)) }
