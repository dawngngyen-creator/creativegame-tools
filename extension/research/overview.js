// Tab Research Creative: một trang để quản lý lướt là biết tuần này làm gì, bao nhiêu, vì sao, và tuần sau định làm gì.
// Bảng số liệu đầy đủ của từng mẫu nằm ở tab "Chi tiết đối thủ" (sheet.js).
const Overview = (() => {
  const N = globalThis.MgisNext;
  const WIDTHS = [17, 19, 36, 36, 10, 10, 15, 27], LAST = WIDTHS.length;
  const REF_BOX = { width: 122, height: 150 }, SMALL_BOX = { width: 122, height: 104 };
  const FONT = "Arial", INK = "FF1F2937", SOFT = "FF6B7280", WHITE = "FFFFFFFF";
  const NAVY = "FF1F3A5F", AMBER = "FFFFE8B3", GREEN = "FFDCFCE7", BLUE = "FFDBEAFE", GREY = "FFF3F4F6", RED = "FFFEE2E2";
  const SECTION_NAME = { top: "Mạnh nhất năm", recent: "Mới 30 ngày" };
  const MAX_NEXT = 3;

  const plain = (text) => String(text ?? "").replace(/\*\*/g, "").replace(/^\s*[-•]\s*/, "").trim();
  const amount = ({ video, pla }) => [video && `${video} Video`, pla && `${pla} PLA`].filter(Boolean).join(" + ");
  const sum = (list) => list.reduce((all, q) => ({ video: all.video + q.video, pla: all.pla + q.pla }), { video: 0, pla: 0 });
  const total = ({ video, pla }) => video + pla;
  const size = (pack) => (Number(pack.video) || 0) + (Number(pack.pla) || 0);

  // Số của một pack. Game chỉ có một pack thì pack đó là cả số của game; AI chia sai tổng thì để người lập tự chia.
  const share = (plan, pack) => plan.split ? { video: Number(pack.video) || 0, pla: Number(pack.pla) || 0 } : plan.packs.length === 1 ? plan.quantity : null;

  // ---------- Dữ liệu: không đụng tới Excel nên kiểm thử được ----------
  // Dự định tuần sau, lấy theo thứ tự chắc chắn: đã lập plan, AI đã ghi, theme có số trên MGIS, còn lại là chờ số của tuần này.
  function intentions(plan, report, planned) {
    if (planned) return planned.packs.map((p) => ({ name: plain(p.name), when: plain(p.why) || "Đã lên plan", pack: planned.split && p }));
    if (plan?.next?.length) return plan.next.slice(0, MAX_NEXT);
    const blocks = report ? N.reportBlocks(report, "") : [];
    const themes = (group) => (blocks.find((b) => b.group === group)?.rows || []).map((r) => r.cells.theme);
    const fromReport = [...themes("win").map((t) => ({ name: `Làm tiếp theme ${t}, đổi một yếu tố`, when: "CTR vẫn trên mức giữa" })),
      ...themes("rising").map((t) => ({ name: `Làm variant cho theme ${t}`, when: "Có thêm số mà CTR vẫn cao" }))].slice(0, MAX_NEXT);
    if (fromReport.length || !plan) return fromReport;
    return [{ name: "Làm tiếp pack có số tốt nhất của tuần này", when: "Các pack tuần này đã có số" }];
  }

  function read(data, records) {
    const { week, brief, gone } = data, monday = new Date(`${week}T00:00:00`), nextWeek = N.monday(monday, 1).toLocaleDateString("sv-SE");
    const plansOf = (key) => data.plans.find(([k]) => k === key)?.[1] || {};
    const now = plansOf(week), later = plansOf(nextWeek), reports = Object.fromEntries(data.reports);
    const games = N.rankGames([...new Set([...Object.keys(now), ...(brief?.order || [])])].filter((g) => now[g] || !gone.includes(g)), brief);
    const thisWeek = games.map((game) => ({ game, tag: brief?.priority === game ? " (ưu tiên)" : "", plan: now[game] || null }));
    const next = N.rankGames([...new Set([...Object.keys(later), ...games])], brief)
      .map((game) => ({ game, sure: Boolean(later[game]), quantity: (later[game] || now[game])?.quantity || null, items: intentions(now[game], reports[game], later[game]) }))
      .filter((g) => g.items.length);
    const packs = thisWeek.flatMap(({ game, plan }) => (plan?.packs || []).map((p) => ({ game, name: plain(p.name), size: plan.split ? size(p) : 0 })));
    const first = packs.filter((p) => p.game === packs[0]?.game); // hướng chính là pack nhiều nhất của game đứng đầu
    const byKey = new Map(records.map((r) => [r.adKey, r]));
    const directions = (data.directions?.[week] || []).map((d) => {
      const at = Math.max(0, (d.adKeys || []).findIndex((key) => byKey.has(key)));
      return { title: plain(d.title), make: plain(d.make), why: plain(d.why), different: plain(d.different), strong: d.strong, proof: d.proof?.[at] || "", record: byKey.get(d.adKeys?.[at]) || null };
    });
    const rivals = [...new Set(records.map((r) => r.game))].map((key) => {
      const mine = records.filter((r) => r.game === key), all = Core.unique(mine), best = [...all].sort((a, b) => b.perDay - a.perDay)[0];
      const points = [...new Set(mine.map((r) => r.section))].map((section) => ({ section: SECTION_NAME[section] || "Nhận định", text: plain(String(data.summaries[`${key}#${section}`] || "").split("\n")[0]) })).filter((p) => p.text).slice(0, 2);
      if (!points.length && best.note) points.push({ section: "Mẫu mạnh nhất", text: plain(best.note.split("\n")[0]) });
      return { name: best.name, forGames: Core.gamesOfApp(best.name), count: all.length, running: all.filter((r) => r.running).length, best, points };
    });
    return { thisWeek, next, directions, rivals, nextLabel: N.weekLabel(N.monday(monday, 1)), monday,
      quantity: sum(thisWeek.filter((g) => g.plan).map((g) => g.plan.quantity)), nextQuantity: sum(next.map((g) => g.quantity).filter(Boolean)), nextSure: next.length > 0 && next.every((g) => g.sure),
      main: first.sort((a, b) => b.size - a.size)[0] || null, notes: thisWeek.flatMap(({ game, plan }) => (plan?.note || []).map((text) => ({ game, text: plain(text) }))) };
  }

  // ---------- Vẽ ----------
  const fill = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
  const line = { style: "thin", color: { argb: "FFD0D5DD" } }, BORDER = { top: line, left: line, bottom: line, right: line };
  const run = (text, { bold = false, color = INK, size: pt = 10 } = {}) => ({ text, font: { name: FONT, size: pt, bold, color: { argb: color } } });
  const rich = (...parts) => ({ richText: parts.filter(Boolean) });
  const textOf = (value) => value?.richText ? value.richText.map((r) => r.text).join("") : String(value?.text ?? value ?? "");
  // Ô gộp không tự giãn chiều cao, nên phải tự ước số dòng.
  const linesIn = (value, width) => textOf(value).split("\n").reduce((n, part) => n + Math.max(1, Math.ceil(part.length / (width * 0.95))), 0);

  function draw(book, data, records, images, addImage) {
    const view = read(data, records);
    const sheet = book.addWorksheet("Research Creative", { views: [{ showGridLines: false }], pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    WIDTHS.forEach((width, i) => { sheet.getColumn(i + 1).width = width; });
    let row = 0;
    // cells: [cột đầu, cột cuối, nội dung, kiểu riêng]. Chiều cao theo ô dài nhất.
    function add(cells, { height = 24, border = BORDER, background } = {}) {
      row += 1;
      let tall = height;
      for (const [from, to, value, style = {}] of cells) {
        for (let c = from; c <= to; c++) Object.assign(sheet.getCell(row, c), { border, ...(background && { fill: fill(background) }), ...(style.fill && { fill: fill(style.fill) }) });
        const cell = sheet.getCell(row, from);
        cell.value = value;
        cell.font = { name: FONT, size: 10, color: { argb: INK }, ...style.font };
        cell.alignment = { vertical: "middle", horizontal: style.center ? "center" : "left", indent: style.center ? 0 : 1, wrapText: true };
        if (to > from) sheet.mergeCells(row, from, row, to);
        const width = WIDTHS.slice(from - 1, to).reduce((a, b) => a + b, 0), points = style.font?.size || 10;
        tall = Math.max(tall, linesIn(value, width * 10 / points) * points * 1.4 + 10);
      }
      sheet.getRow(row).height = Math.min(409, tall);
      return row;
    }
    const gap = () => { row += 1; sheet.getRow(row).height = 14; };
    const section = (title, hint) => { gap(); add([[1, LAST, rich(run(title, { bold: true, color: WHITE, size: 13 }), hint && run(`   ${hint}`, { color: "FFD6E0EC" }))]], { height: 30, background: NAVY }); };
    const head = (cells) => add(cells.map(([from, to, text]) => [from, to, text, { center: true, font: { bold: true, color: { argb: NAVY } } }]), { background: "FFE5ECF4", height: 22 });
    const empty = (text) => add([[1, LAST, text, { font: { italic: true, color: { argb: SOFT } } }]], { background: GREY });
    const missing = { center: true, font: { color: { argb: SOFT } } }, number = { center: true, font: { bold: true, size: 13 } };
    const picture = (record, at, box) => { const image = record && images.get(record.image); if (image) addImage(book, sheet, image, at, 2, box); return Boolean(image); };
    const refRow = (record, cells, box = REF_BOX) => { const at = add([[2, 2, "", { center: true }], ...cells], { height: images.get(record?.image) ? box.height * 0.75 + 9 : 48 }); if (!picture(record, at, box)) sheet.getCell(at, 2).value = "Chưa có ảnh"; return at; };
    const linkTo = (at, record) => { if (record?.onl) Object.assign(sheet.getCell(at, LAST), { value: { text: `${record.name}\nXem mẫu trên SocialPeta`, hyperlink: record.onl }, font: { name: FONT, size: 10, underline: true, color: { argb: "FF1A56DB" } } }); };

    // Đầu trang: 4 ô trả lời làm bao nhiêu, game nào, hướng nào, tuần sau ra sao.
    const end = new Date(view.monday); end.setDate(end.getDate() + 6);
    const day = (date) => `${date.getDate()}/${date.getMonth() + 1}`;
    add([[1, LAST, rich(run(`KẾ HOẠCH CREATIVE ${data.label.toUpperCase()}`, { bold: true, color: WHITE, size: 18 }), run(`   ${day(view.monday)} đến ${day(end)}${data.userName ? ` · ${data.userName}` : ""}`, { color: "FFD6E0EC", size: 11 }))]], { height: 42, background: NAVY });
    const tiles = [[1, 2, GREEN], [3, 3, AMBER], [4, 4, BLUE], [5, LAST, GREY]], planned = view.thisWeek.filter((g) => g.plan);
    const content = [
      ["TUẦN NÀY LÀM", planned.length ? `${total(view.quantity)} creative` : "Chưa chốt số lượng", planned.length ? amount(view.quantity) : "Cần lập Creative Order", 20],
      ["GAME", view.thisWeek.length ? `${view.thisWeek.length} game` : "Chưa chọn game", view.thisWeek.map((g) => g.game + g.tag).join(", "), 20],
      ["HƯỚNG CHÍNH", view.main?.name || view.directions[0]?.title || "Chưa có hướng", view.main?.game || "", 13],
      [`TUẦN SAU${view.nextSure ? "" : " (DỰ KIẾN)"}`, view.next[0]?.items[0].name || "Chưa có dự định", total(view.nextQuantity) ? `${view.nextSure ? "" : "Khoảng "}${amount(view.nextQuantity)}` : "", 13]
    ];
    const tile = (pick, height) => add(tiles.map(([from, to, color], i) => { const [value, font] = pick(content[i]); return [from, to, value, { fill: color, center: true, font }]; }), { height, border: {} });
    tile((c) => [c[0], { bold: true, size: 9, color: { argb: SOFT } }], 22);
    tile((c) => [c[1], { bold: true, size: c[3], color: { argb: NAVY } }], 40);
    tile((c) => [c[2], { bold: true }], 24);

    section("1. TUẦN NÀY LÀM GÌ");
    if (view.thisWeek.length) head([[1, 1, "Pack"], [2, 3, "Làm gì"], [4, 4, "3 giây đầu"], [5, 5, "Video"], [6, 6, "PLA"], [7, 7, "Deadline"], [8, 8, "Người làm"]]);
    else empty("Chưa lập Creative Order. Lập xong rồi xuất lại, phần này tự đầy.");
    for (const { game, tag, plan } of view.thisWeek) {
      if (!plan) { add([[1, LAST, rich(run(game + tag, { bold: true, size: 11 }), run("   Chưa lập kế hoạch"))]], { background: RED }); continue; }
      const goal = plain(plan.goals ? plan.goals[0] : plan.goal);
      add([[1, LAST, rich(run(`${game}${tag}: ${amount(plan.quantity)}`, { bold: true, size: 11 }), goal && run(`\nMục tiêu: ${goal}`))]], { background: AMBER, height: 28 });
      const [, month, date] = (plan.deadline || "").split("-"), deadline = date ? `${Number(date)}/${Number(month)}` : "";
      plan.packs.forEach((p, i) => add([
        [1, 1, `Pack ${i + 1}`, { center: true, font: { bold: true } }],
        [2, 3, rich(run(plain(p.name), { bold: true, size: 11 }), p.detail && run(`\n${plain(p.detail)}`), p.different && run(`\nKhác tuần trước: ${plain(p.different)}`, { bold: true, color: "FF166534" }), p.items?.length && run(`\nVí dụ: ${p.items.slice(0, 2).map(plain).join("; ")}`, { color: SOFT }))],
        [4, 4, plain(p.hook)], ...(share(plan, p) ? [[5, 5, share(plan, p).video, number], [6, 6, share(plan, p).pla, number]] : [[5, 6, "Chưa chia", missing]]),
        [7, 7, deadline || "Chưa có", deadline ? { center: true, font: { bold: true } } : missing], [8, 8, plan.people || "Chưa có", plan.people ? { center: true } : missing]
      ], { height: 44 }));
    }
    if (planned.length) add([[1, 4, "TỔNG", { font: { bold: true, size: 12 } }], [5, 5, view.quantity.video, number], [6, 6, view.quantity.pla, number], [7, LAST, `${total(view.quantity)} creative`, { font: { bold: true, size: 12 } }]], { background: GREEN, height: 28 });

    section("2. VÌ SAO CHỌN HƯỚNG NÀY", "Rút ra từ creative đối thủ");
    if (view.directions.length) head([[1, 1, "Mức tin"], [2, 2, "Mẫu"], [3, 3, "Hướng và cách làm"], [4, 4, "Vì sao"], [5, 7, "Số của mẫu"], [8, 8, "Link"]]);
    else empty("Chưa có hướng nào. Mở Research thị trường, bấm AI chọn hướng đánh.");
    for (const d of view.directions) linkTo(refRow(d.record, [
      [1, 1, d.record?.again ? "MẪU CŨ VẪN MẠNH" : d.strong ? "CÓ TÍN HIỆU" : "CHỈ HỌC VISUAL", { center: true, fill: d.strong ? GREEN : GREY, font: { bold: true } }],
      [3, 3, rich(run(d.title, { bold: true, size: 11 }), run(`\n${d.make}`), d.different && run(`\nKhác tuần trước: ${d.different}`, { bold: true, color: "FF166534" }))], [4, 4, d.why], [5, 7, d.proof], [8, 8, d.record?.name || "", { center: true }]
    ]), d.record);

    section(`3. DỰ ĐỊNH ${view.nextLabel.toUpperCase()}`, view.nextSure ? "Đã lên plan" : "Dự kiến, chốt lại khi có số tuần này");
    if (view.next.length) head([[1, 1, "Game"], [2, 4, "Dự định làm"], [5, LAST, "Làm khi"]]);
    else empty("Chưa có dự định. Lập Creative Order cho tuần này trước.");
    for (const { game, sure, quantity, items } of view.next) {
      const start = row + 1;
      items.forEach((item, i) => add([
        [1, 1, i ? "" : rich(run(game, { bold: true, size: 11 }), quantity && run(`\n${sure ? "" : "khoảng "}${amount(quantity)}`)), { center: true, fill: BLUE }],
        [2, 4, item.pack ? rich(run(item.name, { bold: true }), run(`   ${amount(item.pack)}`)) : rich(run(item.name, { bold: true }))], [5, LAST, item.when]
      ], { height: items.length === 1 ? 46 : 30 }));
      if (row > start) sheet.mergeCells(start, 1, row, 1);
    }

    if (view.notes.length) {
      section("4. CẦN DUYỆT HOẶC CHUẨN BỊ");
      for (const { game, text } of view.notes) add([[1, 1, game, { center: true, font: { bold: true } }], [2, LAST, text]], { background: "FFFFFBE6" });
    }

    section(`${view.notes.length ? 5 : 4}. ĐỐI THỦ ĐANG LÀM GÌ`, data.stale ? "Bảng của tuần cũ, cần research lại" : "Số từng mẫu nằm ở tab Chi tiết đối thủ");
    head([[1, 1, "Đối thủ"], [2, 2, "Mẫu mạnh nhất"], [3, 4, "Điều rút ra"], [5, 5, "Số mẫu"], [6, 6, "Còn chạy"], [7, 7, "Imp mỗi ngày"], [8, 8, "Link"]]);
    for (const r of view.rivals) {
      const at = refRow(r.best, [
        [1, 1, rich(run(r.name, { bold: true }), r.forGames.length && run(`\n${r.forGames.join(", ")}`, { color: SOFT, size: 9 })), { center: true }],
        [3, 4, r.points.length ? rich(...r.points.flatMap((p, i) => [run(`${i ? "\n" : ""}${p.section}: `, { bold: true }), run(p.text)])) : "AI chưa phân tích đối thủ này"],
        [5, 5, r.count, number], [6, 6, r.running, { ...number, fill: r.running ? GREEN : GREY }], [7, 7, r.best.perDay, number], [8, 8, r.best.name, { center: true }]
      ], SMALL_BOX);
      sheet.getCell(at, 7).numFmt = "#,##0";
      linkTo(at, r.best);
    }
    gap();
    add([[1, LAST, "Impression là số SocialPeta ước tính, chỉ để so các mẫu với nhau. Hướng làm và nhận định do AI gợi ý, người lập kế hoạch đọc lại trước khi gửi.", { font: { italic: true, size: 9, color: { argb: SOFT } } }]], { border: {} });
  }

  const COLOR = { INK, SOFT, NAVY, AMBER, GREEN, BLUE, GREY, RED, HOOK: "FFB45309", DIFFERENT: "FF166534" };
  return { read, draw, run, rich, plain, amount, share, linesIn, COLOR };
})();
