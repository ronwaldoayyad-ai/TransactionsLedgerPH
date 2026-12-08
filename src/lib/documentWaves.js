// Decorative vector waves sized to the A4 document's existing margins.
const topWaves = [
  { color: [231,240,246], path: [["m",0,0],["l",595,0],["l",595,70],["c",552,100,498,96,455,65],["c",378,9,334,41,260,76],["c",184,112,104,59,0,145],["h"]] },
  { color: [255,255,255], path: [["m",0,0],["l",414,0],["c",410,29,367,29,309,28],["c",241,27,218,14,164,18],["c",104,23,41,50,0,140],["h"]] },
  { color: [18,63,91], path: [["m",0,0],["l",403,0],["c",398,21,371,23,309,22],["c",241,21,218,9,164,12],["c",107,12,61,14,44,23],["c",23,34,14,74,0,124],["h"]] },
]

export function addDocumentWaves(doc) {
  const draw = () => {
    const width = doc.internal.pageSize.getWidth()
    const height = doc.internal.pageSize.getHeight()
    doc.saveGraphicsState()
    for (const mirror of [false, true]) {
      for (const { color, path } of topWaves) {
        doc.setFillColor(...color)
        doc.path(path.map(([op, ...points]) => ({
          op,
          c: points.map((coordinate, index) => {
            const extent = index % 2 ? height : width
            const scaled = coordinate * extent / (index % 2 ? 842 : 595)
            return mirror ? extent - scaled : scaled
          }),
        }))).fill()
      }
    }
    doc.restoreGraphicsState()
  }
  draw()
  doc.internal.events.subscribe('addPage', draw)
}
