// Đọc bảng Axon bằng chính giao diện của trang: chọn app, lọc ngày, tìm, lật trang.
// Chỉ bấm các nút nêu tên bên dưới; không bấm Delete/Pause, không đọc token đăng nhập.
(() => {
  const { matchesKeyword, parseCount, parseCell } = globalThis.MgisCore;
  const PAGE_SIZE = 12;
  const MAX_PAGES = 80, THEME_PAGES = 15, MAX_FAILS = 3;
  const { sleep } = globalThis.MgisClock;
  const text = (el) => (el?.innerText || '').trim();
  const buttons = () => [...document.querySelectorAll('button')];

  performance.setResourceTimingBufferSize(10000);

  async function until(check, message, timeout = 20000) {
    const end = Date.now() + timeout;
    for (;;) {
      const late = Date.now() >= end, value = check(); // hết giờ vẫn xem lại lần cuối, vì tab bị che có thể tỉnh dậy trễ
      if (value) return value;
      if (late) throw new Error(message);
      await sleep(150);
    }
  }

  // React bỏ qua el.value = x, phải gọi setter gốc rồi phát sự kiện.
  function setValue(el, value) {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, value);
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  }

  const appButton = () => document.querySelector('button[aria-label="App"]');
  const searchBox = () => document.querySelector('input[placeholder^="Search assets"]');
  const rangeSelect = () => [...document.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === 'last_7d'));
  const accountId = () => document.body.innerText.match(/Axon account\s+[^\n]*\((\d+)\)/)?.[1];

  function pagination() {
    const m = text(document.querySelector('nav[aria-label="Pagination"]')).match(/Showing\s+([\d., \u00a0\u202f]+?)\s*[-–]\s*([\d., \u00a0\u202f]+?)\s+of\s+([\d., \u00a0\u202f]+)/);
    if (!m) return null;
    const [from, to, total] = m.slice(1).map(parseCount);
    return [from, to, total].includes(null) ? null : { from, to, total };
  }

  function columnIndex() {
    const heads = [...document.querySelectorAll('table thead th')].map((h) => text(h).replace(/\s+/g, ' '));
    const at = (name) => {
      const i = heads.indexOf(name);
      if (i < 0) throw new Error(`Bảng không còn cột "${name}". Có thể trang đã đổi giao diện, cần cập nhật tiện ích.`);
      return i;
    };
    return { name: at('Name'), status: at('Status'), uploaded: at('Upload time'), impr: at('Impr.'), clicks: at('Clicks') };
  }

  function readRows(type) {
    const col = columnIndex();
    return [...document.querySelectorAll('table tbody tr')].map((tr) => {
      const cells = tr.children;
      const m = text(cells[col.name]).match(/^([\s\S]+?)\s*ID:\s*(\d+)$/);
      const impr = parseCell(text(cells[col.impr])), clicks = parseCell(text(cells[col.clicks]));
      if (!m || impr === null || clicks === null) return null;
      return {
        id: m[2], name: m[1].trim(), type, status: text(cells[col.status]), uploaded: text(cells[col.uploaded]),
        impr, clicks,
      };
    });
  }

  // Trang đã nhận xong đúng yêu cầu này chưa (tránh đọc nhầm số của bộ lọc cũ).
  function requestDone(want) {
    return performance.getEntriesByType('resource').some((e) => {
      if (!e.name.includes('/media-libraries/axon/assets?') || !e.responseEnd) return false;
      const q = new URL(e.name).searchParams;
      return Object.entries(want).every(([k, v]) => (q.get(k) || '') === String(v));
    });
  }

  async function waitForPage(want, keyword) {
    let last = '';
    let stableSince = 0;
    await until(() => {
      if (!requestDone({ ...want, accountId: accountId() })) return false;
      const page = pagination();
      const names = [...document.querySelectorAll('table tbody tr')].map(text);
      const empty = /\b0 asset\(s\)/.test(document.body.innerText);
      if (!empty) {
        if (!page || page.from !== want.offset + 1 || names.length !== page.to - page.from + 1) return false;
        if (!names.every((n) => n.toLowerCase().includes(keyword.toLowerCase()))) return false;
      }
      const now = names.join('|') + page?.total;
      if (now !== last) { last = now; stableSince = Date.now(); return false; }
      return Date.now() - stableSince >= 500;
    }, `Trang không trả kết quả cho "${keyword}". Tải lại trang (F5) rồi chạy lại.`);
  }

  async function selectApp(project) {
    if (text(appButton()).replace(/^App\s*/, '') === project) return;
    const findBox = () => document.querySelector('input[placeholder="Search project..."]');
    if (!findBox()) appButton().click(); // lần trước không thấy app thì danh sách vẫn đang mở
    const box = await until(findBox, 'Không mở được danh sách app.');
    setValue(box, project);
    const option = await until(() => buttons().find((b) => b !== appButton() && text(b) === project),
      `Không thấy app "${project}". Kiểm tra lại tên, hoặc tài khoản của bạn chưa có quyền xem app này.`, 6000);
    option.click();
    await until(() => text(appButton()).replace(/^App\s*/, '') === project, `Không chọn được app "${project}".`);
  }

  const TABS = { playable: { tab: 'HTMLs', resourceType: 'HTML' }, video: { tab: 'Videos', resourceType: 'VIDEO' } };

  async function openTab(type) {
    const { tab } = TABS[type];
    (await until(() => buttons().find((b) => text(b) === tab), `Không thấy tab ${tab}.`)).click();
  }

  // Tìm một từ khoá trong tab đang mở và đọc hết các trang kết quả.
  async function searchAll({ type, keyword, range, onPage, maxPages = MAX_PAGES }) {
    const box = await until(searchBox, 'Không thấy ô tìm kiếm.');
    setValue(box, keyword);
    await sleep(200);
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true, cancelable: true }));
    const seen = new Map();
    let total = 0, skippedRows = 0;
    for (let page = 0; page < maxPages; page++) {
      await waitForPage({ resourceType: TABS[type].resourceType, range, search: keyword, offset: page * PAGE_SIZE }, keyword);
      const info = pagination();
      total = info?.total || 0;
      if (!total) break;
      if (total > maxPages * PAGE_SIZE) throw Object.assign(new Error(`Từ khoá "${keyword}" ra tới ${total} file. Hãy dùng từ khoá hẹp hơn.`), { code: 'TOO_MANY' });
      for (const row of readRows(type)) {
        if (row) seen.set(row.id, row);
        else skippedRows++;
      }
      onPage?.(info);
      if (info.to >= total) break;
      document.querySelector('button[aria-label="Next page"]').click();
    }
    if (seen.size + skippedRows !== total) throw new Error(`Đọc thiếu file ở "${keyword}" (${seen.size + skippedRows}/${total}). Danh sách vừa thay đổi, hãy chạy lại.`);
    return [...seen.values()];
  }

  // Chọn app, khoảng ngày và bỏ các bộ lọc khác.
  async function prepare({ project, range }) {
    await until(() => document.querySelector('select[aria-label="Network"]') && appButton(),
      'Hãy mở trang Media Libraries (?view=media) và đăng nhập trước.', 12000).catch((error) => { throw Object.assign(error, { code: 'NOT_READY' }); });
    performance.clearResourceTimings(); // quét nhiều game liên tiếp thì không nhận nhầm yêu cầu của game trước
    const network = document.querySelector('select[aria-label="Network"]');
    if (network.value !== 'AXON') setValue(network, 'AXON');
    await selectApp(project);
    const select = await until(rangeSelect, 'Không thấy bộ lọc ngày.');
    if (select.value !== range) setValue(select, range);
    // Bộ lọc khác đang bật sẽ làm thiếu file, nên trả hết về mặc định.
    for (const s of document.querySelectorAll('select')) {
      if (s !== network && s !== rangeSelect() && s.value !== '' && s.options[0]?.value === '') setValue(s, '');
    }
  }

  // keep: các mã được giữ lại, mặc định là đúng các từ khoá đang tìm.
  async function scrape({ project, keywords, keep = keywords, range, onProgress }) {
    await prepare({ project, range });
    const found = new Map();
    for (const type of ['playable', 'video']) {
      const { tab } = TABS[type];
      await openTab(type);
      for (const keyword of keywords) {
        const rows = await searchAll({ type, keyword, range, onPage: (p) => onProgress?.(`${tab} · ${keyword}: ${p.to}/${p.total}`) });
        for (const row of rows) if (matchesKeyword(row.name, keep)) found.set(row.id, row);
      }
    }
    const updated = document.body.innerText.match(/Last updated:\s*([^\n]*)/)?.[1] || 'không rõ';
    return { rows: [...found.values()], updated };
  }

  // Tìm theo tên những theme chưa thấy, lần lượt ở từng app. Nhiều app dùng chung một tài khoản Axon nên mỗi tài khoản chỉ tìm một lần.
  // Một tên lỗi thì tìm tiếp tên khác, lỗi liền nhau nhiều quá mới dừng.
  // before là { done, rows } của lần chạy dở, onStep nhận lại đúng dạng đó sau mỗi tên tìm xong.
  async function searchThemes({ themes, projects, isTheme, isDone, range, onProgress, before = { done: [], rows: [] }, onStep }) {
    const found = new Map(before.rows.map((row) => [row.id, row])), done = new Set(before.done), skipped = new Set(), broken = new Map(), accounts = new Set();
    let fails = 0;
    for (const project of new Set(projects)) {
      const left = () => themes.filter((theme) => !isDone(theme, [...found.values()]));
      if (!left().length || fails >= MAX_FAILS) break;
      try {
        await prepare({ project, range });
      } catch (error) {
        if (error.code === 'NOT_READY') throw error;
        broken.set(project, `app ${project}: ${error.message}`);
        continue;
      }
      const account = await settledAccount();
      if (accounts.has(account)) continue;
      accounts.add(account);
      performance.clearResourceTimings();
      for (const type of ['playable', 'video']) {
        await openTab(type);
        for (const theme of left()) {
          const step = `${account}|${type}|${theme}`;
          if (fails >= MAX_FAILS) break;
          if (done.has(step)) continue;
          onProgress?.(`${project} · ${TABS[type].tab} · ${theme}`);
          try {
            for (const row of await searchAll({ type, keyword: theme, range, maxPages: THEME_PAGES })) if (isTheme(row.name, theme)) found.set(row.id, row);
            fails = 0;
            done.add(step);
            await onStep?.({ done: [...done], rows: [...found.values()] });
          } catch (error) {
            if (error.code === 'TOO_MANY') { skipped.add(theme); continue; } // tên quá chung, ví dụ "Cat" khớp hàng trăm file
            console.error('[Chỉ số creative]', theme, error);
            broken.set(theme, theme);
            fails++;
          }
        }
      }
    }
    if (fails >= MAX_FAILS) broken.set('', 'trang không trả kết quả nhiều lần liền nên đã dừng, các tên sau đó chưa được tìm');
    return { rows: [...found.values()], skipped: [...skipped], broken: [...broken.values()], halted: fails >= MAX_FAILS };
  }

  // Vừa đổi app thì số tài khoản trên trang có thể còn là của app cũ: chờ đứng yên một giây.
  async function settledAccount() {
    let last, since = Date.now();
    return until(() => {
      const now = accountId();
      if (now !== last) { last = now; since = Date.now(); }
      return now && Date.now() - since >= 1000 && now;
    }, 'Trang chưa hiện tài khoản Axon.');
  }

  globalThis.MgisScraper = { scrape, searchThemes };
})();
