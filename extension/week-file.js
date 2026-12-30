// File của tuần: một Excel gồm 3 tab Research Creative, Creative Order, Báo cáo creative, và tab Chi tiết đối thủ ở cuối để tra số. Mở bằng Google Sheets được.
const WeekFile = (() => {
  const N = globalThis.MgisNext;
  const line = { style: "thin", color: { argb: "FFD0D5DD" } }, BORDER = { top: line, left: line, bottom: line, right: line };
  const fill = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
  const HEAD = { fill: fill("FF1F3A5F"), font: { bold: true, color: { argb: "FFFFFFFF" } }, alignment: { horizontal: "center", vertical: "middle", wrapText: true }, border: BORDER };
  const IMAGE_BOX = { width: 135, height: 220 };
  const VERDICT_FILL = { good: "FFDCFCE7", potential: "FFDBEAFE", leanHigh: "FFEFFBF2", weak: "FFFEE2E2", leanLow: "FFFDF1F1" };

  const dayKey = (date) => date.toLocaleDateString("sv-SE");
  const day = (time) => new Date(time).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });

  const madeIn = ({ savedAt }) => dayKey(N.monday(new Date(savedAt || Date.now()))); // tuần của một bảng Research

  // Những gì đã có cho tuần này. Creative Order lấy cả tuần sau nếu đã lập sớm.
  // now nằm ở tuần cũ thì chỉ lấy đúng dữ liệu của tuần đó, để tự lưu lên Drive.
  async function collect(now = new Date()) {
    const stored = await chrome.storage.local.get(["oldTable", "saved", "summaries", "savedAt", "plans", "reports", "briefs", "games", "rivals", "userName", "directions"]);
    const week = dayKey(N.monday(now)), brief = stored.briefs?.[week], past = week < dayKey(N.monday(new Date()));
    // Bảng Research của tuần cũ có thể đã bị bảng mới thay, khi đó lấy bản cất riêng.
    if (past) Object.assign(stored, [stored, stored.oldTable].find((t) => t?.saved?.length && madeIn(t) === week) || { saved: [], summaries: {}, savedAt: 0 });
    const plans = Object.entries(stored.plans || {}).filter(([key, games]) => (past ? key === week : key >= week) && Object.keys(games).length).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, games]) => [key, N.rankPlans(games, stored.briefs?.[key])]);
    const games = globalThis.MgisCore.gamesOf(stored.games).map((g) => g.name);
    return {
      week, label: N.weekLabel(N.monday(now)), userName: stored.userName || "", saved: stored.saved || [], summaries: stored.summaries || {}, savedAt: stored.savedAt, directions: stored.directions || {},
      stale: Boolean(stored.savedAt) && dayKey(N.monday(new Date(stored.savedAt))) < week,
      brief, games, gone: N.goneGames(games, stored.rivals),
      plans, reports: Object.entries(N.rankPlans(stored.reports?.[week] || {}, brief))
    };
  }

  // Ba bước của tuần, cũng là ba tab của file: { tab, name, has: có gì để xuất, ok: xong cho tuần này, text }.
  function checklist(data) {
    const orders = [...new Set(data.plans.flatMap(([, games]) => Object.keys(games)))];
    const games = data.reports.map(([game]) => game), left = games.filter((game) => !orders.includes(game) && !data.gone.includes(game) && game !== N.OTHER_GAME);
    // Đã trả lời 3 câu đầu tuần thì phải đủ các game đã chốt mới tính là xong.
    const noReport = N.briefLeft(data.brief, data.games, games), noOrder = N.orderLeft(data.brief, data.gone, orders);
    return [
      { tab: "research", name: "Research Creative", has: data.saved.length > 0, ok: data.saved.length > 0 && !data.stale,
        text: !data.saved.length ? "Chưa làm. Bấm để tìm mẫu đối thủ" : data.stale ? "Bảng của tuần cũ. Bấm để làm bảng mới" : `Xong: ${data.saved.length} mẫu${data.savedAt ? `, ngày ${day(data.savedAt)}` : ""}` },
      { tab: "report", name: "Báo cáo creative", has: games.length > 0, ok: games.length > 0 && !noReport.length,
        text: noReport.length && games.length ? `Đã có: ${games.join(", ")}. Còn: ${noReport.join(", ")}` : games.length ? `Xong: ${games.join(", ")}` : "Chưa làm. Bấm để lấy số trên MGIS" },
      { tab: "order", name: "Creative Order", has: orders.length > 0, ok: orders.length > 0 && !noOrder.length,
        text: noOrder.length && orders.length ? `Đã có: ${orders.join(", ")}. Còn: ${noOrder.join(", ")}` : orders.length ? `Xong: ${orders.join(", ")}${left.length ? `. Chưa lập: ${left.join(", ")}` : ""}` : games.length || data.saved.length ? "Chưa làm. Bấm để lập" : "Cần có Research trước" }
    ];
  }

  const nothing = (sheet, text) => { sheet.addRow([text]).font = { italic: true }; };

  // ---------- Creative Order: nhìn hình là chính. Mỗi hướng một dòng: tên, mục đích chạy, số lượng, ảnh mẫu kèm link ----------
  const ORDER = [["Tuần", 11], ["Game", 15], ["Hướng chính", 36], ["Mục đích chạy", 28], ["Số lượng", 13], ["Mẫu 1", 24], ["Mẫu 2", 24], ["Ý tưởng làm ngay", 40], ["Người làm", 13], ["Tình trạng", 13], ["Deadline", 12], ["Note", 26]];
  const SAMPLES = [6, 7], SAMPLE_BOX = { width: 158, height: 210 };

  // Mẫu của từng pack: AI đã chỉ ra thì lấy đúng mẫu đó. Kế hoạch cũ chưa có thì lấy mẫu của app được nhắc trong pack, mẫu có nội dung gần nhất đứng trước.
  function samplesOf(pack, data) {
    if (pack.refs?.length) return pack.refs.slice(0, SAMPLES.length).map((ref) => ({ ...ref, image: ref.own ? data.reports.flatMap(([, r]) => r.rows).find((r) => String(r.id) === ref.id)?.image || "" : ref.image }));
    const text = [pack.name, pack.detail, pack.why, ...(pack.items || [])].join(" ").toLowerCase(), words = new Set(text.match(/[\p{L}\p{N}]{3,}/gu));
    const near = (r) => (String(r.content || "").toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((word) => words.has(word)).length;
    return Core.unique(data.saved).filter((r) => text.includes(r.name.toLowerCase())).sort((x, y) => near(y) - near(x) || y.perDay - x.perDay).slice(0, SAMPLES.length).map(N.refOf);
  }
  const orderSamples = (data) => data.plans.flatMap(([, games]) => Object.values(games)).flatMap((plan) => plan.packs.flatMap((pack) => samplesOf(pack, data)));
  // Ưu tiên file gốc để xem hoặc chơi ngay, không có thì mở trang của mẫu trên SocialPeta.
  const sampleLink = ({ off, onl, media }) => off ? { url: off, text: media === "Playable" ? "Chơi PLA" : media === "Video" ? "Xem video" : "Xem ảnh" } : onl ? { url: onl, text: "Xem trên SocialPeta" } : null;

  function orderSheet(book, data, images) {
    const { plans, week, brief, reports, gone } = data, { run, rich, plain, amount, share, linesIn, COLOR } = Overview, LAST = ORDER.length;
    const sheet = book.addWorksheet("Creative Order", { views: [{ state: "frozen", ySplit: 1, showGridLines: false }], pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    sheet.columns = ORDER.map(([, width]) => ({ width }));
    const CENTER = [1, 2, 5, 6, 7, 9, 10, 11], SOFT = { name: "Arial", size: 10, color: { argb: COLOR.SOFT } };
    function add(cells, { background, height = 28, center = CENTER } = {}) {
      const row = sheet.addRow([...cells, ...Array(LAST - cells.length).fill("")]);
      row.eachCell({ includeEmpty: true }, (cell, column) => Object.assign(cell, { border: BORDER, font: { name: "Arial", size: 10, color: { argb: COLOR.INK } },
        alignment: { vertical: "middle", horizontal: center.includes(column) ? "center" : "left", indent: center.includes(column) ? 0 : 1, wrapText: true }, ...(background && { fill: fill(background) }) }));
      row.height = height;
      return row;
    }
    add(ORDER.map(([title]) => title), { background: COLOR.NAVY, height: 30, center: ORDER.map((_, i) => i + 1) }).eachCell((cell) => { cell.font = HEAD.font; });
    if (!plans.length) return nothing(sheet, "Chưa lập Creative Order cho tuần này.");

    function drawSample(row, column, sample) {
      const cell = row.getCell(column);
      if (!sample) { Object.assign(cell, { value: "Chưa có mẫu", font: SOFT }); return; }
      const link = sampleLink(sample), image = images.get(sample.image), name = sample.own ? `${sample.name} (của team)` : sample.name;
      if (image) Sheet.addImage(book, sheet, image, row.number, column, SAMPLE_BOX);
      cell.value = link ? { text: `${name}\n${link.text}`, hyperlink: link.url } : name;
      cell.font = { name: "Arial", size: 10, bold: true, ...(link && { underline: true }), color: { argb: link ? "FF1A56DB" : COLOR.INK } };
      cell.alignment = { vertical: image ? "bottom" : "middle", horizontal: "center", wrapText: true }; // ảnh ở trên, link ở dưới
    }
    for (const [key, games] of plans) {
      const first = sheet.rowCount + 1, label = N.weekLabel(new Date(`${key}T00:00:00`)), all = { video: 0, pla: 0 };
      for (const [game, plan] of Object.entries(games)) {
        const { quantity } = plan, cells = N.planCells(game, plan), goal = plain(plan.goals ? plan.goals[0] : plan.goal);
        all.video += quantity.video; all.pla += quantity.pla;
        const band = add([label, rich(run(game, { bold: true, size: 12 })), rich(run(`${quantity.video + quantity.pla} creative: ${amount(quantity)}`, { bold: true, size: 13 }), key === week && brief?.priority === game && run("   Game ưu tiên", { bold: true, color: COLOR.HOOK }), goal && run(`\nMục tiêu: ${goal}`))], { background: COLOR.AMBER, height: goal ? 44 : 30 });
        sheet.mergeCells(band.number, 3, band.number, LAST);
        for (const [i, p] of plan.packs.entries()) {
          const part = share(plan, p), samples = samplesOf(p, data), ideas = (p.items || []).slice(0, 3).map((text) => `• ${plain(text)}`).join("\n");
          const direction = rich(run(`Hướng ${i + 1}\n`, { color: COLOR.SOFT }), run(plain(p.name), { bold: true, size: 13 }), p.hook && run(`\n3 giây đầu: ${plain(p.hook)}`), p.different && run(`\nKhác tuần trước: ${plain(p.different)}`, { bold: true, color: COLOR.DIFFERENT }));
          const purpose = p.purpose ? rich(run(plain(p.purpose), { bold: true, size: 12 })) : rich(run(plain(p.why) ? `Căn cứ: ${plain(p.why)}` : "Chưa ghi", { color: COLOR.SOFT }));
          const tall = Math.max(linesIn(direction, 28) * 16, linesIn(purpose, 24) * 16, linesIn(ideas, 40) * 14) + 12, picture = samples.some((s) => images.has(s.image));
          const row = add([label, "", direction, purpose, part ? rich(run(amount(part).replace(" + ", "\n") || "0", { bold: true, size: 13 })) : "Chưa chia", "", "", ideas, cells[6] || "Chưa có", cells[7], cells[8] || "Chưa có"], { height: Math.min(409, Math.max(tall, picture ? SAMPLE_BOX.height * 0.75 + 38 : 70)) });
          row.getCell(3).fill = fill(COLOR.BLUE); row.getCell(5).fill = fill(COLOR.GREEN);
          SAMPLES.forEach((column, k) => drawSample(row, column, samples[k]));
          for (const c of [9, 11]) row.getCell(c).font = row.getCell(c).value === "Chưa có" ? SOFT : { name: "Arial", size: 11, bold: true, color: { argb: COLOR.INK } };
          row.getCell(10).dataValidation = { type: "list", allowBlank: true, showErrorMessage: false, formulae: [`"${N.STATUSES.join(",")}"`] };
        }
        sheet.mergeCells(band.number, 2, sheet.rowCount, 2);
      }
      // Game đã chốt hoặc đã có số mà chưa lập thì vẫn có dòng, để nhìn bảng là biết còn thiếu gì.
      const expected = key === week ? brief?.order || reports.map(([game]) => game).filter((game) => game !== N.OTHER_GAME) : [];
      for (const game of expected.filter((name) => !games[name] && !gone.includes(name))) {
        const row = add([label, rich(run(game, { bold: true, size: 11 })), "Chưa lập kế hoạch"], { background: COLOR.RED });
        sheet.mergeCells(row.number, 3, row.number, LAST);
      }
      if (sheet.rowCount > first) sheet.mergeCells(first, 1, sheet.rowCount, 1);
      Object.assign(sheet.getCell(first, 1), { fill: fill(COLOR.GREY), font: { name: "Arial", size: 11, bold: true, color: { argb: COLOR.NAVY } } });
      const total = add([rich(run(`TỔNG ${label.toUpperCase()}: ${all.video + all.pla} creative (${amount(all)})`, { bold: true, size: 12 }))], { background: COLOR.GREEN, height: 30, center: [] });
      sheet.mergeCells(total.number, 1, total.number, LAST);
    }
    // Đổi tình trạng trong ô thì màu đổi theo.
    const colors = { Pending: COLOR.GREY, Doing: COLOR.AMBER, Done: COLOR.GREEN };
    sheet.addConditionalFormatting({ ref: `J2:J${sheet.rowCount}`, rules: Object.entries(colors).map(([status, argb], i) => ({ type: "expression", priority: i + 1, formulae: [`$J2="${status}"`], style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb } }, font: { bold: true } } })) });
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
    let compared = false;
    for (const [, report] of reports) for (const { kind, title, rows } of N.reportBlocks(report, label)) {
      const head = sheet.addRow([title]);
      sheet.mergeCells(head.number, 1, head.number, N.REPORT_COLUMNS.length);
      Object.assign(head.getCell(1), { fill: fill(kind === "game" ? "FFFFE8B3" : "FFEEF0F3"), font: { bold: true }, alignment: { vertical: "middle", wrapText: true } });
      head.height = 8 + 17 * title.split("\n").reduce((n, part) => n + Math.ceil(part.length / 220), 0);
      for (const { cells, image, url, verdicts } of rows) {
        const row = sheet.addRow(N.REPORT_COLUMNS.map(({ key }) => cells[key]));
        row.eachCell({ includeEmpty: true }, (cell) => Object.assign(cell, { border: BORDER, alignment: { vertical: "middle", wrapText: true } }));
        for (const key of ["week", "game"]) row.getCell(at(key)).alignment = { vertical: "middle", horizontal: "center", wrapText: true };
        row.height = image ? 172 : 78;
        for (const type of ["playable", "video"]) {
          row.getCell(at(`${type}Impr`)).numFmt = "#,##0";
          row.getCell(at(`${type}Ctr`)).numFmt = "0.0%";
          if (VERDICT_FILL[verdicts[type]]) row.getCell(at(`${type}Verdict`)).fill = fill(VERDICT_FILL[verdicts[type]]);
        }
        row.getCell(at("theme")).font = { bold: true };
        compared ||= Boolean(cells.trend);
        if (url) Object.assign(row.getCell(at("link")), { value: { text: cells.link, hyperlink: url }, font: { underline: true, color: { argb: "FF1A56DB" } } });
        if (image) sheet.addImage(book.addImage({ base64: image, extension: "jpeg" }), { tl: { col: at("ref") - 1 + 0.05, row: row.number - 1 + 0.03 }, ext: await sizeOf(image), editAs: "oneCell" });
      }
      // Tuần và game chỉ ghi một lần cho cả khối.
      if (rows.length > 1) for (const key of ["week", "game"]) sheet.mergeCells(head.number + 1, at(key), sheet.rowCount, at(key));
    }
    sheet.getColumn(at("trend")).hidden = !compared; // chưa có tuần trước để so thì khỏi hiện cột trống
  }

  // ---------- Dữ liệu nhớ của các tuần ----------
  // Nằm trong một tab ẩn của mọi file xuất ra, nên file trên Drive cũng là bản lưu: đổi máy hay gỡ extension thì lấy lại từ đó.
  const MEMORY_TAB = "_creative_tools", CELL = 30000; // một ô Excel chứa tối đa 32767 ký tự
  const WEEK_KEY = /^\d{4}-\d\d-\d\d$/;

  async function memorySheet(book, data) {
    const { seen = {}, directions = {}, plans = {} } = await chrome.storage.local.get(["seen", "directions", "plans"]);
    const made = dayKey(N.monday(new Date(data.savedAt || Date.now())));
    const memory = { version: 1, seen: data.saved.length ? mergeSeen(seen, { [made]: data.saved.map(Core.assetId) }) : seen, directions, plans };
    const text = JSON.stringify(memory), sheet = book.addWorksheet(MEMORY_TAB, { state: "hidden" });
    sheet.addRow(["Dữ liệu nhớ của Creative Tools, đừng sửa hay xoá tab này."]);
    for (let i = 0; i < text.length; i += CELL) sheet.addRow([`#${text.slice(i, i + CELL)}`]); // dấu # để ô không bị hiểu thành số hay công thức
  }

  function mergeSeen(a, b) {
    const weeks = [...new Set([...Object.keys(a), ...Object.keys(b)])];
    return Object.fromEntries(weeks.map((week) => [week, [...new Map([...(a[week] || []), ...(b[week] || [])].map((r) => [r.adKey, r])).values()]]));
  }

  const weeksOf = (map, isGood) => Object.fromEntries(Object.entries(map || {}).filter(([week, value]) => WEEK_KEY.test(week) && isGood(value)));

  // Gộp dữ liệu nhớ trong file vào máy này. Tuần nào máy đang có rồi thì giữ của máy, riêng mẫu đã dùng thì cộng cả hai.
  async function restore(buffer) {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(buffer);
    const sheet = book.getWorksheet(MEMORY_TAB);
    if (!sheet) throw new Error("file này không có dữ liệu nhớ. Chọn file tuần do Creative Tools bản 2.5.0 trở lên xuất ra.");
    let text = "";
    sheet.eachRow((row, number) => { if (number > 1) text += String(row.getCell(1).value).slice(1); });
    let file;
    try { file = JSON.parse(text); } catch (error) { throw new Error("tab dữ liệu nhớ trong file đã bị sửa nên không đọc được.", { cause: error }); }
    const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
    const seen = weeksOf(file.seen, (items) => Array.isArray(items) && items.every((r) => typeof r?.adKey === "string"));
    const directions = weeksOf(file.directions, Array.isArray), plans = weeksOf(file.plans, isObject);
    const mine = await chrome.storage.local.get(["seen", "directions", "plans"]);
    const next = { seen: mergeSeen(mine.seen || {}, seen), directions: { ...directions, ...mine.directions }, plans: { ...plans, ...mine.plans } };
    await chrome.storage.local.set(next);
    return { weeks: Object.keys(seen).length, items: Object.values(seen).flat().length };
  }

  const FILE_NAME = { all: "Plan Creative", research: "Research Creative", order: "Creative Order", report: "Báo cáo Creative" };

  // tab: "all" là đủ ba tab, còn lại là xuất riêng một tab.
  async function build(data, onProgress, tab = "all") {
    if (!FILE_NAME[tab]) throw new Error(`Không có tab "${tab}".`);
    if (tab !== "all" && !checklist(data).find((step) => step.tab === tab).has) throw new Error("Phần này tuần này chưa có dữ liệu.");
    Core.useRivals((await chrome.storage.local.get("rivals")).rivals); // để xếp đúng cả đối thủ của game tự thêm
    const book = new ExcelJS.Workbook(), wants = (name) => tab === "all" || tab === name;
    const research = { records: Core.table(data.saved, data.brief), date: Core.dateText((data.savedAt || Date.now()) / 1000), summaries: data.summaries };
    const { images, failedImages } = await Sheet.loadAll({ records: [...(wants("research") ? research.records : []), ...(wants("order") ? orderSamples(data) : [])] }, onProgress);
    if (wants("research")) Overview.draw(book, data, research.records, images, Sheet.addImage);
    onProgress("Đang ghép bảng");
    if (wants("order")) orderSheet(book, data, images);
    if (wants("report")) await reportSheet(book, data.label, data.reports);
    if (wants("research") && research.records.length) Sheet.researchSheet(book, research, images); // để cuối, chỉ mở khi cần tra số
    await memorySheet(book, data);
    const buffer = await book.xlsx.writeBuffer();
    const owner = data.userName.replace(/[\\/:*?"<>|]/g, " ").trim(); // các ký tự Windows không cho đặt tên file
    return { failedImages, key: `${data.week}#${tab}`, name: `${FILE_NAME[tab]} ${data.label.replace("/", " Tháng ")}${owner && ` - ${owner}`}.xlsx`, blob: new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }) };
  }

  // ---------- Tự lưu lên Drive ----------
  // Dấu của dữ liệu một tuần: đổi gì thì dấu đổi, nên biết bản trên Drive còn mới hay không.
  function signature(data) {
    const text = JSON.stringify([data.savedAt || 0, data.saved.map((r) => [r.adKey, r.note]), data.plans, data.reports.map(([game, r]) => [game, r.updated, r.rows?.length]), data.directions[data.week] || []]);
    let hash = 5381;
    for (let i = 0; i < text.length; i += 1) hash = (hash * 33 ^ text.charCodeAt(i)) >>> 0;
    return `${text.length}-${hash}`;
  }
  const isComplete = (data) => checklist(data).every((step) => step.ok) && data.saved.every((r) => r.ai || r.aiError || r.note);
  async function markSaved(data) {
    const { driveSaved = {} } = await chrome.storage.local.get("driveSaved");
    const next = { ...driveSaved, [data.week]: { mark: signature(data), complete: isComplete(data) } };
    await chrome.storage.local.set({ driveSaved: Object.fromEntries(Object.entries(next).sort(([a], [b]) => b.localeCompare(a)).slice(0, 10)) });
  }
  // Tuần cần tự lưu: tuần cũ gần nhất có dữ liệu mà bản trên Drive chưa đúng, rồi tới tuần này khi đủ cả ba phần (một lần). Không có thì null.
  async function unsaved(now = new Date()) {
    const { plans = {}, reports = {}, saved = [], savedAt, oldTable, driveSaved = {} } = await chrome.storage.local.get(["plans", "reports", "saved", "savedAt", "oldTable", "driveSaved"]);
    const week = dayKey(N.monday(now)), has = (map) => Object.keys(map).filter((key) => Object.keys(map[key]).length);
    const last = [...has(plans), ...has(reports), ...(saved.length ? [madeIn({ savedAt })] : []), ...(oldTable ? [madeIn(oldTable)] : [])].filter((key) => key < week).sort().at(-1);
    if (last) {
      const data = await collect(new Date(`${last}T00:00:00`));
      if (driveSaved[last]?.mark !== signature(data)) return data;
      if (oldTable) await chrome.storage.local.remove("oldTable"); // đã nằm trên Drive
    }
    const data = await collect(now);
    return !driveSaved[week]?.complete && isComplete(data) ? data : null;
  }

  // ---------- Xoá để làm lại ----------
  const without = (map = {}, drop) => Object.fromEntries(Object.entries(map).filter(([key]) => !drop(key)));
  // Mỗi phần: đọc các key này, trả về giá trị mới. Key AI, đăng nhập, danh sách game và các tuần trước không bị đụng tới.
  const CLEAR = {
    research: { keys: ["saved", "summaries", "run", "pickedKeys", "savedAt", "directions", "seen"], next: (s, week) => {
      const made = dayKey(N.monday(new Date(s.savedAt || Date.now())));
      return { saved: [], summaries: {}, run: { apps: [], records: [], now: 0, date: "" }, pickedKeys: [], savedAt: 0, directions: without(s.directions, (key) => key === week),
        seen: made === week ? without(s.seen, (key) => key === week) : s.seen || {} }; // bảng của tuần cũ: vẫn nhớ mẫu, để không lấy lại
    } },
    // Bỏ luôn số của tuần này trong lịch sử, để số lấy nhầm không thành mốc so sánh cho tuần sau.
    report: { keys: ["reports", "history"], next: (s, week) => ({ reports: without(s.reports, (key) => key === week), history: (s.history || []).filter((h) => h.at < new Date(`${week}T00:00:00`).getTime()) }) },
    order: { keys: ["plans"], next: (s, week) => ({ plans: without(s.plans, (key) => key >= week) }) },
    brief: { keys: ["briefs"], next: (s, week) => ({ briefs: without(s.briefs, (key) => key === week) }) }
  };

  // tab: một trong ba tab, hoặc "all" là cả ba và kế hoạch chốt với pet. Trả về hàm hoàn tác.
  async function clear(tab) {
    const parts = tab === "all" ? Object.values(CLEAR) : [CLEAR[tab]], keys = parts.flatMap((part) => part.keys), week = dayKey(N.monday(new Date()));
    const before = await chrome.storage.local.get(keys);
    await chrome.storage.local.set(Object.assign({}, ...parts.map((part) => part.next(before, week))));
    const after = JSON.stringify(await chrome.storage.local.get(keys));
    return async () => {
      if (JSON.stringify(await chrome.storage.local.get(keys)) !== after) throw new Error("đã có dữ liệu mới sau khi xoá.");
      await chrome.storage.local.set(before);
      const added = keys.filter((key) => !(key in before));
      if (added.length) await chrome.storage.local.remove(added);
    };
  }

  return { collect, checklist, build, clear, restore, unsaved, markSaved };
})();
globalThis.WeekFile = WeekFile; // background.js đọc qua globalThis
