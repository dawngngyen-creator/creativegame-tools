// Bảng đầy đủ của từng mẫu đối thủ, tab "Chi tiết đối thủ": tiêu đề 2 tầng, ảnh REF, dropdown, hai phần mỗi game.
const Sheet = (() => {
  const IMAGE_HEIGHT = 220, IMAGE_WIDTH = 165, ROW_POINTS = 200;
  const SHOT_WIDTH = 350, SHOT_HEIGHT = 145;
  const fill = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
  const HEAD = fill("FF1F3A5F"), BANNER = fill("FFFFE8B3"), MANUAL = fill("FFFFFBE6");
  const line = { style: "thin", color: { argb: "FFD0D5DD" } };
  const BORDER = { top: line, left: line, bottom: line, right: line };
  const HEAD_FONT = { bold: true, color: { argb: "FFFFFFFF" } };
  const WRAP = { vertical: "top", wrapText: true };
  const LISTS = {
    11: "Last Creatives,Last Seen,Impression,Duration", 12: "Applovin,Google Ads,Meta",
    13: "Top 10%,Top 1%", 16: "Video,Playable,Image", 21: "Có,Không"
  };

  // Ảnh từ SocialPeta có thể là webp; Excel chỉ nhận jpeg/png nên vẽ lại và thu nhỏ.
  async function loadImage(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Tải ảnh lỗi ${response.status}`);
    const bitmap = await createImageBitmap(await response.blob());
    const fit = Math.min(IMAGE_WIDTH / bitmap.width, IMAGE_HEIGHT / bitmap.height);
    const width = Math.round(bitmap.width * fit), height = Math.round(bitmap.height * fit);
    const canvas = new OffscreenCanvas(width * 2, height * 2);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, width * 2, height * 2);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
    return { buffer: await blob.arrayBuffer(), width, height };
  }

  // Ảnh cap giữ nguyên độ nét, chỉ thu nhỏ khi hiển thị trong ô.
  async function fitShot(dataUrl) {
    const blob = await (await fetch(dataUrl)).blob();
    const { width, height } = await createImageBitmap(blob);
    const fit = Math.min(SHOT_WIDTH / width, SHOT_HEIGHT / height);
    return { buffer: await blob.arrayBuffer(), width: Math.round(width * fit), height: Math.round(height * fit) };
  }

  // box: khung nhỏ hơn thì thu ảnh lại cho vừa.
  function addImage(book, sheet, image, row, column, box = image) {
    const fit = Math.min(1, box.width / image.width, box.height / image.height);
    const id = book.addImage({ buffer: image.buffer, extension: "jpeg" });
    sheet.addImage(id, {
      tl: { col: column - 1 + 0.04, row: row - 1 + 0.03 },
      ext: { width: Math.round(image.width * fit), height: Math.round(image.height * fit) },
      editAs: "oneCell"
    });
  }

  function link(cell, url, text) {
    if (!url) return;
    cell.value = { text, hyperlink: url };
    cell.font = { color: { argb: "FF1A56DB" }, underline: true };
  }

  function header(sheet) {
    const cols = Core.COLUMNS;
    cols.forEach((c, i) => {
      sheet.getColumn(i + 1).width = c.width;
      for (const [row, value] of [[1, c.group], [2, c.title ?? c.group]]) {
        Object.assign(sheet.getCell(row, i + 1), {
          value, fill: HEAD, border: BORDER, font: HEAD_FONT,
          alignment: { horizontal: "center", vertical: "middle", wrapText: true }
        });
      }
    });
    for (let start = 0; start < cols.length;) {
      let end = start;
      while (end + 1 < cols.length && cols[end + 1].group === cols[start].group) end++;
      const hasSubtitles = cols.slice(start, end + 1).some((c) => c.title);
      sheet.mergeCells(1, start + 1, hasSubtitles ? 1 : 2, end + 1);
      start = end + 1;
    }
  }

  function researchSheet(book, run, images) {
    const sheet = book.addWorksheet("Chi tiết đối thủ", { views: [{ state: "frozen", xSplit: 2, ySplit: 2 }] });
    header(sheet);
    let row = 3;
    for (const game of new Set(run.records.map((r) => r.game))) for (const section of Object.keys(Core.SECTIONS)) {
      const records = run.records.filter((r) => r.game === game && r.section === section);
      if (!records.length) continue;
      Object.assign(sheet.getCell(row, 1), {
        value: `${records[0].name}: ${Core.SECTIONS[section].banner}`,
        fill: BANNER, font: { bold: true }, alignment: { vertical: "middle" }
      });
      sheet.mergeCells(row, 1, row, 18);
      sheet.getRow(row).height = 28;
      const first = ++row;
      for (const record of records) {
        const current = sheet.getRow(row);
        current.values = Core.toRow(record, run.date);
        current.height = ROW_POINTS;
        for (let c = 1; c <= Core.COLUMNS.length; c++) {
          const cell = current.getCell(c);
          cell.border = BORDER;
          cell.alignment = WRAP;
          if (LISTS[c]) cell.dataValidation = { type: "list", allowBlank: true, showErrorMessage: false, formulae: [`"${LISTS[c]}"`] };
        }
        current.getCell(7).fill = MANUAL;
        link(current.getCell(8), record.onl, "Mở trên SocialPeta");
        link(current.getCell(10), record.off, record.media === "Playable" ? "Mở playable" : "Mở file");
        for (const c of [23, 25]) current.getCell(c).numFmt = "#,##0";
        const image = images.get(record.image);
        if (image) addImage(book, sheet, image, row, 4);
        const shot = images.get(record.shot);
        if (shot) {
          addImage(book, sheet, shot, row, 5);
          current.getCell(5).alignment = { vertical: "bottom", wrapText: true }; // ảnh cap ở trên, số ở dưới
        }
        row++;
      }
      Object.assign(sheet.getCell(first, 19), { value: Core.summary(records, run.summaries?.[Core.groupKey(records[0])]), fill: MANUAL, alignment: WRAP });
      sheet.mergeCells(first, 19, row - 1, 20);
    }
  }

  function suggestSheet(book, run, images) {
    const sheet = book.addWorksheet("Đề xuất nên xem", { views: [{ state: "frozen", ySplit: 1 }] });
    const heads = [["#", 5], ["Game", 22], ["REF", 25], ["Vì sao nên xem", 36], ["Content", 32], ["Loại", 12],
      ["Impression", 14], ["Imp / ngày", 14], ["First seen", 13], ["SocialPeta", 20], ["File gốc", 16]];
    heads.forEach(([title, width], i) => {
      sheet.getColumn(i + 1).width = width;
      Object.assign(sheet.getCell(1, i + 1), { value: title, fill: HEAD, font: HEAD_FONT, border: BORDER });
    });
    const items = Core.suggest(run.records, run.now);
    if (!items.length) sheet.getCell(2, 2).value = "Không có creative nào ra trong 30 ngày được ghi nhận gần đây.";
    items.forEach((r, i) => {
      const row = i + 2, current = sheet.getRow(row);
      current.values = [i + 1, r.name, "", r.reason, r.content, r.media, r.impression, r.perDay, Core.dateText(r.firstSeen)];
      current.height = ROW_POINTS;
      for (let c = 1; c <= heads.length; c++) Object.assign(current.getCell(c), { border: BORDER, alignment: WRAP });
      for (const c of [7, 8]) current.getCell(c).numFmt = "#,##0";
      link(current.getCell(10), r.onl, "Mở trên SocialPeta");
      link(current.getCell(11), r.off, "Mở file");
      const image = images.get(r.image);
      if (image) addImage(book, sheet, image, row, 3);
    });
  }

  // Tải mọi ảnh một lần, dùng chung cho các tab.
  async function loadAll(run, onProgress) {
    const urls = [...new Set(run.records.flatMap((r) => [r.image, r.shot]).filter(Boolean))];
    const shots = new Set(run.records.map((r) => r.shot)), images = new Map();
    let failedImages = 0;
    for (const [i, url] of urls.entries()) {
      onProgress(`Đang chèn ảnh ${i + 1}/${urls.length}`);
      try {
        images.set(url, shots.has(url) ? await fitShot(url) : await loadImage(url));
      } catch (error) {
        failedImages++;
        console.warn("Không chèn được ảnh", url, error);
      }
    }
    return { images, failedImages };
  }

  async function build(run, onProgress = () => {}) {
    const { images, failedImages } = await loadAll(run, onProgress), book = new ExcelJS.Workbook();
    researchSheet(book, run, images);
    suggestSheet(book, run, images);
    return { buffer: await book.xlsx.writeBuffer(), failedImages };
  }

  return { build, loadAll, researchSheet, addImage };
})();
