// Nút nổi và bảng báo cáo, đặt trong shadow DOM để không lẫn CSS với trang.
(() => {
  if (document.getElementById('mgis-report-host')) return;
  const C = globalThis.MgisCore;
  const RANGES = { last_7d: '7 ngày gần nhất', yesterday: 'Hôm qua', last_month: 'Tháng (Last month)' };
  const DEFAULT_GAMES = [
    { name: 'Sand Bus', project: 'iB Sand Bus', keywords: 'ISB, BegaSand' },
    { name: 'Bus Traffic', project: 'iB Bus Traffic', keywords: 'IBT, ICF' },
    { name: 'Tidy Sort', project: 'iB Tidify Sort', keywords: 'ITS, TidySort' },
  ];
  const MAX_HISTORY = 60;
  const JOB_KEY = 'mgis-report-job';
  const JOB_TTL = 2 * 60 * 1000;
  const OPEN_TTL = 5 * 60 * 1000; // đủ thời gian đăng nhập
  const state = { games: DEFAULT_GAMES, report: null, sort: 'impr' };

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
#panel select{width:100%}#status:empty{display:none}#status{grid-column:1/-1}
#tools{display:flex;gap:8px;margin-top:4px}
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
@media (prefers-reduced-motion:reduce){#panel{transition:none}}
</style>
<button id="open" class="primary">Báo cáo creative</button>
<section id="panel" role="dialog" aria-label="Báo cáo creative" hidden>
  <header><button id="back" title="Về Creative Tools" aria-label="Về Creative Tools"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><h1>Chỉ số creative</h1><button id="expand" hidden title="Mở rộng" aria-label="Mở rộng"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5M15 20h5v-5M4 4l6 6M20 20l-6-6"/></svg></button><button id="close" title="Đóng" aria-label="Đóng"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
  <div class="bar">
    <label>Game<select id="game"></select></label>
    <label>Khoảng thời gian<select id="range"></select></label>
    <label class="full">Phạm vi<select id="scope"><option value="all">Tất cả creative của game</option><option value="mine">Creative của tôi</option></select></label>
    <div class="go"><button id="run" class="primary">Lấy số</button><button id="edit">Sửa game</button></div><span id="status" role="status"></span>
  </div>
  <div id="mine" class="mine" hidden>
    <label>Theme hoặc tên file, mỗi dòng một mục<textarea id="names" spellcheck="false" placeholder="Otter&#10;Blossom_IBT_D1_EN.mp4"></textarea></label>
    <div class="acts"><button id="pick">Chọn thư mục</button><input id="folder" type="file" webkitdirectory multiple hidden><button id="clear">Xoá danh sách</button><span id="count" class="note"></span></div>
  </div>
  <div id="body" hidden><div id="games" hidden></div><div id="tools" hidden><button id="copy">Copy báo cáo</button><button id="csv">Tải CSV</button></div><div id="result"></div></div>
</section>`;
  const $ = (id) => root.getElementById(id);
  const el = (tag, props = {}, ...children) => { const n = Object.assign(document.createElement(tag), props); n.append(...children); return n; };

  function status(message, isError = false) { $('status').textContent = message; $('status').className = isError ? 'err' : ''; }

  // Chưa có gì để xem thì bảng chỉ còn phần chọn, cho đỡ che trang.
  function layout() {
    $('panel').classList.toggle('report', !!state.report);
    $('tools').hidden = $('expand').hidden = !state.report;
    $('body').hidden = !state.report && $('games').hidden;
  }

  function showPanel(open) { $('panel').hidden = !open; $('open').hidden = open; }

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
      state.games = games; fillGames(); box.hidden = true; layout(); status('Đã lưu danh sách game.');
    };
    box.replaceChildren(el('h2', { textContent: 'Danh sách game' }),
      el('p', { className: 'note', textContent: 'Tài khoản Axon dùng chung cho nhiều game, nên file được lọc theo từ khoá. Từ khoá phải là một cụm trọn trong tên file, ví dụ ISB trong Cute1_ISB_P1.' }),
      rows, el('button', { textContent: 'Thêm game', onclick: () => rows.append(inputRow()) }), ' ', el('button', { textContent: 'Lưu', className: 'primary', onclick: save }));
    box.hidden = false; layout();
  }

  const keywordsOf = (g) => g.keywords.split(',').map((k) => k.trim()).filter(Boolean);
  const allCodes = () => state.games.flatMap(keywordsOf);
  const readNames = () => C.parseNames($('names').value.split('\n'), allCodes());

  function refreshNames() {
    $('mine').hidden = $('scope').value !== 'mine';
    const { wanted, ignored } = readNames();
    const folder = ignored.find((x) => /[\\/]/.test(x) && !/\.[a-z0-9]{2,5}$/i.test(x));
    $('count').textContent = folder ? 'Chrome không cho đọc thư mục từ đường dẫn dán vào. Bấm “Chọn thư mục” để trỏ tới nó.'
      : `${wanted.length} theme${wanted.length ? `: ${wanted.map((w) => w.theme).join(', ')}` : ''}${ignored.length ? `. Bỏ qua ${ignored.length} dòng không phải mp4/html/zip` : ''}. Chỉ đọc tên file, không tải file lên đâu cả.`;
  }

  // Đoán game theo mã trong tên file để khỏi phải chọn tay.
  function guessGame() {
    const { wanted } = readNames();
    const score = (g) => wanted.flatMap((w) => w.files).filter((f) => C.matchesKeyword(f, keywordsOf(g))).length;
    const best = state.games.map((g) => ({ g, n: score(g) })).sort((a, b) => b.n - a.n)[0];
    if (best?.n) $('game').value = best.g.name;
  }

  function addFolder(files) {
    const names = [...files].map((f) => f.name).filter((n) => /\.(mp4|mov|html|zip)$/i.test(n));
    if (!names.length) return status('Thư mục này không có file mp4, html hay zip.', true);
    const lines = $('names').value.split('\n').map((l) => l.trim()).filter(Boolean);
    $('names').value = [...new Set([...lines, ...names])].join('\n');
    guessGame(); refreshNames(); status(`Đã thêm ${names.length} file từ thư mục.`);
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
    const nodes = [el('h2', { textContent: `${rep.game} · ${rep.mine ? 'Creative của tôi · ' : ''}${rep.rangeLabel}` }), el('p', { className: 'note', textContent: `Trang cập nhật số lúc ${rep.updated}. ${compare}` }),
      el('h2', { textContent: 'Phân tích' }), el('ul', { className: 'ins' }, ...rep.insights.map((i) => el('li', {}, el('b', { textContent: i.title }), i.text))),
      el('p', { className: 'note', textContent: 'Đánh giá so CTR từng file với CTR ở giữa của các file cùng loại. “Tạm cao”, “Tạm thấp” là file mới chạy, số còn ít nên có thể đổi. Trang không có install, chi phí hay ROAS, nên CTR cao chưa chắc là file có lãi.' }), sort];
    if (rep.missing.length) {
      nodes.splice(2, 0, el('h2', { textContent: `Không thấy trên Axon · ${rep.missing.length}` }),
        el('ul', {}, ...rep.missing.map((m) => el('li', { textContent: m }))), el('p', { className: 'note', textContent: 'Không có file nào của game này mang theme trên. Có thể chưa upload, đã đổi theme khi upload, hoặc thuộc game khác.' }));
    }
    for (const [type, label] of [['playable', 'Playable'], ['video', 'Video']]) {
      const g = rep.groups[type];
      nodes.push(el('h2', { textContent: `${label} · ${g.count} file · ${C.num(g.impr)} impr · CTR ${C.pct(g.ctr)}` }), g.count ? table(type) : el('p', { textContent: 'Không có file nào.' }));
    }
    $('result').replaceChildren(...nodes);
  }

  // Tải lại trang để lấy số mới nhất, rồi tự chạy tiếp từ việc đã ghi trong sessionStorage.
  async function start() {
    const names = $('names').value;
    if ($('scope').value === 'mine' && !readNames().wanted.length) return status('Hãy chọn thư mục hoặc nhập theme trước.', true);
    await chrome.storage.local.set({ names });
    sessionStorage.setItem(JOB_KEY, JSON.stringify({ at: Date.now(), game: $('game').value, scope: $('scope').value, range: $('range').value, names }));
    status('Đang tải lại trang…');
    location.reload();
  }

  function resume() {
    const job = JSON.parse(sessionStorage.getItem(JOB_KEY) || 'null');
    sessionStorage.removeItem(JOB_KEY);
    if (!job || Date.now() - job.at > JOB_TTL) return;
    showPanel(true);
    for (const id of ['game', 'scope', 'range', 'names']) $(id).value = job[id];
    refreshNames();
    run(job);
  }

  async function run({ range, scope }) {
    const game = state.games.find((g) => g.name === $('game').value);
    const wanted = scope === 'mine' ? readNames().wanted : undefined;
    const controls = ['run', 'edit', 'game', 'range', 'scope', 'names', 'pick', 'clear', 'copy', 'csv'];
    controls.forEach((id) => { $(id).disabled = true; });
    try {
      status('Đang mở app… Đừng bấm vào trang trong lúc chạy.');
      const keywords = keywordsOf(game);
      const { rows, updated } = await globalThis.MgisScraper.scrape({ project: game.project, keywords, range, onProgress: status });
      if (!rows.length) throw new Error('Không có file nào khớp từ khoá. Kiểm tra lại danh sách game.');
      const now = Date.now();
      const gameKey = `${game.project}|${keywords.join(',').toLowerCase()}`;
      const { history = [] } = await chrome.storage.local.get('history');
      const baseline = C.findBaseline(history, gameKey, range, now);
      state.report = { game: game.name, rangeLabel: RANGES[range], updated, baselineAt: baseline?.at, mine: !!wanted, ...C.analyze(rows, { baseline, wanted, codes: allCodes() }) };
      const slim = rows.map(({ id, impr, clicks }) => ({ id, impr, clicks }));
      const sameDay = (h) => h.gameKey === gameKey && h.range === range && new Date(h.at).toDateString() === new Date(now).toDateString();
      await chrome.storage.local.set({ history: [...history.filter((h) => !sameDay(h)), { gameKey, range, at: now, rows: slim }].slice(-MAX_HISTORY) });
      render(); layout();
      status(wanted ? `Xong: thấy ${state.report.foundThemes}/${wanted.length} theme${state.report.missing.length ? `, thiếu ${state.report.missing.length} mục` : ''}.` : `Xong: ${rows.length} file.`);
    } catch (error) {
      console.error('[Chỉ số creative]', error);
      status(error.message, true);
    } finally {
      controls.forEach((id) => { $(id).disabled = false; });
    }
  }

  function downloadCsv() {
    const url = URL.createObjectURL(new Blob([C.toCsv(state.report.rows, state.report.missing)], { type: 'text/csv;charset=utf-8' }));
    el('a', { href: url, download: `${state.report.game.replace(/\W+/g, '_')}_${new Date().toLocaleDateString('sv-SE')}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const openPanel = () => showPanel(true);
  $('open').onclick = openPanel;
  // Nút "Chỉ số creative" ở màn hình chính của extension.
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message?.type !== 'open-report' || !host.isConnected) return;
    openPanel();
    reply({ ok: true });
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
  $('run').onclick = start;
  $('scope').onchange = refreshNames;
  $('names').oninput = refreshNames;
  $('names').onchange = guessGame;
  $('pick').onclick = () => $('folder').click();
  $('folder').onchange = (e) => { addFolder(e.target.files); e.target.value = ''; };
  $('clear').onclick = () => { $('names').value = ''; refreshNames(); };
  $('edit').onclick = editGames;
  $('csv').onclick = downloadCsv;
  $('copy').onclick = () => navigator.clipboard.writeText(C.toText(state.report)).then(() => status('Đã copy báo cáo.'), (e) => status(`Không copy được: ${e.message}`, true));
  $('range').replaceChildren(...Object.entries(RANGES).map(([value, textContent]) => el('option', { value, textContent })));

  chrome.storage.local.get(['games', 'names', 'openReport']).then(({ games, names, openReport }) => {
    if (games?.length) state.games = games;
    if (names) $('names').value = names;
    fillGames(); refreshNames(); document.body.append(host); resume();
    if (openReport) { chrome.storage.local.remove('openReport'); if (Date.now() - openReport < OPEN_TTL) openPanel(); }
  });
})();
