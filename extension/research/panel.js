// Giao diện 3 bước: Tìm -> Chọn -> Bảng kết quả. Chạy ở thanh bên hoặc toàn màn hình, điều khiển tab SocialPeta cùng cửa sổ.
const VERSION = "2.2.0"; // phải trùng manifest.json, có test kiểm
const SITE = "https://socialpeta.com/";
const LIST_URL = `${SITE}modules/creative/display-ads`;
const FULL = new URLSearchParams(location.search).has("full");
const MAX_APPS = 5;
const PAGE_SIZE = 60;
const DETAIL_TABS = 3;       // số trang chi tiết mở cùng lúc
const AI_PARALLEL = 6;       // số creative AI xem cùng lúc
const SHOT_GAP = 520;        // Chrome chỉ cho chụp 2 lần mỗi giây
const NETWORKS = ["AppLovin", "Google Ads", "Facebook Ads", "UnityAds", "TikTok"];
const FORMATS = ["Playable", "Video", "Image"];
const MODES = { quick: ["recent"], overview: ["recent", "top"], week: ["week"], recent: ["recent"], quarter: ["quarter"], top: ["top"] };
const SECTION_LABEL = { top: "Mạnh nhất năm", recent: "Mới 30 ngày", week: "Mới 7 ngày", quarter: "Mạnh nhất 90 ngày", page: "Tự chọn trên trang" };
const SORT_LABEL = { worth: "Đang lên mạnh", impression: "Impression cao nhất", newest: "Mới nhất", longest: "Chạy lâu nhất", niche: "Ngách: ít người thấy" };
const SORT_HINT = {
  worth: "Creative mới, được ghi nhận gần đây, impression mỗi ngày cao đứng trước.", impression: "Creative được hiển thị nhiều nhất đứng trước.",
  newest: "Creative vừa ra đứng trước.", longest: "Creative đối thủ nuôi lâu nhất đứng trước.",
  niche: "Impression thấp mà đối thủ vẫn giữ chạy lâu đứng trước. Có thể là hướng ít người để ý."
};
const ICONS = {
  home: "M15 5l-7 7 7 7",
  full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", side: "M4 5h16v14H4zM14 5v14", gear: "M5 7h9M18 7h1M5 17h1M10 17h9M16 5v4M8 15v4",
  close: "M6 6l12 12M18 6L6 18", check: "M5 12.5l4.5 4.5L19 7.5", open: "M14 5h5v5M19 5l-8 8M10 6H5v13h13v-5"
};

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowSeconds = () => Math.floor(Date.now() / 1000);
const el = (tag, { attrs = {}, ...props } = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false && c !== ""));
  return node;
};
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS(svg.namespaceURI, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

// saved = các creative đã chọn, cũng chính là bảng kết quả.
const state = {
  apps: [], recentApps: [], saved: [], summaries: {}, run: { apps: [], records: [], now: 0, date: "" },
  settings: { networks: ["AppLovin"], limit: "120", capture: true, myGame: "", sheetUrl: "", header: true, aiModel: "" }, aiKey: "", aiModels: [],
  view: FULL ? "pick" : "find", filter: { media: "", age: "14", country: "", app: "", sort: "worth" }, shown: PAGE_SIZE,
  weekly: {}, weeklyReports: {}, showUsedWeekly: false, busy: false, stopped: false
};

// Gom các lần lưu sát nhau thành một, vì lúc chạy song song dữ liệu đổi liên tục.
const unsaved = new Set();
let saveTimer;
function flush() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!unsaved.size) return;
  const data = Object.fromEntries([...unsaved].map((k) => [k, state[k]]));
  unsaved.clear();
  return chrome.storage.local.set(data);
}
function save(...keys) {
  for (const key of keys) unsaved.add(key);
  if (keys.includes("saved")) chrome.storage.local.set({ pickedKeys: state.saved.map((r) => r.adKey) }); // trang SocialPeta đọc để đánh dấu
  saveTimer ||= setTimeout(flush, 250);
}

// ---------- Nói chuyện với tab SocialPeta ----------
class PageError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

async function findTab() {
  const tabs = await chrome.tabs.query({ currentWindow: true, url: `${SITE}*` });
  return tabs.find((t) => t.active) || tabs[0] || null;
}

async function send(tabId, message) {
  const answer = await chrome.tabs.sendMessage(tabId, message);
  if (!answer) throw new PageError("NO_ANSWER", "Trang SocialPeta chưa sẵn sàng.");
  if (!answer.ok) throw new PageError(answer.code, answer.message);
  return answer.value;
}
const ping = (tabId) => send(tabId, { command: "page" }).catch(() => null); // trang chưa có extension thì coi như chưa kết nối

// Mở URL trong tab có sẵn (hoặc tab nền mới), chờ trang MỚI trả lời (pageId đổi) để không nhầm với trang cũ.
async function openIn(tabId, url) {
  const before = tabId && await ping(tabId);
  const tab = tabId ? await chrome.tabs.update(tabId, { url }) : await chrome.tabs.create({ url, active: false });
  const end = Date.now() + 45000;
  while (Date.now() < end) {
    await sleep(100);
    const page = await ping(tab.id);
    if (page && page.pageId !== before?.pageId) return tab.id;
  }
  throw new PageError("TIMEOUT", "Trang SocialPeta tải quá 45 giây. Kiểm tra mạng rồi thử lại.");
}
let openingList;
function openList() {
  return openingList ||= openIn(undefined, LIST_URL).finally(() => { openingList = null; });
}

// Đăng xuất giữa chừng: mọi việc đang chạy cùng chờ một lần đăng nhập rồi làm lại đúng bước đó.
let login = null;
async function withLogin(work) {
  for (;;) {
    try {
      return await work();
    } catch (error) {
      if (error.code !== "LOGGED_OUT") throw error;
      login ||= waitForLogin().finally(() => { login = null; });
      await login;
    }
  }
}

async function waitForLogin() {
  const text = $("status").textContent;
  setStatus("SocialPeta đã đăng xuất. Đăng nhập ở tab SocialPeta rồi bấm chạy tiếp.");
  $("resume").hidden = false;
  await new Promise((resolve) => {
    $("resume").onclick = resolve;
    $("stop").addEventListener("click", resolve, { once: true });
  });
  $("resume").hidden = true;
  checkStop();
  setStatus(text);
}

// ---------- Trạng thái trang SocialPeta ----------
async function refreshPage() {
  if (state.busy) return;
  const tab = await findTab(), page = tab && await ping(tab.id);
  const set = (text, label, action) => {
    const button = label && el("button", { className: "text", textContent: label, onclick: action });
    $("page").className = page && !page.loggedOut ? "on" : "";
    $("page").replaceChildren(el("i"), el("span", { className: "clip", textContent: text }), ...(button ? [button] : []));
  };
  if (!tab) set("", "Mở SocialPeta", () => chrome.tabs.create({ url: LIST_URL, active: !FULL }));
  else if (!page) set("Chưa kết nối", "Tải lại trang", () => chrome.tabs.reload(tab.id));
  else if (page.loggedOut) set("SocialPeta chưa đăng nhập");
  else set("Đã kết nối");

  const offer = page?.loggedOut ? null : page?.kind === "detail" ? ["Bạn đang xem một creative.", "Chọn creative này", () => withCapture(saveCurrent)]
    : page?.count ? [`Trang SocialPeta đang có ${page.count} creative.`, "Lấy cả trang", () => job(takePage)] : null;
  $("fromPage").hidden = !offer;
  if (offer) [$("fromPageText").textContent, $("fromPageButton").textContent, $("fromPageButton").onclick] = offer;
}
let refreshTimer;
const refreshSoon = () => { clearTimeout(refreshTimer); refreshTimer = setTimeout(refreshPage, 400); };

// ---------- Ô tìm app: gợi ý lấy thẳng từ ô tìm kiếm SocialPeta ----------
let options = [], active = -1, lookupTurn = 0, lookupTimer;

function showOptions(children) {
  $("options").replaceChildren(...children);
  $("options").hidden = !children.length;
  $("query").setAttribute("aria-expanded", String(children.length > 0));
}
const note = (text) => el("li", { className: "note", textContent: text });

async function lookup(text) {
  const turn = ++lookupTurn;
  const current = () => turn === lookupTurn && $("query").value.trim() === text;
  showOptions([note("Đang hỏi SocialPeta")]);
  try {
    const tabs = await chrome.tabs.query({ currentWindow: true, url: LIST_URL + "*" });
    const eligible = tabs.filter((t) => new URL(t.url).pathname === new URL(LIST_URL).pathname);
    const tab = eligible.find((t) => t.active) || eligible[0];
    const tabId = tab?.id ?? await openList();
    if (!current()) return;
    const found = await send(tabId, { command: "lookup", names: [text, Core.shortName(text)].filter(Boolean) });
    if (!current()) return;
    options = Core.groupApps(found);
    active = options.length ? 0 : -1;
    if (options.length) drawOptions();
    else showOptions([note(`SocialPeta không có app nào khớp "${text}". Thử ít chữ hơn.`)]);
  } catch (error) {
    if (!current() || error.code === "CANCELLED") return;
    showOptions([note(error.code === "LOGGED_OUT" ? "SocialPeta chưa đăng nhập. Đăng nhập ở tab SocialPeta rồi gõ lại." : error.message)]);
  }
}

const logo = (app, className = "logo") => app.logo ? el("img", { src: app.logo, alt: "", className }) : el("span", { className });

function drawOptions() {
  showOptions(options.map((app, i) => el("li", {
    id: `option-${i}`, attrs: { role: "option", "aria-selected": String(i === active) },
    onmousedown: (event) => { event.preventDefault(); choose(app); }
  }, logo(app, ""),
  el("div", {}, el("strong", { className: "clip", textContent: app.name }),
    el("small", { className: "clip", textContent: [app.developer, app.os.join(" + ")].filter(Boolean).join(", ") })),
  el("div", { className: "num" }, el("span", { textContent: Core.compact(app.ads90) }), el("small", { textContent: "ads 90 ngày" })))));
  $("query").setAttribute("aria-activedescendant", active >= 0 ? `option-${active}` : "");
  $(`option-${active}`)?.scrollIntoView({ block: "nearest" });
}

function closeOptions() {
  lookupTurn++;
  clearTimeout(lookupTimer);
  options = [];
  active = -1;
  showOptions([]);
}

function choose(app) {
  closeOptions();
  $("query").value = "";
  if (state.apps.some((a) => a.key === app.key)) return;
  if (state.apps.length >= MAX_APPS) return toast(`Tối đa ${MAX_APPS} app mỗi lượt.`);
  state.apps.push(app);
  state.recentApps = [app, ...state.recentApps.filter((a) => a.key !== app.key)].slice(0, 6);
  save("apps", "recentApps");
  drawForm();
  if (state.view === "ai") draw();
}

$("query").addEventListener("input", () => {
  clearTimeout(lookupTimer);
  const text = $("query").value.trim();
  if (text.length < 2) return closeOptions();
  lookupTimer = setTimeout(() => lookup(text), 300);
});
$("query").addEventListener("keydown", (event) => {
  if (event.key === "Escape") return closeOptions();
  if (event.key === "Enter" && $("query").value.trim()) {
    event.preventDefault(); // Enter chọn gợi ý, không chạy research với tên gõ dở
    if (options[active]) choose(options[active]);
    return;
  }
  if (!options.length || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
  event.preventDefault();
  active = (active + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
  drawOptions();
});
$("query").addEventListener("blur", closeOptions);

function drawForm() {
  const { settings, apps, recentApps, busy } = state;
  const remove = (app) => {
    state.apps = apps.filter((a) => a !== app);
    save("apps");
    drawForm();
    if (state.view === "ai") draw();
  };
  const chosen = apps.map((app) => el("span", { className: "app" }, logo(app, ""), el("span", { className: "clip", textContent: app.name }),
    el("button", { type: "button", ariaLabel: `Bỏ ${app.name}`, disabled: busy, onclick: () => remove(app) }, icon("close"))));
  const recent = recentApps.filter((r) => !apps.some((a) => a.key === r.key)).slice(0, 3)
    .map((app) => el("button", { type: "button", className: "app recent", title: "Thêm lại app đã tìm", disabled: busy, onclick: () => choose(app) },
      logo(app, ""), el("span", { className: "clip", textContent: app.name })));
  $("chosen").replaceChildren(...chosen, ...recent);
  $("networks").replaceChildren(...NETWORKS.map((name) => el("button", {
    type: "button", textContent: name, attrs: { "aria-pressed": String(settings.networks.includes(name)) },
    onclick: () => {
      settings.networks = NETWORKS.filter((n) => settings.networks.includes(n) !== (n === name));
      save("settings");
      drawForm();
    }
  })));
  $("sheetStart").disabled = $("start").disabled = busy || !apps.length;
  $("network-all").disabled = busy || settings.networks.length === NETWORKS.length;
  $("network-none").disabled = busy || !settings.networks.length;
  $("network-hint").hidden = Boolean(settings.networks.length);
  const aiStart = $("weekly-start");
  if (aiStart) aiStart.disabled = busy || !apps.length;
  $("query").disabled = $("fromPageButton").disabled = busy;
}

// ---------- Chạy việc ----------
const setStatus = (text) => { $("status").textContent = text; };
const warn = (text, label, action) => $("warnings").append(el("li", {}, text, label && " ", label && el("button", { className: "text", textContent: label, onclick: action })));
let toastTimer;
function toast(text, label, action) {
  $("toast").replaceChildren(text, ...(label ? [el("button", { textContent: label, onclick: () => { $("toast").hidden = true; action(); } })] : []));
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, 6000);
}
const checkStop = () => { if (state.stopped) throw new PageError("STOPPED", "Đã dừng."); };

// Mọi việc dùng tab SocialPeta đều chạy qua đây: một việc một lúc, có nút dừng, lỗi nào cũng hiện ra.
async function job(work, ...args) {
  if (state.busy) return;
  Object.assign(state, { busy: true, stopped: false });
  $("warnings").replaceChildren();
  $("progress").hidden = false;
  $("bar").removeAttribute("value");
  setStatus("Đang bắt đầu");
  drawForm();
  draw();
  try {
    await work(...args);
  } catch (error) {
    if (error.code !== "STOPPED") {
      console.error(error);
      warn(error.message);
    }
  } finally {
    state.busy = false;
    $("progress").hidden = true;
    flush();
    drawForm();
    draw();
    refreshPage();
  }
}

// Quyền chụp phải xin ngay trong cú bấm. Chrome chỉ hỏi lần đầu; từ chối thì vẫn chạy, chỉ thiếu ảnh cap.
async function withCapture(work, ...args) {
  if (state.busy) return;
  const granted = !state.settings.capture || await chrome.permissions.request({ origins: ["<all_urls>"] });
  await job(work, ...args);
  if (!granted) warn("Chưa có quyền chụp trang nên không có ảnh cap chỉ số. Số liệu dạng chữ vẫn đủ.");
}

// Chạy nhiều việc cùng lúc. Một việc lỗi nặng thì không nhận việc mới, chờ việc dở xong rồi mới báo lỗi.
async function pool(items, size, work) {
  const queue = [...items];
  const runner = async () => {
    while (queue.length) {
      checkStop();
      try {
        await work(queue.shift());
      } catch (error) {
        queue.length = 0;
        throw error;
      }
    }
  };
  const failed = (await Promise.allSettled(Array.from({ length: Math.min(size, queue.length) }, runner))).find((r) => r.status === "rejected");
  if (failed) throw failed.reason;
}

const known = () => new Map([...state.run.records, ...state.saved].filter((r) => r.deep || r.ai).map((r) => [r.adKey, r]));

function startRun(apps, now, records = []) {
  state.run = { apps, records, now, date: Core.dateText(now) };
  Object.assign(state, { shown: PAGE_SIZE, view: "pick" });
  Object.assign(state.filter, { media: "", age: "14", country: "", app: "" });
}

async function research(forWeekly = false, selectedApps = state.apps, forSheet = false) {
  const mode = forWeekly || forSheet ? "quick" : document.querySelector("[name=mode]:checked").value;
  const sections = forSheet ? Core.SHEET_SECTIONS : forWeekly ? ["recent", "quarter"] : MODES[mode];
  const started = performance.now();
  const networks = forWeekly ? [] : [...state.settings.networks];
  const now = nowSeconds(), old = known();
  const sampleLimit = mode === "quick" ? 60 : Number(state.settings.limit);
  const apps = [...selectedApps];
  if (!forWeekly) startRun(apps, now);
  const run = forWeekly ? { apps, records: [] } : state.run;
  setStatus("Đang kết nối với danh sách SocialPeta");
  draw();
  // Chạy tìm kiếm trên một tab nền riêng để bộ lọc thủ công không ảnh hưởng đến lượt chạy.
  const steps = sections.flatMap((section) => run.apps.map((app) => ({ section, app })));

  const tab = await chrome.tabs.create({ url: LIST_URL, active: false });
  try {
    await chrome.tabs.update(tab.id, { autoDiscardable: false });
    const deadline = Date.now() + 45000;
    while (!await ping(tab.id)) {
      checkStop();
      if (Date.now() >= deadline) throw new PageError("TIMEOUT", "SocialPeta tải quá 45 giây.");
      await sleep(250);
    }
    for (const [i, { section, app }] of steps.entries()) {
      checkStop();
      const { period, onlyNew } = Core.SECTIONS[section];
      setStatus(`Đang tìm ${app.name}, ${SECTION_LABEL[section].toLowerCase()}`);
      $("bar").value = i / steps.length;
      const query = { command: "search", keyword: app.name, networks, period, onlyNew, pages: Math.ceil(sampleLimit / 60) };
      const result = await withLogin(async () => {
        checkStop();
        try {
          return await send(tab.id, query);
        } catch (error) {
          if (error.code !== "RELOAD" && error.code !== "TIMEOUT") throw error;
          await openIn(tab.id, LIST_URL);
          checkStop();
          return send(tab.id, query);
        }
      });
      const records = Core.pick(result.list, app, sampleLimit).map((c) => Core.inherit(Core.toRecord(c, null, { game: app.key, section, now }), old.get(c.ad_key)));
      if (!records.length) warn(`${app.name}: không có creative "${SECTION_LABEL[section]}" trên ${networks.join(", ") || "mọi network"}.`);
      if (result.partial) warn(`${app.name}, ${SECTION_LABEL[section].toLowerCase()}: SocialPeta không trả trang tiếp theo nên chỉ có ${result.list.length} creative đầu.`);
      run.records.push(...records);
      run.elapsedSeconds = Math.round((performance.now() - started) / 1000);
      if (!forWeekly) {
        save("run");
        draw();
      }
    }
  } finally {
    await chrome.tabs.remove(tab.id).catch(() => {});
  }
  return run;
}

// Làm trọn bảng Research của tuần: tìm, tự chọn mẫu, cap chỉ số, AI viết. Bảng cũ chỉ bị thay khi đã tìm được mẫu mới.
async function sheetResearch() {
  const { records, apps } = await research(false, state.apps, true);
  const picks = Core.sheetPicks(records, apps);
  if (!picks.length) throw new Error("Không tìm được creative nào để làm bảng. Thử chọn thêm network hoặc app khác.");
  Object.assign(state, { saved: picks.map((r) => ({ note: "", ...r })), summaries: {}, view: "table" });
  save("saved", "summaries");
  await chrome.storage.local.set({ savedAt: Date.now() });
  draw();
  await process(state.saved);
  toast(`Xong bảng Research: ${state.saved.length} creative của ${apps.length} app.`, "Copy vào Sheets", copySheet);
}

const needsAi = (r) => !r.ai && !r.aiError;

// Đọc trang chi tiết và cho AI xem cùng lúc, không chờ nhau.
async function process(records) {
  const { capture } = state.settings, todo = Core.unique(records);
  const deep = capture ? todo.filter((r) => !r.deep) : [], ai = state.aiKey ? todo.filter((r) => !r.ai) : [];
  let aiDone = 0, deepDone = 0;
  const show = () => {
    setStatus([ai.length && `AI xem ${aiDone}/${ai.length}`, deep.length && `Cap chỉ số ${deepDone}/${deep.length}`].filter(Boolean).join(", "));
    $("bar").value = (aiDone + deepDone) / Math.max(1, ai.length + deep.length);
    drawSoon();
  };
  show();
  const results = await Promise.allSettled([readDeep(deep, () => { deepDone++; show(); }), analyze(ai, () => { aiDone++; show(); })]);
  const failed = results.find((r) => r.status === "rejected");
  if (failed) throw failed.reason;
}

// AI xem từng creative rồi viết Creative Content và Nhận xét. Nhận xét người dùng tự viết luôn được giữ.
async function analyze(records, tick) {
  const isStopped = () => state.stopped;
  await pool(records, AI_PARALLEL, async (record) => {
    try {
      const ai = await AI.analyze(aiAccess(), record, isStopped);
      const note = ai.comments.map((c) => `- ${c}`).join("\n");
      patch(record.adKey, (r) => ({ ai, aiError: "", content: ai.content, creativeContent: Core.aiContent(ai), ...(r.note && r.noteBy !== "AI" ? {} : { note, noteBy: "AI" }) }));
    } catch (error) {
      if (["AI_KEY", "AI_QUOTA", "AI_BUSY"].includes(error.code)) throw error; // creative sau cũng sẽ lỗi y vậy
      console.error(error);
      patch(record.adKey, () => ({ aiError: error.message }));
    }
    tick();
  });
  const changed = new Set(records.map((r) => r.adKey));
  const groups = Core.groups(Core.table(state.saved).filter((r) => r.ai)).filter((g) => g.length > 1 && g.some((r) => changed.has(r.adKey)));
  if (groups.length) setStatus("AI đang viết tổng kết");
  await pool(groups, AI_PARALLEL, async (group) => {
    const facts = Core.insights(state.run.records.filter((r) => r.game === group[0].game)).map((x) => `${x.title}: ${x.proof}`).join("\n");
    state.summaries[Core.groupKey(group[0])] = await AI.summarize(aiAccess(), group[0].name, facts, group.map((r) => ({ ...r, firstSeenText: Core.dateText(r.firstSeen) })), isStopped);
    save("summaries");
  });
}

// Một creative có thể nằm ở nhiều phần và cả bảng kết quả: sửa thì sửa hết.
function patch(adKey, change) {
  const apply = (r) => r.adKey === adKey ? { ...r, ...change(r) } : r;
  state.run.records = state.run.records.map(apply);
  state.saved = state.saved.map(apply);
  save("run", "saved");
}

// Mở nhiều trang chi tiết ở tab nền, tab nào có số thì đưa lên trước một nhịp để cap rồi chuyển tab kế.
async function readDeep(records, tick) {
  if (!records.length) return;
  const [home] = await chrome.tabs.query({ active: true, currentWindow: true });
  const ours = new Set([home.id]), strategyWait = state.aiKey ? 0 : 6000, canShoot = await chrome.permissions.contains({ origins: ["<all_urls>"] });
  const free = [];
  const missed = [];
  try {
    await pool(records, DETAIL_TABS, async (record) => {
      const { adKey, game, section, raw, name } = record;
      let tabId = free.pop();
      try {
        const result = await withLogin(async () => {
          tabId = await openIn(tabId, Core.detailUrl(raw));
          ours.add(tabId);
          return send(tabId, { command: "detail", adKey, strategyWait });
        });
        const shot = canShoot ? await shoot(tabId, ours) : "";
        if (canShoot && !shot) missed.push(record);
        const deep = Core.toRecord(raw, { ...result, shot }, { game, section, now: state.run.now || nowSeconds() });
        patch(adKey, (r) => r.deep ? { shot: shot || r.shot } : { ...deep, game: r.game, section: r.section, onlyNew: r.onlyNew, note: r.note, noteBy: r.noteBy, ...(r.ai && { content: r.content, creativeContent: r.creativeContent }) });
      } catch (error) {
        if (!["TIMEOUT", "API_ERROR"].includes(error.code)) throw error;
        warn(`Chưa đọc được trang chi tiết một creative của ${name}: ${error.message}`);
      }
      if (tabId) free.push(tabId);
      tick();
    });
  } finally {
    ours.delete(home.id);
    const [front] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (ours.has(front?.id)) await chrome.tabs.update(home.id, { active: true });
    await chrome.tabs.remove([...ours]).catch(console.error); // người dùng có thể đã tự đóng
    if (missed.length) warn(`${missed.length} creative chưa có ảnh cap chỉ số, thường do bạn chuyển tab lúc đang cap. Số liệu dạng chữ vẫn đủ.`, "Cap lại", () => withCapture(recapture, missed));
  }
}

function recapture(records) {
  let done = 0;
  setStatus("Đang cap lại chỉ số, đừng chuyển tab");
  return readDeep(records, () => { $("bar").value = ++done / records.length; });
}

// Chụp lần lượt từng tab. Người dùng đã chuyển sang trang khác thì không giật lại màn hình, bỏ qua ảnh đó.
let shotQueue = Promise.resolve(), lastShot = 0;
function shoot(tabId, allowed) {
  const result = shotQueue.then(async () => {
    const tab = await chrome.tabs.get(tabId), [front] = await chrome.tabs.query({ active: true, windowId: tab.windowId });
    if (!allowed.has(front?.id)) return "";
    if (front.id !== tabId) await chrome.tabs.update(tabId, { active: true });
    const box = await send(tabId, { command: "panel" });
    if (!box) return "";
    await sleep(Math.max(0, lastShot + SHOT_GAP - Date.now()));
    const [now] = await chrome.tabs.query({ active: true, windowId: tab.windowId });
    if (now?.id !== tabId) return "";
    lastShot = Date.now();
    const picture = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 90 });
    const bitmap = await createImageBitmap(await (await fetch(picture)).blob());
    const scale = bitmap.width / box.viewport;
    const canvas = el("canvas", { width: Math.round(box.width * scale), height: Math.round(box.height * scale) });
    canvas.getContext("2d").drawImage(bitmap, box.left * scale, box.top * scale, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.88);
  }).catch((error) => {
    console.error("Không cap được chỉ số", error);
    return "";
  });
  shotQueue = result;
  return result;
}

// Lấy đúng những gì người dùng đang tự lọc trên SocialPeta.
async function takePage() {
  setStatus("Đang lấy creative trên trang SocialPeta");
  const list = await send((await findTab()).id, { command: "readPage" });
  const now = nowSeconds(), old = known(), apps = new Map(list.map(Core.appOf).map((app) => [app.key, app]));
  startRun([...apps.values()], now, list.map((c) => Core.inherit(Core.toRecord(c, null, { game: Core.appOf(c).key, section: "page", now }), old.get(c.ad_key))));
  save("run");
}

async function saveCurrent() {
  setStatus("Đang lấy creative đang xem");
  const tab = await findTab(), result = await send(tab.id, { command: "detail", strategyWait: state.aiKey ? 0 : 6000 });
  const shot = state.settings.capture && await chrome.permissions.contains({ origins: ["<all_urls>"] }) ? await shoot(tab.id, new Set([tab.id])) : "";
  const record = Core.toRecord(result.data, { ...result, shot }, { game: Core.appOf(result.data).key, section: "page", now: nowSeconds() });
  keep({ ...record, onl: tab.url }, true);
  state.view = "table";
  toast("Đã đưa creative vào bảng.");
}

const isKept = (adKey) => state.saved.some((r) => r.adKey === adKey);

function keep(record, on) {
  const old = state.saved.find((r) => r.adKey === record.adKey);
  if (on && !old) state.saved.push({ note: "", ...record });
  if (on && old) state.saved = state.saved.map((r) => r === old ? Core.inherit(record, old) : r);
  if (!on) state.saved = state.saved.filter((r) => r !== old);
  if (on) chrome.storage.local.set({ savedAt: Date.now() }); // file tuần dựa vào ngày này để biết bảng còn mới
  save("saved");
}

function toggle(record) {
  keep(record, !isKept(record.adKey));
  if (state.view === "table") return draw();
  for (const tile of document.querySelectorAll(".tile")) markTile(tile);
  drawCounts();
}

// Người dùng bấm "+ Chọn" trên một creative của trang SocialPeta.
function pickFromPage(creative) {
  const old = state.run.records.find((r) => r.adKey === creative.ad_key) || state.saved.find((r) => r.adKey === creative.ad_key);
  toggle(old || Core.toRecord(creative, null, { game: Core.appOf(creative).key, section: "page", now: nowSeconds() }));
  if (state.view === "find" && !FULL) toast(`Đã chọn ${state.saved.length} creative.`, "Xem bảng", () => show("table"));
}

// ---------- Hiển thị ----------
const fmt = (n) => n.toLocaleString("vi-VN");
const show = (view) => { state.view = view; scrollTo(0, 0); draw(); };

const bar = (percents, labels) => el("div", { className: "bar" }, ...FORMATS.map((media) => percents[media] > 0 && el("span", {
  className: `f-${media}`, title: `${media} ${Math.round(percents[media])}%`,
  textContent: labels && percents[media] >= 12 ? `${Math.round(percents[media])}%` : "", attrs: { style: `width:${percents[media]}%` }
})));
const mix = (items) => Object.fromEntries(FORMATS.map((f) => [f, items.filter((r) => r.media === f).length / items.length * 100]));

function brand(app) {
  const records = state.run.records.filter((r) => r.game === app.key);
  if (!records.length) return null;
  const rows = Object.keys(SECTION_LABEL).map((s) => [s, records.filter((r) => r.section === s)]).filter(([, items]) => items.length);
  return el("section", { className: "brand" },
    el("div", { className: "head" }, logo(app), el("div", {}, el("h3", { textContent: app.name }),
      el("div", { className: "soft", textContent: [app.developer, app.ads90 && `${fmt(app.ads90)} quảng cáo trong 90 ngày`].filter(Boolean).join(", ") }))),
    el("div", { className: "mix" }, ...rows.flatMap(([s, items]) => [el("span", { textContent: SECTION_LABEL[s] }), bar(mix(items), true)])),
    el("div", { className: "legend" }, ...FORMATS.map((f) => el("span", {}, el("i", { className: `f-${f}` }), f))),
    el("dl", {}, ...Core.insights(records).flatMap((i) => [el("dt", { textContent: i.title }), el("dd", {}, i.proof)])));
}

function compareTable(apps) {
  const columns = apps.map((app) => Core.compare(app, state.run.records));
  const row = (title, cell) => el("tr", {}, el("th", { textContent: title, scope: "row" }), ...columns.map((c) => el("td", {}, cell(c))));
  return el("div", { className: "scroll" }, el("table", {},
    el("thead", {}, el("tr", {}, el("th"), ...columns.map((c) => el("th", { textContent: c.app.name, scope: "col" })))),
    el("tbody", {},
      row("Quảng cáo 90 ngày", (c) => c.app.ads90 ? fmt(c.app.ads90) : "Chưa rõ"),
      row("Định dạng", (c) => el("div", {}, bar(Object.fromEntries(c.formats.map((f) => [f.media, f.percent]))),
        ...c.formats.map((f) => el("div", { textContent: `${f.media} ${f.percent}%` })), el("small", { textContent: `trên ${c.baseCount} creative` }))),
      row("Impression mỗi ngày", (c) => Core.compact(c.perDay)),
      row("Mạnh nhất năm còn chạy", (c) => c.topRunning === null ? "Chưa lấy" : `${c.topRunning}%`),
      row("Bền nhất còn chạy", (c) => c.longestDays ? `${c.longestDays} ngày` : "Không có"))));
}

function insightBox() {
  const apps = state.run.apps.filter((a) => state.run.records.some((r) => r.game === a.key));
  if (state.busy || !apps.length || apps.length > MAX_APPS) return null;
  return el("details", { className: "insight", open: insightOpen, ontoggle: (e) => { insightOpen = e.target.open; } },
    el("summary", { textContent: apps.length > 1 ? `So sánh nhanh ${apps.length} đối thủ` : `Xem nhanh ${apps[0].name}` }),
    el("div", {}, ...(apps.length > 1 ? [compareTable(apps)] : []), ...apps.map(brand)));
}
let insightOpen = false;

const shortLife = (r) => Core.observation(r);

function markTile(tile) {
  const on = isKept(tile.dataset.key);
  tile.toggleAttribute("data-on", on);
  tile.firstChild.setAttribute("aria-pressed", String(on));
}

// Rê chuột vào video một nhịp thì phát không tiếng ngay trong ô.
function preview(media, record) {
  let timer, video;
  media.onmouseenter = () => {
    timer = setTimeout(() => {
      video = el("video", { src: record.off, muted: true, loop: true, autoplay: true, playsInline: true });
      media.append(video);
    }, 200);
  };
  media.onmouseleave = () => { clearTimeout(timer); video?.remove(); video = null; };
}

const picture = (record) => [record.image && el("img", { src: record.image, alt: "", loading: "lazy" }), el("em", { textContent: record.media })];

function tile(record) {
  const media = el("span", { className: "media" }, ...picture(record));
  if (record.media === "Video" && record.off) preview(media, record);
  const node = el("div", { className: "tile", attrs: { "data-key": record.adKey } },
    el("button", { type: "button", ariaLabel: `Chọn creative ${record.media} của ${record.name}`, onclick: () => toggle(state.run.records.find((r) => r.adKey === record.adKey)) },
      media, el("span", { className: "facts" }, el("b", { textContent: Core.compact(record.impression), title: "Impression, số ước tính của SocialPeta" }),
        el("span", { className: record.running ? "live" : "", textContent: shortLife(record) }),
        state.run.apps.length > 1 && el("span", { className: "clip", textContent: record.name }))),
    el("span", { className: "mark" }, icon("check")),
    record.off && el("button", { type: "button", className: "icon open", title: record.media === "Playable" ? "Chơi thử" : "Mở file gốc", ariaLabel: "Mở file gốc", onclick: () => chrome.tabs.create({ url: record.off }) }, icon("open")));
  markTile(node);
  return node;
}

function filters() {
  const { filter, run } = state;
  const set = (change) => { Object.assign(filter, change); state.shown = PAGE_SIZE; draw(); };
  const select = (key, label, choices) => {
    const node = el("select", { ariaLabel: label, onchange: (e) => set({ [key]: e.target.value }) }, ...choices.map(([value, text]) => el("option", { value, textContent: text })));
    node.value = filter[key];
    return node;
  };
  return el("div", { className: "tools" },
    select("sort", "Sắp xếp", Object.entries(SORT_LABEL)),
    select("media", "Định dạng", [["", "Mọi định dạng"], ...FORMATS.map((f) => [f, f])]),
    run.apps.length > 1 && select("app", "App", [["", "Mọi app"], ...run.apps.map((a) => [a.key, a.name])]),
    select("age", "Lần ghi nhận cuối", [["", "Mọi lần ghi nhận"], ["14", "Trong 14 ngày qua"], ["30", "Trong 30 ngày qua"], ["older", "Hơn 14 ngày trước"], ["unknown", "Chưa có ngày ghi nhận"]]),
    el("label", { className: "check" }, el("input", { type: "checkbox", checked: state.showUsedWeekly, onchange: (e) => { state.showUsedWeekly = e.target.checked; state.shown = PAGE_SIZE; draw(); } }), "Hiện mẫu đã lưu tuần khác"),
    select("country", "Thị trường", [["", "Mọi thị trường"], ...[...new Set(run.records.flatMap((r) => r.countries || r.raw?.countries || []))].sort().map((c) => [c, COUNTRY_NAMES[c] || c])]));
}

const empty = (title, text, label, action) => el("div", { className: "empty" }, el("strong", { textContent: title }), text,
  label && el("div", {}, el("button", { textContent: label, onclick: action })));

function matchesObservation(record, filter, now = nowSeconds()) {
  if (!filter) return true;
  const age = Core.observedAge(record.lastSeen, now);
  if (filter === "unknown") return age === null;
  return age !== null && (filter === "older" ? age > 14 : age <= Number(filter));
}

const WEEKLY_LIMIT = 10;
const briefDrafts = new Map();

function weeklyMatch(record, week) {
  return Object.entries(state.weekly)
    .find(([key, items]) => key !== week && [...items, ...(state.weeklyReports[key]?.archived || [])]
      .some((item) => Core.sameWeeklyAsset(item, record)))?.[0];
}

async function runWeekly() {
  const week = Core.weekKey();
  const kept = state.weekly[week] || [];
  const appKeys = state.apps.map((app) => app.key);
  const absent = missingWeeklyApps(kept);
  if (!appKeys.length) throw new Error("Chọn ít nhất một app để tìm creative.");
  const replacing = kept.length >= WEEKLY_LIMIT;
  const fillingMissing = replacing && absent.length > 0;
  const refreshing = replacing && !fillingMissing;
  const scanApps = fillingMissing ? absent : [...state.apps];
  const desired = fillingMissing
    ? Math.min(WEEKLY_LIMIT, absent.length * Math.max(1, Math.floor(WEEKLY_LIMIT / appKeys.length)))
    : refreshing ? WEEKLY_LIMIT : WEEKLY_LIMIT - kept.length;
  const run = await research(true, scanApps);
  checkStop();
  const now = nowSeconds();
  const candidates = Core.unique(run.records).filter((r) => matchesObservation(r, "14", now) &&
    !weeklyMatch(r, week) && ![...kept, ...(state.weeklyReports[week]?.archived || [])].some((item) => Core.sameWeeklyAsset(item, r)) &&
    (r.media === "Video" ? r.off : r.image));
  const isNew = (r) => {
    const age = Core.observedAge(r.firstSeen, now);
    return age !== null && age <= 7;
  };
  const fresh = candidates.filter(isNew).sort((a, b) => b.perDay - a.perDay);
  const sustained = candidates.filter((r) => !isNew(r)).sort((a, b) => b.impression - a.impression);
  const ranked = [];
  while (fresh.length || sustained.length) {
    for (const queue of [fresh, sustained]) {
      const next = queue.shift();
      if (next) ranked.push(next);
    }
  }
  const shortlist = Core.balanceWeekly(ranked, appKeys, 16);
  if (!shortlist.length) throw new Error("Chưa có mẫu mới với media và ngày ghi nhận phù hợp. Hãy tìm thêm app hoặc đổi phạm vi tìm.");
  const inspected = [];
  let completed = 0;
  const stopped = () => state.stopped;
  await pool(shortlist, Math.min(AI_PARALLEL, 4), async (record) => {
    checkStop();
    setStatus(`AI đang xem visual ${completed}/${shortlist.length}`);
    try {
      const visual = await AI.analyze(aiAccess(), record, stopped, true);
      inspected.push({ record, visual });
    } catch (error) {
      if (["AI_KEY", "AI_QUOTA", "AI_BUSY", "STOPPED"].includes(error.code)) throw error;
    } finally {
      completed++;
      $("bar").value = completed / (shortlist.length + 1);
    }
  });
  checkStop();
  if (!inspected.length) throw new Error("AI chưa đọc được media của mẫu nào. Kiểm tra model hỗ trợ video/ảnh.");
  setStatus("AI đang chọn creative và viết brief tuần");
  const remaining = desired;
  const report = await AI.weeklyReport(aiAccess(), inspected, remaining, stopped);
  checkStop();
  const covered = new Set((report.picks || []).map((pick) => inspected[pick.id - 1]?.record.game));
  const missing = appKeys.filter((key) => !covered.has(key) && inspected.some(({ record }) => record.game === key));
  for (const key of missing) {
    const sample = inspected.filter(({ record }) => record.game === key);
    const supplement = await AI.weeklyReport(aiAccess(), sample, Math.max(1, Math.floor(remaining / appKeys.length)), stopped);
    checkStop();
    for (const pick of supplement.picks || []) {
      const item = sample[pick.id - 1];
      if (item) (report.picks ||= []).push({ ...pick, id: inspected.indexOf(item) + 1 });
    }
  }
  const reviewed = [];
  for (const pick of report.picks || []) {
    const item = Number.isInteger(pick.id) ? inspected[pick.id - 1] : null;
    if (!item || reviewed.some((r) => Core.sameWeeklyAsset(r, item.record))) continue;
    const r = item.record;
    reviewed.push({ adKey: r.adKey, assetHash: r.raw?.image_ahash_md5 || "", name: r.name, media: r.media,
      onl: r.onl, off: r.off, image: r.image, game: r.game, network: r.network, country: r.country,
      days: r.days, perDay: r.perDay, weekScore: r.weekScore, timeline: r.timeline, popular: r.popular,
      artStyle: r.artStyle, content: item.visual.content, creativeContent: Core.aiContent(item.visual),
      angle: item.visual.video_theme, visual: item.visual.comments,
      lastSeen: r.lastSeen, firstSeen: r.firstSeen, impressions: r.impression,
      reason: pick.reason, brief: pick.brief, evidenceId: pick.id, suggestion: pick.suggestion, concept: pick.concept, focus: pick.focus });
  }
  const priority = fillingMissing ? absent.map((app) => app.key) : [...appKeys].sort((a, b) =>
    kept.filter((item) => item.game === a).length - kept.filter((item) => item.game === b).length);
  const chosen = Core.balanceWeekly(Core.diversifyWeekly(reviewed, kept), priority, remaining);
  if (!chosen.length) throw new Error("AI chưa trả mẫu hợp lệ. Có thể chạy lại.");
  const prior = kept.map((item) => ({ ...item,
    game: item.game || state.apps.find((app) => app.name === item.name)?.key || item.name }));
  const keptWithPicks = replacing
    ? Core.balanceWeekly(refreshing ? [...chosen, ...prior] : [...prior, ...chosen],
      [...new Set([...appKeys, ...prior.map((item) => item.game)])], WEEKLY_LIMIT)
    : [...kept, ...chosen];
  const weekly = { ...state.weekly, [week]: keptWithPicks };
  const previousReport = state.weeklyReports[week] || {};
  const previous = previousReport.points || [];
  const archived = [...(previousReport.archived || []), ...kept.filter((r) => !keptWithPicks.some((item) => item.adKey === r.adKey))];
  const weeklyReports = { ...state.weeklyReports, [week]: { ...previousReport, archived, points: [...(refreshing ? [] : previous), ...(report.points || [])], suggestions: [...(refreshing ? [] : previousReport.suggestions || []), ...(report.suggestions || [])], inspected: inspected.length, attempted: shortlist.length } };
  await chrome.storage.local.set({ weekly, weeklyReports });
  Object.assign(state, { weekly, weeklyReports });
  if (state.settings.capture) await enrichWeekly(week, chosen);
  for (const app of missingWeeklyApps(state.weekly[week])) {
    const analyzed = inspected.filter(({ record }) => record.game === app.key).length;
    warn(`${app.name}: ${analyzed ? "AI chưa trả mẫu đủ bằng chứng" : "chưa có mẫu đủ điều kiện hoặc đọc được media"} trong danh sách tuần này.`);
  }
  await runSeason(week, state.weekly[week], run.records);
  if (refreshing) toast(`Đã cập nhật ${keptWithPicks.filter((item) => chosen.some((r) => r.adKey === item.adKey)).length} mẫu mới trong báo cáo tuần.`);
  if (weekly[week].length < WEEKLY_LIMIT) warn(`Đã lưu ${weekly[week].length}/10 mẫu. Tìm thêm nguồn rồi chạy AI tiếp để bổ sung.`);
}

function missingWeeklyApps(items) {
  return state.apps.filter((app) => !items.some((r) => r.game === app.key || r.name === app.name));
}

async function enrichWeekly(week, records) {
  const items = (state.weekly[week] || []).filter((r) => records.some((target) => target.adKey === r.adKey) &&
    r.onl && (!r.image || !r.network || !r.shot));
  if (!items.length) return;
  const [home] = await chrome.tabs.query({ active: true, currentWindow: true });
  const allowed = new Set(home ? [home.id] : []);
  const canShoot = await chrome.permissions.contains({ origins: ["<all_urls>"] });
  let tabId, captured = 0;
  try {
    for (const [i, item] of items.entries()) {
      checkStop();
      setStatus(`Đang bổ sung ảnh và chỉ số ${i + 1}/${items.length}`);
      try {
        const detail = await withLogin(async () => {
          tabId = await openIn(tabId, item.onl);
          allowed.add(tabId);
          return send(tabId, { command: "detail", adKey: item.adKey, strategyWait: 0 });
        });
        const shot = item.shot || (canShoot ? await shoot(tabId, allowed) : "");
        if (shot) captured++;
        const source = Core.toRecord(detail.data, { ...detail, shot }, { game: item.game, section: "weekly", now: nowSeconds() });
        const fields = ["image", "shot", "network", "country", "days", "perDay", "weekScore", "timeline", "popular", "artStyle", "creativeContent"];
        const enriched = { ...item };
        for (const field of fields) if (!enriched[field] && source[field] != null) enriched[field] = source[field];
        const weekly = { ...state.weekly, [week]: state.weekly[week].map((r) => r.adKey === item.adKey ? enriched : r) };
        await chrome.storage.local.set({ weekly });
        state.weekly = weekly;
      } catch (error) {
        if (error.code === "STOPPED") throw error;
        warn(`${item.name}: chưa bổ sung được ảnh hoặc chỉ số (${error.message}).`);
      }
    }
  } finally {
    if (tabId) {
      const [front] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (home && front?.id === tabId) await chrome.tabs.update(home.id, { active: true }).catch(() => {});
      await chrome.tabs.remove(tabId).catch(() => {});
    }
  }
  if (canShoot && captured < items.length) warn(`Có ảnh chụp chỉ số cho ${captured}/${items.length} mẫu vừa xử lý.`);
}

async function refreshWeeklyIdeas(week, items) {
  setStatus("AI đang làm mới gợi ý từ creative đã lưu");
  const references = items.map((item) => ({ record: { ...item, impression: item.impressions },
    visual: { video_theme: item.angle, content: item.content, comments: item.visual || [], notes: item.creativeContent } }));
  const report = await AI.weeklyReport(aiAccess(), references, items.length, () => state.stopped);
  checkStop();
  const updates = new Map((report.picks || []).map((pick) => [pick.id, pick]));
  const revised = items.map((item, index) => {
    const pick = updates.get(index + 1);
    return pick ? { ...item, concept: pick.concept, focus: pick.focus, suggestion: pick.suggestion, brief: pick.brief } : item;
  });
  const weekly = { ...state.weekly, [week]: revised };
  const weeklyReports = { ...state.weeklyReports, [week]: { ...state.weeklyReports[week], points: report.points || [], suggestions: report.suggestions || [] } };
  await chrome.storage.local.set({ weekly, weeklyReports });
  Object.assign(state, { weekly, weeklyReports });
  weeklyView = "ideas";
  await runSeason(week, revised);
}

async function exportWeeklyExcel(week, items) {
  const records = Core.weeklyRows(items, [...state.run.records, ...state.saved]);
  const { buffer } = await Sheet.build({ records, now: nowSeconds(), date: week }, setStatus);
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  try { await chrome.downloads.download({ url, filename: `Huong danh tuan ${week}.xlsx` }); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 60000); }
}

async function runSeason(week, items, scanned = []) {
  setStatus("AI đang lên kế hoạch event");
  const date = new Date();
  const calendar = Core.seasonalCalendar(date);
  const previousWeeks = Object.keys(state.weeklyReports).filter((key) => key < week).sort().reverse().slice(0, 3)
    .map((key) => ({ week: key,
      plannedEvents: state.weeklyReports[key].season?.ideas || [],
      previousConcepts: (state.weekly[key] || []).map(({ name, angle, suggestion }) => ({ name, angle, suggestion }))
    }));
  const existingSignals = state.weeklyReports[week]?.season?.competitorSignals || [];
  const competitorSignals = scanned.length ? Core.angles(scanned, nowSeconds()).map((app) => ({
    name: app.name, sampled: app.total, tagged: app.tagged,
    themes: app.groups.slice(0, 12).map((group) => ({ label: group.label, count: group.records.length,
      firstSeenIn7Days: group.newWeek, lastSeenIn14Days: group.recent, networks: [...group.networks] }))
  })) : existingSignals;
  try {
    const season = await AI.seasonalPlan(aiAccess(), {
      today: Core.dateText(date.getTime() / 1000), upcoming: calendar, previousWeeks, competitorSignals,
      myGame: state.settings.myGame, marketSignals: [...new Set(items.map((item) => item.country).filter(Boolean))],
      references: items.map(({ name, angle, visual, suggestion, brief }) => ({ name, angle, visual, suggestion, brief }))
    }, () => state.stopped);
    checkStop();
    const weeklyReports = { ...state.weeklyReports, [week]: { ...state.weeklyReports[week], season: { ...season, calendar, competitorSignals } } };
    await chrome.storage.local.set({ weeklyReports });
    state.weeklyReports = weeklyReports;
  } catch (error) {
    if (error.code === "STOPPED") throw error;
    warn(`Đã lưu creative. Chưa tạo được kế hoạch event: ${error.message}`);
  }
}

function rich(tag, text, className = "") {
  return el(tag, { className: `rich-copy ${className}` }, ...Core.emphasisParts(text).map((part) =>
    part.bold ? el("strong", { textContent: part.text }) : part.text));
}

function weeklyHighlights(report = {}) {
  return {
    points: Core.compactBullets(report.points, 4, 23),
    suggestions: Core.compactBullets(report.suggestions, 3, 21),
    ideas: Core.compactBullets(report.season?.ideas, 3, 20)
  };
}

async function copyWeeklySheet(week, items) {
  const records = Core.weeklyRows(items, [...state.run.records, ...state.saved]);
  const report = state.weeklyReports[week] || {};
  const highlights = weeklyHighlights(report);
  const shared = [
    "**Tổng kết tuần · tất cả app**",
    ...highlights.points, ...highlights.suggestions,
    highlights.ideas.length && "**Event tùy chọn**", ...highlights.ideas,
    report.season?.keywords?.length && `Keyword: ${report.season.keywords.join(", ")}`
  ].filter(Boolean).join("\n");
  const summaries = records.length ? { [Core.groupKey(records[0])]: shared } : {};
  try {
    await writeSheetClipboard(records, week, summaries);
  } catch (error) {
    toast(`Chưa copy được bảng tuần: ${error.message}`);
  }
}

let weeklyView = "picks";
const openWeeklyCards = new Set();

function weeklyCards(items, week) {
  const byApp = new Map();
  for (const item of items) {
    const key = item.name || "App chưa xác định";
    if (!byApp.has(key)) byApp.set(key, []);
    byApp.get(key).push(item);
  }
  return [...byApp].map(([name, records]) => el("section", { className: "week-app" },
    el("div", { className: "week-section-title" }, el("h4", { textContent: name }),
      el("span", { className: "week-count", textContent: `${records.length} mẫu` })),
    ...records.map((record, index) => {
      const key = JSON.stringify([week, name, record.adKey || record.onl || index]);
      const preview = record.image || (record.media === "Image" ? record.off : "");
      const meta = [record.media, record.network, record.impressions != null && `${Core.compact(record.impressions)} imp.`].filter(Boolean);
      const fullText = [record.reason, ...(record.visual || []), record.suggestion, record.brief].filter(Boolean).join("\n");
      const detail = el("details", { className: "week-creative", open: openWeeklyCards.has(key) },
        el("summary", {},
          preview ? el("img", { src: preview, alt: "", loading: "lazy", className: "week-thumb" })
            : el("span", { className: "week-thumb week-thumb-empty" }, icon("open")),
          el("span", { className: "week-creative-label" },
            el("strong", { textContent: record.content || record.angle || `Creative ${index + 1}` }),
            el("small", { textContent: meta.join(" · ") })),
          el("span", { className: "week-chevron", attrs: { "aria-hidden": "true" } }, "›")),
        el("div", { className: "week-body" },
          el("div", { className: "week-evidence" },
            el("span", { textContent: Core.observation(record) }),
            record.focus && el("span", { textContent: ({ visual: "Visual", hook: "Hook", gameplay: "Gameplay", payoff: "Payoff", format: "Định dạng", event: "Event" })[record.focus] }),
            record.evidenceId && el("span", { textContent: `Mẫu ${record.evidenceId}` })),
          record.reason && rich("p", Core.conciseText(`Lý do chọn: ${record.reason}`, 24)),
          record.visual?.length && el("ul", { className: "weekly-bullets" },
            ...Core.compactBullets(record.visual, 3, 18).map((line) => rich("li", line))),
          record.suggestion && rich("p", Core.conciseText(`Gợi ý sản xuất: ${record.suggestion}`, 22)),
          record.brief && rich("p", Core.conciseText(record.brief, 20)),
          record.shot && el("details", { className: "week-more" }, el("summary", { textContent: "Ảnh chụp chỉ số" }),
            el("img", { className: "weekly-ref", src: record.shot, alt: "Ảnh chụp chỉ số SocialPeta", loading: "lazy" })),
          fullText && el("details", { className: "week-more" }, el("summary", { textContent: "Phân tích đầy đủ" }), rich("p", fullText)),
          record.onl && el("a", { href: record.onl, target: "_blank", rel: "noreferrer", className: "week-link", textContent: "Mở trên SocialPeta ↗" })));
      detail.addEventListener("toggle", () => {
        if (detail.open) openWeeklyCards.add(key);
        else openWeeklyCards.delete(key);
      });
      return detail;
    })));
}

function weeklyIdeas(report) {
  const highlights = weeklyHighlights(report);
  const season = report?.season;
  const section = (title, entries) => entries.length && el("section", { className: "week-idea-panel" },
    el("h4", { textContent: title }),
    el("ul", { className: "weekly-bullets" }, ...entries.map((text) => rich("li", text))));
  return [
    section("Hướng đối thủ đang dùng", highlights.points),
    section("Nên thử cho game của bạn", highlights.suggestions),
    section("Event sắp tới", highlights.ideas),
    season?.calendar?.length && el("details", { className: "week-idea-panel week-more" },
      el("summary", { textContent: "Lịch sản xuất và chạy event" }),
      el("ul", { className: "weekly-bullets" }, ...season.calendar.map((entry) => rich("li", entry.action === "skip"
        ? `${entry.event} · Quá sát ngày để sản xuất mới`
        : `${entry.event} · Sản xuất: ${entry.productionStart} · Test: ${entry.testStart} · Chạy: ${entry.launchStart} đến ${entry.launchEnd}`)))),
    season?.keywords?.length && el("section", { className: "week-idea-panel" },
      el("h4", { textContent: "Keyword tìm thêm" }),
      el("div", { className: "week-keywords" }, ...season.keywords.slice(0, 6).map((textContent) =>
        el("span", { textContent })))),
    !highlights.points.length && !highlights.suggestions.length && !highlights.ideas.length &&
      el("p", { className: "week-empty", textContent: "Gợi ý sẽ hiện sau khi AI phân tích creative." })
  ].filter(Boolean);
}

function weeklyHistory(week) {
  const keys = Object.keys(state.weekly).filter((key) => key !== week && state.weekly[key].length).sort().reverse();
  return keys.length ? keys.map((key) => el("details", { className: "week-history" },
    el("summary", {}, el("strong", { textContent: `Tuần ${key}` }),
      el("span", { className: "week-count", textContent: `${state.weekly[key].length} mẫu` })),
    el("div", { className: "week-history-content" },
      el("button", { type: "button", textContent: "Copy vào Sheets", onclick: () => copyWeeklySheet(key, state.weekly[key]) }),
      ...weeklyCards(state.weekly[key], key)))) :
    [el("p", { className: "week-empty", textContent: "Chưa có tuần nào trước đó." })];
}

function weeklyBox() {
  const week = Core.weekKey();
  const items = state.weekly[week] || [];
  const absent = missingWeeklyApps(items);
  const canRun = !state.busy && state.apps.length > 0;
  const startLabel = items.length
    ? (absent.length ? (absent.length === 1 ? "AI tìm cho app mới" : `AI tìm cho ${absent.length} app mới`)
      : items.length >= WEEKLY_LIMIT ? "AI tìm lại creative" : "AI tìm thêm mẫu")
    : "AI tìm creative";
  const start = (className) => el("button", { id: "weekly-start", type: "button", className, disabled: !canRun,
    textContent: startLabel, onclick: () => { if (hasKey()) withCapture(runWeekly); } });
  const actions = items.length > 0 && el("details", { className: "week-tools" }, el("summary", { textContent: "Thao tác" }),
    el("div", {},
      el("button", { type: "button", disabled: state.busy, textContent: "AI cập nhật kế hoạch event", onclick: () => {
        if (hasKey()) job(runSeason, week, items);
      } }),
      el("button", { type: "button", disabled: state.busy, textContent: "AI làm mới gợi ý", onclick: () => {
        if (hasKey()) job(refreshWeeklyIdeas, week, items);
      } }),
      el("button", { type: "button", disabled: state.busy, textContent: "Bổ sung ảnh và chỉ số", onclick: () => withCapture(enrichWeekly, week, items) }),
      el("button", { type: "button", disabled: state.busy, textContent: "Tải Excel có ảnh", onclick: () => job(exportWeeklyExcel, week, items) })));
  const sections = [["picks", "Creative"], ["ideas", "Gợi ý"], ["history", "Lịch sử"]];
  const content = {
    picks: () => items.length ? weeklyCards(items, week) : [el("p", { className: "week-empty",
      textContent: state.busy ? "Đang phân tích. Mẫu sẽ xuất hiện ở đây." : "Chọn app đối thủ rồi bấm AI tìm creative." })],
    ideas: () => weeklyIdeas(state.weeklyReports[week]),
    history: () => weeklyHistory(week)
  };
  return el("section", { className: "week-report", ariaLabel: "Hướng đánh theo tuần" },
    el("div", { className: "week-head" },
      el("div", { className: "week-section-title" },
        el("div", {}, el("h3", { textContent: "Hướng đánh theo tuần" }), el("p", { textContent: `Tuần từ ${week}` })),
        el("span", { className: "week-progress", textContent: `${items.length}/${WEEKLY_LIMIT}`, title: "Số mẫu đã chốt" })),
      items.length > 0 && el("div", { className: "week-new-apps" },
        absent.length > 0 && el("p", { textContent: absent.map((app) => app.name).join(" · ") }),
        start("primary wide")),
      el("div", { className: "week-actions" },
        items.length ? el("button", { type: "button", className: "primary", textContent: "Copy vào Sheets",
          onclick: () => copyWeeklySheet(week, items) }) : start("primary"),
        actions)),
    el("div", { className: "week-tabs", role: "group", ariaLabel: "Nội dung báo cáo tuần" },
      ...sections.map(([key, textContent]) => el("button", { type: "button", textContent,
        attrs: { "aria-pressed": String(weeklyView === key) },
        onclick: () => { weeklyView = key; draw(); } }))),
    el("div", { className: "week-content" }, ...content[weeklyView]()));
}

function angleBox(list, now) {
  const apps = Core.angles(list, now);
  if (!apps.length) return null;
  return el("section", { className: "angle-box" },
    el("h3", { textContent: "Các hướng creative trong kết quả" }),
    el("p", { className: "soft", textContent: "Nhóm các mẫu có cùng gameplay, chủ đề hoặc động lực. Số đếm áp dụng cho danh sách đang lọc." }),
    ...apps.map((app) => el("div", { className: "angle-app" },
      el("strong", { textContent: app.name }),
      el("p", { className: "soft", textContent: `${app.tagged}/${app.total} mẫu có dữ liệu để nhóm` }),
      ...app.groups.slice(0, 4).map((g) => {
        const r = g.representative;
        const note = g.records.length > 1 ? "Hướng lặp lại trong mẫu" : "Tín hiệu từ 1 mẫu";
        const brief = [`Hướng tham khảo: ${g.label}`, `Bằng chứng: ${g.records.length} mẫu, ${g.newWeek} được thấy lần đầu trong 7 ngày, ${g.recent} được ghi nhận trong 14 ngày`, r.onl,
          typeof r.ai?.hook === "string" && `Hook mẫu: ${r.ai.hook}`, r.story && `Diễn biến mẫu: ${r.story}`,
          "Giả thuyết: Giữ gameplay và payoff của hướng này, thay cách mở đầu để kiểm tra sức hút.",
          "Biến A: Mở bằng tình huống sắp thua. Biến B: Mở bằng khoảnh khắc giải được tình huống.",
          "Hook 0–3 giây:", "Diễn biến:", "Payoff:", "Biến cần test: Hook A/B",
          "Khi test: giữ gameplay, độ dài và CTA giống nhau giữa A/B."].filter(Boolean).join("\n");
        const draftKey = JSON.stringify([r.game, g.label]);
        const draft = el("textarea", { ariaLabel: "Brief creative", rows: 8, value: briefDrafts.get(draftKey) ?? brief,
          oninput: (event) => briefDrafts.set(draftKey, event.target.value) });
        return el("details", { className: "angle-group", open: g === app.groups[0] },
          el("summary", { textContent: g.label }),
          el("p", { className: "soft", textContent: `${note} · ${g.records.length} mẫu · ${g.newWeek} mới 7 ngày · ${g.recent} ghi nhận 14 ngày · ${[...g.networks].join(", ")}` }),
          el("p", { textContent: "Gợi ý test: đổi hook mở đầu, giữ gameplay và payoff để so hai phiên bản." }),
          el("div", { className: "row" },
            el("button", { textContent: "Xem mẫu", onclick: () => view(r) }),
            el("button", { textContent: state.saved.some((item) => item.adKey === r.adKey) ? "Bỏ chọn mẫu" : "Chọn mẫu", onclick: () => toggle(r) }),
            el("button", { textContent: "Mở brief", onclick: () => { draft.hidden = false; draft.focus(); } }),
            el("button", { textContent: "Sao chép brief", onclick: async () => {
              try { await navigator.clipboard.writeText(draft.value); toast("Đã sao chép brief"); }
              catch { toast("Chưa sao chép được brief"); }
            } })), Object.assign(draft, { hidden: !briefDrafts.has(draftKey) }));
      }),
      !app.groups.length && el("p", { className: "soft", textContent: "Danh sách này chưa có tag. Chọn vài mẫu và bấm Phân tích để bổ sung dữ liệu về hướng creative." }))));
}

function pickView() {
  const { run, filter } = state;
  if (!run.records.length) {
    return [state.busy ? empty("Đang lấy creative", "Creative sẽ hiện dần ở đây.")
      : empty("Chưa có creative nào", "Nhập app đối thủ rồi bấm Tìm creative. Hoặc bấm + Chọn ngay trên từng creative ở trang SocialPeta.", !FULL && "Đi tìm", () => show("find"))];
  }
  const list = Core.order(Core.unique(run.records).filter((r) => (!filter.media || r.media === filter.media) &&
    matchesObservation(r, filter.age) && (!filter.country || (r.countries || r.raw?.countries || []).includes(filter.country)) &&
    (!filter.app || r.game === filter.app) && (state.showUsedWeekly || !weeklyMatch(r, Core.weekKey()))), filter.sort, run.now);
  const rest = list.length - state.shown;
  return [
    filters(), angleBox(list, run.now), insightBox(), el("p", { className: "soft hint", textContent: SORT_HINT[filter.sort] }),
    el("div", { className: "grid" }, ...list.slice(0, state.shown).map(tile)),
    !list.length && empty("Không có creative khớp", "Thử chọn Mọi lần ghi nhận hoặc Chưa có ngày ghi nhận ở bộ lọc trên."),
    rest > 0 && el("button", { className: "more", textContent: `Xem thêm ${Math.min(PAGE_SIZE, rest)}`, onclick: () => { state.shown += PAGE_SIZE; draw(); } }),
    el("p", { className: "soft foot", textContent: `Lấy ngày ${run.date}.${Number.isFinite(run.elapsedSeconds) ? ` Quét ${run.elapsedSeconds} giây.` : ""} Số dưới ảnh là impression SocialPeta ước tính, chỉ dùng để so sánh.` })
  ].filter(Boolean);
}

async function view(record) {
  const tab = !FULL && !state.busy && await findTab();
  if (tab) await chrome.tabs.update(tab.id, { url: record.onl, active: true });
  else await chrome.tabs.create({ url: record.onl });
}

function card(record) {
  const writeNote = (event) => patch(record.adKey, () => ({ note: event.target.value, noteBy: "Mình" }));
  const retry = () => { patch(record.adKey, () => ({ aiError: "" })); startProcess([state.saved.find((r) => r.adKey === record.adKey)]); };
  const media = el("button", { className: "media", title: "Mở trên SocialPeta", onclick: () => view(record) }, ...picture(record));
  if (record.media === "Video" && record.off) preview(media, record);
  return el("article", { className: "card" }, media,
    el("div", { className: "body" },
      el("div", { className: "line" }, el("h3", { textContent: record.content || record.name }),
        el("button", { className: "icon", title: "Bỏ khỏi bảng", ariaLabel: "Bỏ khỏi bảng", onclick: () => { toggle(record); toast("Đã bỏ một creative.", "Hoàn tác", () => { keep(record, true); draw(); }); } }, icon("close"))),
      el("p", { className: "soft" }, `${Core.compact(record.impression)} impression, ${shortLife(record)}`),
      record.aiError && el("p", { className: "soft" }, `AI chưa xem được: ${record.aiError} `, el("button", { className: "text", textContent: "Thử lại", disabled: state.busy, onclick: retry })),
      state.busy && needsAi(record) && !record.note ? el("p", { className: "wait", textContent: "Đang chờ AI" })
        : el("textarea", { value: record.note || "", ariaLabel: "Nhận xét", placeholder: "Nhận xét: AI sẽ viết, hoặc bạn tự viết", oninput: writeNote }),
      record.noteBy === "AI" && el("small", { textContent: "AI viết, bấm vào để sửa" }),
      record.ai && el("details", {}, el("summary", { textContent: "Creative Content" }), el("div", { className: "soft ai-text", textContent: record.creativeContent }))));
}

function tableView() {
  if (!state.saved.length) return [empty("Bảng đang trống", "Chọn creative ở bước Chọn, hoặc bấm + Chọn ngay trên trang SocialPeta. Creative đã chọn sẽ nằm ở đây.", state.run.records.length && "Đi chọn", () => show("pick"))];
  return [angleBox(state.saved, nowSeconds()), ...Core.groups(Core.table(state.saved)).flatMap((group) => [
    el("section", { className: "sum" }, el("h3", { textContent: `${group[0].name}, ${SECTION_LABEL[group[0].section].toLowerCase()}` }),
      el("p", { className: "soft", textContent: state.summaries[Core.groupKey(group[0])] || `${group.length} creative. ${group.length > 1 ? "Phân tích xong AI sẽ viết tổng kết ở đây." : "Cần từ 2 creative để viết tổng kết."}` })),
    el("div", { className: "cards" }, ...group.map(card))
  ])].filter(Boolean);
}

function clearTable() {
  const { saved, summaries } = state;
  Object.assign(state, { saved: [], summaries: {} });
  save("saved", "summaries");
  draw();
  toast(`Đã xóa ${saved.length} creative khỏi bảng.`, "Hoàn tác", () => { Object.assign(state, { saved, summaries }); save("saved", "summaries"); draw(); });
}

// Hiện thao tác theo bước và số creative đã chọn.
function drawCounts() {
  const count = state.saved.length, waiting = state.saved.filter(needsAi), { busy } = state, inTable = state.view === "table";
  $("countPick").textContent = Core.unique(state.run.records).length || "";
  $("countTable").textContent = count || "";
  $("actions").hidden = ["find", "ai"].includes(state.view) || (inTable ? !count : !state.run.records.length && !count);
  const main = (text, action, disabled = busy) => el("button", { className: "primary wide", textContent: text, disabled, onclick: action });
  const analyzeButton = (text) => main(text, () => startProcess(waiting));
  const clear = count > 0 && el("button", { className: "text", textContent: inTable ? "Làm bảng mới" : "Bỏ chọn hết", disabled: busy, onclick: clearTable });
  const line = (text) => el("div", { className: "line" }, el("span", { textContent: text }), clear);
  if (!inTable) {
    $("actions").replaceChildren(line(count ? `Đã chọn ${count} creative` : "Bấm vào ảnh để chọn creative"),
      waiting.length || !count ? Object.assign(analyzeButton(count ? `Phân tích ${waiting.length} creative` : "Phân tích"), { disabled: busy || !count }) : main("Xem bảng kết quả", () => show("table"), false));
    return;
  }
  const item = (title, text, action) => el("button", { type: "button", disabled: busy, onclick: () => { menu.open = false; action(); } }, el("b", { textContent: title }), el("small", { textContent: text }));
  const menu = el("details", { className: "menu" }, el("summary", { textContent: waiting.length ? "Xuất bảng" : "Xuất kiểu khác" }), el("div", {},
    item("File Excel", "Có ảnh REF và ảnh cap chỉ số", exportExcel),
    item("Prompt viết kịch bản", "Dán vào Gemini hoặc ChatGPT kèm video", copyPrompt),
    item("Tải file gốc", "Video, ảnh, playable về máy", downloadFiles)));
  $("actions").replaceChildren(line(waiting.length ? `${count} creative, ${waiting.length} chưa phân tích` : `${count} creative`),
    el("div", { className: "row" }, main("Copy vào Google Sheets", copySheet, false), menu),
    ...(waiting.length ? [el("button", { type: "button", className: "wide", disabled: busy,
      textContent: `Phân tích ${waiting.length} creative`, onclick: () => startProcess(waiting) })] : []));
}

let drawTimer;
const drawSoon = () => { drawTimer ||= setTimeout(() => { drawTimer = null; draw(); }, 150); };

function draw() {
  // Đang gõ nhận xét thì chờ gõ xong mới vẽ lại, tránh mất con trỏ.
  if (document.activeElement?.matches("main textarea")) {
    document.activeElement.onblur = () => setTimeout(draw);
    return;
  }
  for (const tab of document.querySelectorAll("[role=tab]")) tab.setAttribute("aria-selected", String(tab.dataset.view === state.view));
  $("find").hidden = !["find", "ai"].includes(state.view) && !FULL;
  $("manual-options").hidden = state.view === "ai";
  $("main").hidden = state.view === "find";
  const place = [scrollY, $("main").scrollTop];
  $("main").replaceChildren(...({ find: () => [], ai: () => [weeklyBox()], pick: pickView, table: tableView }[state.view]()));
  drawCounts();
  scrollTo(0, place[0]);
  $("main").scrollTop = place[1];
}

// ---------- Nút ----------
$("find").addEventListener("submit", (event) => {
  event.preventDefault();
  if (state.apps.length && state.view === "find") job(research);
});
function setNetworks(networks) {
  state.settings.networks = networks;
  save("settings");
  drawForm();
}
$("sheetStart").onclick = () => {
  if (!hasKey()) return;
  if (state.saved.length && !confirm(`Bảng đang có ${state.saved.length} creative. Làm bảng tuần mới sẽ thay bảng này, kể cả nhận xét bạn tự viết. Tiếp tục?`)) return;
  withCapture(sheetResearch);
};
$("network-all").onclick = () => setNetworks([...NETWORKS]);
$("network-none").onclick = () => setNetworks([]);
$("stop").addEventListener("click", () => { state.stopped = true; setStatus("Đang dừng"); });
for (const tab of document.querySelectorAll("[role=tab]")) tab.onclick = () => show(tab.dataset.view);

function hasKey() {
  if (state.aiKey) return true;
  $("settings").showModal();
  $("aiKey").focus();
  toast("Dán API key vào ô này trước đã.");
  return false;
}
function startProcess(records) {
  if (!hasKey()) return;
  show("table");
  withCapture(process, records);
}

$("openSettings").append(icon("gear"));
$("closeSettings").append(icon("close"));
$("openSettings").onclick = () => $("settings").showModal();
$("closeSettings").onclick = () => $("settings").close();
$("settings").onclick = (event) => { if (event.target === $("settings")) $("settings").close(); };
for (const id of ["limit", "myGame", "sheetUrl"]) $(id).addEventListener("change", () => { state.settings[id] = $(id).value.trim(); save("settings"); drawForm(); });
for (const id of ["capture", "header"]) $(id).addEventListener("change", () => { state.settings[id] = $(id).checked; save("settings"); });

function drawKey() {
  $("modelRow").hidden = !state.aiKey;
  $("aiModel").replaceChildren(...state.aiModels.map((m) => el("option", { value: m, textContent: m })));
  $("aiModel").value = state.settings.aiModel;
}
$("aiModel").onchange = () => { state.settings.aiModel = $("aiModel").value; save("settings"); };
$("saveKey").onclick = async () => {
  const key = $("aiKey").value.trim(), label = $("saveKey").textContent;
  Object.assign($("saveKey"), { disabled: true, textContent: "Đang kiểm tra" });
  try {
    const models = key ? await AI.models(key) : [];
    if (key && !models.length) throw new Error("Key đúng nhưng không có model Gemini nào để xem video. Nhờ team cổng AI mở thêm.");
    Object.assign(state, { aiKey: key, aiModels: models });
    if (!models.includes(state.settings.aiModel)) state.settings.aiModel = models[0] || "";
    save("aiKey", "aiModels", "settings");
    await flush(); // ghi ngay, để đóng khung liền sau đó cũng không mất key
    $("settings").close();
    toast(key ? `Key dùng được, đang chọn ${state.settings.aiModel}.` : "Đã xóa key.");
  } catch (error) {
    console.error(error);
    $("settings").close(); // thông báo nằm dưới hộp thoại nên phải đóng mới đọc được
    toast(error.message, "Sửa key", () => $("settings").showModal());
  } finally {
    Object.assign($("saveKey"), { disabled: false, textContent: label });
    drawKey();
  }
};
const aiAccess = () => ({ key: state.aiKey, model: state.settings.aiModel });

const today = () => Core.dateText(nowSeconds());

async function copySheet() {
  await writeSheetClipboard(Core.table(state.saved), today(), state.summaries);
}

async function writeSheetClipboard(records, date, summaries) {
  const { header, sheetUrl } = state.settings;
  const blob = (type, text) => new Blob([text], { type });
  await navigator.clipboard.write([new ClipboardItem({
    "text/html": blob("text/html", Core.toHtml(records, date, { header, summaries })),
    "text/plain": blob("text/plain", Core.toTsv(records, date))
  })]);
  toast(header ? "Đã copy. Bấm ô A1 của tab mới rồi Ctrl+V." : `Đã copy ${records.length} dòng. Bấm ô A trống dưới phần tiêu đề rồi Ctrl+V.`);
  if (sheetUrl.startsWith("https://docs.google.com/")) await chrome.tabs.create({ url: sheetUrl });
}

const exportExcel = () => job(async () => {
  const { buffer, failedImages } = await Sheet.build({ records: Core.table(state.saved), now: nowSeconds(), date: today(), summaries: state.summaries }, setStatus);
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  el("a", { href: url, download: `research-creative-${today()}.xlsx` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  if (failedImages) warn(`${failedImages} ảnh không chèn được vào Excel.`);
  toast("Đã tải file Excel.");
});

async function copyPrompt() {
  const items = Core.table(state.saved).slice(0, 10);
  await navigator.clipboard.writeText(Core.prompt(items, state.settings.myGame, nowSeconds()));
  toast(`Đã copy prompt cho ${items.length} creative. Dán vào Gemini hoặc ChatGPT và đính kèm video.`);
}

async function downloadFiles() {
  const items = state.saved.filter((r) => r.off);
  const results = await Promise.allSettled(items.map((r) => chrome.downloads.download({ url: r.off, filename: Core.fileName(r) })));
  const failed = results.filter((r) => r.status === "rejected");
  for (const { reason } of failed) console.error("Không tải được file", reason);
  toast(`Đang tải ${items.length - failed.length} file vào Downloads/Creative Research.${failed.length ? ` ${failed.length} file lỗi.` : ""}`);
}

// ---------- Thanh bên và toàn màn hình ----------
Object.assign($("full"), { title: FULL ? "Thu về thanh bên" : "Mở toàn màn hình", ariaLabel: FULL ? "Thu về thanh bên" : "Mở toàn màn hình" });
$("full").append(icon(FULL ? "side" : "full"));
$("full").onclick = async () => {
  if (state.busy) return toast("Đang chạy, xong rồi đổi được.");
  flush();
  if (!FULL) return chrome.tabs.create({ url: chrome.runtime.getURL("research/panel.html?full") });
  const tab = await chrome.tabs.getCurrent(), site = await findTab();
  chrome.storage.session.set({ openView: "research" }); // thanh bên mở ở màn hình chính, cờ này đưa thẳng vào Research
  await chrome.sidePanel.open({ windowId: tab.windowId });
  if (site) await chrome.tabs.update(site.id, { active: true });
};

$("home").append(icon("home"));
$("home").onclick = () => {
  if (state.busy) return toast("Đang chạy, xong rồi về được.");
  location.href = "../home.html"; // dữ liệu được lưu ở sự kiện pagehide
};

// Chỉ để một cửa sổ extension hoạt động, tránh hai bên ghi đè dữ liệu của nhau.
const me = crypto.randomUUID();
chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message?.type === "page-changed") refreshSoon();
  if (message?.type === "picked") pickFromPage(message.creative);
  if (message?.type !== "hello" || message.from === me) return false;
  if (state.busy) { reply({ busy: true }); return false; }
  Promise.resolve(flush()).then(() => { reply({ busy: false }); window.close(); });
  return true;
});
addEventListener("pagehide", () => { flush(); chrome.storage.local.set({ panelOpen: false }); }); // đóng extension thì trang SocialPeta gỡ nút
chrome.tabs.onActivated.addListener(refreshSoon);
chrome.tabs.onRemoved.addListener(refreshSoon);
chrome.tabs.onUpdated.addListener((_id, change) => { if (change.status || change.url) refreshSoon(); });

// Chép đè file mới mà chưa reload: khung này là bản mới, nhưng phần chạy trên trang SocialPeta vẫn là bản cũ.
const outdated = () => chrome.runtime.getManifest().version !== VERSION;
$("update").querySelector("button").onclick = () => chrome.runtime.reload();

(async () => {
  document.body.classList.toggle("full", FULL);
  document.body.classList.toggle("outdated", outdated());
  $("update").hidden = !outdated();
  if (outdated()) return;
  const other = await chrome.runtime.sendMessage({ type: "hello", from: me }).catch(() => null); // không có cửa sổ nào khác
  const stored = await chrome.storage.local.get(["apps", "recentApps", "saved", "summaries", "run", "settings", "aiKey", "aiModels", "weekly", "weeklyReports"]);
  if (!Array.isArray(stored.run?.apps)) delete stored.run; // dữ liệu bản cũ khác cấu trúc
  Object.assign(state, stored, { settings: { ...state.settings, ...stored.settings } });
  for (const id of ["limit", "myGame", "sheetUrl"]) $(id).value = state.settings[id];
  for (const id of ["capture", "header"]) $(id).checked = state.settings[id];
  $("aiKey").value = state.aiKey;
  if (other?.busy) warn("Extension đang chạy ở cửa sổ kia. Chờ bên đó xong rồi hãy dùng ở đây.");
  drawKey();
  drawForm();
  draw();
  refreshPage();
  chrome.storage.local.set({ pickedKeys: state.saved.map((r) => r.adKey), panelOpen: true, pick: false });
  setTimeout(() => chrome.storage.local.set({ panelOpen: true }), 1000); // cửa sổ cũ vừa đóng có thể ghi đè thành false
  if (location.hash === "#settings") { $("settings").showModal(); $("aiKey").focus(); } // mở từ bảng chỉ số để gắn key
})();





