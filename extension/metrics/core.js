// Phần tính toán thuần: không đụng DOM, để test được bằng Node.
(() => {
  const DAY = 24 * 60 * 60 * 1000;
  const CREATIVE_EXTENSION = /\.(mp4|mov|html|zip|pla)$/i;
  const isCreativeFile = (name) => CREATIVE_EXTENSION.test(name);

  // Trang tìm theo chuỗi con, nên lọc lại theo từng cụm của tên: "ITS" không được khớp "ITSI".
  function matchesKeyword(name, keywords) {
    const tokens = name.toLowerCase().split(/[^a-z0-9]+/);
    return keywords.some((k) => tokens.includes(k.toLowerCase()));
  }

  // Mã thêm chữ I ở cuối (ISBI, ITSI) là bản khác của cùng game. Chỉ dùng khi tìm creative của tôi, số của cả game vẫn tính theo đúng mã.
  const withVariants = (keywords) => keywords.flatMap((k) => [k, `${k}i`]);

  // Những cụm trong tên file không phải theme: mã game, network, ngôn ngữ, loại file.
  const NOT_THEME = new Set(('isb isbi begasand ibt begabus icf its itsi tidysort ibg ig 3d pla video html en de fr ja ko es pt os '
    + 'applovin axon google unity unityads mintegral meta facebook ironsource tiktok moloco vungle liftoff').split(' '));
  const CODE = /^([a-z]{0,2}\d+[a-z]?|\d+x\d+)$/i; // P8, L3, D1, C7C, 60s, 916, 9x16, 261218

  // Theme là cụm đầu tiên có nghĩa: Otter_ISB_PLA_EN_P10, BegaSand_Otter_applovin đều ra "Otter".
  function themeOf(name, codes = []) {
    const extra = new Set(withVariants(codes).map((k) => k.toLowerCase()));
    const tokens = name.replace(CREATIVE_EXTENSION, '').split(/[_\s]+/).filter(Boolean);
    return tokens.find((t) => !NOT_THEME.has(t.toLowerCase()) && !extra.has(t.toLowerCase()) && !CODE.test(t)) || tokens[0] || '';
  }

  // Nhận theme, tên file hoặc cả đường dẫn, mỗi dòng một mục; gộp theo theme.
  function parseNames(lines, codes = []) {
    const wanted = new Map();
    const ignored = [];
    for (const raw of lines) {
      const file = raw.trim().replace(/^@?["']|["']$/g, '').split(/[\\/]/).pop().trim();
      if (!file) continue;
      const hasExt = /\.[a-z][a-z0-9]{1,4}$/i.test(file);
      const isCreative = isCreativeFile(file);
      if ((hasExt || /[\\/]/.test(raw)) && !isCreative) { ignored.push(raw.trim()); continue; }
      const theme = themeOf(file, codes);
      const item = wanted.get(theme.toLowerCase()) || { theme, files: [], types: new Set() };
      item.files.push(file);
      if (isCreative) item.types.add(/\.(mp4|mov)$/i.test(file) ? 'video' : 'playable');
      wanted.set(theme.toLowerCase(), item);
    }
    return { wanted: [...wanted.values()], ignored };
  }

  const keywordsOf = (game) => game.keywords.split(',').map((k) => k.trim()).filter(Boolean);

  // Mã trong tên file nói file thuộc game nào (ISB là Sand Bus). Mục nào không có mã thì phải tìm ở mọi game đã khai báo.
  function gamesFor(wanted, games) {
    const own = wanted.map((w) => games.filter((g) => w.files.some((f) => matchesKeyword(f, withVariants(keywordsOf(g))))));
    return own.every((list) => list.length) ? games.filter((g) => own.some((list) => list.includes(g))) : games;
  }

  function parseCount(text) {
    const value = text.trim();
    const grouped = /^\d{1,3}([., \u00a0\u202f])\d{3}(?:\1\d{3})*$/;
    const count = /^\d+$/.test(value) ? Number(value)
      : grouped.test(value) ? Number(value.replace(/\D/g, '')) : NaN;
    return Number.isSafeInteger(count) ? count : null;
  }

  // File mới lên chưa có số thì ô để trống hoặc gạch ngang: tính là 0 để vẫn thấy file. Chữ lạ thì vẫn báo là không đọc được.
  const parseCell = (text) => /^\s*([-–—]|n\/a)?\s*$/i.test(text) ? 0 : parseCount(text);

  function median(values) {
    if (!values.length) return null;
    const s = [...values].sort((a, b) => a - b);
    const mid = s.length >> 1;
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  // Khoảng tin cậy Wilson 95%: CTR thật nằm trong khoảng nào với số impression này.
  function wilson(clicks, impr) {
    if (!impr) return [0, 1];
    const z = 1.96;
    const p = Math.min(clicks / impr, 1);
    const d = 1 + (z * z) / impr;
    const mid = (p + (z * z) / (2 * impr)) / d;
    const half = (z * Math.sqrt((p * (1 - p)) / impr + (z * z) / (4 * impr * impr))) / d;
    return [mid - half, mid + half];
  }

  // Creative mới chạy ít vẫn được nhận định, nhưng chỉ kết luận chắc khi khoảng tin cậy lệch hẳn khỏi mức giữa.
  const SOLID = 1000;     // từ đây không còn là "mới chạy"
  const MIN_SAMPLE = 100; // đủ để tính vào mức giữa và để kết luận cao/thấp
  const MIN_LEAN = 30;    // đủ để nói đang nghiêng về đâu
  function classify(row, benchmark) {
    if (row.impr === 0) return 'idle';
    if (row.impr < MIN_LEAN) return 'thin';
    if (benchmark === null) return 'alone';
    const [low, high] = wilson(row.clicks, row.impr);
    if (row.impr >= MIN_SAMPLE && low > benchmark) return row.impr >= SOLID ? 'good' : 'potential';
    if (row.impr >= MIN_SAMPLE && high < benchmark) return 'weak';
    if (row.impr >= SOLID) return 'average';
    return row.clicks / row.impr >= benchmark ? 'leanHigh' : 'leanLow';
  }

  function findBaseline(history, gameKey, range, now) {
    if (range !== 'last_7d') return null;
    const candidates = history.filter((h) => {
      const age = (now - h.at) / DAY;
      return h.gameKey === gameKey && h.range === range && age >= 6 && age <= 15;
    });
    candidates.sort((a, b) => Math.abs(now - a.at - 7 * DAY) - Math.abs(now - b.at - 7 * DAY));
    return candidates[0] || null;
  }

  const hasTheme = (codes) => (r, w) => themeOf(r.name, codes).toLowerCase() === w.theme.toLowerCase();

  // Có playable trong danh sách mà Axon chỉ có video cùng theme (hoặc ngược lại) thì vẫn là thiếu.
  function findMissing(rows, wanted = [], codes) {
    const isWanted = hasTheme(codes), missing = [];
    let foundThemes = 0;
    for (const w of wanted) {
      const types = new Set(rows.filter((r) => isWanted(r, w)).map((r) => r.type));
      if (!types.size) { missing.push(w.theme); continue; }
      foundThemes += 1;
      for (const t of w.types) if (!types.has(t)) missing.push(`${w.theme} (bản ${t}, Axon chỉ có ${[...types].join(', ')} cùng theme)`);
    }
    return { missing, foundThemes };
  }

  // Mục còn phải tìm tiếp: chưa thấy theme, hoặc mới thấy một trong hai loại video và playable.
  const stillWanted = (rows, wanted, codes) => wanted.filter((w) => findMissing(rows, [w], codes).missing.length);

  // wanted: chỉ báo cáo các theme này, nhưng mức CTR chuẩn vẫn tính trên cả game.
  function analyze(rawRows, { baseline, wanted, codes } = {}) {
    const isWanted = hasTheme(codes);
    const old = new Map((baseline?.rows || []).map((r) => [r.id, r]));
    const groups = {};
    const rows = [];
    for (const type of ['playable', 'video']) {
      const all = rawRows.filter((r) => r.type === type).map((r) => ({ ...r, ctr: r.impr ? r.clicks / r.impr : 0 }));
      const sampled = all.filter((r) => r.impr >= MIN_SAMPLE);
      const benchmark = sampled.length >= 3 ? median(sampled.map((r) => r.ctr)) : null;
      const items = wanted ? all.filter((r) => wanted.some((w) => isWanted(r, w))) : all;
      for (const r of items) {
        r.verdict = classify(r, benchmark);
        const prev = old.get(r.id);
        r.prev = prev ? { impr: prev.impr, ctr: prev.impr ? prev.clicks / prev.impr : 0 } : null;
      }
      items.sort((a, b) => b.impr - a.impr);
      const impr = items.reduce((s, r) => s + r.impr, 0);
      const clicks = items.reduce((s, r) => s + r.clicks, 0);
      groups[type] = { count: items.length, sampled: sampled.length, impr, clicks, ctr: impr ? clicks / impr : 0, benchmark };
      rows.push(...items);
    }
    return { rows, groups, ...findMissing(rows, wanted, codes), insights: buildInsights(rows, groups, baseline) };
  }

  const num = (n) => n.toLocaleString('en-US');
  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  const short = (name) => name.replace(/(_applovin)?\.(html|mp4)$/i, '');
  const line = (r) => `${short(r.name)} (${num(r.impr)} impr, CTR ${pct(r.ctr)})`;
  const list = (rows, max = 3) => rows.slice(0, max).map(line).join('; ') + (rows.length > max ? `; và ${rows.length - max} file khác` : '');

  function buildInsights(rows, groups, baseline) {
    const out = [];
    const label = { playable: 'Playable', video: 'Video' };
    for (const type of ['playable', 'video']) {
      const g = groups[type];
      const items = rows.filter((r) => r.type === type);
      if (!g.impr) continue;
      const running = items.filter((r) => r.impr).length;
      const top3 = items.slice(0, 3).reduce((s, r) => s + r.impr, 0) / g.impr;
      out.push({ title: `${label[type]}: mức độ tập trung`, text: `${running > 3 ? `3 file đầu chiếm ${pct(top3)} impression. ` : ''}File chạy nhiều nhất: ${line(items[0])}.` });
      if (g.benchmark === null) {
        out.push({ title: `${label[type]}: chưa đủ để so sánh`, text: `Cả game mới có ${g.sampled} file đạt ${MIN_SAMPLE} impression, cần ít nhất 3 để có mức CTR chuẩn.` });
        continue;
      }
      const by = (v) => items.filter((r) => r.verdict === v);
      if (by('good').length) out.push({ title: `${label[type]}: nên làm thêm variant`, text: `CTR cao rõ rệt so với mức giữa ${pct(g.benchmark)}: ${list(by('good'))}.` });
      if (by('potential').length) out.push({ title: `${label[type]}: đáng theo dõi`, text: `Mới chạy ít nhưng CTR đã cao rõ so với mức giữa ${pct(g.benchmark)}: ${list(by('potential'))}.` });
      if (by('weak').length) out.push({ title: `${label[type]}: CTR thấp`, text: `${list(by('weak'))}. Nên xem ROAS/CPI trước khi tắt.` });
      const lean = [...by('leanHigh')].sort((x, y) => y.ctr - x.ctr);
      if (lean.length) out.push({ title: `${label[type]}: mới chạy, đang tạm cao`, text: `${list(lean)}. Số còn ít nên có thể đổi, xem lại sau vài ngày.` });
      if (by('leanLow').length) out.push({ title: `${label[type]}: mới chạy, đang tạm thấp`, text: `${by('leanLow').length} file, chưa đủ chắc để tắt.` });
      if (by('thin').length) out.push({ title: `${label[type]}: vừa lên`, text: `${by('thin').length} file dưới ${MIN_LEAN} impression, chưa nói được gì.` });
      if (by('idle').length) out.push({ title: `${label[type]}: không có impression`, text: `${by('idle').length} file có 0 impression trong khoảng này.` });
    }

    const duration = (sec) => rows.filter((r) => r.type === 'video' && new RegExp(`_${sec}s(_|\\.)`, 'i').test(r.name));
    const sum = (items) => items.reduce((s, r) => ({ impr: s.impr + r.impr, clicks: s.clicks + r.clicks }), { impr: 0, clicks: 0 });
    const [a, b] = [sum(duration(30)), sum(duration(60))];
    if (a.impr >= MIN_SAMPLE && b.impr >= MIN_SAMPLE) {
      out.push({ title: 'Video 30s và 60s', text: `30s: ${num(a.impr)} impr, CTR ${pct(a.clicks / a.impr)}. 60s: ${num(b.impr)} impr, CTR ${pct(b.clicks / b.impr)}. Đây là số gộp, concept hai bên có thể khác nhau.` });
    }

    if (baseline) {
      const moved = rows.filter((r) => r.prev && Math.max(r.impr, r.prev.impr) >= MIN_SAMPLE).map((r) => ({ r, d: r.impr - r.prev.impr }));
      const text = (m) => `${short(m.r.name)} (${num(m.r.prev.impr)} → ${num(m.r.impr)} impr, CTR ${pct(m.r.prev.ctr)} → ${pct(m.r.ctr)})`;
      const up = moved.filter((m) => m.d > 0).sort((x, y) => y.d - x.d).slice(0, 3);
      const down = moved.filter((m) => m.d < 0).sort((x, y) => x.d - y.d).slice(0, 3);
      if (up.length) out.push({ title: 'Tăng mạnh nhất so với lần trước', text: `${up.map(text).join('; ')}.` });
      if (down.length) out.push({ title: 'Giảm mạnh nhất so với lần trước', text: `${down.map(text).join('; ')}.` });
    }
    return out;
  }

  const VERDICTS = {
    good: 'CTR cao', average: 'Trung bình', weak: 'CTR thấp', potential: 'Tiềm năng', leanHigh: 'Tạm cao', leanLow: 'Tạm thấp', thin: 'Vừa lên', idle: 'Chưa chạy', alone: 'Chưa có mức so',
  };

  function toCsv(rows, missing = []) {
    const cell = (v) => {
      let s = String(v ?? '');
      if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`; // tránh Excel hiểu tên file là công thức
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const head = ['Loai', 'Ten file', 'ID', 'Impressions', 'Clicks', 'CTR %', 'Danh gia', 'Impr. lan truoc', 'CTR % lan truoc', 'Trang thai', 'Ngay upload'];
    const body = rows.map((r) => [r.type, r.name, r.id, r.impr, r.clicks, (r.ctr * 100).toFixed(2), VERDICTS[r.verdict],
      r.prev ? r.prev.impr : '', r.prev ? (r.prev.ctr * 100).toFixed(2) : '', r.status, r.uploaded]);
    body.push(...missing.map((name) => ['', name, '', '', '', '', 'Không thấy trên Axon', '', '', '', '']));
    return '\uFEFF' + [head, ...body].map((r) => r.map(cell).join(',')).join('\r\n');
  }

  function toText(report) {
    const top = (type) => report.rows.filter((r) => r.type === type && r.impr).slice(0, 10)
      .map((r, i) => `${i + 1}. ${short(r.name)}: ${num(r.impr)} impr, ${num(r.clicks)} click, CTR ${pct(r.ctr)} [${VERDICTS[r.verdict]}]`).join('\n');
    return [`${report.game} · Axon · ${report.rangeLabel} · số cập nhật ${report.updated}`,
      `\nTOP PLAYABLE\n${top('playable') || 'Không có'}`, `\nTOP VIDEO\n${top('video') || 'Không có'}`,
      `\nPHÂN TÍCH\n${report.insights.map((i) => `- ${i.title}: ${i.text}`).join('\n')}`,
      ...(report.missing.length ? [`\nKHÔNG THẤY TRÊN AXON\n${report.missing.map((m) => `- ${m}`).join('\n')}`] : [])].join('\n');
  }

  const DEFAULT_GAMES = [
    { name: 'Sand Bus', project: 'iB Sand Bus', keywords: 'ISB, BegaSand' },
    { name: 'Tidy Sort', project: 'iB Tidify Sort', keywords: 'ITS, TidySort' },
  ];
  const gamesOf = (saved) => saved?.length ? saved : DEFAULT_GAMES;

  globalThis.MgisCore = { gamesOf, keywordsOf, gamesFor, withVariants, matchesKeyword, themeOf, isCreativeFile, parseNames, parseCount, parseCell, median, wilson, classify, findBaseline, findMissing, stillWanted, analyze, toCsv, toText, num, pct, short, VERDICTS };
})();
