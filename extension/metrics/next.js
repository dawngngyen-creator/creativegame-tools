// Dữ liệu cho bảng có ảnh và cho AI, cùng phần kiểm lại câu trả lời của AI. Không đụng tới trang nên kiểm thử được.
(() => {
  const C = globalThis.MgisCore;
  const OTHER_GAME = "Game khác"; // theme tìm được nhưng game chưa có trong “Sửa game”
  const SIGNALS = ["good", "potential", "leanHigh"];
  const LABEL = { playable: "Playable", video: "Video" };
  const MAX_SHOTS = 40, MAX_AI_IMAGES = 8, MAX_OWN = 40, MAX_COMPETITORS = 40;
  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

  const shotRows = (report) => report.rows.filter((r) => r.impr).sort((a, b) => b.impr - a.impr).slice(0, MAX_SHOTS);

  // Creative có tín hiệu trước, thêm hai creative CTR thấp để AI thấy khác biệt.
  function aiRows(report) {
    const pick = (verdicts) => report.rows.filter((r) => verdicts.includes(r.verdict));
    const signals = SIGNALS.flatMap((v) => pick([v]).sort((a, b) => b.impr - a.impr));
    return [...signals.slice(0, MAX_AI_IMAGES - 2), ...pick(["weak"]).slice(0, 2)];
  }

  // ---------- Báo cáo creative: tab riêng, cùng kiểu với Research Creative ----------
  const REPORT_COLUMNS = [
    { key: "week", group: "Tuần", width: 12 }, { key: "game", group: "Game", width: 14 }, { key: "theme", group: "Theme", width: 18 },
    { key: "ref", group: "REF", width: 21 }, { key: "name", group: "Tên file", width: 32 }, { key: "type", group: "Loại", width: 11 },
    { key: "impr", group: "Chỉ số Axon", title: "Impression", width: 13 }, { key: "clicks", group: "Chỉ số Axon", title: "Clicks", width: 10 },
    { key: "ctr", group: "Chỉ số Axon", title: "CTR", width: 9 }, { key: "trend", group: "Chỉ số Axon", title: "So với tuần trước", width: 24 },
    { key: "verdict", group: "Đánh giá", width: 13 }, { key: "remark", group: "Phân tích", title: "Nhận xét", width: 38 },
    { key: "action", group: "Phân tích", title: "Hướng tiếp theo", width: 38 }, { key: "link", group: "Link", width: 14 }, { key: "note", group: "Note", width: 24 }
  ];
  const ACTION = {
    good: "Làm thêm variant: giữ theme, đổi một yếu tố (hook, độ khó hoặc màu).", potential: "Theo dõi thêm, chuẩn bị sẵn 1–2 variant cùng theme.",
    average: "Giữ chạy, chưa cần làm thêm.", weak: "Dừng làm thêm theme này. Xem ROAS trước khi tắt.", leanHigh: "Chờ thêm số, xem lại sau vài ngày.",
    leanLow: "Chờ thêm số, chưa tắt vội.", thin: "Chờ thêm số.", idle: "Kiểm tra vì sao chưa chạy.", alone: "Xem số trực tiếp, chưa kết luận được cao hay thấp."
  };

  function remark(r, benchmark) {
    if (r.verdict === "thin") return "Số còn quá ít để so sánh.";
    if (benchmark === null) return `CTR ${C.pct(r.ctr)}. Chưa đủ file cùng loại để có mức so sánh.`;
    const compared = `CTR ${C.pct(r.ctr)}, mức giữa của game là ${C.pct(benchmark)}`;
    return { good: `${compared}. Cao hơn rõ, số đã đủ chắc.`, potential: `${compared}. Cao hơn rõ dù mới chạy ít.`, average: `${compared}. Chênh lệch chưa rõ.`,
      weak: `${compared}. Thấp hơn rõ.`, leanHigh: `${compared}. Đang nghiêng về cao, số còn ít.`, leanLow: `${compared}. Đang nghiêng về thấp, số còn ít.` }[r.verdict];
  }

  // Bản gọn của báo cáo một game để lưu theo tuần và xuất file. Creative chưa chạy chỉ được đếm.
  function snapshot(report, { images = {}, urls = {} }, next, codes) {
    const rows = report.rows.filter((r) => r.impr).map((r) => ({ id: r.id, type: r.type, theme: C.themeOf(r.name, codes), name: C.short(r.name), impr: r.impr, clicks: r.clicks, ctr: r.ctr, prev: r.prev, verdict: r.verdict, url: urls[r.id] || "", image: images[r.id] || "" }));
    const follow = Object.fromEntries((next?.follow || []).flatMap((f) => f.based_on.map((r) => [r.id, `Follow: ${f.title}. Đổi để test: ${f.change}`])));
    return { game: report.game, mine: report.mine, rangeLabel: report.rangeLabel, updated: report.updated, groups: report.groups, idle: report.rows.length - rows.length, missing: report.missing, rows, follow, next: next && { follow: next.follow, research: next.research, avoid: next.avoid } };
  }

  function reportGroups(report) {
    return ["playable", "video"].map((type) => {
      const g = report.groups[type], rows = report.rows.filter((r) => r.type === type);
      const middle = g.benchmark === null ? "chưa đủ file để có mức giữa" : `CTR mức giữa của game ${C.pct(g.benchmark)}`;
      return { type, rows, banner: `${report.game} · ${LABEL[type]}${report.mine ? " của tôi" : ""} · ${report.rangeLabel}: ${rows.length} creative có chạy, ${C.num(g.impr)} impression, CTR ${C.pct(g.ctr)}, ${middle}` };
    }).filter(({ rows }) => rows.length);
  }

  function reportCells(r, report, week) {
    const change = r.prev && r.prev.impr ? `Impr. ${C.num(r.prev.impr)} → ${C.num(r.impr)}\nCTR ${C.pct(r.prev.ctr)} → ${C.pct(r.ctr)}` : "Chưa có số để so";
    return { week, game: report.game, theme: r.theme, ref: "", name: r.name, type: LABEL[r.type], impr: r.impr, clicks: r.clicks, ctr: r.ctr, trend: change, verdict: C.VERDICTS[r.verdict],
      remark: remark(r, report.groups[r.type].benchmark), action: report.follow[r.id] || ACTION[r.verdict], link: r.url, note: "" };
  }

  function reportHtml(report, week) {
    const td = (content, style = "", attrs = "") => `<td ${attrs} style="border:1px solid #dce4ec;vertical-align:top;white-space:pre-wrap;font-family:Arial;font-size:10pt;${style}">${content}</td>`;
    const safe = (v) => esc(/^[=+@-]/.test(v) ? `'${v}` : v).replace(/\n/g, "<br>"), HEAD = "font-weight:bold;background-color:#1f3a5f;color:#ffffff;";
    const cell = (cells, r) => ({ key }) => key === "ref" ? td(r.image ? `<img src="${esc(r.image)}" width="118" alt="">` : "")
      : key === "link" ? td(r.url ? `<a href="${esc(r.url)}">Mở file gốc</a>` : "") : key === "ctr" ? td(C.pct(r.ctr)) : td(typeof cells[key] === "number" ? cells[key] : safe(cells[key]));
    const body = reportGroups(report).flatMap(({ banner, rows }) => [td(safe(banner), "font-weight:bold;background-color:#ffe8b3;", `colspan="${REPORT_COLUMNS.length}"`),
      ...rows.map((r) => REPORT_COLUMNS.map(cell(reportCells(r, report, week), r)).join(""))]);
    return `<meta charset="utf-8"><table><tbody><tr>${REPORT_COLUMNS.map((c) => td(c.title || c.group, HEAD)).join("")}</tr>${body.map((r) => `<tr>${r}</tr>`).join("")}</tbody></table>`;
  }

  // stored: dữ liệu của phần Research trong cùng extension.
  function aiInput(report, stored) {
    const records = [...(stored.saved || []), ...(stored.run?.records || [])];
    const unique = [...new Map(records.map((r) => [r.adKey, r])).values()].sort((a, b) => Boolean(b.note) - Boolean(a.note) || b.impression - a.impression).slice(0, MAX_COMPETITORS);
    const day = (seconds) => seconds ? new Date(seconds * 1000).toLocaleDateString("sv-SE") : "";
    return {
      game: report.game, range: report.rangeLabel, median_ctr: Object.fromEntries(Object.entries(report.groups).map(([t, g]) => [t, g.benchmark === null ? "chưa đủ dữ liệu" : C.pct(g.benchmark)])),
      own: [...report.rows].filter((r) => r.impr).sort((a, b) => b.impr - a.impr).slice(0, MAX_OWN)
        .map((r) => ({ id: r.id, name: C.short(r.name), type: r.type, impressions: r.impr, ctr: C.pct(r.ctr), label: C.VERDICTS[r.verdict] })),
      competitors: unique.map((r) => ({ app: r.name, format: r.media, content: r.content, gameplay: r.gameplay, art: r.artStyle, note: String(r.note || "").slice(0, 300), impressions: r.impression, days: r.days, last_seen: day(r.lastSeen) })),
      market_directions: Object.entries(stored.directions || {}).sort(([a], [b]) => b.localeCompare(a)).slice(0, 1).flatMap(([, items]) => items.map(({ title, why, make, strong, proof }) => ({ title, why, make, signal: strong ? "có tín hiệu" : "chỉ tham khảo visual", numbers: proof }))),
      competitor_summaries: Object.values(stored.summaries || {}).slice(0, 10),
      known_apps: [...new Set([...(stored.recentApps || []), ...(stored.apps || []), ...unique].map((a) => a.name).filter(Boolean))].slice(0, 30)
    };
  }

  // Bỏ ID và tên app mà AI tự nghĩ ra; hướng "follow" không còn creative nào làm căn cứ thì bỏ hẳn.
  function checkAnswer(answer, input) {
    const own = new Map(input.own.map((r) => [String(r.id), r])), apps = new Set(input.known_apps);
    const follow = (answer.follow || []).map((f) => ({ ...f, based_on: (f.based_on || []).map((id) => own.get(String(id).match(/\d+/)?.[0])).filter(Boolean) })).filter((f) => f.based_on.length).slice(0, 3);
    const research = (answer.research || []).map((r) => ({ ...r, apps: (r.apps || []).filter((a) => apps.has(a)), keywords: r.keywords || [] })).slice(0, 3);
    if (!follow.length && !research.length) throw new Error("AI chưa đưa ra được hướng nào dùng được. Bấm lại để thử lần nữa.");
    return { follow, research, avoid: (answer.avoid || []).slice(0, 2) };
  }

  // Dạng [nhãn, nội dung] dùng chung cho Excel và bản copy chữ.
  function toLines(next) {
    const own = (f) => f.based_on.map((r) => `${r.name} (${C.num(r.impressions)} impr, CTR ${r.ctr}, ${r.label})`).join("; ");
    return [
      ...next.follow.flatMap((f, i) => [[`FOLLOW ${i + 1}`, f.title], ["Dựa trên", own(f)], ["Vì sao", f.evidence], ["Giữ", f.keep], ["Đổi để test", f.change], ["Hook 3s", f.hook], ["Biến thể", (f.variants || []).join("\n")]]),
      ...next.research.flatMap((r, i) => [[`RESEARCH ${i + 1}`, r.question], ["Căn cứ", r.evidence], ["App nên xem", r.apps.join(", ") || "Chưa có app nào trong danh sách của bạn"], ["Từ khoá", r.keywords.join(", ")], ["Để ý", r.look_for]]),
      ...next.avoid.map((text) => ["Nên tránh", text])
    ];
  }

  // ---------- Kế hoạch tuần: đúng 11 cột của tab Creative Order (cột Concept đang ẩn trong sheet nhưng vẫn phải giữ chỗ) ----------
  const PLAN_HEAD = ["Date", "Game", "Mục tiêu", "Chiến lược", "Số lượng", "Concept", "Creative Confirm", "Creative Idea", "Tình trạng", "Est Deadline", "Note"];

  function monday(date, weeksAhead = 0) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() - (date.getDay() + 6) % 7 + weeksAhead * 7);
  }
  // Tuần thứ mấy trong tháng, tính theo ngày thứ Hai: 14/12/2026 là "Tuần 3/12".
  function weekLabel(start) {
    const first = (new Date(start.getFullYear(), start.getMonth(), 1).getDay() + 6) % 7;
    return `Tuần ${Math.floor((start.getDate() + first - 1) / 7) + 1}/${start.getMonth() + 1}`;
  }

  const clean = (items) => (items || []).map((t) => String(t).replace(/^\s*[-•]\s*/, "").trim()).filter(Boolean);

  // Số lượng luôn lấy theo người dùng nhập; AI chia pack sai tổng thì bỏ phần chia chứ không sửa hộ.
  function checkPlan(answer, { goal, quantity }) {
    const packs = (answer.packs || []).filter((p) => p.name).slice(0, 4), strategy = clean(answer.strategy).slice(0, 4);
    if (!packs.length || !strategy.length) throw new Error("AI chưa lập được kế hoạch dùng được. Bấm lại để thử lần nữa.");
    const total = (key) => packs.reduce((sum, p) => sum + (Number(p[key]) || 0), 0);
    const split = total("video") === quantity.video && total("pla") === quantity.pla;
    return { goal: goal || answer.goal || "", strategy, quantity, split, packs: packs.map(({ name, detail, why, video, pla }) => ({ name, detail, why, video, pla })), note: clean(answer.note).slice(0, 2) };
  }

  const bullets = (items) => items.map((t) => `- ${t}`).join("\n");
  function planCells(game, p) {
    const pack = (k, i) => `- Pack ${i + 1}${p.split ? ` (${k.pla} PLA + ${k.video} Video)` : ""}: ${k.name}${k.detail ? `. ${k.detail}` : ""}`;
    return [game, p.goal, bullets(p.strategy), `- Video: ${p.quantity.video}\n- PLA: ${p.quantity.pla}`, "", p.packs.map(pack).join("\n"), "", "Pending", "", bullets(p.note)];
  }

  // plans: { tên game: kế hoạch } của một tuần. Không kèm tiêu đề để dán tiếp vào bảng có sẵn.
  function planHtml(label, plans) {
    const rows = Object.entries(plans).map(([game, p]) => planCells(game, p));
    const td = (text, center, attrs = "") => `<td ${attrs} style="border:1px solid #000;vertical-align:middle;white-space:pre-wrap;font-family:Arial;font-size:10pt;${center ? "text-align:center;" : ""}">${esc(/^[=+@]/.test(text) ? `'${text}` : text).replace(/\n/g, "<br>")}</td>`;
    return `<meta charset="utf-8"><table><tbody>${rows.map((cells, i) => `<tr>${i ? "" : td(label, true, `rowspan="${rows.length}"`)}${cells.map((c, k) => td(c, [0, 6, 7, 8].includes(k))).join("")}</tr>`).join("")}</tbody></table>`;
  }
  function planTsv(label, plans) {
    // Ô bắt đầu bằng "-" phải thêm dấu nháy, nếu không Sheets hiểu thành công thức.
    const cell = (v) => `"${(/^[=+@-]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    return Object.entries(plans).map(([game, p], i) => [i ? "" : label, ...planCells(game, p)].map(cell).join("\t")).join("\n");
  }

  // ---------- 3 câu trả lời đầu tuần: { priority: tên game, "" là không có; order: thứ tự game cần làm; main: game pic chính } ----------
  const EMPTY_BRIEF = { priority: null, order: [], main: null };
  const briefReady = (b) => b.priority !== null && b.order.length > 0 && Boolean(b.main);
  // Game ưu tiên luôn đứng đầu; đổi ý thì game ưu tiên cũ rút khỏi danh sách.
  const setPriority = (b, name) => ({ ...b, priority: name, order: [name, ...b.order.filter((g) => g !== name && (g !== b.priority || g === b.main))] });
  // Pic chính mà chưa có trong danh sách thì chen ngay sau game ưu tiên. Đã xếp rồi thì giữ đúng chỗ người dùng xếp.
  const setMain = (b, name) => ({ ...b, main: name, order: b.order.includes(name) ? b.order : b.priority ? [b.priority, name, ...b.order.filter((g) => g !== b.priority)] : [name, ...b.order] });
  // Bỏ một game khỏi danh sách thì nó cũng thôi là ưu tiên hay pic chính, phải chọn lại.
  const toggleGame = (b, name) => !b.order.includes(name) ? { ...b, order: [...b.order, name] }
    : { priority: b.priority === name ? null : b.priority, main: b.main === name ? null : b.main, order: b.order.filter((g) => g !== name) };

  const needsBrief = (briefs, now = new Date()) => now.getDay() === 1 && !briefs?.[monday(now).toLocaleDateString("sv-SE")]; // chỉ nhắc vào thứ 2

  const rankGames = (names, brief) => { const order = brief?.order || [], at = (n) => order.includes(n) ? order.indexOf(n) : order.length; return [...names].sort((a, b) => at(a) - at(b)); };
  const rankPlans = (plans, brief) => Object.fromEntries(rankGames(Object.keys(plans), brief).map((game) => [game, plans[game]]));
  // Game đã chốt cho tuần mà chưa làm. Game gõ thêm nhưng chưa khai trong “Sửa game” thì chưa đọc số được nên không tính.
  const briefLeft = (brief, configured, done) => (brief?.order || []).filter((game) => configured.includes(game) && !done.includes(game));
  const briefTag = (game, brief) => { const tags = [brief?.priority === game && "ưu tiên", brief?.main === game && "bạn pic chính"].filter(Boolean); return tags.length ? ` (${tags.join(", ")})` : ""; };
  const briefFocus = (game, brief) => brief ? { is_priority: brief.priority === game, is_main: brief.main === game, rank: brief.order.indexOf(game) + 1 || null, games_this_week: brief.order.length } : null;

  globalThis.MgisNext = { needsBrief, EMPTY_BRIEF, briefReady, setPriority, setMain, toggleGame, rankGames, rankPlans, briefLeft, briefTag, briefFocus, OTHER_GAME, PLAN_HEAD, monday, weekLabel, checkPlan, planCells, planHtml, planTsv, shotRows, aiRows, REPORT_COLUMNS, snapshot, reportGroups, reportCells, reportHtml, aiInput, checkAnswer, toLines };
})();
