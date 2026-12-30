import PDFKit

// PDFKit's plain text can list a whole column of amounts after the merchants.
// Reassemble Wells Fargo rows by baseline on each page, including continuations.
private func tableText(_ page: PDFPage, checking: Bool) -> String {
    let lines = page.selection(for: page.bounds(for: .mediaBox))?.selectionsByLine() ?? []
    let cells = lines.compactMap { line -> (CGFloat, CGFloat, String)? in
        let box = line.bounds(for: page)
        guard let text = line.string, box.midY.isFinite, box.minX.isFinite else { return nil }
        return (box.midY, box.minX, text.trimmingCharacters(in: .whitespacesAndNewlines))
    }.sorted { $0.0 > $1.0 }
    var deposits = [(CGFloat,String)]()
    if checking {
        // Wells Fargo Everyday Checking has separate additions and subtractions columns.
        let column = CGRect(x: 393, y: 0, width: 60, height: page.bounds(for: .mediaBox).height)
        for line in page.selection(for: column)?.selectionsByLine() ?? [] {
            let value = (line.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if value.range(of: #"^[0-9,]+\.[0-9]{2}$"#, options: .regularExpression) != nil {
                deposits.append((line.bounds(for: page).midY, value))
            }
        }
    }
    var rows = [String]()
    var i = 0
    while i < cells.count {
        var end = i + 1
        while end < cells.count && cells[i].0 - cells[end].0 < 2 { end += 1 }
        let row = cells[i..<end].sorted { $0.1 < $1.1 }.map { $0.2 }.joined(separator: " ")
        if let entry = deposits.first(where: { abs($0.0 - cells[i].0) < 2 }), row.contains(entry.1) {
            rows.append("+ " + row)
        } else { rows.append(row) }
        i = end
    }
    return rows.joined(separator: "\n")
}

@_cdecl("extract_pdf")
public func extract(_ ptr: UnsafePointer<UInt8>, _ n: Int) -> UnsafeMutablePointer<CChar>? {
    guard let pdf = PDFDocument(data: Data(bytes: ptr, count: n)), !pdf.isLocked,
          var text = pdf.string else { return nil }
    if text.localizedCaseInsensitiveContains("wellsfargo") {
        let checking = text.contains("Wells Fargo Everyday Checking")
        text += "\n---WELLS ROWS---\n"
        for i in 0..<pdf.pageCount {
            if let page = pdf.page(at: i) { text += tableText(page, checking: checking) + "\n" }
        }
    }
    return strdup(text)
}
