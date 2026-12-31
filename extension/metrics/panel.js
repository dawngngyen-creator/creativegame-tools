// Nút nổi và bảng báo cáo, đặt trong shadow DOM để không lẫn CSS với trang.
(() => {
  if (document.getElementById('mgis-report-host')) return;
  const C = globalThis.MgisCore;
  const N = globalThis.MgisNext;
  const Clock = globalThis.MgisClock;
  const { keywordsOf } = C;
  const { OTHER_GAME } = N;
  const RANGES = { last_7d: '7 ngày gần nhất', yesterday: 'Hôm qua', last_month: 'Tháng (Last month)' };
  const MAX_HISTORY = 60, KEEP_WEEKS = 4;
  const JOB_KEY = 'mgis-report-job';
  const JOB_KEEP = 12 * 60 * 60 * 1000; // lần chạy dở để quá nửa ngày thì số đã cũ, chạy lại từ đầu
  const OPEN_TTL = 5 * 60 * 1000; // đủ thời gian đăng nhập
  const state = { games: C.gamesOf(), report: null, shots: null, next: null, views: [], failed: [], tab: 'report', sort: 'impr' };

  const host = document.createElement('div');
  host.id = 'mgis-report-host';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
:host{all:initial}
*{box-sizing:border-box;font-family:"Segoe UI Variable Display","Segoe UI",system-ui,sans-serif}
[hidden]{display:none!important}
textarea{width:100%;height:120px;resize:vertical}
.mine{padding:0 16px 14px;font-size:13px}.mine .acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}
button,select,input,textarea{font-size:13px;line-height:18px;border:1px solid #c3d1ee;border-radius:12px;padding:7px 12px;background:#fff;color:#14234a}
button{cursor:pointer}button:hover{background:#e6eeff}button:disabled{opacity:.5;cursor:default}
:focus-visible{outline:2px solid #2355d4;outline-offset:1px}
.primary{background:#2355d4;border-color:#2355d4;color:#fff;font-weight:600;border-radius:20px;padding-inline:18px;box-shadow:0 6px 16px #2355d447,inset 0 1px 0 rgb(255 255 255/.55), inset 0 8px 12px -9px rgb(255 255 255/.7), inset 0 -8px 12px -10px rgb(255 255 255/.45)}.primary:hover{background:#1a43b0}
#open{position:fixed;right:20px;bottom:20px;z-index:2147483000;padding:11px 20px;border-color:#ffffff80;background:linear-gradient(115deg,#3a69c9,#2458d8 48%,#1237a6);box-shadow:0 8px 24px #12358f66,inset 0 1px 0 rgb(255 255 255/.55), inset 0 8px 12px -9px rgb(255 255 255/.7), inset 0 -8px 12px -10px rgb(255 255 255/.45)}
/* Nhỏ gọn ở góc phải để không che trang; có báo cáo thì rộng hơn, bấm mở rộng khi cần đọc bảng dài. */
#panel{position:fixed;top:12px;right:12px;width:min(372px,calc(100vw - 24px));max-height:calc(100vh - 24px);z-index:2147483001;background:linear-gradient(180deg,#e6eeff,#fff 420px);color:#14234a;border-radius:24px;overflow:hidden;box-shadow:0 18px 50px #12358f59,0 0 0 1px #ffffffb3;display:flex;flex-direction:column;container-type:inline-size;transition:width .2s}
#panel.report{width:min(560px,calc(100vw - 24px))}#panel.report textarea{height:46px}#panel.wide{width:min(980px,calc(100vw - 24px))}
header{display:flex;align-items:center;gap:8px;padding:10px 12px;color:#fff;background:linear-gradient(115deg,#4a32c4,#2a4fd8 45%,#1b6fb5)}
header button{background:#ffffff26;border-color:#ffffff66;border-radius:18px;padding-inline:16px;color:#fff;box-shadow:inset 0 6px 9px -7px #fff}header button:hover{background:#ffffff40}header :focus-visible{outline-color:#fff}
header button{display:grid;place-items:center;width:32px;height:32px;padding:0!important;border-radius:50%!important}svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
h1{font-size:15px;margin:0;flex:1}h2{font-size:15px;margin:24px 0 8px}
.bar{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:14px 16px}.bar .full{grid-column:1/-1}.bar .go{grid-column:1/-1;display:flex;gap:8px}.go .primary{flex:1;min-height:38px;border-radius:19px}
#panel select{width:100%}#progress{flex:none;order:9;padding:10px 16px 14px;background:#fff;border-top:1px solid #dbe5fa;box-shadow:0 -8px 20px #12358f1a;font-size:13px}#progress div{display:flex;justify-content:space-between;gap:12px;margin-bottom:8px}#elapsed{flex:none;color:#4b5563;font-variant-numeric:tabular-nums}
#away{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:10px 0 0}#stop{flex:none}#pending{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:12px 16px;padding:10px 12px;border-radius:12px;background:#fff7dc;font-size:13px}#pending span{flex:1 1 100%}
#progress i{display:block;height:8px;border-radius:8px;background:#dbe5fa;overflow:hidden}#progress i::after{content:"";display:block;width:35%;height:100%;border-radius:8px;background:linear-gradient(90deg,#4a32c4,#2a6fe8);animation:run 1.3s ease-in-out infinite}@keyframes run{from{transform:translateX(-100%)}to{transform:translateX(290%)}}
#goOn{flex:none;margin:10px 16px 0;min-height:38px;background:#15803d;border-color:#15803d}#goOn:hover{background:#0f6a31}#status:empty{display:none}#status{padding:10px 16px 0}
summary{cursor:pointer;font-size:15px;font-weight:700;padding:4px 0}
.planform{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:8px 0 12px}.planform .full{grid-column:1/-1}.planform input{width:100%}.owner{grid-template-columns:1.4fr 1fr 1fr}
#views{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}#views [aria-pressed=true]{background:#2355d4;border-color:#2355d4;color:#fff}
#tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:12px 16px 0}#tabs button{text-align:left;padding:9px 12px;border-radius:14px;border:2px solid transparent;background:#e3e8f4;color:#33415f}#tabs b,#tabs small{display:block}#tabs small{font-size:12px;line-height:16px;margin-top:2px;overflow-wrap:anywhere}
#tabs .todo{background:#fcd34d;color:#3b2500}#tabs .done{background:#15803d;color:#fff}#tabs [aria-selected=true]{border-color:#14234a;box-shadow:0 0 0 2px #fff inset}
#form{padding:8px 0 0}#form>summary{padding:4px 16px;font-size:14px}#order{overflow:auto;min-height:0;padding:4px 16px 20px;font-size:13px;line-height:20px}
#result details,#more{margin-top:12px;border-top:1px solid #dbe5fa;padding-top:8px}#more .row{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.verdict{margin:12px 0 0;padding:10px 14px;border-radius:14px;background:#eef0f3}.verdict b{display:block;font-size:14px}.verdict.do{background:#dcfce7;color:#0f5128}.verdict.stop{background:#fee2e2;color:#8a1c1c}
#tools{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.idea{padding:12px 14px;margin:0 0 10px;border-radius:14px;background:#eef3ff}.idea h3{font-size:14px;line-height:20px;margin:0 0 6px}.idea dl{display:grid;grid-template-columns:88px 1fr;gap:4px 10px;margin:0}.idea dt{color:#4b5563}.idea dd{margin:0;white-space:pre-line;overflow-wrap:anywhere}
label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#4b5563}
#body{overflow:auto;padding:0 16px 20px;border-top:1px solid #dbe5fa;min-height:0;font-size:13px;line-height:20px}
#status{font-size:13px;color:#4b5563}#status.err{color:#b91c1c}
.ins{margin:0;padding:0;list-style:none}.ins li{padding:8px 0;border-bottom:1px solid #eef0f3}.ins b{display:block}
table{border-collapse:collapse;width:100%}th,td{padding:6px 8px;text-align:right;border-bottom:1px solid #eef0f3;font-variant-numeric:tabular-nums;white-space:nowrap}
th{color:#4b5563;font-weight:600}th:nth-child(2),td:nth-child(2){text-align:left;white-space:normal;word-break:break-word}
.tag{padding:3px 10px;border-radius:10px;background:#eef0f3;color:#374151}
.good{background:#dcfce7;color:#166534}.weak{background:#fee2e2;color:#991b1b}.potential{background:#dbeafe;color:#1e40af}.leanHigh{background:#fff;color:#166534;box-shadow:inset 0 0 0 1px #86c79d}.leanLow{background:#fff;color:#991b1b;box-shadow:inset 0 0 0 1px #e5a3a3}
.note{color:#4b5563;font-size:12px}.game{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid #dbe5fa}.game input{min-width:0;width:100%}
@container (min-width:700px){.game{grid-template-columns:1fr 1.3fr 1.6fr auto;border:0}.bar{grid-template-columns:repeat(3,1fr)}.bar .full{grid-column:auto}}
@container (max-width:699px){th,td{padding:6px 5px;font-size:12px}}
@media (prefers-reduced-motion:reduce){#panel{transition:none}#progress i::after{animation-duration:4s}}
</style>
<button id="open" class="primary" hidden>Báo cáo creative</button>
<section id="panel" role="dialog" aria-label="Báo cáo creative" hidden>
  <header><button id="back" title="Về Creative Tools" aria-label="Về Creative Tools"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><h1>Chỉ số creative</h1><button id="expand" hidden title="Mở rộng" aria-label="Mở rộng"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5M15 20h5v-5M4 4l6 6M20 20l-6-6"/></svg></button><button id="close" title="Đóng" aria-label="Đóng"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
  <div id="tabs" role="tablist"><button id="tabReport" role="tab"><b>1. Báo cáo creative</b><small></small></button><button id="tabOrder" role="tab"><b>2. Creative Order</b><small></small></button></div>
  <span id="status" role="status"></span>
  <button id="goOn" class="primary" hidden></button>
  <div id="pending" hidden><span></span><button id="resume" class="primary">Lấy số tiếp</button><button id="drop">Bỏ</button></div>
  <details id="form" open><summary>Chọn creative cần xem số</summary>
  <div class="bar">
    <label class="full">Phạm vi<select id="scope"><option value="all">Tất cả creative của một game</option><option value="mine">Creative của tôi, ở mọi game</option></select></label>
    <label id="gameField">Game<select id="game"></select></label>
    <label id="rangeField">Khoảng thời gian<select id="range"></select></label>
    <div class="go"><button id="run" class="primary">Lấy số</button><button id="edit">Sửa game</button></div>
  </div>
  <div id="mine" class="mine" hidden>
    <label>Theme hoặc tên file, mỗi dòng một mục<textarea id="names" spellcheck="false" placeholder="Otter&#10;Blossom_ISB_D1_EN.mp4"></textarea></label>
    <div class="acts"><button id="pick">Chọn thư mục</button><input id="folder" type="file" webkitdirectory multiple hidden><button id="clear">Xoá danh sách</button><span id="count" class="note"></span></div>
  </div>
  </details>
  <div id="progress" role="status" hidden><div><span id="doing"></span><span id="elapsed"></span></div><i></i><p id="away" class="note">Bạn cứ chuyển sang tab khác, việc này vẫn chạy và được lưu dần. <button id="stop">Dừng</button></p></div>
  <div id="body" hidden><div id="games" hidden></div><div id="views" role="group" aria-label="Game đang xem" hidden></div><div id="quick"></div>
    <div id="tools" hidden><button id="next" class="primary">Gợi ý hướng tiếp theo</button><button id="exportReport">Xuất Báo cáo creative</button></div>
    <div id="ideas"></div><div id="result"></div>
    <details id="more" hidden><summary>Copy và xuất kiểu khác</summary><div class="row"><button id="exportAll">Xuất file tuần (3 tab)</button><button id="copyTable">Copy bảng</button><button id="copy">Copy chữ</button><button id="csv">Tải CSV</button></div></details></div>
  <div id="order" hidden>
    <div id="planEmpty" hidden><h2>Cần có số trước</h2><p>Lấy số 7 ngày của game trước, rồi quay lại đây. Game mới chưa có số thì thêm game ở pet hoặc Research rồi làm bảng Research.</p><button id="toReport" class="primary">Sang Báo cáo creative</button></div>
    <div id="planForm" class="planform"><label>Game<select id="planGame"></select></label><label>Tuần<select id="planWeek"></select></label>
      <label>Số video cần làm<input id="planVideo" type="number" min="0" max="99" value="12"></label><label>Số PLA cần làm<input id="planPla" type="number" min="0" max="99" value="12"></label>
      <label>Người làm<input id="planPeople" list="planNames" autocomplete="off" placeholder="Tên, cách nhau dấu phẩy"><datalist id="planNames"></datalist></label><label>Deadline<input id="planDeadline" type="date"></label>
      <label class="full">Mục tiêu tuần này, bỏ trống thì AI đề xuất<input id="planGoal" placeholder="Ví dụ: Scale sản phẩm, dò tín hiệu creative win"></label>
      <label class="full">Model phân tích<select id="planModel"><option value="">Chưa có key AI</option></select></label>
      <button id="planRun" class="primary full">Lập Creative Order</button></div><p id="planWait" class="note"></p><div id="planOut"></div></div>
</section>`;
  const $ = (id) => root.getElementById(id);
  const el = (tag, props = {}, ...children) => { const n = Object.assign(document.createElement(tag), props); n.append(...children); return n; };

  function status(message, isError = false) {
    Clock.say(message);
    if (state.lazy) chrome.runtime.sendMessage({ type: 'lazy-progress', text: message }).catch(() => null); // trang chạy có thể đã đóng
    $('status').textContent = $('doing').textContent = message; $('status').className = isError ? 'err' : '';
  }

  // Chưa có gì để xem thì bảng chỉ còn phần chọn, cho đỡ che trang.
  function layout() {
    $('panel').classList.toggle('report', !!state.report);
    const order = state.tab === 'order';
    $('tools').hidden = $('more').hidden = $('expand').hidden = !state.report;
    $('form').hidden = order;
    $('order').hidden = !order;
    $('body').hidden = order || (!state.report && $('games').hidden);
    $('tabReport').setAttribute('aria-selected', String(!order));
    $('tabOrder').setAttribute('aria-selected', String(order));
  }

  const thisWeek = () => N.monday(new Date()).toLocaleDateString('sv-SE');
  const weekReports = async () => (await chrome.storage.local.get('reports')).reports?.[thisWeek()] || {};

  // Xanh lá là xong, vàng là việc nên làm tiếp.
  async function drawTabs() {
    const brief = await briefOf(thisWeek()), names = state.games.map((g) => g.name);
    const games = Object.keys(await weekReports()), plans = await plansOf();
    const orders = [...new Set(Object.entries(plans).filter(([week]) => week >= thisWeek()).flatMap(([, list]) => Object.keys(list)))];
    const set = (id, done, todo, text) => { $(id).className = done ? 'done' : todo ? 'todo' : ''; $(id).querySelector('small').textContent = text; };
    const noReport = N.briefLeft(brief, names, games), { gone, games: can } = await orderable(brief), noOrder = N.orderLeft(brief, gone, orders), canOrder = can.length > 0;
    const progress = (done, left) => left.length ? `Đã có: ${done.join(', ')}. Còn: ${left.join(', ')}` : `✓ Xong: ${done.join(', ')}`;
    set('tabReport', games.length && !noReport.length, true, games.length ? progress(games, noReport) : 'Chưa làm');
    set('tabOrder', orders.length && !noOrder.length, canOrder, orders.length ? progress(orders, noOrder) : canOrder ? 'Chưa làm, làm tiếp ở đây' : 'Cần có báo cáo trước');
    drawGoOn(games, noReport, games.filter((game) => can.includes(game) && !orders.includes(game)));
  }

  // Một nút dẫn sang việc kế tiếp của tuần: game còn thiếu số, rồi Creative Order, rồi xuất file.
  function drawGoOn(games, noReport, noOrder) {
    const inOrder = state.tab === 'order', button = $('goOn');
    const readNext = async () => {
      $('scope').value = 'all'; $('game').value = noReport[0]; $('range').value = 'last_7d';
      refreshNames();
      await showTab('report');
      await start();
    };
    const [text, go] = noReport.length && (!inOrder || !noOrder.length) ? [`Làm tiếp: lấy số ${noReport[0]}`, readNext]
      : noOrder.length ? ['Làm tiếp: Creative Order', () => showTab('order')] : ['Làm tiếp: xuất file tuần', async () => exportFile('all')];
    button.hidden = !games.length || (inOrder && noOrder.length > 0); // ở tab này nút lập Creative Order đã là việc kế tiếp
    button.textContent = text;
    button.onclick = () => report(go());
  }

  async function showTab(tab) {
    state.tab = tab;
    status('');
    layout();
    await drawTabs();
    if (tab === 'order') await openPlan();
  }

  // Nút nổi chỉ có khi thanh bên Creative Tools đang mở (background.js ghi "homeOpen"), để không che trang lúc không dùng.
  let homeOpen = false;
  const drawOpen = () => { $('open').hidden = !homeOpen || !$('panel').hidden; };
  function showPanel(open) { $('panel').hidden = !open; drawOpen(); }
  chrome.storage.local.get('homeOpen').then((stored) => { homeOpen = Boolean(stored.homeOpen); drawOpen(); });
  chrome.storage.local.onChanged.addListener(({ homeOpen: change }) => { if (change) { homeOpen = Boolean(change.newValue); drawOpen(); } });

  function fillGames() {
    const current = $('game').value;
    $('game').replaceChildren(...state.games.map((g) => el('option', { value: g.name, textContent: g.name })));
    if (state.games.some((g) => g.name === current)) $('game').value = current;
  }

  function editGames() {
    const box = $('games');
    if (!box.hidden) { box.hidden = true; layout(); return; }
    const inputRow = (g = { name: '', project: '', keywords: '' }) => {
      const row = el('div', { className: 'game' });
      for (const [key, hint] of [['name', 'Tên hiển thị'], ['project', 'Tên app trên MGIS'], ['keywords', 'Từ khoá trong tên file, cách nhau dấu phẩy']]) {
        const input = el('input', { value: g[key], placeholder: hint, ariaLabel: hint });
        input.dataset.key = key;
        row.append(input);
      }
      row.append(el('button', { textContent: 'Xoá', onclick: () => row.remove() }));
      return row;
    };
    const rows = el('div', {}, ...state.games.map(inputRow));
    const save = async () => {
      const games = [...rows.children].map((row) => Object.fromEntries([...row.querySelectorAll('input')].map((i) => [i.dataset.key, i.value.trim()])));
      if (!games.length || games.some((g) => !g.name || !g.project || !g.keywords.split(',').some((k) => k.trim()))) return status('Mỗi game cần đủ tên, app và từ khoá.', true);
      if (new Set(games.map((g) => g.name)).size !== games.length) return status('Tên game bị trùng.', true);
      await chrome.storage.local.set({ games });
      state.games = games; fillGames(); refreshNames(); box.hidden = true; layout(); status('Đã lưu danh sách game.');
    };
    box.replaceChildren(el('h2', { textContent: 'Danh sách game' }),
      el('p', { className: 'note', textContent: 'Tài khoản Axon dùng chung cho nhiều game, nên file được lọc theo từ khoá. Từ khoá phải là một cụm trọn trong tên file, ví dụ ISB trong Cute1_ISB_P1.' }),
      rows, el('button', { textContent: 'Thêm game', onclick: () => rows.append(inputRow()) }), ' ', el('button', { textContent: 'Lưu', className: 'primary', onclick: save }));
    box.hidden = false; layout();
  }

  const allCodes = () => state.games.flatMap(keywordsOf);
  const readNames = () => C.parseNames($('names').value.split('\n'), allCodes());

  function refreshNames() {
    const mine = $('scope').value === 'mine';
    $('mine').hidden = !mine;
    $('gameField').hidden = mine; // chỉ cần đúng theme, game nào cũng được quét
    $('rangeField').classList.toggle('full', mine);
    const { wanted, ignored } = readNames();
    const folder = ignored.find((x) => /[\\/]/.test(x) && !/\.[a-z0-9]{2,5}$/i.test(x));
    $('count').textContent = folder ? 'Chrome không cho đọc thư mục từ đường dẫn dán vào. Bấm “Chọn thư mục” để trỏ tới nó.'
      : `${wanted.length} theme${wanted.length ? `: ${wanted.map((w) => w.theme).join(', ')}` : ''}${ignored.length ? `. Bỏ qua ${ignored.length} dòng không phải MP4/MOV/HTML/ZIP/PLA` : ''}${wanted.length ? `. Sẽ tìm ở ${C.gamesFor(wanted, state.games).map((g) => g.name).join(', ')}` : ''}. Chỉ đọc tên file, không tải file lên đâu cả.`;
  }

  function addFolder(files) {
    const names = [...files].map((f) => f.name).filter(C.isCreativeFile);
    if (!names.length) return status('Thư mục này không có file MP4, MOV, HTML, ZIP hay PLA.', true);
    const lines = $('names').value.split('\n').map((l) => l.trim()).filter(Boolean);
    $('names').value = [...new Set([...lines, ...names])].join('\n');
    refreshNames(); status(`Đã thêm ${names.length} file từ thư mục.`);
  }

  function table(type) {
    const rows = state.report.rows.filter((r) => r.type === type).sort((a, b) => b[state.sort] - a[state.sort]);
    const hasPrev = rows.some((r) => r.prev);
    const heads = ['#', 'File', 'Impr.', 'Clicks', 'CTR', ...(hasPrev ? ['Impr. lần trước', 'CTR lần trước'] : []), 'Đánh giá'];
    return el('table', {}, el('thead', {}, el('tr', {}, ...heads.map((h) => el('th', { textContent: h })))),
      el('tbody', {}, ...rows.map((r, i) => {
        const cells = [i + 1, C.short(r.name), C.num(r.impr), C.num(r.clicks), C.pct(r.ctr)];
        if (hasPrev) cells.push(r.prev ? C.num(r.prev.impr) : '–', r.prev ? C.pct(r.prev.ctr) : '–');
        return el('tr', {}, ...cells.map((c) => el('td', { textContent: c })), el('td', {}, el('span', { className: `tag ${r.verdict}`, textContent: C.VERDICTS[r.verdict] })));
      })));
  }

  function render() {
    const rep = state.report;
    const sort = el('select', { ariaLabel: 'Xếp theo', onchange: (e) => { state.sort = e.target.value; render(); } },
      el('option', { value: 'impr', textContent: 'Xếp theo impression' }), el('option', { value: 'ctr', textContent: 'Xếp theo CTR' }), el('option', { value: 'clicks', textContent: 'Xếp theo click' }));
    sort.value = state.sort;
    const compare = rep.baselineAt ? `So với lần lấy số ngày ${new Date(rep.baselineAt).toLocaleDateString('vi-VN')}.`
      : 'Chưa có số tuần trước để so. Tiện ích so được khi có lần chạy “7 ngày” cách đây 6–15 ngày trên máy này.';
    const fold = (title, ...children) => el('details', {}, el('summary', { textContent: title }), ...children);
    const nodes = [fold('Phân tích', el('p', { className: 'note', textContent: `${rep.rangeLabel}. Trang cập nhật số lúc ${rep.updated}. ${compare}` }),
      el('ul', { className: 'ins' }, ...rep.insights.map((i) => el('li', {}, el('b', { textContent: i.title }), i.text))),
      el('p', { className: 'note', textContent: 'Đánh giá so CTR từng file với CTR ở giữa của các file cùng loại. “Tạm cao”, “Tạm thấp” là file mới chạy, số còn ít nên có thể đổi. Trang không có install, chi phí hay ROAS, nên CTR cao chưa chắc là file có lãi.' }))];
    if (rep.missing.length) nodes.push(fold(`Không thấy trên Axon · ${rep.missing.length}`, el('ul', {}, ...rep.missing.map((m) => el('li', { textContent: m }))),
      el('p', { className: 'note', textContent: 'Đã tìm theo tên trong cả tài khoản Axon. Có thể chưa upload, hoặc đã đổi theme khi upload.' })));
    if (state.failed.length) nodes.push(fold('Chưa đọc được', el('ul', {}, ...state.failed.map((text) => el('li', { textContent: text })))));
    const groups = [['playable', 'Playable'], ['video', 'Video']].filter(([type]) => rep.groups[type].count);
    nodes.push(fold('Bảng số từng file', sort, ...groups.flatMap(([type, label]) => { const g = rep.groups[type]; return [el('h2', { textContent: `${label} · ${g.count} file · ${C.num(g.impr)} impr · CTR ${C.pct(g.ctr)}` }), table(type)]; })));
    const open = [...$('result').children].filter((d) => d.open).map((d) => d.firstChild.textContent); // vẽ lại thì giữ phần đang mở
    for (const node of nodes) node.open = open.includes(node.firstChild.textContent);
    renderQuick();
    $('result').replaceChildren(...nodes);
  }

  // Ba câu cần biết ngay: làm thêm gì, dừng gì, còn lại thì sao.
  function renderQuick() {
    const rows = state.report.rows, by = (...verdicts) => rows.filter((r) => verdicts.includes(r.verdict)).sort((a, b) => b.impr - a.impr);
    const text = (list) => list.slice(0, 4).map((r) => `${C.themeOf(r.name, allCodes())} (${r.type === 'video' ? 'video' : 'PLA'}, ${C.num(r.impr)} impr, CTR ${C.pct(r.ctr)})`).join(', ') + (list.length > 4 ? ` và ${list.length - 4} file khác` : '');
    const good = by('good', 'potential'), weak = by('weak'), rest = rows.length - good.length - weak.length;
    const box = (kind, title, body) => el('div', { className: `verdict ${kind}` }, el('b', { textContent: title }), body);
    $('quick').replaceChildren(el('h2', { textContent: `${state.report.game}${state.report.mine ? ', creative của tôi' : ''}: ${rows.length} file` }),
      box('do', 'Nên làm thêm', good.length ? text(good) : 'Chưa có file nào nổi bật rõ.'),
      ...(weak.length ? [box('stop', 'Nên dừng làm thêm', text(weak))] : []), ...(rest ? [box('', 'Còn lại', `${rest} file bình thường hoặc còn ít số, xem lại sau vài ngày.`)] : []));
  }

  // Việc lấy số được ghi dần vào "metricsJob" để tab bị đóng hay tải lại thì làm tiếp. sessionStorage giữ mã việc của riêng tab này.
  const jobOf = async () => { const { metricsJob: job } = await chrome.storage.local.get('metricsJob'); return job && Date.now() - job.at < JOB_KEEP ? job : null; };
  const saveJob = (job) => job.id ? chrome.storage.local.set({ metricsJob: job }) : null; // nút siêu lười tự lo việc của nó nên không có mã
  const hasProgress = (job) => job.reads.length > 0 || job.search.done.length > 0;
  async function dropJob() {
    sessionStorage.removeItem(JOB_KEY);
    await chrome.storage.local.remove('metricsJob');
    await drawPending();
  }

  async function drawPending() {
    const job = await jobOf(), show = Boolean(job && hasProgress(job) && !(await Clock.isBusy()));
    $('pending').hidden = !show;
    if (!show) return;
    const names = job.search.done.length ? `, đã tìm thêm ${job.search.done.length} lượt theo tên` : '';
    $('pending').firstChild.textContent = `Lần lấy số lúc ${new Date(job.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} đang dở: xong ${job.reads.length} game${names}.`;
  }

  // Tải lại trang để lấy số mới nhất, rồi tự chạy từ việc đã ghi.
  async function start() {
    const names = $('names').value;
    if ($('scope').value === 'mine' && !readNames().wanted.length) return status('Hãy chọn thư mục hoặc nhập theme trước.', true);
    if (await Clock.isBusy()) return status('Đang có một tab MGIS khác chạy. Chờ tab đó xong đã.', true);
    await chrome.storage.local.set({ names });
    const job = { id: crypto.randomUUID(), at: Date.now(), game: $('game').value, scope: $('scope').value, range: $('range').value, names, reads: [], search: { done: [], rows: [] } };
    await saveJob(job);
    reloadInto(job.id);
  }

  function reloadInto(id) {
    sessionStorage.setItem(JOB_KEY, id);
    status('Đang tải lại trang…');
    location.reload();
  }

  async function resume() {
    const job = await jobOf();
    if (!job || job.id !== sessionStorage.getItem(JOB_KEY) || await Clock.isBusy()) return drawPending(); // nhân đôi tab thì chỉ tab cũ chạy
    showPanel(true);
    for (const id of ['game', 'scope', 'range', 'names']) $(id).value = job[id];
    refreshNames();
    await run(job);
    sessionStorage.removeItem(JOB_KEY);
    if (job.over) await dropJob();
    else await drawPending();
  }

  // Bỏ mã việc rồi tải lại trang: việc đang chạy ngừng hẳn, phần đã làm vẫn còn để làm tiếp.
  async function stop() {
    sessionStorage.removeItem(JOB_KEY);
    await chrome.storage.local.set({ openReport: Date.now(), openView: 'report' });
    location.reload();
  }

  // Đọc cả game để có mức CTR giữa, rồi mới lọc theo theme.
  async function readGame(game, range, wanted, onProgress) {
    const keywords = keywordsOf(game);
    const { rows, updated } = await globalThis.MgisScraper.scrape({ project: game.project, keywords, keep: wanted ? C.withVariants(keywords) : keywords, range, onProgress });
    if (!rows.length) throw new Error('Không có file khớp từ khoá có đủ số lượt hiển thị và lượt nhấp.');
    const now = Date.now(), gameKey = `${game.project}|${keywords.join(',').toLowerCase()}`;
    const { history = [] } = await chrome.storage.local.get('history');
    const baseline = C.findBaseline(history, gameKey, range, now);
    const slim = rows.map(({ id, impr, clicks }) => ({ id, impr, clicks }));
    const sameDay = (h) => h.gameKey === gameKey && h.range === range && new Date(h.at).toDateString() === new Date(now).toDateString();
    await chrome.storage.local.set({ history: [...history.filter((h) => !sameDay(h)), { gameKey, range, at: now, rows: slim }].slice(-MAX_HISTORY) });
    return reportOf({ name: game.name, range, updated, baseline, wanted, rows });
  }

  // raw giữ lại mọi file đã đọc, để thêm file tìm thấy sau thì tính lại được cả báo cáo.
  const reportOf = (raw) => ({ raw, report: { game: raw.name, range: raw.range, rangeLabel: RANGES[raw.range], updated: raw.updated, baselineAt: raw.baseline?.at, mine: !!raw.wanted, ...C.analyze(raw.rows, { baseline: raw.baseline, wanted: raw.wanted, codes: allCodes() }) } });

  // Mỗi game một báo cáo riêng, có ảnh và gợi ý riêng. Đổi game thì cất phần đang xem lại.
  function openView(index) {
    const current = state.views.find((v) => v.report === state.report);
    if (current) Object.assign(current, { shots: state.shots, next: state.next });
    Object.assign(state, state.views[index]);
    $('views').hidden = state.views.length < 2;
    $('views').replaceChildren(...state.views.map(({ report }, i) => {
      const button = el('button', { textContent: `${report.game} · ${report.rows.length} file`, onclick: () => openView(i) });
      button.setAttribute('aria-pressed', String(i === index));
      return button;
    }));
    render(); renderNext(); layout();
  }

  async function run(job) {
    const { range, scope } = job, { reads: before = [], search = { done: [], rows: [] } } = job;
    const wanted = scope === 'mine' ? readNames().wanted : undefined;
    const games = wanted ? C.gamesFor(wanted, state.games) : state.games.filter((g) => g.name === $('game').value);
    return busy(async () => {
      $('away').hidden = !job.id;
      status('Đang mở app… Đừng bấm vào trang này trong lúc chạy.');
      const reads = before.map((raw) => reportOf({ ...raw, wanted })), failed = [], closed = new Set(), rowsRead = () => reads.flatMap(({ report }) => report.rows);
      // File còn thiếu thì tìm theo tên ở mọi app đã khai báo. Tên có mã game nào thì vào báo cáo game đó, không thì vào nhóm game khác.
      async function readOtherGames(lost) {
        const { rows, skipped, broken, halted } = await globalThis.MgisScraper.searchThemes({ range, before: search, onStep: (now) => { job.search = now; return saveJob(job); }, themes: lost.map((w) => w.theme), projects: [...games.filter((g) => !closed.has(g)), ...state.games.filter((g) => !games.includes(g))].map((g) => g.project),
          onProgress: (text) => status(`Tìm file còn thiếu · ${text}`), isTheme: (name, theme) => C.themeOf(name, allCodes()).toLowerCase() === theme.toLowerCase(),
          isDone: (theme, found) => !C.stillWanted([...rowsRead(), ...found], lost.filter((w) => w.theme === theme), allCodes()).length });
        job.over = !halted; // trang ngừng trả lời giữa chừng thì giữ lại để bấm Lấy số tiếp
        if (skipped.length) failed.push(`Tên ${skipped.join(', ')} quá chung, hãy nhập tên đầy đủ hơn.`);
        if (broken.length) failed.push(`Chưa tìm được: ${broken.join('; ')}. Bấm lấy số lại để thử tiếp.`);
        const known = new Set(rowsRead().map((r) => r.id)), extra = new Map();
        for (const row of rows.filter((r) => !known.has(r.id))) {
          const name = state.games.find((g) => C.matchesKeyword(row.name, C.withVariants(keywordsOf(g))))?.name || OTHER_GAME;
          extra.set(name, [...(extra.get(name) || []), row]);
        }
        for (const [name, added] of extra) {
          const at = reads.findIndex(({ raw }) => raw.name === name), raw = reads[at]?.raw || { name, range, updated: reads[0].raw.updated, wanted, rows: [] };
          reads.splice(at < 0 ? reads.length : at, 1, reportOf({ ...raw, rows: [...raw.rows, ...added] }));
        }
      }
      for (const [i, game] of games.entries()) {
        if (reads.some(({ raw }) => raw.name === game.name)) continue; // đã đọc ở lần chạy dở
        const step = games.length > 1 ? `${game.name} (${i + 1}/${games.length}) · ` : '';
        try {
          reads.push(await readGame(game, range, wanted, (text) => status(step + text)));
          job.reads = reads.map(({ raw: { wanted: _, ...raw } }) => raw); // wanted dựng lại từ danh sách tên
          await saveJob(job);
        } catch (error) {
          if (!wanted || error.code === 'NOT_READY') throw error;
          console.error('[Chỉ số creative]', game.name, error); // một game lỗi thì vẫn đọc tiếp các game khác
          failed.push(`${game.name}: ${error.message}`); closed.add(game);
        }
      }
      if (!reads.length) throw new Error(failed.join(' '));
      job.over = true;
      const lost = wanted ? C.stillWanted(rowsRead(), wanted, allCodes()) : [];
      if (lost.length) {
        job.over = false;
        try { await readOtherGames(lost); }
        catch (error) { console.error('[Chỉ số creative]', error); failed.push(`Tìm file còn thiếu: ${error.message}`); }
      }
      const found = reads.map(({ report }) => report).filter((r) => r.rows.length), total = C.findMissing(rowsRead(), wanted, allCodes());
      if (!found.length) throw new Error(`Không thấy theme nào trên Axon. Kiểm tra lại tên theme.${failed.length ? ` Chưa đọc được ${failed.join(' ')}` : ''}`);
      for (const r of found) r.missing = total.missing; // theme thiếu là thiếu ở mọi game, không phải ở riêng game nào
      Object.assign(state, { failed, views: found.map((report) => ({ report, shots: null, next: null })) });
      openView(0);
      let kept = '';
      $('form').open = false;
      if (range === 'last_7d') {
        for (const i of state.views.keys()) {
          openView(i);
          try { await takeShots(); } catch (error) { console.warn('[Chỉ số creative] Lưu báo cáo không có ảnh', error); kept = ' Chưa chụp đủ ảnh.'; }
          await keepForWeek();
        }
        openView(0);
        kept += ' Đã đưa vào file tuần.';
      }
      const where = found.map((r) => `${r.game} ${r.rows.length} file`).join(', ');
      status((wanted ? `Xong: thấy ${total.foundThemes}/${wanted.length} theme (${where})${total.missing.length ? `, thiếu ${total.missing.length} mục` : ''}.${failed.length ? ` Có ${failed.length} chỗ chưa đọc được, xem ở dưới.` : ''}` : `Xong: ${found[0].rows.length} file.`) + kept);
    }, wanted ? 'mine' : 'run', Math.max(games.length, 1));
  }

  const CONTROLS = ['run', 'resume', 'drop', 'edit', 'game', 'range', 'scope', 'tabReport', 'tabOrder', 'goOn', 'planGame', 'names', 'pick', 'clear', 'next', 'planRun', 'exportReport', 'exportAll', 'copyTable', 'copy', 'csv'];
  // Trả về { ok, code } vì nút siêu lười cần biết việc có xong không.
  // timing là tên việc để đoán thời gian còn lại theo các lần chạy trước, units là số phần việc (số game).
  async function busy(work, timing, units = 1) {
    state.running = $('away').hidden = true;
    CONTROLS.forEach((id) => { $(id).disabled = true; });
    $('elapsed').textContent = '';
    const started = Date.now(), seconds = () => (Date.now() - started) / 1000;
    const past = timing && (await chrome.storage.local.get('timings')).timings?.[timing];
    const tick = () => { $('elapsed').textContent = timing ? N.timeLeft(past && past * units, seconds()) : ''; };
    tick();
    const timer = setInterval(tick, 1000);
    $('doing').textContent = 'Đang chuẩn bị…';
    $('progress').hidden = false; $('status').hidden = true; // đang chạy thì chỉ hiện ở thanh tiến trình
    let result = { ok: false };
    try {
      const done = await Clock.keepAwake(work);
      result = { ok: done !== false };
      if (timing && done !== false) {
        const { timings = {} } = await chrome.storage.local.get('timings'), took = seconds() / units;
        await chrome.storage.local.set({ timings: { ...timings, [timing]: past ? (past + took) / 2 : took } }); // lần gần nhất nặng hơn
      }
    } catch (error) {
      console.error('[Chỉ số creative]', error);
      result = { ok: false, code: error.code };
      status(error.message, true);
    } finally {
      clearInterval(timer);
      state.running = false;
      $('progress').hidden = true; $('status').hidden = false;
      CONTROLS.forEach((id) => { $(id).disabled = false; });
    }
    return result;
  }

  // Nhờ trang chạy ngầm của extension (worker.js) làm việc mà trang MGIS không được phép.
  async function worker(job, data) {
    const started = await chrome.runtime.sendMessage({ type: 'worker-start' });
    if (!started?.ok) throw new Error(started?.message || 'Không mở được phần chạy ngầm. Tải lại trang rồi thử lại.');
    const answer = await chrome.runtime.sendMessage({ type: 'worker', job, data });
    if (!answer) throw new Error('Phần chạy ngầm không trả lời. Bấm lại lần nữa.');
    if (!answer.ok) throw Object.assign(new Error(answer.message), { code: answer.code });
    return answer.value;
  }

  const fileName = (ext) => `${state.report.game.replace(/\W+/g, '_')}_${new Date().toLocaleDateString('sv-SE')}.${ext}`;
  function save(blob, name) {
    const url = URL.createObjectURL(blob);
    el('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  const takeShots = async () => { state.shots ||= await globalThis.MgisThumbs.capture(N.shotRows(state.report, allCodes()), status); };
  const snapshot = () => N.snapshot(state.report, state.shots || {}, state.next, allCodes());
  const shotNote = () => `${Object.keys(state.shots.images).length} ảnh${state.shots.failed ? `, ${state.shots.failed} file không chụp được` : ''}`;

  // Báo cáo 7 ngày được cất theo tuần để màn hình chính ghép vào file tuần. Chỉ giữ vài tuần gần nhất vì có ảnh.
  async function keepForWeek() {
    if (state.report.range !== 'last_7d') return false;
    const week = thisWeek(), { reports = {} } = await chrome.storage.local.get('reports');
    const next = { ...reports, [week]: { ...reports[week], [state.report.game]: snapshot() } };
    await chrome.storage.local.set({ reports: Object.fromEntries(Object.entries(next).sort(([a], [b]) => b.localeCompare(a)).slice(0, KEEP_WEEKS)) });
    await drawTabs();
    return true;
  }

  // Dựng Excel ở trang của extension, vì trang MGIS không được mở Drive hay tải ảnh từ SocialPeta.
  const exportFile = (tab) => chrome.runtime.sendMessage({ type: 'export', tab }).then(() => status('Đang xuất file ở tab mới.'), (e) => { console.error('[Chỉ số creative]', e); status('Không xuất được. Tải lại trang rồi thử lại.', true); });

  const copyTable = () => busy(async () => {
    await takeShots();
    const data = snapshot(), blob = (type, text) => new Blob([text], { type });
    if (!document.hasFocus()) throw new Error('Đã chụp xong ảnh. Bấm “Copy bảng” lần nữa để copy.');
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': blob('text/html', N.reportHtml(data, N.weekLabel(N.monday(new Date())))), 'text/plain': blob('text/plain', C.toText(state.report)) })]);
    status(`Đã copy báo cáo gộp theo theme từ ${data.rows.length} file, ${shotNote()}. Nếu nơi dán không nhận ảnh thì xuất file tuần ở màn hình chính.`);
  });

  // Gom số liệu, creative đối thủ đã lưu và ảnh cho AI. Trả về null nếu chưa có key (đã mở trang cài đặt).
  // Các game chọn được ở Creative Order, kèm game nào chưa có số tuần này.
  async function orderable(brief) {
    const { rivals, settings } = await chrome.storage.local.get(['rivals', 'settings']), reports = Object.keys(await weekReports());
    const gone = N.goneGames(state.games.map((g) => g.name), rivals);
    return { reports, gone, games: N.orderGames({ reports, brief, rivals, picked: settings?.games, gone }) };
  }

  // fromResearch là game chưa có số: chỉ dùng mẫu của đối thủ game đó trong Research.
  async function aiMaterial(report, getImages, fromResearch = false) {
    const stored = await chrome.storage.local.get(['aiKey', 'settings', 'saved', 'summaries', 'directions', 'run', 'apps', 'recentApps', 'rivals']);
    if (!stored.aiKey || !stored.settings?.aiModel) {
      await chrome.runtime.sendMessage({ type: 'open-ai-settings' });
      status('Dán key AI vào trang vừa mở, bấm lưu, rồi quay lại bấm nút này lần nữa.', true);
      return null;
    }
    if (fromResearch) {
      Core.useRivals(stored.rivals);
      const rivals = N.onlyRivals(stored, (r) => Core.gamesOfApp(r.name).includes(report.game)), input = N.aiInput(report, rivals);
      if (!input.competitors.length) throw new Error(`${report.game} chưa có số trên MGIS và cũng chưa có mẫu đối thủ nào trong Research. Vào Research, bấm chọn ${report.game}, làm bảng rồi quay lại đây.`);
      return { refs: N.refsById(report, rivals), input, images: [], access: { key: stored.aiKey, model: stored.settings.aiModel } };
    }
    const input = N.aiInput(report, stored);
    if (!input.own.length) throw new Error('Chưa creative nào có impression nên chưa có gì để phân tích.');
    return { refs: N.refsById(report, stored), input, images: await getImages(), access: { key: stored.aiKey, model: stored.settings.aiModel } };
  }

  // ---------- Kế hoạch tuần ----------
  const planWeeks = () => [0, 1].map((ahead) => { const start = N.monday(new Date(), ahead); return { key: start.toLocaleDateString('sv-SE'), label: N.weekLabel(start), ahead }; });
  const plansOf = async () => (await chrome.storage.local.get('plans')).plans || {};

  const briefOf = async (week) => (await chrome.storage.local.get('briefs')).briefs?.[week]; // 3 câu trả lời đầu tuần, pet.js ghi

  async function openPlan() {
    const week = $('planWeek').value, brief = await briefOf(week), planned = (await plansOf())[week] || {};
    const { games, reports } = await orderable(brief), tag = (game) => reports.includes(game) ? '' : ' · chưa có số, dựa vào Research';
    const waiting = N.briefLeft(brief, state.games.map((g) => g.name), reports);
    const chosen = $('planGame').value || games.find((game) => !planned[game] && !waiting.includes(game)) || games.find((game) => !planned[game]);
    $('planWait').textContent = waiting.length ? `Tuần này còn ${waiting.join(', ')} chưa có số. Lấy số ở Báo cáo creative trước thì kế hoạch sát hơn.` : '';
    $('planEmpty').hidden = games.length > 0;
    $('planForm').hidden = !games.length;
    $('planGame').replaceChildren(...games.map((name) => el('option', { value: name, textContent: name + N.briefTag(name, brief) + tag(name) })));
    if (games.includes(chosen)) $('planGame').value = chosen;
    if (games.length) await namePlan();
    await renderPlan();
    await fillModels();
  }

  // Chỉ hiện vài model đã gọi thử và chạy được. Trang cài đặt AI lưu sẵn danh sách, chưa có thì tìm ở đây.
  async function fillModels() {
    const stored = await chrome.storage.local.get(['aiKey', 'planModel', 'goodModels']);
    if (!stored.aiKey || $('planModel').dataset.key === 'busy') return;
    let good = stored.goodModels || [];
    if (!good.length) {
      $('planModel').dataset.key = 'busy';
      $('planModel').replaceChildren(el('option', { value: '', textContent: 'Đang gọi thử để tìm model chạy được…' }));
      try {
        const { all, video } = await worker('models', { key: stored.aiKey });
        const { settings = {} } = await chrome.storage.local.get('settings');
        if (video.length && !all.includes(settings.aiModel)) settings.aiModel = video[0];
        await chrome.storage.local.set({ goodModels: good = all, settings });
      } catch (error) {
        $('planModel').replaceChildren(el('option', { value: '', textContent: 'Chưa tìm được model chạy được' }));
        throw error;
      } finally {
        delete $('planModel').dataset.key;
      }
    }
    const chosen = $('planModel').value || stored.planModel;
    $('planModel').replaceChildren(...good.map((m, i) => el('option', { value: m, textContent: m.split('/').at(-1) + (i ? '' : ' (nên dùng)') })));
    if (good.includes(chosen)) $('planModel').value = chosen;
  }

  // Đổi game thì điền sẵn người làm lần trước của game đó và deadline theo thứ tự làm.
  async function namePlan() {
    const game = $('planGame').value, week = $('planWeek').value, plans = await plansOf(), latest = Object.keys(plans).sort().reverse(), { userName } = await chrome.storage.local.get('userName');
    $('planRun').textContent = `Lập Creative Order cho ${game}`;
    $('planPeople').value = latest.map((key) => plans[key][game]?.people).find(Boolean) || userName || '';
    $('planDeadline').value = plans[week]?.[game]?.deadline || N.defaultDeadline(week, $('planGame').selectedIndex);
    $('planNames').replaceChildren(...N.peopleOf(plans).map((value) => el('option', { value })));
  }

  const makePlan = () => busy(async () => {
    const quantity = { video: $('planVideo').valueAsNumber, pla: $('planPla').valueAsNumber };
    if (!Object.values(quantity).every((n) => Number.isInteger(n) && n >= 0) || !(quantity.video + quantity.pla)) throw new Error('Nhập số video và số PLA cần làm trong tuần.');
    // Dùng số và ảnh đã lấy trong tuần, nên không phải mở lại từng game.
    const game = $('planGame').value, report = (await weekReports())[game] || N.emptyReport(game);
    const material = await aiMaterial(report, async () => N.aiRows(report).filter((r) => r.image).map(({ id, image }) => ({ id, image })), !report.rows.some((r) => r.impr));
    if (!material) return false;
    const { refs, ...toAi } = material; // ảnh và link của mẫu chỉ dùng ở đây, AI chỉ cần mã
    const week = $('planWeek').value, goal = $('planGoal').value.trim(), plans = await plansOf();
    const people = $('planPeople').value.trim(), deadline = $('planDeadline').value;
    const past = N.pastPlans(plans, game, week);
    const model = $('planModel').value || material.access.model;
    status(`${model.split('/').at(-1)} đang phân tích sâu…`);
    const ask = async (rejected) => N.checkPlan(await worker('plan', { ...toAi, access: { ...toAi.access, model },
      input: { ...toAi.input, goal, quantity, next_steps: report.next || null, week_focus: N.briefFocus(game, await briefOf(week)), previous_plans: past, ...(rejected && { rejected }) } }), { goal, quantity, refs });
    // AI vẫn có lúc lặp lại kế hoạch cũ: bắt làm lại một lần, còn trùng thì báo để người dùng tự đổi.
    let plan = await ask(), repeated = N.repeatedPacks(plan.packs, past);
    if (repeated.length) {
      status(`${repeated.length} pack trùng tuần trước, AI đang nghĩ cách khác…`);
      plan = await ask(repeated);
      repeated = N.repeatedPacks(plan.packs, past);
    }
    const latest = await plansOf(); // đọc lại vì tab khác có thể vừa lưu game khác
    await chrome.storage.local.set({ planModel: model, plans: { ...latest, [week]: { ...latest[week], [game]: { ...plan, people, deadline, status: N.STATUSES[0] } } } });
    await renderPlan(); await drawTabs();
    // Game lấy số được mà chưa lấy thì nên lấy số trước, không tự nhảy sang.
    const reports = Object.keys(await weekReports()), needsNumbers = state.games.map((g) => g.name).filter((name) => !reports.includes(name));
    const left = [...$('planGame').options].map((o) => o.value).filter((name) => !(name in (latest[week] || {})) && name !== game && !needsNumbers.includes(name));
    if (left.length) $('planGame').value = left[0];
    await namePlan();
    status(`Đã lập Creative Order cho ${game}.${repeated.map((r) => ` Pack "${r.name}" còn giống ${r.week}, nên đổi lại.`).join('')}${left.length ? ` Còn ${left.join(', ')}.` : ' Bấm Xuất Creative Order để lấy file.'}`);
  }, `plan ${$('planModel').value}`);

  async function renderPlan() {
    const week = $('planWeek').value, label = $('planWeek').selectedOptions[0].textContent, all = await plansOf(), plans = N.rankPlans(all[week] || {}, await briefOf(week));
    if (!Object.keys(plans).length) return $('planOut').replaceChildren('');
    const remove = async (game) => { const { [game]: _, ...rest } = plans; await chrome.storage.local.set({ plans: { ...all, [week]: rest } }); await renderPlan(); await drawTabs(); };
    const cards = Object.entries(plans).map(([game, p]) => {
      const cells = N.planCells(game, p), list = el('dl');
      [1, 2, 3, 5, 9].filter((i) => cells[i]).forEach((i) => list.append(el('dt', { textContent: N.PLAN_HEAD[i + 1] }), el('dd', { textContent: cells[i] })));
      if (p.next?.length) list.append(el('dt', { textContent: 'Dự định tuần sau' }), el('dd', { textContent: p.next.map((n) => `- ${n.name}${n.when ? `. Làm khi: ${n.when}` : ''}`).join('\n') }));
      // Sửa ngay tại đây, không phải lập lại bằng AI.
      const patch = async (change) => { const now = await plansOf(); await chrome.storage.local.set({ plans: { ...now, [week]: { ...now[week], [game]: { ...now[week][game], ...change } } } }); };
      const people = el('input', { value: p.people || '', placeholder: 'Chưa có người làm', onchange: (e) => report(patch({ people: e.target.value.trim() })) });
      const deadline = el('input', { type: 'date', value: p.deadline || '', onchange: (e) => report(patch({ deadline: e.target.value })) });
      const state = el('select', { onchange: (e) => report(patch({ status: e.target.value })) }, ...N.STATUSES.map((value) => el('option', { value, textContent: value })));
      state.value = p.status || N.STATUSES[0];
      const editor = el('div', { className: 'planform owner' }, el('label', { textContent: 'Người làm' }, people), el('label', { textContent: 'Deadline' }, deadline), el('label', { textContent: 'Tình trạng' }, state));
      return el('details', { className: 'idea', open: Object.keys(plans).length === 1 }, el('summary', { textContent: `✓ ${game}` }), editor, list, el('button', { textContent: 'Bỏ game này', style: 'margin-top:8px', onclick: () => remove(game) }));
    });
    const copy = async () => {
      const blob = (type, text) => new Blob([text], { type });
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': blob('text/html', N.planHtml(label, plans)), 'text/plain': blob('text/plain', N.planTsv(label, plans)) })]);
      status(`Đã copy ${cards.length} game. Bấm ô cột Date của dòng trống trong sheet rồi Ctrl+V.`);
    };
    $('planOut').replaceChildren(...cards, el('button', { id: 'planCopy', className: 'primary', textContent: `Copy ${label} vào Sheets`, onclick: () => busy(copy) }), ' ', el('button', { textContent: 'Xuất Creative Order', onclick: () => exportFile('order') }),
      el('p', { className: 'note', textContent: 'Đây là đề xuất của AI, đọc lại trước khi chốt.' }));
  }

  const suggestNext = () => busy(async () => {
    const material = await aiMaterial(state.report, async () => Object.entries((await globalThis.MgisThumbs.capture(N.aiRows(state.report), status)).images).map(([id, image]) => ({ id, image })));
    if (!material) return false;
    const { input, images } = material;
    status('AI đang phân tích, thường mất dưới một phút…');
    const answer = await worker('next', material);
    state.next = { ...N.checkAnswer(answer, input), images: images.length, competitors: input.competitors.length };
    renderNext();
    await keepForWeek();
    status('Đã có gợi ý hướng tiếp theo.');
    $('ideas').scrollIntoView({ block: 'nearest' });
  }, 'next');

  function renderNext() {
    if (!state.next) return $('ideas').replaceChildren();
    const cards = [];
    for (const [label, text] of N.toLines(state.next)) {
      if (/^(FOLLOW|RESEARCH) \d$/.test(label)) cards.push(el('div', { className: 'idea' }, el('h3', { textContent: text }), el('dl')));
      else if (label !== 'Nên tránh') cards.at(-1).lastChild.append(el('dt', { textContent: label }), el('dd', { textContent: text }));
    }
    const { follow, research, avoid, images, competitors } = state.next;
    $('ideas').replaceChildren(
      el('h2', { textContent: 'Làm tiếp từ creative có tín hiệu' }), ...(follow.length ? cards.slice(0, follow.length) : [el('p', { textContent: 'Chưa có creative nào đủ tín hiệu để làm tiếp.' })]),
      el('h2', { textContent: 'Nên research thêm ngoài thị trường' }), ...(research.length ? cards.slice(follow.length) : [el('p', { textContent: 'AI chưa đề xuất.' })]),
      ...(avoid.length ? [el('h2', { textContent: 'Nên tránh' }), el('ul', {}, ...avoid.map((textContent) => el('li', { textContent })))] : []),
      el('p', { className: 'note', textContent: `AI viết từ số liệu trên, ${images} ảnh creative và ${competitors} creative đối thủ đã lưu trong Research. Đây là giả thuyết để test, nên đọc lại trước khi giao việc.` }),
      el('button', { textContent: 'Copy gợi ý', onclick: () => copyText(N.toLines(state.next).map(([label, text]) => `${label}: ${text}`).join('\n'), 'Đã copy gợi ý.') }));
  }

  const copyText = (text, done) => navigator.clipboard.writeText(text).then(() => status(done), (e) => status(`Không copy được: ${e.message}`, true));

  function downloadCsv() {
    save(new Blob([C.toCsv(state.report.rows, state.report.missing)], { type: 'text/csv;charset=utf-8' }), fileName('csv'));
  }

  const openPanel = () => showPanel(true);
  $('open').onclick = openPanel;
  // Nút "Chỉ số creative" ở màn hình chính của extension.
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message?.type !== 'open-report' || !host.isConnected) return;
    openPanel();
    if (!state.running) report(showTab(message.view === 'order' ? 'order' : 'report')); // đang chạy thì giữ nguyên để xem tiến trình
    reply({ ok: true });
  });
  // Nút siêu lười (lazy/run.js) nhờ làm từng game, như người dùng tự bấm.
  const pageId = crypto.randomUUID();
  const LAZY_JOBS = {
    report: async ({ game }) => {
      await showTab('report');
      $('scope').value = 'all'; $('game').value = game; $('range').value = 'last_7d';
      if ($('game').value !== game) throw new Error(`Chưa khai ${game} trong Sửa game.`);
      refreshNames();
      return run({ range: 'last_7d', scope: 'all' });
    },
    order: async ({ game, video, pla }) => {
      $('planWeek').value = thisWeek();
      await showTab('order');
      $('planGame').value = game;
      if ($('planGame').value !== game) throw new Error(`Chưa có Báo cáo creative của ${game}.`);
      await namePlan();
      $('planVideo').value = video; $('planPla').value = pla;
      return makePlan();
    }
  };
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (!host.isConnected) return false;
    if (message?.type === 'lazy-ping') { reply({ id: pageId }); return false; }
    if (message?.type !== 'lazy-run' || !LAZY_JOBS[message.job]) return false;
    openPanel();
    state.lazy = true;
    LAZY_JOBS[message.job](message).then((result) => reply({ ...result, message: $('status').textContent }), (error) => { console.error('[Chỉ số creative]', error); reply({ ok: false, message: error.message }); })
      .finally(() => { state.lazy = false; });
    return true;
  });
  // Xoá ở màn hình chính thì bảng đang mở cũng bỏ theo.
  chrome.storage.local.onChanged.addListener((changes) => {
    if (!host.isConnected || !['reports', 'plans', 'briefs', 'rivals'].some((key) => changes[key])) return;
    const { oldValue, newValue } = changes.reports || {}, week = thisWeek();
    if (oldValue?.[week] && !newValue?.[week]) {
      Object.assign(state, { report: null, shots: null, next: null, views: [], failed: [] });
      $('form').open = true;
      status('');
      layout();
    }
    report(state.tab === 'order' ? Promise.all([drawTabs(), openPlan()]) : drawTabs());
  });
  $('close').onclick = () => showPanel(false);
  $('expand').onclick = () => {
    const label = $('panel').classList.toggle('wide') ? 'Thu gọn' : 'Mở rộng';
    $('expand').title = $('expand').ariaLabel = label;
  };
  // Trang web không tự mở được thanh bên, phải nhờ background.
  $('back').onclick = () => {
    showPanel(false);
    chrome.runtime.sendMessage({ type: 'open-home' }).catch((e) => { console.error('[Chỉ số creative]', e); showPanel(true); status('Không mở lại được. Tải lại trang rồi thử lại.', true); });
  };
  $('run').onclick = () => report(start());
  $('stop').onclick = () => report(stop());
  $('drop').onclick = () => report(dropJob());
  $('resume').onclick = async () => { const job = await jobOf(); if (job && !(await Clock.isBusy())) reloadInto(job.id); else report(drawPending()); };
  $('scope').onchange = refreshNames;
  $('names').oninput = refreshNames;
  $('pick').onclick = () => $('folder').click();
  $('folder').onchange = (e) => { addFolder(e.target.files); e.target.value = ''; };
  $('clear').onclick = () => { $('names').value = ''; refreshNames(); };
  $('edit').onclick = editGames;
  $('csv').onclick = downloadCsv;
  $('copy').onclick = () => copyText(C.toText(state.report), 'Đã copy báo cáo dạng chữ.');
  $('copyTable').onclick = copyTable;
  $('exportReport').onclick = () => {
    if (state.report.range !== 'last_7d') return status('File tuần dùng số 7 ngày. Chọn “7 ngày gần nhất” rồi Lấy số trước.', true);
    exportFile('report');
  };
  $('exportAll').onclick = () => exportFile('all');
  $('next').onclick = suggestNext;
  const report = (work) => work.catch((e) => { console.error('[Chỉ số creative]', e); status(e.message, true); });
  $('planWeek').replaceChildren(...planWeeks().map(({ key, label, ahead }) => el('option', { value: key, textContent: label, title: ahead ? 'Tuần sau' : 'Tuần này' })));
  $('planWeek').onchange = () => report(openPlan());
  $('tabReport').onclick = $('toReport').onclick = () => report(showTab('report'));
  $('tabOrder').onclick = () => report(showTab('order'));
  $('planGame').onchange = () => report(namePlan());
  $('planRun').onclick = makePlan;
  $('range').replaceChildren(...Object.entries(RANGES).map(([value, textContent]) => el('option', { value, textContent })));

  chrome.storage.local.onChanged.addListener((changes) => { if (changes.metricsJob && host.isConnected && !state.running) report(drawPending()); }); // tab khác vừa làm thêm hoặc vừa xong
  // Thêm hoặc xoá game ở pet, Research thì danh sách ở đây đổi theo, trừ lúc đang sửa dở.
  chrome.storage.local.onChanged.addListener((changes) => {
    if (!changes.games || !$('games').hidden) return;
    state.games = C.gamesOf(changes.games.newValue); fillGames(); refreshNames(); report(drawTabs());
  });
  chrome.storage.local.get(['games', 'names', 'openReport', 'openView']).then(({ games, names, openReport, openView }) => {
    state.games = C.gamesOf(games);
    if (names) $('names').value = names;
    fillGames(); refreshNames(); document.body.append(host); report(drawTabs()); report(resume());
    if (openReport) { chrome.storage.local.remove(['openReport', 'openView']); if (Date.now() - openReport < OPEN_TTL) { openPanel(); if (openView === 'order') report(showTab('order')); } }
  });
})();
