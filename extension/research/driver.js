// Thao tác giao diện SocialPeta thay người dùng (gõ tên, bấm bộ lọc) và gom dữ liệu do hook.js chuyển sang.
(() => {
  const STEP_TIMEOUT = 30000;
  const pageId = Math.random().toString(36).slice(2); // để thanh bên biết trang đã tải mới
  const captures = [];
  const waiting = new Set(); // các bước đang chờ dữ liệu, có là chạy tiếp ngay (tab nền bị Chrome làm chậm đồng hồ)
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.data?.source !== "creative-research") return;
    const { url, body, response, status } = event.data;
    captures.push({ url, status, body: parse(body), json: parse(response) });
    if (captures.length > 150) captures.shift();
    for (const wake of waiting) wake();
    waiting.clear();
    // Báo thanh bên biết trang vừa có dữ liệu mới. Thanh bên đang đóng thì không có ai nhận, bỏ qua.
    chrome.runtime.sendMessage({ type: "page-changed" }).catch(() => {});
  });

  class StepError extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }

  const isLoggedOut = () =>
    location.pathname.includes("/auth/login") ||
    [...document.querySelectorAll(".ant-modal-root, .ant-modal-wrap, [role=dialog]")]
      .some((el) => /logged in on another device|forced to exit/i.test(el.textContent));

  async function waitFor(check, what, timeout = STEP_TIMEOUT) {
    const end = Date.now() + timeout;
    for (;;) {
      if (isLoggedOut()) throw new StepError("LOGGED_OUT", "SocialPeta đã đăng xuất phiên này.");
      const value = check();
      if (value) return value;
      if (Date.now() >= end) throw new StepError("TIMEOUT", `SocialPeta chưa trả ${what} sau ${timeout / 1000}s.`);
      await new Promise((resolve) => {
        const wake = () => {
          clearTimeout(timer);
          waiting.delete(wake);
          resolve();
        };
        const timer = setTimeout(wake, 250);
        waiting.add(wake);
      });
    }
  }

  // Phần tử nhỏ nhất đang hiển thị có đúng dòng chữ này.
  function byText(text) {
    return [...document.querySelectorAll("span,div,label,a,li,button")]
      .filter((el) => el.offsetParent && el.textContent.trim() === text)
      .sort((a, b) => a.querySelectorAll("*").length - b.querySelectorAll("*").length)[0];
  }

  function keywordInput() {
    const inputs = [...document.querySelectorAll("input")];
    const position = inputs.findIndex((el) => el.id === "filter_position");
    if (position < 0) return null;
    return inputs.slice(position + 1).find((el) => el.getAttribute("role") === "combobox") || null;
  }

  function searchButton(input) {
    let box = input;
    while (box && !box.querySelector(".zf-icon-search-lined")) box = box.parentElement;
    return box?.querySelector(".zf-icon-search-lined")?.closest("button");
  }

  const lists = () => captures.filter((c) => /creative\/list(\?|$)/.test(c.url) && c.body);
  const lastList = () => lists().at(-1);

  const PERIODS = { "7 Days": [5, 9], "30 Days": [25, 35], "90 Days": [80, 100], "1 Year": [350, 380] };
  const periodMatches = (label) => (b) => {
    const timestamp = (value) => {
      if (value == null || value === "") return NaN;
      const number = Number(value);
      if (!Number.isFinite(number)) return Date.parse(value) / 1000;
      return Math.abs(number) >= 1e11 ? number / 1000 : number;
    };
    const days = (timestamp(b.seen_end) - timestamp(b.seen_begin)) / 86400;
    return days >= PERIODS[label][0] && days <= PERIODS[label][1];
  };

  function typeKeyword(input, text) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  // Danh sách app do chính ô tìm kiếm của SocialPeta gợi ý. Thử từng cách viết, dừng ở cách đầu tiên có kết quả.
  let lookupId = 0;
  async function lookup({ names }) {
    const id = ++lookupId;
    const input = await waitFor(keywordInput, "ô tìm kiếm");
    for (const name of names) {
      const asked = (c) => c.url.includes("/advertiser/association") &&
        new URL(c.url, location.origin).searchParams.get("association_kwd")?.trim() === name;
      const found = () => captures.find(asked);
      if (!found()) {
        if (input.value === name) typeKeyword(input, ""); // gõ lại đúng chữ cũ thì trang không gửi yêu cầu
        typeKeyword(input, name);
      }
      const answer = await waitFor(() => id !== lookupId ? "cancelled" : found(), "gợi ý tên app", 8000);
      if (answer === "cancelled") throw new StepError("CANCELLED", "Đã gõ tên khác.");
      const apps = requireData(answer).advertiser_list || [];
      if (apps.length) return apps;
    }
    return [];
  }

  const PLATFORM = { AppLovin: "applovin", "Google Ads": "youtube", "Facebook Ads": "facebook", UnityAds: "unity_ads", TikTok: "tiktok" };

  function filterInput(label, type) {
    return [...document.querySelectorAll(`label input[type="${type}"]`)].find((input) =>
      input.labels?.[0]?.textContent.trim() === label || input.getAttribute("aria-label") === label);
  }

  async function setFilter(label, type, checked) {
    const input = await waitFor(() => filterInput(label, type), `bộ lọc "${label}"`);
    if (input.checked !== checked) input.click();
    await waitFor(() => filterInput(label, type)?.checked === checked, `trạng thái bộ lọc "${label}"`);
  }

  async function search({ keyword, networks, period, onlyNew, pages }) {
    const input = await waitFor(keywordInput, "ô tìm kiếm");
    const initial = await waitFor(lastList, "danh sách creative");
    const start = initial.body;
    const has = (b, network) => Boolean(b.platform?.includes(PLATFORM[network]));
    const checks = {
      "tên app": (b) => b.keyword?.[0] === keyword,
      "sắp xếp Impression": (b) => b.sort_field === "-impression",
      "Only New Ads": (b) => (Number(b.new_ads_flag) === 1) === Boolean(onlyNew),
      "mốc thời gian": periodMatches(period),
      "network": (b) => Object.keys(PLATFORM).every((n) => networks.includes(n) === has(b, n))
    };
    const mismatches = (b) => Object.keys(checks).filter((label) => !checks[label](b));
    const sameQuery = (b) => mismatches(b).length === 0;
    const matchesPage = (capture, page) => Number(capture.body.page || 1) === page && sameQuery(capture.body);
    let first = Number(start.page || 1) === 1 && sameQuery(start) ? initial : null;
    if (!first) {
      const previous = new Set(captures);
      const result = () => lists().findLast((c) => !previous.has(c) && matchesPage(c, 1));

      if (start.keyword?.[0] !== keyword) {
        typeKeyword(input, keyword);
        const button = await waitFor(() => searchButton(keywordInput()), "nút kính lúp");
        button.click();
        await waitFor(() => lists().findLast((c) => !previous.has(c) && c.body.keyword?.[0] === keyword), "kết quả tìm tên app");
      }

      for (const network of Object.keys(PLATFORM)) {
        await setFilter(network, "checkbox", networks.includes(network));
      }
      await setFilter(period, "radio", true);
      await setFilter("Only New Ads", "checkbox", Boolean(onlyNew));

      const sort = await waitFor(() => byText("Impression")?.parentElement, "nút Impression");
      if (!sort.querySelector(".zf-icon-triangle-down.text-primary")) {
        if (sort.querySelector(".zf-icon-triangle-up.text-primary")) {
          sort.click();
          await waitFor(() => !sort.querySelector(".zf-icon-triangle-up.text-primary"), "trạng thái sắp xếp Impression");
        }
        if (!sort.querySelector(".zf-icon-triangle-down.text-primary")) sort.click();
      }

      if (Number(start.page || 1) > 1 && !result()) {
        document.querySelector('.ant-pagination-item-1:not(.ant-pagination-item-active)')?.click();
      }
      try {
        first = await waitFor(result, `kết quả đúng bộ lọc ${period}`);
      } catch (error) {
        if (error.code !== "TIMEOUT") throw error;
        const returned = lists().findLast((c) => !previous.has(c));
        if (!returned) throw error;
        const fields = mismatches(returned.body);
        if (fields.length) throw new StepError("FILTER_MISMATCH",
          `SocialPeta trả kết quả ${period} với bộ lọc chưa khớp (${fields.join(", ")}).`);
        throw error;
      }
    }

    let batch = requireData(first).creative_list || [];
    const all = [...batch];
    let partial = false;
    for (let page = 2; page <= pages && batch.length >= 60; page++) {
      const button = () => [...document.querySelectorAll(".ant-pagination li")].find((li) => li.textContent.trim() === String(page));
      try {
        const next = await waitFor(button, `trang ${page}`, 8000);
        const previous = new Set(captures);
        next.click();
        const result = await waitFor(() => lists().findLast((c) => !previous.has(c) && matchesPage(c, page)), `kết quả trang ${page}`);
        batch = requireData(result).creative_list || [];
      } catch (error) {
        if (error.code !== "TIMEOUT") throw error;
        partial = document.querySelectorAll(".ant-pagination li").length > 0 && Boolean(button()); // có trang sau mà không lấy được
        break;
      }
      all.push(...batch);
    }
    return { list: all, partial };
  }

  function requireData(capture) {
    if (capture.status !== 200 || capture.json?.id !== "SUCCESS") {
      throw new StepError("API_ERROR", `SocialPeta trả lỗi: ${capture.json?.message || capture.status}`);
    }
    return capture.json.data;
  }

  // Khung chỉ số trên trang chi tiết: phần tử nhỏ nhất chứa đủ các nhãn này. Không thấy thì trả null, bảng vẫn có số dạng chữ.
  const PANEL_LABELS = ["Network", "Total Score", "Duration", "Impression"];

  const findPanel = () => [...document.querySelectorAll("div,section")]
    .filter((el) => el.offsetParent && PANEL_LABELS.every((label) => el.textContent.includes(label)))
    .sort((a, b) => a.querySelectorAll("*").length - b.querySelectorAll("*").length)[0];

  // Gọi khi tab đang hiện: cuộn tới khung chỉ số, chờ vẽ xong rồi trả vị trí để chụp.
  async function panel() {
    const box = await waitFor(findPanel, "khung chỉ số", 5000);
    box.scrollIntoView({ block: "center", inline: "center" });
    const pictures = [...box.querySelectorAll("img")].filter((i) => !i.complete);
    await Promise.race([sleep(600), Promise.all(pictures.map((i) => new Promise((done) => { i.onload = i.onerror = done; })))]);
    await sleep(120);
    const rect = box.getBoundingClientRect();
    const left = Math.max(0, rect.left), top = Math.max(0, rect.top);
    const width = Math.min(innerWidth, rect.right) - left, height = Math.min(innerHeight, rect.bottom) - top;
    return width > 50 && height > 50 ? { left, top, width, height, viewport: innerWidth } : null;
  }

  // strategyWait: chờ phần phân tích chữ của SocialPeta bao lâu. Đã có AI viết thì không cần chờ.
  async function detail({ adKey = new URLSearchParams(location.search).get("id"), strategyWait = 0 }) {
    const main = await waitFor(
      () => captures.find((c) => c.url.includes("/detail-v2") && c.url.includes(adKey)), "trang chi tiết creative");
    const data = requireData(main), analysis = () => captures.find((c) => c.url.includes("/strategy-analysis"));
    // Không có tag AI (thường gặp ở playable) thì trang cũng không tải phần phân tích, khỏi chờ.
    if (strategyWait && data.material_ai_search_word_new?.length) try {
      await waitFor(analysis, "phân tích AI", strategyWait);
    } catch (error) {
      if (error.code !== "TIMEOUT") throw error; // nhiều creative chưa có phân tích: vẫn giữ số liệu
    }
    return { data, strategy: analysis()?.json?.data?.creative_strategy_analysis || null };
  }

  const isDetailPage = () => location.pathname.includes("/display-ads/detail");

  // Gộp các trang kết quả (1, 2, 3...) của đúng bộ lọc đang hiển thị.
  function currentList() {
    const query = (c) => JSON.stringify({ ...c.body, page: 0 });
    const last = lastList();
    if (!last || isDetailPage()) return [];
    const unique = new Map();
    for (const c of lists().filter((c) => query(c) === query(last))) {
      for (const creative of c.json?.data?.creative_list || []) unique.set(creative.ad_key, creative);
    }
    return [...unique.values()];
  }

  async function page() {
    return { pageId, loggedOut: isLoggedOut(), kind: isDetailPage() ? "detail" : keywordInput() ? "list" : "other", count: currentList().length };
  }

  async function readPage() {
    return currentList();
  }

  // ---------- Nút "+ Chọn" trên từng creative của trang ----------
  // Thanh bên ghi "panelOpen" và "pickedKeys" vào bộ nhớ extension; trang chỉ đọc và vẽ nút theo.
  let open = false, pickedKeys = new Set();
  const fileName = (url) => String(url || "").split("?")[0].split("/").pop();

  // Thẻ thứ n trên trang là creative thứ n của danh sách. Tin khi trùng ảnh; thẻ chưa tải ảnh hoặc playable không có ảnh thì phải trùng tên game.
  function creativeOf(card) {
    const list = lastList()?.json?.data?.creative_list || [];
    const images = [...card.querySelectorAll("img")].map((i) => fileName(i.src));
    const matches = (c) => c?.preview_img_url && images.includes(fileName(c.preview_img_url));
    const cards = [...card.parentElement.children], byPlace = list[cards.indexOf(card)];
    const byImage = matches(byPlace) ? byPlace : list.find(matches);
    const sameName = cards.length === list.length && byPlace && card.textContent.includes(byPlace.advertiser_name);
    return byImage || (sameName ? byPlace : null);
  }

  const style = document.createElement("style");
  style.textContent = `
    .cr-host { position: relative; }
    .cr-host[data-cr-picked] { outline: 3px solid #d9480f !important; outline-offset: -3px; }
    .cr-pick { position: absolute; z-index: 40; right: 8px; top: 84px; min-width: 84px; height: 34px; padding: 0 14px; border: 0; border-radius: 17px; background: #fff; color: #17202b; font: 600 14px "Segoe UI", sans-serif; box-shadow: 0 2px 10px rgb(0 0 0 / .35); cursor: pointer; }
    .cr-pick:hover { background: #ffe8dc; }
    [data-cr-picked] > .cr-pick { background: #d9480f; color: #fff; }`;

  function paint() {
    if (!document.body || isDetailPage()) return;
    if (!style.isConnected) document.documentElement.append(style);
    for (const card of document.querySelectorAll(".grid > *")) {
      const creative = open ? creativeOf(card) : null;
      let button = card.querySelector(":scope > .cr-pick");
      card.classList.toggle("cr-host", Boolean(creative));
      card.toggleAttribute("data-cr-picked", Boolean(creative && pickedKeys.has(creative.ad_key)));
      if (!creative) { button?.remove(); continue; }
      if (!button) {
        button = Object.assign(document.createElement("button"), { type: "button", className: "cr-pick" });
        card.append(button);
      }
      const label = pickedKeys.has(creative.ad_key) ? "✓ Đã chọn" : "+ Chọn";
      if (button.textContent !== label) button.textContent = label;
    }
  }

  // Bắt cú bấm vào nút trước khi SocialPeta mở trang chi tiết. Bấm chỗ khác trên creative vẫn như bình thường.
  window.addEventListener("click", (event) => {
    const button = event.target.closest?.(".cr-pick"), creative = button && creativeOf(button.parentElement);
    if (!creative) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    chrome.runtime.sendMessage({ type: "picked", creative }).catch(() => chrome.storage.local.set({ panelOpen: false })); // thanh bên đã đóng: gỡ nút
  }, true);

  function sync({ panelOpen, pickedKeys: keys }) {
    if (panelOpen !== undefined) open = Boolean(panelOpen);
    if (keys !== undefined) pickedKeys = new Set(keys);
    paint();
  }
  chrome.storage.local.get(["panelOpen", "pickedKeys"]).then(sync);
  chrome.storage.onChanged.addListener((changes) => sync({ panelOpen: changes.panelOpen?.newValue, pickedKeys: changes.pickedKeys?.newValue }));
  setInterval(() => { if (open && !document.hidden) paint(); }, 800); // trang vẽ lại danh sách khi đổi bộ lọc hoặc cuộn

  const COMMANDS = { page, readPage, lookup, search, detail, panel };

  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    const command = COMMANDS[message?.command];
    if (!command) return false;
    command(message)
      .then((value) => reply({ ok: true, value }))
      .catch((error) => reply({ ok: false, code: error.code || "ERROR", message: error.message }));
    return true;
  });
})();
