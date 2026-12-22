// Pet xe bus: nằm im ở góc, bấm vào mới hỏi 3 câu của tuần. Riêng thứ 2 có chấm nhắc nếu tuần đó chưa trả lời.
// Câu trả lời lưu ở storage "briefs" theo thứ 2 của tuần, Creative Order dùng để xếp game.
const Pet = (() => {
  const C = globalThis.MgisCore, N = globalThis.MgisNext, KEEP_WEEKS = 4;
  const BODY = `<svg viewBox="0 0 96 84" aria-hidden="true">
    <defs><linearGradient id="petBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe681"/><stop offset="1" stop-color="#fbbf24"/></linearGradient></defs>
    <g stroke="none"><ellipse cx="27" cy="74" rx="9" ry="8" fill="#3b2f63"/><ellipse cx="69" cy="74" rx="9" ry="8" fill="#3b2f63"/><circle cx="27" cy="75" r="3.2" fill="#cfd3ee"/><circle cx="69" cy="75" r="3.2" fill="#cfd3ee"/>
      <ellipse cx="6" cy="44" rx="5" ry="8" fill="#f59e0b"/><ellipse cx="90" cy="44" rx="5" ry="8" fill="#f59e0b"/>
      <rect x="36" y="3" width="24" height="12" rx="6" fill="#fb7185"/>
      <rect x="8" y="9" width="80" height="64" rx="29" fill="url(#petBody)"/><rect x="17" y="17" width="62" height="33" rx="16.5" fill="#fffdf3"/>
      <ellipse cx="27" cy="14.5" rx="9" ry="2.4" fill="#fff" opacity=".75"/></g>
    <g class="eyes" stroke="none"><ellipse cx="34" cy="34" rx="8" ry="10" fill="#2b1d5c"/><ellipse cx="62" cy="34" rx="8" ry="10" fill="#2b1d5c"/>
      <circle cx="37" cy="29.5" r="3.4" fill="#fff"/><circle cx="65" cy="29.5" r="3.4" fill="#fff"/><circle cx="31" cy="38.5" r="1.8" fill="#fff"/><circle cx="59" cy="38.5" r="1.8" fill="#fff"/></g>
    <g stroke="none" fill="#fb7185" opacity=".85"><ellipse cx="22" cy="56" rx="6.5" ry="4.2"/><ellipse cx="74" cy="56" rx="6.5" ry="4.2"/></g>
    <path d="M42 55q3 4.5 6 0q3 4.5 6 0" stroke="#2b1d5c" stroke-width="2.4"/></svg>`;
  const box = document.getElementById("pet"), toggle = document.getElementById("petToggle");
  let draft = null, extra = []; // extra: game gõ thêm, chưa có trong "Sửa game"

  const make = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
  const run = (work) => work.catch((error) => { console.error(error); box.querySelector(".pet-note")?.replaceChildren(`Không lưu được: ${error.message}`); });

  async function load() {
    const stored = await chrome.storage.local.get(["briefs", "games"]);
    const start = N.monday(new Date());
    return { key: start.toLocaleDateString("sv-SE"), label: N.weekLabel(start), briefs: stored.briefs || {}, games: C.gamesOf(stored.games).map((g) => g.name) };
  }

  const bubble = (...children) => box.replaceChildren(...children);
  const chips = (label, items) => { const row = make("div", { className: "chips" }, ...items.map(({ text, on, name, pick }) => {
    const chip = make("button", { type: "button", className: on ? "on" : "", textContent: text, onclick: pick });
    chip.setAttribute("aria-pressed", String(on));
    chip.dataset.game = name;
    return chip;
  })); row.setAttribute("role", "group"); row.setAttribute("aria-label", label); return row; };

  function drawQuestions(week) {
    const names = [...new Set([...week.games, ...extra, ...draft.order])], redraw = () => drawQuestions(week);
    const set = (change) => { draft = change(draft); redraw(); };
    const add = make("input", { placeholder: "Thêm game khác", ariaLabel: "Tên game khác", maxLength: 40 });
    const save = make("button", { type: "button", className: "save", textContent: "Chốt tuần này", disabled: !N.briefReady(draft), onclick: () => run(store(week)) });
    bubble(
      make("strong", { textContent: `Bíp bíp! ${week.label} mình làm gì nhỉ?` }),
      make("p", { textContent: "1. Tuần này có ưu tiên game nào không?" }),
      chips("Game ưu tiên", [{ text: "Không có", name: "", on: draft.priority === "", pick: () => set((d) => ({ ...d, priority: "" })) },
        ...names.map((name) => ({ text: name, name, on: draft.priority === name, pick: () => set((d) => N.setPriority(d, name)) }))]),
      make("p", { textContent: "2. Thứ tự các game cần làm? Bấm lần lượt, bấm lại để bỏ." }),
      chips("Thứ tự game", names.map((name) => { const at = draft.order.indexOf(name); return { text: at < 0 ? name : `${at + 1}. ${name}`, name, on: at >= 0, pick: () => set((d) => N.toggleGame(d, name)) }; })),
      make("form", { className: "add", onsubmit: (event) => {
        event.preventDefault();
        const name = add.value.trim();
        if (!name) return;
        const known = names.find((n) => n.toLowerCase() === name.toLowerCase()) || name;
        if (known === name) extra = [...extra, name];
        set((d) => d.order.includes(known) ? d : N.toggleGame(d, known));
      } }, add, make("button", { textContent: "Thêm" })),
      make("p", { textContent: "3. Bạn phải pic chính game nào?" }),
      chips("Game pic chính", names.map((name) => ({ text: name, name, on: draft.main === name, pick: () => set((d) => N.setMain(d, name)) }))),
      make("div", { className: "end" }, save, make("button", { type: "button", className: "later", textContent: "Để sau", onclick: close })),
      make("p", { className: "pet-note" })
    );
  }

  async function store(week) {
    const { briefs = {} } = await chrome.storage.local.get("briefs");
    const all = Object.entries({ ...briefs, [week.key]: draft }).sort(([a], [b]) => b.localeCompare(a)).slice(0, KEEP_WEEKS);
    await chrome.storage.local.set({ briefs: Object.fromEntries(all) });
    draft = null;
    await draw();
  }

  async function draw() {
    const week = await load(), brief = week.briefs[week.key];
    toggle.classList.toggle("nudge", N.needsBrief(week.briefs));
    toggle.title = toggle.ariaLabel = brief ? "Xem kế hoạch game tuần này" : "Trả lời 3 câu cho tuần này";
    if (box.hidden) return;
    const edit = () => { draft = brief || N.EMPTY_BRIEF; drawQuestions(week); };
    if (draft) return drawQuestions(week);
    if (!brief) return edit();
    bubble(...[`Ưu tiên: ${brief.priority || "không có"}`, `Thứ tự: ${brief.order.join(", ")}`, `Bạn pic chính: ${brief.main}`].map((line) => make("div", { textContent: line })),
      make("p", { textContent: "Research và Creative Order đang xếp theo thứ tự này." }),
      make("button", { type: "button", className: "later", textContent: "Sửa", onclick: edit }));
  }

  function show(open) {
    box.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (!open) draft = null;
    run(draw());
  }
  function close() { show(false); toggle.focus(); }
  toggle.innerHTML = BODY;
  toggle.onclick = () => {
    toggle.classList.remove("hop");
    void toggle.offsetWidth; // cho nhún lại từ đầu mỗi lần bấm
    toggle.classList.add("hop");
    show(box.hidden);
  };

  return { draw: () => run(draw()) };
})();
