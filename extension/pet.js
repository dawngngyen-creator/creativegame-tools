// Pet (hình ở pet-kinds.js, mỗi máy random một bạn rồi giữ): nằm im, kéo đặt đâu cũng được, bấm vào mới hỏi tên và 3 câu của tuần. Sang tuần mới thì hỏi lại từ đầu. Riêng thứ 2 có chấm nhắc nếu tuần đó chưa trả lời.
// Câu trả lời lưu ở storage "briefs" theo thứ 2 của tuần, Creative Order dùng để xếp game.
const Pet = (() => {
  const N = globalThis.MgisNext, KEEP_WEEKS = 4;
  const box = document.getElementById("pet"), toggle = document.getElementById("petToggle");
  let draft = null;
  let kind = PetKinds.KINDS[0];
  let owner = ""; // người dùng máy này, ghi vào tên file; chưa có thì pet hỏi bằng bubble nhỏ
  let shownWeek = ""; // tuần đang hiện trong khung: để mở qua đêm sang tuần mới thì bỏ câu trả lời cũ
  const thisWeek = () => N.monday(new Date()).toLocaleDateString("sv-SE");

  const make = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
  const run = (work) => work.catch((error) => { console.error(error); box.querySelector(".pet-note")?.replaceChildren(`Không lưu được: ${error.message}`); });

  async function load() {
    const stored = await chrome.storage.local.get(["briefs", "userName"]);
    owner = TEAM.includes(stored.userName) ? stored.userName : "";
    const start = N.monday(new Date());
    return { key: start.toLocaleDateString("sv-SE"), label: N.weekLabel(start), briefs: stored.briefs || {}, games: (await GameList.load()).names };
  }

  // Máy mới thì random một bạn, sau đó giữ luôn. Không thích thì bấm đổi.
  async function choose(next) {
    const { petKind } = await chrome.storage.local.get("petKind"), known = PetKinds.find(petKind);
    kind = next || known || PetKinds.random();
    toggle.innerHTML = kind.svg;
    if (kind !== known) await chrome.storage.local.set({ petKind: kind.id });
    await draw();
  }
  const swap = () => make("button", { type: "button", className: "later", id: "petSwap", title: `Đang là ${kind.name}`, textContent: "Đổi bạn khác", onclick: () => run(choose(PetKinds.random(kind.id))) });

  const bubble = (...children) => box.replaceChildren(...children);
  const chips = (label, items) => { const row = make("div", { className: "chips" }, ...items.map(({ text, on, name, pick }) => {
    const chip = make("button", { type: "button", className: on ? "on" : "", textContent: text, onclick: pick });
    chip.setAttribute("aria-pressed", String(on));
    chip.dataset.game = name;
    return chip;
  })); row.setAttribute("role", "group"); row.setAttribute("aria-label", label); return row; };

  function drawQuestions(week) {
    const names = [...new Set([...week.games, ...draft.order])], redraw = () => drawQuestions(week);
    const set = (change) => { draft = change(draft); redraw(); };
    const people = chips("Bạn là ai", TEAM.map((name) => ({ text: name, name, on: owner === name, pick: () => run(setOwner(name, week)) })));
    people.classList.add("names");
    const save = make("button", { type: "button", className: "save", textContent: "Chốt tuần này", disabled: !N.briefReady(draft) || !owner, onclick: () => run(store(week)) });
    bubble(
      make("strong", { textContent: `${kind.hello} ${week.label} mình làm gì nhỉ?` }),
      make("p", { textContent: "1. Bạn là ai? Tên này ghi vào tên file." }),
      people,
      make("p", { textContent: "2. Tuần này có ưu tiên game nào không?" }),
      chips("Game ưu tiên", [{ text: "Không có", name: "", on: draft.priority === "", pick: () => set((d) => ({ ...d, priority: "" })) },
        ...names.map((name) => ({ text: name, name, on: draft.priority === name, pick: () => set((d) => N.setPriority(d, name)) }))]),
      make("p", { textContent: "3. Thứ tự các game cần làm? Bấm lần lượt, bấm lại để bỏ." }),
      chips("Thứ tự game", names.map((name) => { const at = draft.order.indexOf(name); return { text: at < 0 ? name : `${at + 1}. ${name}`, name, on: at >= 0, pick: () => set((d) => N.toggleGame(d, name)) }; })),
      editButton(),
      make("p", { textContent: "4. Bạn phải pic chính game nào?" }),
      chips("Game pic chính", names.map((name) => ({ text: name, name, on: draft.main === name, pick: () => set((d) => N.setMain(d, name)) }))),
      make("div", { className: "end" }, save, make("button", { type: "button", className: "later", textContent: "Để sau", onclick: close }), swap()),
      make("p", { className: "pet-note" })
    );
  }

  const editButton = () => make("button", { type: "button", className: "later", id: "petGames", textContent: "Thêm, sửa game và đối thủ", onclick: () => run(editGames()) });
  // Mở bảng sửa game ngay trong khung. Game mới được đưa luôn vào thứ tự tuần này, game xoá thì bỏ khỏi câu trả lời.
  async function editGames() {
    const week = await load();
    const answer = () => draft || week.briefs[week.key] || N.EMPTY_BRIEF;
    const back = () => run(draw().then(() => document.getElementById("petGames")?.focus()));
    const editor = await GameList.editor({
      onClose: back,
      onSave: (name, isNew) => { if (isNew && !answer().order.includes(name)) draft = N.toggleGame(answer(), name); },
      onRemove: (name) => { const d = answer(); if (d.order.includes(name) || d.priority === name || d.main === name) draft = N.dropGame(d, name); }
    });
    bubble(make("strong", { textContent: "Game và đối thủ của bạn" }), editor);
  }

  async function setOwner(name, week) {
    await chrome.storage.local.set({ userName: name });
    owner = name;
    toggle.classList.remove("nameless");
    if (draft) drawQuestions(week);
  }

  async function store(week) {
    if (week.key !== thisWeek()) return draw(); // vừa sang tuần mới: câu trả lời này là của tuần cũ, hỏi lại
    const { briefs = {} } = await chrome.storage.local.get("briefs");
    const all = Object.entries({ ...briefs, [week.key]: draft }).sort(([a], [b]) => b.localeCompare(a)).slice(0, KEEP_WEEKS);
    await chrome.storage.local.set({ briefs: Object.fromEntries(all) });
    draft = null;
    await draw();
  }

  async function draw() {
    const week = await load(), brief = week.briefs[week.key];
    if (shownWeek !== week.key) { shownWeek = week.key; draft = null; }
    toggle.classList.toggle("nameless", !owner);
    toggle.classList.toggle("nudge", N.needsBrief(week.briefs));
    toggle.title = toggle.ariaLabel = brief ? "Xem kế hoạch game tuần này" : "Trả lời 4 câu cho tuần này";
    if (box.hidden) return;
    const edit = () => { draft = brief || N.EMPTY_BRIEF; drawQuestions(week); };
    if (draft) return drawQuestions(week);
    if (!brief || !owner) return edit(); // chưa có tên thì hỏi nốt, bubble mới mất được
    bubble(...[`Người làm: ${owner}`, `Ưu tiên: ${brief.priority || "không có"}`, `Thứ tự: ${brief.order.join(", ")}`, `Bạn pic chính: ${brief.main}`].map((line) => make("div", { textContent: line })),
      make("p", { textContent: "Research và Creative Order đang xếp theo thứ tự này." }),
      make("div", { className: "end" }, make("button", { type: "button", className: "later", textContent: "Sửa", onclick: edit }), editButton(), swap()),
      make("p", { className: "pet-note" }));
  }

  function show(open) {
    box.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (!open) draft = null;
    run(draw());
  }
  function close() { show(false); toggle.focus(); }

  // Kéo để đổi chỗ. Nhớ theo tỉ lệ khung (0 đến 1) nên khung to nhỏ thế nào pet cũng không ra ngoài.
  const DRAG_FROM = 5; // nhích dưới 5px vẫn tính là bấm
  let grab = null, dragged = false;
  const place = ({ x, y }) => {
    toggle.style.setProperty("--x", x);
    toggle.style.setProperty("--y", y);
    toggle.classList.add("moved");
    toggle.classList.toggle("left", x < 0.5); // bubble luôn quay vào phía trong khung
    toggle.classList.toggle("low", y > 0.8);
    box.classList.add("moved");
  };
  const share = (value, room) => Math.min(1, Math.max(0, value / Math.max(1, room)));
  toggle.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    const at = toggle.getBoundingClientRect();
    grab = { x: event.clientX, y: event.clientY, dx: event.clientX - at.x, dy: event.clientY - at.y, spot: null };
    dragged = false;
    toggle.setPointerCapture(event.pointerId);
  });
  toggle.addEventListener("pointermove", (event) => {
    if (!grab || (!grab.spot && Math.hypot(event.clientX - grab.x, event.clientY - grab.y) < DRAG_FROM)) return;
    const view = document.documentElement;
    grab.spot = { x: share(event.clientX - grab.dx, view.clientWidth - toggle.offsetWidth), y: share(event.clientY - grab.dy, view.clientHeight - toggle.offsetHeight) };
    toggle.classList.add("dragging");
    place(grab.spot);
  });
  const drop = () => {
    if (grab?.spot) { dragged = true; run(chrome.storage.local.set({ petSpot: grab.spot })); }
    grab = null;
    toggle.classList.remove("dragging");
  };
  toggle.addEventListener("pointerup", drop);
  toggle.addEventListener("pointercancel", drop);
  run(chrome.storage.local.get("petSpot").then(({ petSpot }) => { if (petSpot) place(petSpot); }));

  const SECRET = 10, SECRET_GAP = 1200; // bấm liền 10 lần, mỗi lần cách nhau không quá 1,2 giây
  let taps = 0, lastTap = 0;
  toggle.onclick = (event) => {
    if (dragged) { dragged = false; return; } // vừa thả pet xuống, không phải bấm
    taps = event.timeStamp - lastTap < SECRET_GAP ? taps + 1 : 1;
    lastTap = event.timeStamp;
    if (taps === SECRET) { taps = 0; document.dispatchEvent(new Event("pet-secret")); return show(false); }
    const at = toggle.getBoundingClientRect(), onBubble = event.detail && (event.clientX < at.left || event.clientX > at.right || event.clientY < at.top || event.clientY > at.bottom); // bubble thò ra ngoài pet
    if (onBubble) return show(true); // bubble hỏi tên thì mở bảng có nút chọn tên
    toggle.classList.remove("hop");
    void toggle.offsetWidth; // cho nhún lại từ đầu mỗi lần bấm
    toggle.classList.add("hop");
    show(box.hidden || shownWeek !== thisWeek());
    if (!box.hidden) box.scrollIntoView({ block: "nearest" });
  };

  run(choose());
  return { draw: () => run(draw()) };
})();
