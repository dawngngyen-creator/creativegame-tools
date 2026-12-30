// Dữ liệu cho bảng có ảnh và cho AI, cùng phần kiểm lại câu trả lời của AI. Không đụng tới trang nên kiểm thử được.
(() => {
  const C = globalThis.MgisCore;
  const OTHER_GAME = "Game khác"; // theme tìm được nhưng game chưa có trong “Sửa game”
  const SIGNALS = ["good", "potential", "leanHigh"];
  const LABEL = { playable: "Playable", video: "Video" };
  const MAX_SHOTS = 40, MAX_AI_IMAGES = 8, MAX_OWN = 40, MAX_COMPETITORS = 40;
  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

  // Mỗi theme chụp file chạy nhiều nhất trước để theme nào cũng có ảnh, còn chỗ mới chụp file dự phòng.
  function shotRows(report, codes) {
    const rows = report.rows.filter((r) => r.impr).sort((a, b) => b.impr - a.impr), seen = new Set(), first = [], rest = [];
    for (const r of rows) {
      const theme = C.themeOf(r.name, codes).toLowerCase();
      (seen.has(theme) ? rest : first).push(r);
      seen.add(theme);
    }
    return [...first, ...rest].slice(0, Math.max(MAX_SHOTS, first.length));
  }

  // Creative có tín hiệu trước, thêm hai creative CTR thấp để AI thấy khác biệt.
  function aiRows(report) {
    const pick = (verdicts) => report.rows.filter((r) => verdicts.includes(r.verdict));
    const signals = SIGNALS.flatMap((v) => pick([v]).sort((a, b) => b.impr - a.impr));
    return [...signals.slice(0, MAX_AI_IMAGES - 2), ...pick(["weak"]).slice(0, 2)];
  }

  // ---------- Báo cáo creative: mỗi theme một dòng, Playable và Video nằm cạnh nhau ----------
  const REPORT_COLUMNS = [
    { key: "week", group: "Tuần", width: 12 }, { key: "game", group: "Game", width: 14 }, { key: "theme", group: "Theme", width: 18 }, { key: "ref", group: "REF", width: 21 },
    { key: "playableImpr", group: "Playable", title: "Impression", width: 12 }, { key: "playableCtr", group: "Playable", title: "CTR", width: 9 }, { key: "playableVerdict", group: "Playable", title: "Đánh giá", width: 13 },
    { key: "videoImpr", group: "Video", title: "Impression", width: 12 }, { key: "videoCtr", group: "Video", title: "CTR", width: 9 }, { key: "videoVerdict", group: "Video", title: "Đánh giá", width: 13 },
    { key: "trend", group: "So với tuần trước", width: 26 }, { key: "remark", group: "Phân tích", title: "Nhận xét", width: 34 }, { key: "action", group: "Phân tích", title: "Hướng tiếp theo", width: 46 },
    { key: "link", group: "File chạy nhiều nhất", width: 30 }, { key: "note", group: "Note", width: 24 }
  ];
  const TYPES = ["playable", "video"], WINS = ["good", "potential"];

  // Gộp các file cùng theme (bản 30s, 60s, bản D1, D2) rồi mới đánh giá, vì nhiều file nhỏ cộng lại mới đủ số.
  function themesOf(report) {
    const themes = new Map();
    for (const r of report.rows) themes.set(r.theme.toLowerCase(), [...(themes.get(r.theme.toLowerCase()) || []), r]);
    return [...themes.values()].map((rows) => {
      rows.sort((a, b) => b.impr - a.impr);
      const parts = Object.fromEntries(TYPES.map((type) => [type, rows.filter((r) => r.type === type)]).filter(([, list]) => list.length).map(([type, list]) => {
        const add = (items) => { const impr = items.reduce((n, r) => n + r.impr, 0), clicks = items.reduce((n, r) => n + r.clicks, 0); return { impr, clicks, ctr: impr ? clicks / impr : 0 }; };
        const total = add(list), before = list.map((r) => r.prev).filter((p) => p?.impr);
        // Chỉ so khi mọi file đang chạy đều có số cũ, nếu không thì tăng giảm chỉ là do thêm file.
        return [type, { ...total, files: list.length, verdict: list.length === 1 ? list[0].verdict : C.classify(total, report.groups[type].benchmark), prev: before.length === list.length ? add(before.map((p) => ({ impr: p.impr, clicks: p.clicks ?? p.impr * p.ctr }))) : null }];
      }));
      return { theme: rows[0].theme, rows, parts, impr: rows.reduce((n, r) => n + r.impr, 0), follow: rows.map((r) => report.follow[r.id]).find(Boolean) };
    });
  }

  const typesWith = (parts, verdicts) => TYPES.filter((type) => parts[type] && verdicts.includes(parts[type].verdict)).map((type) => LABEL[type]).join(" và ");

  function remark(parts, groups) {
    return TYPES.filter((type) => parts[type]).map((type) => {
      const { ctr, verdict } = parts[type], middle = groups[type].benchmark;
      if (verdict === "thin") return `${LABEL[type]}: số còn quá ít.`;
      if (!middle) return `${LABEL[type]}: chưa đủ file để có mức so sánh.`;
      if (verdict === "average") return `${LABEL[type]}: CTR ngang mức giữa.`;
      const gap = Math.round((ctr / middle - 1) * 100);
      return `${LABEL[type]}: CTR ${gap ? `${gap > 0 ? "cao" : "thấp"} hơn mức giữa ${Math.abs(gap)}%` : "bằng mức giữa"}${verdict === "good" || verdict === "weak" ? "" : ", số chưa chắc"}.`;
    }).join("\n");
  }

  function actionOf(parts) {
    const good = typesWith(parts, ["good"]), hopeful = typesWith(parts, ["potential"]), weak = typesWith(parts, ["weak"]), rising = typesWith(parts, ["leanHigh"]);
    return [good && `Làm thêm ${good}: giữ theme, đổi một yếu tố (hook, độ khó hoặc màu).`, hopeful && `Chuẩn bị 1–2 variant ${hopeful}, chờ thêm số rồi mới tăng.`,
      weak && (good || hopeful ? `Tạm dừng ${weak}, đổi hook 3s đầu rồi thử lại.` : `Dừng làm thêm ${weak}. Xem ROAS trước khi tắt.`),
      rising && `Theo dõi ${rising}: CTR đang cao, thêm số mà vẫn cao thì làm variant.`].filter(Boolean).join("\n") || "Giữ chạy, chưa cần làm thêm.";
  }

  // Bản gọn của báo cáo một game để lưu theo tuần và xuất file. Creative chưa chạy chỉ được đếm.
  function snapshot(report, { images = {}, urls = {} }, next, codes) {
    const rows = report.rows.filter((r) => r.impr).map((r) => ({ id: r.id, type: r.type, theme: C.themeOf(r.name, codes), name: C.short(r.name), impr: r.impr, clicks: r.clicks, ctr: r.ctr, prev: r.prev, verdict: r.verdict, url: urls[r.id] || "", image: images[r.id] || "" }));
    const follow = Object.fromEntries((next?.follow || []).flatMap((f) => f.based_on.map((r) => [r.id, `Follow: ${f.title}. Đổi để test: ${f.change}`])));
    return { game: report.game, mine: report.mine, rangeLabel: report.rangeLabel, updated: report.updated, groups: report.groups, idle: report.rows.length - rows.length, missing: report.missing, rows, follow, next: next && { follow: next.follow, research: next.research, avoid: next.avoid } };
  }

  // Số click nhiều hơn (hoặc ít hơn) so với khi theme chỉ đạt mức giữa: CTR cao và chạy nhiều thì đứng trước.
  const extraClicks = (t, groups) => Object.entries(t.parts).reduce((n, [type, p]) => n + (groups[type].benchmark ? p.clicks - p.impr * groups[type].benchmark : 0), 0);

  // Các khối của bảng, số cao đứng trước. Theme nào cũng có ảnh, nhận xét và hướng tiếp theo.
  function reportBlocks(report, week) {
    const themes = themesOf(report).sort((a, b) => extraClicks(b, report.groups) - extraClicks(a, report.groups)), told = new Map();
    const has = (t, verdicts) => Object.values(t.parts).some((p) => verdicts.includes(p.verdict));
    const groupOf = (t) => has(t, WINS) || t.follow ? "win" : has(t, ["weak"]) ? "weak" : has(t, ["leanHigh"]) ? "rising" : Object.values(t.parts).every((p) => p.verdict === "thin") ? "thin" : "normal";
    const toRow = (t) => {
      const cells = { week, game: report.game, theme: t.theme, ref: "", trend: "", remark: "", action: "", link: t.rows[0].name, note: "" };
      for (const type of TYPES) {
        const p = t.parts[type];
        Object.assign(cells, { [`${type}Impr`]: p ? p.impr : "", [`${type}Ctr`]: p ? p.ctr : "", [`${type}Verdict`]: p ? C.VERDICTS[p.verdict] : "" });
        if (p?.prev) cells.trend += `${cells.trend && "\n"}${LABEL[type]}: ${C.num(p.prev.impr)} → ${C.num(p.impr)}, CTR ${C.pct(p.prev.ctr)} → ${C.pct(p.ctr)}`;
      }
      cells.remark = remark(t.parts, report.groups);
      // Một hướng AI dùng cho nhiều theme thì chỉ viết đủ ở theme đầu.
      cells.action = !t.follow ? actionOf(t.parts) : told.has(t.follow) ? `Cùng hướng với ${told.get(t.follow)}.` : t.follow;
      if (t.follow && !told.has(t.follow)) told.set(t.follow, t.theme);
      const image = t.rows.find((r) => r.image)?.image || "";
      if (!image) cells.ref = "Chưa chụp được ảnh";
      return { cells, image, url: t.rows[0].url, verdicts: Object.fromEntries(Object.entries(t.parts).map(([type, p]) => [type, p.verdict])) };
    };
    const count = (type) => {
      const g = report.groups[type], files = report.rows.filter((r) => r.type === type).length;
      return files && `${LABEL[type]}: ${files} file, ${C.num(g.impr)} impression, CTR ${C.pct(g.ctr)}, ${g.benchmark === null ? "chưa đủ file để có mức giữa" : `mức giữa ${C.pct(g.benchmark)}`}`;
    };
    const block = (group, title) => {
      const rows = themes.filter((t) => groupOf(t) === group).map(toRow);
      return { kind: "sub", group, title: title(rows.length), rows };
    };
    return [
      { kind: "game", title: [`${report.game}${report.mine ? " · Creative của tôi" : ""} · ${report.rangeLabel}`, ...TYPES.map(count).filter(Boolean)].join("\n"), rows: [] },
      block("win", (n) => `Số tốt, nên làm tiếp (${n} theme)`),
      block("rising", (n) => `Đang cao, chờ thêm số (${n} theme): chưa đủ để kết luận, xem lại sau vài ngày`),
      block("normal", (n) => `Ngang mức giữa hoặc tạm thấp (${n} theme)`),
      block("weak", (n) => `CTR thấp, đã đủ số (${n} theme)`),
      block("thin", (n) => `Mới chạy, số quá ít (${n} theme)`)
    ].filter((b) => b.kind === "game" || b.rows.length);
  }

  function reportHtml(report, week) {
    const td = (content, style = "", attrs = "") => `<td ${attrs} style="border:1px solid #dce4ec;vertical-align:middle;white-space:pre-wrap;font-family:Arial;font-size:10pt;${style}">${content}</td>`;
    const safe = (v) => esc(/^[=+@-]/.test(v) ? `'${v}` : v).replace(/\n/g, "<br>"), HEAD = "font-weight:bold;background-color:#1f3a5f;color:#ffffff;", span = `colspan="${REPORT_COLUMNS.length}"`;
    const cell = ({ cells, image, url }, first, size) => ({ key }) => {
      const value = cells[key];
      if (key === "week" || key === "game") return first ? td(safe(value), "text-align:center;", `rowspan="${size}"`) : "";
      if (key === "ref") return td(image ? `<img src="${esc(image)}" width="118" alt="">` : safe(cells.ref));
      if (key === "link") return td(url ? `<a href="${esc(url)}">${esc(value)}</a>` : safe(value));
      return td(typeof value !== "number" ? safe(value) : key.endsWith("Ctr") ? C.pct(value) : value);
    };
    const body = reportBlocks(report, week).flatMap(({ kind, title, rows }) => [td(safe(title), `font-weight:bold;background-color:${kind === "game" ? "#ffe8b3" : "#eef0f3"};`, span),
      ...rows.map((r, i) => REPORT_COLUMNS.map(cell(r, i === 0, rows.length)).join(""))]);
    const heads = REPORT_COLUMNS.map((c) => td(TYPES.some((type) => LABEL[type] === c.group) ? `${c.group}: ${c.title}` : c.title || c.group, HEAD));
    return `<meta charset="utf-8"><table><tbody><tr>${heads.join("")}</tr>${body.map((r) => `<tr>${r}</tr>`).join("")}</tbody></table>`;
  }

  // stored: dữ liệu của phần Research trong cùng extension.
  function competitorsOf(stored) {
    const records = [...(stored.run?.records || []), ...(stored.saved || [])]; // mẫu có ở cả hai thì lấy bản trong bảng, đã có nhận xét
    return [...new Map(records.map((r) => [r.adKey, r])).values()].sort((a, b) => Boolean(b.note) - Boolean(a.note) || b.impression - a.impression).slice(0, MAX_COMPETITORS);
  }
  // Mẫu tham khảo đi kèm một pack: đủ để chèn ảnh và link vào Creative Order.
  const refOf = ({ adKey, name, media, image, off, onl }) => ({ id: adKey, name, media, image: image || "", off: off || "", onl: onl || "" });
  // Mã AI dùng để chỉ mẫu: C1, C2… là đối thủ, số là creative của team.
  const refsById = (report, stored) => Object.fromEntries([...competitorsOf(stored).map((r, i) => [`C${i + 1}`, refOf(r)]),
    ...report.rows.map((r) => [String(r.id), { own: true, id: String(r.id), name: C.short(r.name), media: r.type === "video" ? "Video" : "Playable", off: r.url || "" }])]);
  function aiInput(report, stored) {
    const unique = competitorsOf(stored);
    const day = (seconds) => seconds ? new Date(seconds * 1000).toLocaleDateString("sv-SE") : "";
    return {
      game: report.game, range: report.rangeLabel, median_ctr: Object.fromEntries(Object.entries(report.groups).map(([t, g]) => [t, g.benchmark === null ? "chưa đủ dữ liệu" : C.pct(g.benchmark)])),
      own: [...report.rows].filter((r) => r.impr).sort((a, b) => b.impr - a.impr).slice(0, MAX_OWN)
        .map((r) => ({ id: r.id, name: C.short(r.name), type: r.type, impressions: r.impr, ctr: C.pct(r.ctr), label: C.VERDICTS[r.verdict] })),
      competitors: unique.map((r, i) => ({ id: `C${i + 1}`, app: r.name, format: r.media, content: r.content, gameplay: r.gameplay, art: r.artStyle, note: String(r.note || "").slice(0, 300), impressions: r.impression, days: r.days, last_seen: day(r.lastSeen), ...(r.again && { still_strong: true }) })),
      market_directions: Object.entries(stored.directions || {}).sort(([a], [b]) => b.localeCompare(a)).slice(0, 1).flatMap(([, items]) => items.map(({ title, why, make, different, strong, proof }) => ({ title, why, make, different, signal: strong ? "có tín hiệu" : "chỉ tham khảo visual", numbers: proof }))),
      competitor_summaries: Object.values(stored.summaries || {}).slice(0, 10),
      known_apps: [...new Set([...(stored.recentApps || []), ...(stored.apps || []), ...unique].map((a) => a.name).filter(Boolean))].slice(0, 30)
    };
  }

  // Game chưa có số trên MGIS: báo cáo rỗng, và chỉ giữ dữ liệu Research của đối thủ game đó để AI không lấy nhầm game khác.
  const emptyReport = (game) => ({ game, rangeLabel: "chưa có số", groups: {}, rows: [] });
  function onlyRivals(stored, isRival) {
    const saved = (stored.saved || []).filter(isRival), records = (stored.run?.records || []).filter(isRival);
    const keys = new Set([...saved, ...records].map((r) => r.adKey)), apps = new Set([...saved, ...records].map((r) => r.game));
    return { ...stored, saved, run: { records }, apps: (stored.apps || []).filter(isRival), recentApps: [],
      summaries: Object.fromEntries(Object.entries(stored.summaries || {}).filter(([key]) => apps.has(key.slice(0, key.lastIndexOf("#"))))),
      directions: Object.fromEntries(Object.entries(stored.directions || {}).map(([week, items]) => [week, items.filter((d) => d.adKeys?.some((key) => keys.has(key)))])) };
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
  function checkPlan(answer, { goal, quantity, refs = {} }) {
    const packs = (answer.packs || []).filter((p) => p.name).slice(0, 4), strategy = clean(answer.strategy).slice(0, 5);
    if (!packs.length || !strategy.length) throw new Error("AI chưa lập được kế hoạch dùng được. Bấm lại để thử lần nữa.");
    const total = (key) => packs.reduce((sum, p) => sum + (Number(p[key]) || 0), 0);
    const split = total("video") === quantity.video && total("pla") === quantity.pla;
    const goals = [...new Set([goal, ...clean([].concat(answer.goal || []))].filter(Boolean))].slice(0, 3);
    return { goals, strategy, quantity, split, note: clean(answer.note).slice(0, 4),
      next: (answer.next_week || []).filter((n) => n?.name).slice(0, 3).map(({ name, when }) => ({ name, when: when || "" })),
      packs: packs.map(({ name, detail, why, video, pla, items, hook, different, purpose, samples }) => ({ name, detail, why, purpose: purpose || "", refs: [...new Set(samples || [])].map((id) => refs[String(id).replace(/^ID\s*/i, "")]).filter(Boolean).slice(0, 2), different: different || "", video, pla, items: clean(items).slice(0, 8), hook: hook || "" })) };
  }

  // Kế hoạch các tuần trước của một game, mới nhất trước, để AI không lặp lại. Dự định chỉ cần của tuần gần nhất.
  const PAST_PLANS = 8;
  const pastPlans = (plans, game, week) => Object.keys(plans).filter((key) => key < week && plans[key][game]?.packs).sort().reverse().slice(0, PAST_PLANS)
    .map((key, i) => { const p = plans[key][game]; return { week: weekLabel(new Date(`${key}T00:00:00`)), packs: p.packs.map(({ name, detail, items, hook }) => ({ name, detail, items, hook })), ...(!i && p.next?.length && { next: p.next }) }; });

  // Pack nào của kế hoạch mới trùng với tuần cũ: tên gần như nhau, cùng hook, hoặc từ nửa số ý tưởng trở lên giống hệt.
  const wordsOf = (text) => String(text || "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [], sameText = (a, b) => wordsOf(a).length > 0 && wordsOf(a).join(" ") === wordsOf(b).join(" ");
  function nearlySame(a, b) {
    const x = new Set(wordsOf(a)), y = new Set(wordsOf(b)), both = [...x].filter((w) => y.has(w)).length;
    return both > 0 && both / (x.size + y.size - both) >= 0.75;
  }
  function repeatedPacks(packs, past) {
    const olds = past.flatMap(({ week, packs: list }) => list.map((p) => ({ week, ...p })));
    return packs.map((p) => {
      const items = p.items || [];
      const old = olds.find((o) => nearlySame(p.name, o.name) || sameText(p.hook, o.hook) || (items.length > 0 && items.filter((t) => (o.items || []).some((u) => sameText(t, u))).length >= items.length / 2));
      return old && { name: p.name, same_as: old.name, week: old.week };
    }).filter(Boolean);
  }

  const bullets = (items) => items.map((t) => `- ${String(t).replace(/\*\*/g, "")}`).join("\n");
  const STATUSES = ["Pending", "Doing", "Done"];
  const shortDate = (key) => key ? `${Number(key.slice(8))}/${Number(key.slice(5, 7))}` : ""; // 2026-12-24 thành 24/12, đúng cách ghi trong sheet
  // Game đứng thứ mấy thì xong vào ngày đó, từ thứ 3 tới thứ 6. Người dùng sửa được.
  const defaultDeadline = (week, rank) => { const start = new Date(`${week}T00:00:00`); start.setDate(start.getDate() + Math.min(rank + 1, 4)); return start.toLocaleDateString("sv-SE"); };
  const peopleOf = (plans) => [...new Set(Object.values(plans).flatMap((games) => Object.values(games)).map((p) => p.people).filter(Boolean))];
  function planCells(game, p) {
    const pack = (k, i) => [`- Pack ${i + 1}${p.split ? ` (${k.pla} PLA + ${k.video} Video)` : ""}: ${k.name}${k.detail ? `. ${k.detail}` : ""}`, k.purpose && `   Mục đích: ${k.purpose}`,
      ...(k.items || []).map((t) => `   + ${t}`), k.hook && `   Hook 3s: ${k.hook}`, k.different && `   Khác tuần trước: ${k.different}`, k.why && `   Căn cứ: ${k.why}`].filter(Boolean).join("\n");
    // Kế hoạch lưu từ bản cũ chỉ có một câu mục tiêu.
    return [game, p.goals ? bullets(p.goals) : p.goal, bullets(p.strategy), `- Video: ${p.quantity.video}\n- PLA: ${p.quantity.pla}`, "", p.packs.map(pack).join("\n"), p.people || "", p.status || STATUSES[0], shortDate(p.deadline), bullets(p.note)];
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
  // Bản 2.6.8 bỏ hai game này khỏi danh sách. Chỉ dọn một lần cho mỗi máy, nên ai tự thêm lại sau đó thì vẫn giữ.
  // Chỉ đụng tới danh sách game và lựa chọn trong Research. Báo cáo, bảng Research, Creative Order, câu chốt với pet của người dùng giữ nguyên.
  const RETIRED = ["Bus Traffic", "Card Fall"];
  const RETIRED_APPS = ["Bus Traffic Fever!", "Bus Fever Party!", "Bus Crowd - Traffic Jam", "Catedrop: Card Puzzle", "Cardegory: Picture Sort Tiles", "Cardrop: Sort & Match"];
  function retire({ retired, games, rivals, settings, apps, knownApps }) {
    if (retired) return null;
    const keys = RETIRED_APPS.map((name) => knownApps?.[name]?.key), stays = (game) => !RETIRED.includes(game);
    return { retired: true,
      ...(games && { games: games.filter((g) => stays(g.name)) }),
      ...(rivals && { rivals: Object.fromEntries(Object.entries(rivals).filter(([game]) => stays(game))) }),
      ...(settings?.games && { settings: { ...settings, games: settings.games.filter(stays) } }),
      ...(apps && { apps: apps.filter((app) => !RETIRED_APPS.includes(app.name) && !keys.includes(app.key)) }) };
  }
  // Game đã bỏ mà người dùng không thêm lại: số cũ vẫn xem được nhưng không nhắc lập Creative Order nữa.
  const goneGames = (configured, rivals = {}) => RETIRED.filter((game) => !configured.includes(game) && !rivals[game]);
  // Game bị xoá khỏi danh sách thì câu trả lời nào đang chọn nó phải chọn lại.
  const dropGame = (b, name) => ({ priority: b.priority === name ? null : b.priority, main: b.main === name ? null : b.main, order: b.order.filter((g) => g !== name) });
  const toggleGame = (b, name) => !b.order.includes(name) ? { ...b, order: [...b.order, name] }
    : { priority: b.priority === name ? null : b.priority, main: b.main === name ? null : b.main, order: b.order.filter((g) => g !== name) };

  const needsBrief = (briefs, now = new Date()) => now.getDay() === 1 && !briefs?.[monday(now).toLocaleDateString("sv-SE")]; // chỉ nhắc vào thứ 2

  const rankGames = (names, brief) => { const order = brief?.order || [], at = (n) => order.includes(n) ? order.indexOf(n) : order.length; return [...names].sort((a, b) => at(a) - at(b)); };
  const rankPlans = (plans, brief) => Object.fromEntries(rankGames(Object.keys(plans), brief).map((game) => [game, plans[game]]));
  // Game đã chốt cho tuần mà chưa làm. Game gõ thêm nhưng chưa khai trong “Sửa game” thì chưa đọc số được nên không tính.
  const briefLeft = (brief, configured, done) => (brief?.order || []).filter((game) => configured.includes(game) && !done.includes(game));
  // Creative Order lập được cả khi game chưa có số, nên mọi game đã chốt đều phải có.
  const orderLeft = (brief, gone, done) => (brief?.order || []).filter((game) => !gone.includes(game) && !done.includes(game));
  // Game lập được Creative Order: đã có báo cáo, đã chốt với pet, tự thêm, hoặc đang chọn trong Research. Game đã xoá thì bỏ.
  const orderGames = ({ reports, brief, rivals = {}, picked = [], gone = [] }) => rankGames([...new Set([...reports, ...(brief?.order || []), ...picked, ...Object.keys(rivals)])]
    .filter((game) => game !== OTHER_GAME && !gone.includes(game) && (reports.includes(game) || rivals[game] !== null)), brief);
  const briefTag = (game, brief) => { const tags = [brief?.priority === game && "ưu tiên", brief?.main === game && "bạn pic chính"].filter(Boolean); return tags.length ? ` (${tags.join(", ")})` : ""; };
  const briefFocus = (game, brief) => brief ? { is_priority: brief.priority === game, is_main: brief.main === game, rank: brief.order.indexOf(game) + 1 || null, games_this_week: brief.order.length } : null;

  // Đoán theo các lần chạy trước. Lần đầu chưa có gì để so thì nói thẳng.
  function timeLeft(expected, elapsed) {
    if (!expected) return 'Lần đầu, chưa đoán được giờ';
    const left = expected - elapsed;
    if (left <= 0) return 'Lâu hơn mọi lần, vẫn đang chạy';
    return left > 60 ? `Còn khoảng ${Math.ceil(left / 60)} phút` : `Còn khoảng ${Math.ceil(left / 5) * 5} giây`;
  }

  globalThis.MgisNext = { refOf, refsById, pastPlans, repeatedPacks, timeLeft, needsBrief, EMPTY_BRIEF, briefReady, setPriority, setMain, toggleGame, dropGame, retire, goneGames, rankGames, rankPlans, briefLeft, orderLeft, orderGames, emptyReport, onlyRivals, briefTag, briefFocus, OTHER_GAME, PLAN_HEAD, monday, weekLabel, checkPlan, planCells, planHtml, planTsv, shotRows, aiRows, REPORT_COLUMNS, snapshot, reportBlocks, STATUSES, defaultDeadline, peopleOf, reportHtml, aiInput, checkAnswer, toLines };
})();
