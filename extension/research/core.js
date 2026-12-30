// Quy tắc chọn creative và dựng bảng. Không đụng tới trình duyệt nên kiểm thử được bằng Node.
const Core = (() => {
  const DAY = 86400;
  const RUNNING_DAYS = 3; // thấy quảng cáo trong 3 ngày gần nhất -> coi là đang chạy
  const names = typeof COUNTRY_NAMES !== "undefined" ? COUNTRY_NAMES : require("./lib/countries.js");

  const METRICS = "Số liệu để lọc / sắp xếp";
  const COLUMNS = [
    { group: "Time Research", width: 13 },
    { group: "Tên", width: 20 },
    { group: "Content", width: 22 },
    { group: "REF", width: 25 },
    { group: "Data", width: 52 },
    { group: "Kịch bản", title: "Creative Content", width: 48 },
    { group: "Kịch bản", title: "Nhận xét", width: 30 },
    { group: "Link", title: "Onl", width: 18 },
    { group: "Link", title: "", width: 2 },
    { group: "Link", title: "Off", width: 16 },
    { group: "Sort", width: 14 },
    { group: "Networks", width: 14 },
    { group: "Popular", width: 12 },
    { group: "Ad Infor", title: "Country", width: 18 },
    { group: "Ad Infor", title: "Timeline, Size", width: 18 },
    { group: "Ad Infor", title: "Media Types", width: 14 },
    { group: "Selling Points", width: 24 },
    { group: "Note", width: 18 },
    { group: "Tổng kết", title: "", width: 20 },
    { group: "Tổng kết", title: "", width: 30 },
    { group: METRICS, title: "Only New Ads", width: 14 },
    { group: METRICS, title: "Ghi nhận gần nhất", width: 14 },
    { group: METRICS, title: "Impression", width: 14 },
    { group: METRICS, title: "Số ngày chạy", width: 14 },
    { group: METRICS, title: "Imp / ngày", width: 13 },
    { group: METRICS, title: "First seen", width: 13 },
    { group: METRICS, title: "Last seen", width: 13 },
    { group: METRICS, title: "Nhận xét bởi", width: 14 }
  ];

  const SECTIONS = {
    weekly: { banner: "Hướng đánh theo tuần" },
    top: { period: "1 Year", onlyNew: false, banner: "Impression lớn nhất (1 năm) -> creative nào mạnh nhất và được ghi nhận gần đây không?" },
    recent: { period: "30 Days", onlyNew: true, banner: "Only New Ads (30 ngày) + Impression -> creative mới thay đổi thế nào so với quá khứ?" },
    quarter: { period: "90 Days", onlyNew: false, banner: "Impression cao nhất trong 90 ngày" },
    week: { period: "7 Days", onlyNew: true, banner: "Only New Ads (7 ngày) + Impression -> đối thủ vừa tung ra gì?" },
    page: { banner: "Creative lấy từ trang đang lọc trên SocialPeta" }
  };

  const normalize = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

  const appKey = (name, developer) => `${normalize(name)}|${normalize(developer)}`;

  // Gộp bản iOS và Android của cùng app; app nhái trùng tên nhưng khác nhà phát triển vẫn đứng riêng.
  function groupApps(advertisers) {
    const apps = new Map();
    for (const a of advertisers) {
      const key = appKey(a.advertiser_name, a.developer);
      const app = apps.get(key) || { key, name: a.advertiser_name, developer: a.developer || "", logo: a.logo_url || "", names: [], os: [], ads90: 0 };
      app.names = [...new Set([...app.names, ...[a.advertiser_name, ...(a.multi_advertiser_name || [])].filter(Boolean).map(normalize)])];
      app.os = [...new Set([...app.os, { 1: "iOS", 2: "Android" }[a.os]].filter(Boolean))];
      app.ads90 += a.ads_count_last_90_days || 0;
      apps.set(key, app);
    }
    return [...apps.values()];
  }

  // Đối thủ lưu sẵn: names là các tên khác của cùng app (App Store và Google Play hay đặt khác nhau).
  const namesOf = ({ name, names = [] }) => [name, ...names];
  const sameName = (a, b) => normalize(a) === normalize(b), hasLetters = (text) => normalize(text) !== "";
  const hasName = (saved, name) => namesOf(saved).some((n) => sameName(n, name));
  const startsLike = (saved, name) => namesOf(saved).some((n) => normalize(name).startsWith(normalize(n)));
  // Lấy app trùng đúng tên, ưu tiên đúng studio rồi tới bản chạy nhiều quảng cáo nhất. Tên chỉ giống phần đầu thì phải đúng studio mới nhận.
  function exactApp(apps, saved) {
    const studios = (saved.studios || []).map(normalize), isOwn = (a) => studios.includes(normalize(a.developer));
    const same = apps.filter((a) => namesOf(saved).some((n) => a.names.includes(normalize(n)))), own = same.filter(isOwn);
    const found = own.length ? own : same.length ? same : apps.filter((a) => isOwn(a) && startsLike(saved, a.name));
    return found.sort((a, b) => b.ads90 - a.ads90)[0] || null;
  }

  const appOf = (c) => ({ key: appKey(c.advertiser_name, c.app_developer), name: c.advertiser_name, developer: c.app_developer || "", logo: c.logo_url || "", names: [normalize(c.advertiser_name)], os: [] });

  // Creative thuộc đúng app: khớp cả tên lẫn nhà phát triển.
  const belongsTo = (app) => (c) => app.names.includes(normalize(c.advertiser_name)) &&
    (!app.developer || !c.app_developer || normalize(c.app_developer) === normalize(app.developer));

  // SocialPeta tìm theo chữ khá chặt ("Sand Fall" không ra "Sandfall"), nên có tên ngắn để dò lại lần hai.
  function shortName(name) {
    const head = name.split(/[:\-–|]/)[0].trim();
    const short = head !== name.trim() && head.length >= 3 ? head : name.trim().split(/\s+/).slice(0, 2).join(" ");
    return short && short !== name.trim() ? short : null;
  }

  // Giữ đúng game, bỏ bản trùng hình (cùng creative chạy iOS/Android), lấy impression cao nhất.
  function pick(list, app, limit) {
    const seen = new Set();
    return list
      .filter(belongsTo(app))
      .sort((a, b) => b.impression - a.impression)
      .filter((c) => {
        const key = c.image_ahash_md5 || c.ad_key;
        return !seen.has(key) && seen.add(key);
      })
      .slice(0, limit);
  }

  const NETWORKS = {
    applovin: "Applovin", facebook: "Meta", instagram: "Meta", audience_network: "Meta", messenger: "Meta", whatsapp: "Meta",
    threads: "Meta", youtube: "Google Ads", googleplay: "Google Ads", admob: "Google Ads", adsense: "Google Ads", unity_ads: "Unity Ads", tiktok: "TikTok"
  };
  const networkLabel = (platform) => NETWORKS[platform] || platform || "";
  const MEDIA = { 1: "Image", 2: "Video", 7: "Playable" };
  const mediaLabel = (type) => MEDIA[type] || `Khác (${type})`;

  const labels = /(?:Gợi ý sản xuất|Lý do chọn|Nên test|Theo dõi|Bỏ qua|Visual|Theme|Palette|Camera|Bố cục|Diễn biến|Hook(?:\s*0[–-]3s)?|Payoff|CTA|KPI|Keyword|Impressions?|Imp\s*\/\s*ngày|Score tuần này|Duration|Action|Test A\/B|Biến cần test|Test|Chạy|Sản xuất|Nhận định \(AI, cần xem lại\)|Art Style|Color Scheme|Creative Elements|Assets Type|Video Theme|Core Gameplay|Ending|BGM|VFX|UI)\s*:/giu;

  function conciseText(value, limit = 26) {
    const lines = String(value ?? "").split(/\r?\n/);
    return lines.map((line) => {
      const boundaries = [...line.matchAll(labels)].map((m) => m.index).filter((i) => i > 0);
      const indexes = [0, ...boundaries, line.length];
      return indexes.slice(0, -1).map((start, i) => {
        const part = line.slice(start, indexes[i + 1]).trim();
        const words = part.split(/\s+/);
        return words.length > limit ? words.slice(0, limit).join(" ").replace(/\*\*/g, "") + "…" : part;
      }).filter(Boolean).join("\n");
    }).join("\n");
  }

  function emphasisParts(value) {
    const text = String(value ?? "");
    const marks = /\*\*([^*\n]+)\*\*|\b\d{4}-\d{2}-\d{2}\b|\b\d+(?:[.,]\d+)?(?:%|[KMB]\b)|\b(?:Pink vs Blue|Heart Crowd|Traffic Rush|Christmas|New Year|Valentine|Halloween|Hook|Payoff|CTA|KPI|A\/B|VFX|BGM|Stylized 3D|Render 3D|Meta|Google Ads|Unity Ads|AppLovin)\b|(?:Gợi ý sản xuất|Lý do chọn|Nên test|Theo dõi|Bỏ qua|Visual|Theme|Palette|Camera|Bố cục|Diễn biến|Keyword|Impressions?|Imp\s*\/\s*ngày|Score tuần này|Duration|Action|Biến cần test|Test|Chạy|Sản xuất|Nhận định \(AI, cần xem lại\)|Art Style|Color Scheme|Creative Elements|Assets Type|Video Theme|Core Gameplay|Ending|UI)\s*:/giu;
    const parts = [];
    let cursor = 0;
    for (const match of text.matchAll(marks)) {
      if (match.index > cursor) parts.push({ text: text.slice(cursor, match.index) });
      parts.push({ text: match[1] || match[0], bold: true });
      cursor = match.index + match[0].length;
    }
    if (cursor < text.length) parts.push({ text: text.slice(cursor) });
    return parts;
  }

  function compactBullets(items, count, words = 26) {
    const seen = new Set();
    const result = [];
    for (const item of items || []) {
      const key = String(item).trim().toLocaleLowerCase().replace(/\s+/g, " ");
      if (!key || seen.has(key)) continue;
      seen.add(key);
      result.push(conciseText(item, words));
      if (result.length >= count) break;
    }
    return result;
  }

  function seasonalCalendar(date = new Date()) {
    const DAY_MS = 86400000;
    const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    const fixed = [
      [1, 1, "New Year", ["new year", "countdown", "fireworks"]],
      [2, 14, "Valentine", ["valentine", "heart", "love", "couple"]],
      [3, 8, "International Women’s Day", ["women’s day", "march 8"]],
      [7, 4, "US Independence Day", ["4th of july", "fireworks"]],
      [10, 31, "Halloween", ["halloween", "pumpkin", "spooky", "candy"]],
      [12, 25, "Christmas", ["christmas", "xmas", "holiday", "snow", "gift"]]
    ];
    const iso = (timestamp) => new Date(timestamp).toISOString().slice(0, 10);
    return [date.getFullYear(), date.getFullYear() + 1].flatMap((year) => fixed.map(([month, day, event, keywords]) => {
      const timestamp = Date.UTC(year, month - 1, day);
      const daysAhead = (timestamp - today) / DAY_MS;
      const base = { event, date: iso(timestamp), daysAhead, keywords };
      if (daysAhead < 3) return { ...base, action: "skip" };
      const full = daysAhead >= 21;
      const start = (offset) => iso(Math.max(today, timestamp - offset * DAY_MS));
      return { ...base, action: full ? "produce" : "reskin",
        productionStart: start(full ? 21 : 7), testStart: start(full ? 10 : 2),
        launchStart: start(full ? 5 : 1), launchEnd: iso(timestamp + DAY_MS) };
    })).filter((event) => event.daysAhead >= 0 && event.daysAhead <= 60).sort((a, b) => a.daysAhead - b.daysAhead);
  }

  function diversifyWeekly(records, existing = []) {
    const focusCounts = new Map();
    const concepts = new Set();
    const keyOf = (r) => normalize(r.concept || "");
    const focusOf = (r) => r.focus || "";
    const register = (r) => {
      const key = keyOf(r), focus = focusOf(r);
      if (key) concepts.add(key);
      if (focus) focusCounts.set(focus, (focusCounts.get(focus) || 0) + 1);
    };
    existing.forEach(register);
    const queue = [...records], ranked = [];
    while (queue.length) {
      const score = (r) => [
        keyOf(r) && concepts.has(keyOf(r)) ? 1 : 0,
        focusOf(r) === "event" ? 1 : 0,
        focusCounts.get(focusOf(r)) || 0
      ];
      let best = 0, bestScore = score(queue[0]);
      for (let i = 1; i < queue.length; i++) {
        const next = score(queue[i]);
        const firstDifference = next.findIndex((value, index) => value !== bestScore[index]);
        if (firstDifference !== -1 && next[firstDifference] < bestScore[firstDifference]) {
          best = i;
          bestScore = next;
        }
      }
      const record = queue.splice(best, 1)[0];
      ranked.push(record);
      register(record);
    }
    return ranked;
  }

  function balanceWeekly(records, apps, limit, equal = (a, b) => sameWeeklyAsset(a, b)) {
    const queues = apps.map((app) => records.filter((r) => r.game === app));
    const picked = [];
    while (picked.length < limit && queues.some((q) => q.length)) {
      for (const queue of queues) {
        while (queue.length && picked.some((item) => equal(item, queue[0]))) queue.shift();
        if (queue.length && picked.length < limit) picked.push(queue.shift());
      }
    }
    return picked;
  }

  function weeklyRows(items, knownRecords = []) {
    const byId = new Map(knownRecords.map((r) => [r.adKey, r]));
    return items.map((item) => {
      const source = byId.get(item.adKey);
      const impression = item.impressions ?? source?.impression;
      return {
        ...source, ...item, game: item.game || source?.game || item.name, section: "weekly",
        image: item.image || source?.image || (item.media === "Image" ? item.off : "") || "", content: item.content || item.angle || source?.content || "",
        impression, days: item.days ?? source?.days, perDay: item.perDay ?? source?.perDay,
        creativeContent: item.creativeContent || source?.creativeContent || "",
        note: [item.reason && `Lý do chọn: ${item.reason}`, ...compactBullets(item.visual, 3, 18), item.suggestion && `Gợi ý sản xuất: ${item.suggestion}`, item.brief].filter(Boolean).map((line) => conciseText(line, 24)).join("\n"), noteBy: "AI"
      };
    });
  }

  function weekKey(date = new Date()) {
    const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
    return dateText(monday.getTime() / 1000);
  }

  function sameWeeklyAsset(a, b) {
    const hashA = a.assetHash || a.raw?.image_ahash_md5;
    const hashB = b.assetHash || b.raw?.image_ahash_md5;
    return Boolean((a.adKey && a.adKey === b.adKey) || (hashA && hashA === hashB) || (a.off && a.off === b.off));
  }

  function angles(records, now) {
    const deduped = new Map();
    for (const r of records) {
      const key = JSON.stringify([r.game, r.raw?.image_ahash_md5 || r.adKey]);
      const old = deduped.get(key);
      if (!old || (!old.ai && r.ai) || (!old.deep && r.deep)) deduped.set(key, r);
    }
    const apps = new Map();
    for (const r of deduped.values()) {
      if (!apps.has(r.game)) apps.set(r.game, { name: r.name, total: 0, tagged: 0, groups: new Map() });
      const app = apps.get(r.game);
      app.total++;
      const theme = r.ai?.video_theme;
      const label = [r.gameplay || (typeof theme === "string" ? theme : ""), r.motivation].filter(Boolean).join(" · ");
      if (!label.trim()) continue;
      app.tagged++;
      const key = normalize(label);
      if (!app.groups.has(key)) app.groups.set(key, { label, records: [], newWeek: 0, newMonth: 0, recent: 0, networks: new Set() });
      const group = app.groups.get(key);
      group.records.push(r);
      const age = observedAge(r.firstSeen, now);
      const seen = observedAge(r.lastSeen, now);
      if (age !== null && age <= 7) group.newWeek++;
      if (age !== null && age <= 30) group.newMonth++;
      if (seen !== null && seen <= 14) group.recent++;
      if (r.network) group.networks.add(r.network);
    }
    return [...apps.values()].map(({ groups, ...app }) => ({
      ...app,
      groups: [...groups.values()].sort((a, b) => b.records.length - a.records.length || b.newWeek - a.newWeek)
        .map((g) => ({ ...g, representative: [...g.records].sort((a, b) => b.impression - a.impression)[0] }))
    }));
  }

  const observedAge = (value, now) => {
    const seconds = Number(value);
    return seconds > 0 && seconds <= now ? Math.floor((now - seconds) / DAY) : null;
  };
  const observation = (record, now = Date.now() / 1000) => {
    const days = observedAge(record.lastSeen, now);
    return days === null ? "Chưa có dữ liệu" : days === 0 ? "Ghi nhận hôm nay" : `Ghi nhận ${days} ngày trước`;
  };
  const dateText = (seconds) => {
    if (!(Number(seconds) > 0) || !Number.isFinite(Number(seconds))) return "";
    const d = new Date(seconds * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const compact = (n) => n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n || 0);

  function tagsOf(detail) {
    const groups = {};
    for (const tag of detail?.material_ai_search_word_new || []) {
      (groups[tag.parent_tag_key] ||= []).push(tag.en_name);
    }
    return (...keys) => keys.flatMap((k) => groups[k] || []).join(", ");
  }

  function creativeContent(tag, strategy) {
    const lines = [
      ["Assets Type", tag("video_type_id")],
      ["Creative Elements", tag("game_element_ids")],
      ["Art Style", tag("art_style_id")],
      ["Color Scheme", tag("dominant_palette_id", "brightness_id", "saturation_id")],
      ["Video Theme", tag("theme_ids")],
      ["Core Gameplay", tag("video_core_gameplay_ids")],
      ["Hook", tag("video_hook_type_ids")],
      ["Ending", tag("video_ending_ids")],
      ["VFX", tag("video_visual_effects_id")],
      ["Diễn biến", strategy?.content_evidence_en],
      ["Cách chơi", strategy?.core_gameplay_text_en]
    ].filter(([, value]) => value);
    if (!lines.length) return "(SocialPeta chưa phân tích creative này)";
    return [...lines.map(([k, v]) => `- ${k}: ${v}`), "- BGM: (nghe và điền)", "- UI: (xem và điền)"].join("\n");
  }

  function countryText(codes = []) {
    const shown = codes.slice(0, 5).map((c) => names[c] || c);
    return shown.join("\n") + (codes.length > 5 ? `\n+${codes.length - 5} nước` : "");
  }

  const detailUrl = (c) => "https://socialpeta.com/modules/creative/display-ads/detail?" + new URLSearchParams({
    channel: c.platform, id: c.ad_key, type: c.app_type, created_at: c.created_at,
    last_seen: c.last_seen, fb_merge: "false", search_flag: c.search_flag
  });

  function toRecord(creative, detailResult, { game, section, now }) {
    const deep = Boolean(detailResult);
    const d = { ...creative, ...(detailResult?.data || {}) };
    const strategy = detailResult?.strategy || d.creative_strategy_analysis;
    const tag = tagsOf(d);
    const media = mediaLabel(d.ads_type);
    const resource = d.resource_urls?.[0] || {};
    const days = Math.max(1, d.days_count || 1);
    const size = d.ad_width && d.ad_height ? `${d.ad_width} x ${d.ad_height}` : "";
    const top = d.exposure_top_day || {};
    return {
      game, section, deep, raw: creative, adKey: d.ad_key, name: d.advertiser_name, developer: d.app_developer || "",
      image: d.preview_img_url || "",
      shot: detailResult?.shot || "",
      content: strategy?.core_narrative_en || "",
      gameplayText: strategy?.core_gameplay_text_en || "", story: strategy?.content_evidence_en || "",
      creativeContent: deep ? creativeContent(tag, strategy) : "(chưa đọc kỹ)",
      onl: detailUrl(creative),
      off: resource.video_url || resource.html_url || resource.image_url || "",
      network: networkLabel(d.platform),
      popular: top.top1 ? "Top 1%" : top.top10 ? "Top 10%" : "",
      country: countryText(d.countries), countries: d.countries || [],
      timeline: [media === "Video" && d.video_duration ? `${d.video_duration}s` : "", size].filter(Boolean).join(" - "),
      media,
      selling: [
        ["Player Motivation", tag("emotion_motivation_ids")],
        ["Selling Points", tag("selling_point_ids")],
        ["Map", tag("scene_ids")]
      ].filter(([, v]) => v).map(([k, v]) => `${k}\n${v}`).join("\n\n"),
      artStyle: tag("art_style_id"), gameplay: tag("video_core_gameplay_ids"), motivation: tag("emotion_motivation_ids"),
      onlyNew: SECTIONS[section].onlyNew,
      running: now - d.last_seen <= RUNNING_DAYS * DAY,
      impression: d.impression || 0, days, perDay: Math.round((d.impression || 0) / days),
      weekScore: d.new_week_exposure_value || 0,
      firstSeen: d.first_seen, lastSeen: d.last_seen
    };
  }

  function dataText(r) {
    return [
      `Impression: ${r.impression == null ? "Chưa có dữ liệu" : compact(r.impression)}`,
      r.perDay != null && `Imp / ngày: ${compact(r.perDay)}`, r.weekScore != null && `Score tuần này: ${compact(r.weekScore)}`,
      r.days != null && `Duration: ${r.days} ngày`, [dateText(r.firstSeen), dateText(r.lastSeen)].filter(Boolean).join(" → "),
      observation(r)
    ].filter(Boolean).join("\n");
  }

  function toRow(r, researchDate) {
    return [
      researchDate, r.again ? `${r.name}\n(mẫu tuần trước, vẫn chạy mạnh)` : r.name, r.content, "", dataText(r), r.creativeContent, r.note || "", r.onl, "", r.off, r.section === "page" ? "" : "Impression", r.network,
      r.popular, r.country, r.timeline, r.media, r.selling, r.artStyle, "", "",
      r.onlyNew === undefined ? "" : r.onlyNew ? "Có" : "Không", observation(r), r.impression, r.days, r.perDay,
      dateText(r.firstSeen), dateText(r.lastSeen), r.note ? r.noteBy || "Mình" : ""
    ];
  }

  function countBy(records, key) {
    const counts = new Map();
    for (const r of records) {
      for (const v of String(r[key] || "").split(", ").filter(Boolean)) counts.set(v, (counts.get(v) || 0) + 1);
    }
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([v, n]) => `${v} (${n})`).join(", ");
  }

  // Đếm số liệu thật trong bảng, rồi tới nhận định: của AI nếu đã phân tích, không thì để trống cho người làm research.
  function summary(records, aiText) {
    if (!records.length) return "";
    const facts = [["Loại", "media"], ["Art style", "artStyle"], ["Core gameplay", "gameplay"], ["Motivation", "motivation"]]
      .map(([label, key]) => [label, countBy(records, key)])
      .filter(([, value]) => value)
      .map(([label, value]) => `- ${label}: ${value}`);
    const running = records.filter((r) => r.running).length;
    return [`${records.length} creative, ${running} được ghi nhận gần đây`, ...facts, "", ...(aiText ? ["Nhận định (AI, cần xem lại):", aiText] : ["Nhận định của mình:", "- "])].join("\n");
  }

  const age = (r, now) => Math.max(0, Math.floor((now - r.firstSeen) / DAY));
  const isFresh = (r, now) => r.running && now - r.firstSeen <= 30 * DAY;

  // Một creative có thể nằm ở nhiều phần; trên giao diện chỉ hiện một lần.
  const unique = (records) => [...new Map(records.map((r) => [r.adKey, r])).values()];

  const SORTS = {
    worth: (now) => (a, b) => isFresh(b, now) - isFresh(a, now) || b.perDay - a.perDay,
    impression: () => (a, b) => b.impression - a.impression,
    newest: () => (a, b) => b.firstSeen - a.firstSeen,
    longest: () => (a, b) => b.days - a.days,
    // Ngách: impression thấp hơn mức giữa mà đối thủ vẫn giữ chạy, càng lâu càng lên trước.
    niche: (_now, records) => {
      const middle = median(records.map((r) => r.impression)), hidden = (r) => r.running && r.impression <= middle;
      return (a, b) => hidden(b) - hidden(a) || b.days - a.days;
    }
  };
  const order = (records, sort, now) => [...records].sort(SORTS[sort](now, records));

  const lifeText = (r, now) => isFresh(r, now) ? `Mới ra ${age(r, now)} ngày, ${observation(r, now).toLowerCase()}` : observation(r, now);
  const reason = (r, now) => [
    lifeText(r, now), `${compact(r.perDay)} impression/ngày`, r.popular && `từng vào ${r.popular}`
  ].filter(Boolean).join("; ");

  // Creative mới, còn chạy, tốc độ impression/ngày cao nhất.
  const suggest = (records, now, limit = 10) => order(unique(records).filter((r) => isFresh(r, now)), "worth", now)
    .slice(0, limit).map((r) => ({ ...r, reason: reason(r, now) }));

  const FORMATS = ["Playable", "Video", "Image"];
  const share = (items, test) => items.length ? Math.round(items.filter(test).length / items.length * 100) : 0;
  const formatShare = (items, media) => share(items, (i) => i.media === media);
  const MIN_SAMPLE = 15;

  // Kết luận bằng câu thường, câu nào cũng kèm số đếm làm bằng chứng.
  function insights(records) {
    const top = records.filter((r) => r.section === "top"), recent = records.filter((r) => r.section === "recent");
    const result = [];
    if (top.length && recent.length) {
      const { media, before, after } = FORMATS.map((media) => ({ media, before: formatShare(top, media), after: formatShare(recent, media) }))
        .sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before))[0];
      const enough = top.length >= MIN_SAMPLE && recent.length >= MIN_SAMPLE;
      const changed = enough && Math.abs(after - before) >= 15;
      result.push({
        title: changed ? `Đang ${after > before ? "tăng" : "giảm"} ${media}` : enough ? "Định dạng chưa đổi nhiều" : "Chưa đủ mẫu để kết luận về định dạng",
        proof: `${media} chiếm ${before}% trong ${top.length} creative mạnh nhất năm, ${after}% trong ${recent.length} creative mới 30 ngày.`
      });
    }
    if (top.length) {
      const running = top.filter((i) => i.running).length;
      result.push({
        title: top.length < MIN_SAMPLE ? "Ít creative, chỉ nên tham khảo" : running / top.length >= 0.5 ? "Nhiều mẫu lịch sử được ghi nhận gần đây" : "Ít mẫu lịch sử được ghi nhận gần đây",
        proof: `${running}/${top.length} creative mạnh nhất năm được ghi nhận trong ${RUNNING_DAYS} ngày gần đây.`
      });
    }
    const all = unique(records);
    const longest = order(all.filter((r) => r.running), "longest")[0];
    if (longest) result.push({
      title: "Bền nhất còn chạy", adKey: longest.adKey,
      proof: `${longest.media}, ${longest.days} ngày, ${compact(longest.impression)} impression.`
    });
    const deep = all.filter((r) => r.deep);
    const common = [["gameplay", "Gameplay"], ["artStyle", "Art style"], ["motivation", "Động lực"]]
      .map(([key, label]) => [label, countBy(deep, key)]).filter(([, v]) => v).map(([label, v]) => `${label}: ${v}`).join(". ");
    if (common) result.push({ title: `Điểm chung của ${deep.length} creative đã đọc kỹ`, proof: `${common}.` });
    return result;
  }

  function median(values) {
    if (!values.length) return 0;
    const sorted = [...values].sort((a, b) => a - b), mid = sorted.length >> 1;
    return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }

  // Mẫu có tín hiệu: còn được ghi nhận gần đây và impression mỗi ngày từ mức giữa của chính đối thủ đó trở lên.
  function signal(record, records) {
    const middle = median(unique(records.filter((r) => r.game === record.game)).map((r) => r.perDay));
    const ratio = middle ? record.perDay / middle : null;
    const compared = ratio === null ? "chưa đủ mẫu để so" : `mỗi ngày bằng ${ratio.toFixed(1).replace(".", ",")} lần mức giữa của ${record.name}`;
    return { ratio, strong: Boolean(record.running) && ratio !== null && ratio >= 1, text: `${compact(record.impression)} impression, ${record.days} ngày, ${record.running ? "còn chạy" : "không còn thấy chạy"}, ${compared}` };
  }

  // Kiểu mở đầu video. AI xếp mỗi video vào một kiểu, phần đếm bên dưới dùng số thật.
  const HOOK_TYPES = {
    "Chơi thật": "vào thẳng cảnh chơi bình thường",
    "Chơi sai, suýt thua": "người chơi đi sai, bị kẹt hoặc sắp thua",
    "Thách người xem": "có câu đố, câu hỏi hoặc lời thách làm được không",
    "Đã mắt": "cảnh vỡ, chảy, xếp khít hoặc dọn sạch gây thoả mãn",
    "Trước và sau": "so sánh hai trạng thái hoặc hai cách chơi",
    "Khoe thưởng": "tiền, quà, lên cấp hoặc món hiếm",
    "Người hoặc nhân vật kể chuyện": "người thật nói, hoặc nhân vật có tình huống",
    "Khác": "không thuộc các kiểu trên"
  };
  const MIN_HOOK_VIDEOS = 5, MIN_HOOK_STRONG = 2;

  // Đếm kiểu mở đầu trong bảng, kiểu có nhiều mẫu tín hiệu đứng trước. Chỉ tính video vì ảnh và playable không có 3 giây đầu.
  function hookTypes(saved, pool) {
    const videos = unique(saved).filter((r) => r.media === "Video" && HOOK_TYPES[r.ai?.hook_type]).map((record) => ({ record, strong: signal(record, pool).strong }));
    const rows = Object.keys(HOOK_TYPES).map((type) => {
      const items = videos.filter(({ record }) => record.ai.hook_type === type).sort((a, b) => b.strong - a.strong || b.record.perDay - a.record.perDay);
      return { type, count: items.length, strong: items.filter((i) => i.strong).length, apps: new Set(items.map((i) => i.record.game)).size, samples: items.slice(0, 2).map((i) => i.record) };
    }).filter((row) => row.count).sort((a, b) => b.strong - a.strong || b.count - a.count);
    const known = rows.filter((row) => row.type !== "Khác");
    const first = known[0], tied = first && known[1]?.strong === first.strong;
    const best = videos.length >= MIN_HOOK_VIDEOS && first?.strong >= MIN_HOOK_STRONG && !tied ? first : null;
    return { total: videos.length, rows, best };
  }

  // Prompt để dán vào Gemini/ChatGPT kèm video, không cần API.
  function prompt(records, myGame, now) {
    const items = records.map((r, i) => [
      `${i + 1}. ${r.name} (${r.media}${r.timeline ? `, ${r.timeline}` : ""})`,
      `   Số liệu SocialPeta: ${compact(r.impression)} impression ước tính; ${reason(r, now)}`,
      r.content && `   Nội dung: ${r.content}`, r.story && `   Diễn biến: ${r.story}`, r.gameplay && `   Gameplay: ${r.gameplay}`,
      `   File: ${r.off}`
    ].filter(Boolean).join("\n"));
    return [
      "Bạn là creative strategist chuyên quảng cáo game mobile. Phân tích các creative đối thủ dưới đây.",
      "Mình đính kèm video/ảnh nếu có. Không xem được file nào thì nói rõ file đó, đừng đoán nội dung.",
      "", ...items, "",
      "Với từng creative, viết bằng tiếng Việt:",
      "- Hook 3 giây đầu: thấy gì, vì sao giữ người xem", "- Diễn biến theo mốc giây", "- Nhịp, VFX, BGM, UI, CTA", "- Điểm nên học và điểm không nên chép",
      "", `Sau đó đề xuất 3 kịch bản 30 giây cho game của mình${myGame ? `: ${myGame}` : " (hỏi mình về game trước khi viết)"}.`,
      "Mỗi kịch bản có: ý tưởng một câu, hook 3 giây, storyboard theo giây, caption, end card, và một biến để A/B test."
    ].join("\n");
  }

  function fileName(r) {
    const extension = /\.(mp4|webm|html|jpe?g|png|webp|gif)(?:$|\?)/i.exec(r.off)?.[1].toLowerCase() || "bin";
    const clean = (s) => s.replace(/[\\/:*?"<>|.~]+/g, " ").replace(/\s+/g, " ").trim() || "app";
    return `Creative Research/${clean(r.name)}/${dateText(r.firstSeen)}_${r.media}_${r.adKey.slice(0, 8)}.${extension}`;
  }

  // Ghép kết quả AI theo đúng cách trình bày cột Creative Content của sheet mẫu.
  function aiContent(ai) {
    const both = (a, b) => [a, b && `Color Scheme: ${b}`].filter(Boolean).join(" + ");
    return [
      ["Assets Type", ai.assets_type], ["Creative Elements", ai.creative_elements], ["Art Style", both(ai.art_style, ai.color_scheme)],
      ["Video Theme", ai.video_theme], ["Core Gameplay", ai.core_gameplay], ["Hook 3s", ai.hook], ["VFX", ai.vfx], ["BGM", ai.bgm], ["UI", ai.ui], ["Ending", ai.ending]
    ].filter(([, v]) => v && v !== "Chưa rõ").map(([k, v]) => `- ${k}: ${v}`).concat(ai.imageOnly ? "(AI chỉ xem ảnh đại diện, chưa chơi playable)" : []).join("\n");
  }

  // Creative đã đọc hoặc đã phân tích ở lượt trước thì dùng lại, chỉ cập nhật số liệu mới.
  function inherit(record, old) {
    if (!old) return record;
    const { game, section, onlyNew, raw, running, impression, days, perDay, weekScore, firstSeen, lastSeen } = record;
    return {
      ...(old.deep ? { ...old, game, section, onlyNew, raw, running, impression, days, perDay, weekScore, firstSeen, lastSeen } : record),
      ...(old.ai && { ai: old.ai, content: old.content, creativeContent: old.creativeContent }),
      note: old.note || record.note || "", noteBy: old.noteBy || record.noteBy
    };
  }

  // Thứ tự dòng trong bảng: gom theo app và phần, trong nhóm thì impression cao đứng trước.
  // Đối thủ của từng game, chọn game là tự thêm. games: đối thủ này để tham khảo cho game nào của team.
  const SAND = ["Sand Bus", "Bus Sand 2"], TIDY = ["Tidy Sort"];
  const DEFAULT_APPS = [
    { name: "Sand Bus Traffic : Bus Puzzle", games: SAND }, { name: "Jam Bus:Sandfall", studios: ["Nova Games Technology Limited"], games: SAND },
    { name: "Sandy Bus: Masterpiece", names: ["Sandy Bus: ASMR Masterpiece"], studios: ["Hyper Surfer Games", "Finger Rush Limited"], games: SAND },
    { name: "Tidy Room!", studios: ["Circle Games Teknoloji A.Ş.", "Circle Games Teknoloji Anonim Sirketi"], games: TIDY }, { name: "Happy Tidy Room", studios: ["Brave Labs", "Brave HK Limited"], games: TIDY },
    { name: "Tidy House", names: ["Tidy House: Room Sort Puzzle", "Tidy House: Clean Room Sort"], studios: ["Shycheese", "SUPLIFE PTE. LTD."], games: TIDY },
    { name: "Cozy Repair", studios: ["FALCON GAMES", "CONE LIMITED", "CYLINDER GLOBAL PTE. LTD."], games: TIDY }, { name: "Amochi: Rooom Sort", names: ["Amochi: Room Sort", "Amochi"], studios: ["ABF ALPENHOF"], games: TIDY },
  ];
  const DEFAULT_GAMES = [...new Set(DEFAULT_APPS.flatMap((s) => s.games))];
  const SAVED_APPS = [...DEFAULT_APPS], SAVED_GAMES = [...DEFAULT_GAMES];
  // Áp danh sách người dùng tự sửa (games.js) lên danh sách mặc định. Đổi ngay trong hai mảng trên để mọi nơi đang dùng đều thấy.
  function useRivals(rivals = {}) {
    const apps = DEFAULT_APPS.map((s) => ({ ...s, games: s.games.filter((game) => !Object.hasOwn(rivals, game)) }));
    for (const [game, names] of Object.entries(rivals)) for (const name of names || []) {
      const known = apps.find((s) => hasName(s, name));
      if (known) known.games = [...new Set([...known.games, game])];
      else apps.push({ name, games: [game], own: true });
    }
    SAVED_APPS.splice(0, Infinity, ...apps.filter((s) => s.games.length));
    SAVED_GAMES.splice(0, Infinity, ...new Set([...DEFAULT_GAMES, ...Object.keys(rivals)].filter((game) => rivals[game] !== null)));
  }
  // Kế hoạch game chốt với pet cho tuần này. Tuần không dùng pet thì không có, mọi thứ giữ thứ tự mặc định.
  function briefOf(briefs, now = new Date()) {
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
    return briefs?.[monday.toLocaleDateString("sv-SE")] || null;
  }
  // App tự thêm phải trùng đúng tên, vì tên ngắn như "Bus" sẽ khớp nhầm phần đầu của nhiều app.
  const gamesOfApp = (name) => (SAVED_APPS.find((s) => hasName(s, name)) || SAVED_APPS.find((s) => !s.own && startsLike(s, name)))?.games || [];
  // Đối thủ của game đứng trước thì lên trước; app chưa biết thuộc game nào nằm cuối, giữ nguyên thứ tự.
  function byBrief(items, brief) {
    if (!brief) return items;
    const at = ({ name }) => { const i = brief.order.findIndex((game) => gamesOfApp(name).includes(game)); return i < 0 ? brief.order.length : i; };
    return [...items].sort((a, b) => at(a) - at(b));
  }
  const table = (records, brief) => byBrief(groups(records).flatMap((g) => order(g, "impression")), brief);

  // Bảng Research mỗi tuần: mỗi app lấy các mẫu mạnh nhất năm, rồi tới các mẫu mới 30 ngày.
  // used là mẫu của các tuần trước: cùng quảng cáo, cùng hình hoặc cùng file thì bỏ qua.
  // Riêng mẫu cũ còn chạy và mạnh gấp đôi mức giữa thì mỗi app giữ lại một, có "again" để AI tìm cách khai thác khác.
  const SHEET_SECTIONS = ["top", "recent"], SHEET_PICKS = 5, STILL_STRONG = 2;
  function stillStrong(records, app, used) {
    const mine = records.filter((r) => r.game === app.key && SHEET_SECTIONS.includes(r.section));
    for (const r of order(mine.filter((r) => r.running), "impression").sort((a, b) => b.perDay - a.perDay)) {
      if (!(signal(r, mine).ratio >= STILL_STRONG)) return [];
      const olds = used.filter((old) => sameWeeklyAsset(old, r));
      if (olds.length) return [{ ...r, again: [...new Set([r.adKey, ...olds.map((old) => old.adKey)])] }];
    }
    return [];
  }
  // Những hướng các tuần trước đã rút ra từ chính mẫu này, mới nhất trước.
  const pastIdeas = (record, directions, week) => Object.entries(directions).filter(([key]) => key < week).sort(([a], [b]) => b.localeCompare(a))
    .flatMap(([, items]) => items).filter((d) => d.adKeys?.some((key) => record.again?.includes(key))).map(({ title, make }) => ({ title, make }));
  function sheetPicks(records, apps, used = []) {
    const taken = [...used];
    return apps.flatMap((app) => [...stillStrong(records, app, used), ...SHEET_SECTIONS.flatMap((section) => {
      const picks = [];
      for (const r of order(records.filter((r) => r.game === app.key && r.section === section), "impression")) {
        if (picks.length === SHEET_PICKS) break;
        if (taken.some((old) => sameWeeklyAsset(old, r))) continue;
        picks.push(r);
        taken.push(r);
      }
      return picks;
    })]);
  }
  const assetId = (r) => ({ adKey: r.adKey, assetHash: r.assetHash || r.raw?.image_ahash_md5 || "", off: r.off || "" });

  const groupKey = (r) => `${r.game}#${r.section}`;
  function groups(records) {
    const result = new Map();
    for (const r of records) result.set(groupKey(r), [...(result.get(groupKey(r)) || []), r]);
    return [...result.values()];
  }

  // Google Sheets có thể bỏ qua chiều cao HTML. Giữ chỗ cho ảnh REF bằng cột ngăn I.
  const REF_SPACER = Array(9).fill("·").join("\n");
  const LINK_TEXT = { 7: "Mở trên SocialPeta", 9: "Mở file gốc" };

  function toHtml(records, researchDate, { header, summaries = {} }) {
    const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    const rich = (value) => emphasisParts(value).map(({ text, bold }) => bold ? `<b>${esc(text)}</b>` : esc(text)).join("");
    const td = (content, style = "", attrs = "") => `<td ${attrs} style="border:1px solid #dce4ec;vertical-align:top;white-space:pre-wrap;word-wrap:break-word;wrap-strategy:4;font-family:Arial;font-size:10pt;color:#192b3b;${style}">${content}</td>`;
    const HEAD = "font-weight:bold;text-align:left;background-color:#243d54;color:#ffffff;vertical-align:middle;";
    const SUBHEAD = "font-weight:bold;background-color:#e6eef6;vertical-align:middle;";
    const GROUP = "font-weight:bold;text-align:left;background-color:#e2edf6;color:#193d5d;vertical-align:middle;";
    const rows = [];
    if (header) {
      const top = [], bottom = [];
      COLUMNS.forEach((c, i) => {
        const span = COLUMNS.filter((x) => x.group === c.group).length;
        if (COLUMNS[i - 1]?.group !== c.group) top.push(td(esc(c.group), HEAD, c.title === undefined ? 'rowspan="2"' : `colspan="${span}"`));
        if (c.title !== undefined) bottom.push(td(esc(c.title), SUBHEAD));
      });
      rows.push(top, bottom);
    }
    for (const group of groups(records)) {
      if (header) {
        const { name, section } = group[0];
        rows.push([
          td(esc(`${name} · ${SECTIONS[section].banner}`), GROUP, 'colspan="7"'),
          ...COLUMNS.slice(7).map(() => td("", GROUP))
        ]);
      }
      group.forEach((r, n) => {
        const fill = n % 2 === 0 ? "#ffffff" : "#f4f7fa";
        const background = `background-color:${fill};`;
        rows.push(toRow(r, researchDate).flatMap((value, i) => {
          if (i === 3) return td(r.image ? esc(`=IMAGE("${r.image}")`) : "", background);
          if (i === 8) return td(r.image ? REF_SPACER : "", `${background}color:${fill};`);
          if (LINK_TEXT[i]) return value
            ? td(`<a class="in-cell-link" href="${esc(value)}">${LINK_TEXT[i]}</a>`, background, `data-sheets-hyperlink="${esc(value)}"`)
            : td("", background);
          if (i === 18) return td(n === 0 ? rich(summary(group, summaries[groupKey(r)])) : "", background, 'colspan="2"');
          if (i === 19) return [];
          const alignment = i === 0 ? "text-align:center;" : i === 1 ? "font-weight:bold;" : "";
          const safe = /^[=+@]/.test(value) ? `'${value}` : value;
          return td([2, 4, 5, 6].includes(i) ? rich(safe) : esc(safe), background + alignment);
        }));
      });
    }
    return `<meta charset="utf-8"><google-sheets-html-origin><table data-sheets-root="1"><tbody>${rows.map((r) => `<tr>${r.join("")}</tr>`).join("")}</tbody></table>`;
  }

  // Dạng dán thẳng vào Google Sheets: ô nhiều dòng được bọc ngoặc kép, ảnh REF thành công thức IMAGE.
  function toTsv(records, researchDate) {
    const cell = (value) => {
      const text = String(value ?? "");
      const safe = /^[=+@]/.test(text) ? `'${text}` : text;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    return records.map((r) => {
      const cells = toRow(r, researchDate).map(cell);
      if (r.image) cells[3] = `"=IMAGE(""${r.image}"")"`;
      return cells.join("\t");
    }).join("\n");
  }

  return { useRivals, sameName, hasLetters, SAVED_APPS, SAVED_GAMES, namesOf, briefOf, gamesOfApp, byBrief, exactApp, signal, HOOK_TYPES, hookTypes, sheetPicks, pastIdeas, SHEET_SECTIONS, SHEET_PICKS, assetId, diversifyWeekly, conciseText, emphasisParts, compactBullets, balanceWeekly, seasonalCalendar, weeklyRows, weekKey, sameWeeklyAsset, angles, observedAge, observation, COLUMNS, SECTIONS, groupApps, appOf, shortName, pick, toRecord, toRow, toTsv, toHtml, aiContent, inherit, table, groupKey, groups, summary, suggest, lifeText, reason, unique, order, insights, prompt, fileName, detailUrl, dateText, compact };
})();
if (typeof module !== "undefined") module.exports = Core;


