// File của tuần: một Excel gồm 3 tab Research Creative, Creative Order, Báo cáo creative. Mở bằng Google Sheets được.
const WeekFile = (() => {
  const N = globalThis.MgisNext;
  const line = { style: "thin", color: { argb: "FFD0D5DD" } }, BORDER = { top: line, left: line, bottom: line, right: line };
  const fill = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
  const HEAD = { fill: fill("FF1F3A5F"), font: { bold: true, color: { argb: "FFFFFFFF" } }, alignment: { horizontal: "center", vertical: "middle", wrapText: true }, border: BORDER };
  const IMAGE_BOX = { width: 135, height: 220 };
  const VERDICT_FILL = { good: "FFDCFCE7", potential: "FFDBEAFE", leanHigh: "FFEFFBF2", weak: "FFFEE2E2", leanLow: "FFFDF1F1" };

  const dayKey = (date) => date.toLocaleDateString("sv-SE");
  const day = (time) => new Date(time).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });

  // Những gì đã có cho tuần này. Creative Order lấy cả tuần sau nếu đã lập sớm.
  async function collect(now = new Date()) {
    const stored = await chrome.storage.local.get(["saved", "summaries", "savedAt", "plans", "reports"]);
    const week = dayKey(N.monday(now));
    const plans = Object.entries(stored.plans || {}).filter(([key, games]) => key >= week && Object.keys(games).length).sort(([a], [b]) => a.localeCompare(b));
    return {
      week, label: N.weekLabel(N.monday(now)), saved: stored.saved || [], summaries: stored.summaries || {}, savedAt: stored.savedAt,
      stale: Boolean(stored.savedAt) && dayKey(N.monday(new Date(stored.savedAt))) < week,
      plans, reports: Object.entries(stored.reports?.[week] || {})
    };
  }

  // Ba bước của tuần, cũng là ba tab của file: { feature, name, ok, text }.
  function checklist(data) {
    const orders = [...new Set(data.plans.flatMap(([, games]) => Object.keys(games)))];
    return [
      { feature: "research", name: "Tìm mẫu đối thủ", ok: data.saved.length > 0 && !data.stale, text: !data.saved.length ? "chưa làm" : `${data.saved.length} mẫu${data.savedAt ? `, ngày ${day(data.savedAt)}` : ""}${data.stale ? " (tuần cũ)" : ""}` },
      { feature: "metrics", name: "Đọc số creative", ok: data.reports.length > 0, text: data.reports.map(([game]) => game).join(", ") || "chưa làm" },
      { feature: "metrics", name: "Lập Creative Order", ok: orders.length > 0, text: orders.join(", ") || "chưa làm" }
    ];
  }

  const nothing = (sheet, text) => { sheet.addRow([text]).font = { italic: true }; };

  function orderSheet(book, plans) {
    const sheet = book.addWorksheet("Creative Order", { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.columns = [14, 16, 34, 48, 20, 24, 48, 16, 14, 14, 36].map((width) => ({ width }));
    sheet.addRow(N.PLAN_HEAD).eachCell((cell) => Object.assign(cell, { fill: fill("FFFFF2CC"), font: { bold: true }, alignment: HEAD.alignment, border: BORDER }));
    sheet.getColumn(6).hidden = true; // cột Concept ẩn như trong sheet của team
    if (!plans.length) return nothing(sheet, "Chưa lập Creative Order cho tuần này.");
    for (const [key, games] of plans) {
      const first = sheet.rowCount + 1, label = N.weekLabel(new Date(`${key}T00:00:00`));
      for (const [game, plan] of Object.entries(games)) {
        const cells = N.planCells(game, plan), row = sheet.addRow([label, ...cells]);
        row.eachCell({ includeEmpty: true }, (cell, column) => Object.assign(cell, { border: BORDER, alignment: { vertical: "middle", wrapText: true, horizontal: [1, 2, 8, 9, 10].includes(column) ? "center" : "left" } }));
        row.height = Math.max(80, 15 * Math.max(...cells.map((text) => text.split("\n").reduce((sum, part) => sum + Math.ceil((part.length || 1) / 42), 0))));
        row.getCell(9).dataValidation = { type: "list", allowBlank: true, showErrorMessage: false, formulae: ['"Pending,Doing,Done"'] };
      }
      if (sheet.rowCount > first) sheet.mergeCells(first, 1, sheet.rowCount, 1);
    }
  }

  async function sizeOf(url) {
    const image = Object.assign(new Image(), { src: url });
    await image.decode();
    const scale = Math.min(IMAGE_BOX.width / image.naturalWidth, IMAGE_BOX.height / image.naturalHeight);
    return { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) };
  }

  async function reportSheet(book, label, reports) {
    const sheet = book.addWorksheet("Báo cáo creative", { views: [{ state: "frozen", xSplit: 3, ySplit: 2 }] });
    N.REPORT_COLUMNS.forEach(({ group, title, width }, i) => {
      sheet.getColumn(i + 1).width = width;
      Object.assign(sheet.getCell(1, i + 1), { value: group, ...HEAD });
      Object.assign(sheet.getCell(2, i + 1), { value: title || group, ...HEAD });
    });
    for (let start = 0; start < N.REPORT_COLUMNS.length;) {
      let end = start;
      while (N.REPORT_COLUMNS[end + 1]?.group === N.REPORT_COLUMNS[start].group) end += 1;
      sheet.mergeCells(1, start + 1, end > start ? 1 : 2, end + 1);
      start = end + 1;
    }
    if (!reports.length) return nothing(sheet, "Chưa lấy số 7 ngày của game nào trong tuần này.");
    const at = (key) => N.REPORT_COLUMNS.findIndex((c) => c.key === key) + 1;
    for (const [, report] of reports) for (const { banner, rows } of N.reportGroups(report)) {
      const head = sheet.addRow([banner]);
      sheet.mergeCells(head.number, 1, head.number, N.REPORT_COLUMNS.length);
      Object.assign(head.getCell(1), { fill: fill("FFFFE8B3"), font: { bold: true }, alignment: { vertical: "middle" } });
      head.height = 28;
      for (const r of rows) {
        const cells = N.reportCells(r, report, label), row = sheet.addRow(N.REPORT_COLUMNS.map(({ key }) => cells[key]));
        row.eachCell({ includeEmpty: true }, (cell) => Object.assign(cell, { border: BORDER, alignment: { vertical: "top", wrapText: true } }));
        row.height = r.image ? 172 : 78;
        row.getCell(at("impr")).numFmt = row.getCell(at("clicks")).numFmt = "#,##0";
        row.getCell(at("ctr")).numFmt = "0.0%";
        row.getCell(at("theme")).font = { bold: true };
        if (VERDICT_FILL[r.verdict]) row.getCell(at("verdict")).fill = fill(VERDICT_FILL[r.verdict]);
        if (r.url) Object.assign(row.getCell(at("link")), { value: { text: "Mở file gốc", hyperlink: r.url }, font: { underline: true, color: { argb: "FF1A56DB" } } });
        if (r.image) sheet.addImage(book.addImage({ base64: r.image, extension: "jpeg" }), { tl: { col: at("ref") - 1 + 0.05, row: row.number - 1 + 0.03 }, ext: await sizeOf(r.image), editAs: "oneCell" });
      }
    }
  }

  async function build(data, onProgress) {
    const book = new ExcelJS.Workbook();
    const failedImages = await Sheet.addResearch(book, { records: Core.table(data.saved), date: Core.dateText((data.savedAt || Date.now()) / 1000), summaries: data.summaries }, onProgress);
    onProgress("Đang ghép Creative Order và Báo cáo");
    orderSheet(book, data.plans);
    await reportSheet(book, data.label, data.reports);
    const buffer = await book.xlsx.writeBuffer();
    return { failedImages, name: `creative-${data.label.replace("Tuần ", "tuan-").replace("/", "-thang-")}.xlsx`, blob: new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }) };
  }

  return { collect, checklist, build };
})();
