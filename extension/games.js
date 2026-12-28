// Danh sách game và đối thủ do từng người tự thêm, sửa. Dùng chung cho bảng của pet và Research.
// Storage "rivals": { tên game: [tên app đối thủ] }, null là game có sẵn đã bị xoá; game không có ở đây thì theo mặc định trong research/core.js.
// Storage "games": tên app và mã file trên MGIS, chỉ có khi người dùng đã khai (cũng là danh sách trong "Sửa game" của bảng chỉ số).
// Storage "rivalsEdited": { tên game: [đối thủ vừa bỏ] }, để Research cập nhật các app đang chọn.
const GameList = (() => {
  const C = globalThis.MgisCore, NEW = "";
  const make = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
  const clean = (text) => text.trim().replace(/\s+/g, " ");
  const words = (text) => text.split(",").map((w) => w.trim()).filter(Boolean);
  const rivalsOf = (game) => Core.SAVED_APPS.filter((s) => s.games.includes(game)).map((s) => s.name);

  async function load() {
    const { games, rivals = {} } = await chrome.storage.local.get(["games", "rivals"]);
    Core.useRivals(rivals);
    const configured = C.gamesOf(games).filter((g) => rivals[g.name] !== null);
    return { rivals, configured, names: [...new Set([...configured.map((g) => g.name), ...Core.SAVED_GAMES])] };
  }

  async function setRivals(rivals, extra = {}) {
    await chrome.storage.local.set({ rivals, ...extra });
    Core.useRivals(rivals);
  }

  const edited = async (game, removed) => {
    const { rivalsEdited = {} } = await chrome.storage.local.get("rivalsEdited");
    return { ...rivalsEdited, [game]: [...new Set([...(rivalsEdited[game] || []), ...removed])] };
  };

  // Lỗi nhập liệu thì ném ra câu để hiện cho người dùng.
  function check({ name, rivals, project, codes }, isNew, { names, configured }) {
    if (!name) throw new Error("Chưa có tên game.");
    if (isNew && names.some((n) => Core.sameName(n, name))) throw new Error(`Đã có game ${name}, bấm vào tên game đó để sửa.`);
    const odd = [name, ...rivals].find((text) => !Core.hasLetters(text));
    if (odd) throw new Error(`Tên "${odd}" không có chữ hay số nào.`);
    if (Boolean(project) !== codes.length > 0) throw new Error("Muốn lấy số trên MGIS thì cần cả mã trong tên file và tên app. Chưa có thì bỏ trống cả hai.");
    const wrong = codes.find((code) => !/^[a-z0-9]+$/i.test(code));
    if (wrong) throw new Error(`Mã "${wrong}" chỉ được gồm chữ không dấu và số, ví dụ ISB.`);
    const other = configured.find((g) => g.name !== name && C.keywordsOf(g).some((k) => codes.some((code) => code.toLowerCase() === k.toLowerCase())));
    if (other) throw new Error(`Mã này đang dùng cho ${other.name}.`);
  }

  async function save(form, isNew) {
    const now = await load(), game = { ...form, name: clean(form.name), project: clean(form.project), codes: words(form.codes) };
    game.rivals = form.rivals.split("\n").map(clean).filter(Boolean).filter((name, i, all) => all.findIndex((n) => Core.sameName(n, name)) === i);
    check(game, isNew, now);
    const before = rivalsOf(game.name), removed = before.filter((old) => !game.rivals.some((name) => Core.sameName(name, old)));
    const { name, project } = game, entry = { name, project, keywords: game.codes.join(", ") }, at = now.configured.findIndex((g) => g.name === name);
    const games = !project ? now.configured.filter((g) => g.name !== name) : at < 0 ? [...now.configured, entry] : now.configured.with(at, entry);
    if (!games.length) throw new Error("Phải còn ít nhất một game có mã để lấy số trên MGIS.");
    await setRivals({ ...now.rivals, [name]: game.rivals }, { games, rivalsEdited: await edited(name, removed) });
    return name;
  }

  async function remove(name) {
    const now = await load(), games = now.configured.filter((g) => g.name !== name);
    if (!games.length) throw new Error("Phải còn ít nhất một game có mã để lấy số trên MGIS.");
    const removed = rivalsOf(name);
    await setRivals({ ...now.rivals, [name]: null }, { games, rivalsEdited: await edited(name, removed) });
  }

  // Thêm một đối thủ vừa tìm được trên SocialPeta vào game.
  async function addRival(game, name) {
    const { rivals } = await load();
    if (!rivalsOf(game).some((old) => Core.sameName(old, name))) await setRivals({ ...rivals, [game]: [...rivalsOf(game), name] });
  }

  // Người dùng gõ tên gần đúng, SocialPeta cho biết tên thật: đổi ở mọi game đang dùng tên đó.
  async function renameRival(from, to) {
    const { rivals } = await load();
    const swap = (list) => [...new Set(list.map((name) => Core.sameName(name, from) ? to : name))];
    await setRivals(Object.fromEntries(Object.entries(rivals).map(([game, list]) => [game, list && swap(list)])));
  }

  // Bảng thêm, sửa. onSave(tên game, là game mới), onRemove(tên game), onClose().
  async function editor({ onSave, onRemove, onClose }) {
    const box = make("div", { className: "game-editor" });
    const drafts = {}; // chuyển qua lại giữa các game không mất chữ đang gõ
    let now = await load(), current = NEW, sure = false;
    const formOf = (name) => {
      const known = now.configured.find((g) => g.name === name);
      return drafts[name] ||= { name, rivals: rivalsOf(name).join("\n"), project: known?.project || "", codes: known?.keywords || "" };
    };
    const field = (label, key, props = {}, tag = "input") => {
      const form = formOf(current);
      return make("label", {}, make("span", { textContent: label }),
        make(tag, { ...(tag === "input" && { type: "text" }), value: form[key], ...props, oninput: (event) => { form[key] = event.target.value; } }));
    };
    const say = (text, done = false) => { const note = box.querySelector(".editor-note"); note.textContent = text; note.classList.toggle("done", done); };
    const attempt = async (work) => {
      for (const button of box.querySelectorAll("button")) button.disabled = true;
      try { await work(); } catch (error) {
        console.warn("Không lưu được game", error);
        for (const button of box.querySelectorAll("button")) button.disabled = false;
        say(error.message);
      }
    };
    const refresh = async (name, text) => { now = await load(); current = name; draw(); say(text, true); };
    const pick = (name) => { current = name; sure = false; draw(); };
    const chip = (name, textContent) => {
      const button = make("button", { type: "button", textContent, className: name === current ? "on" : "", onclick: () => pick(name) });
      button.setAttribute("aria-pressed", String(name === current));
      button.dataset.edit = name;
      return button;
    };
    const submit = () => attempt(async () => {
      const isNew = current === NEW, name = await save(formOf(current), isNew);
      delete drafts[current]; delete drafts[name];
      await refresh(name, `Đã lưu ${name}.`);
      await onSave(name, isNew);
    });
    const drop = () => {
      if (!sure) { sure = true; draw(); return; }
      return attempt(async () => {
        const name = current;
        await remove(name);
        delete drafts[name]; sure = false;
        await refresh(NEW, `Đã xoá ${name}.`);
        await onRemove(name);
      });
    };
    function draw() {
      const known = current !== NEW, row = make("div", { className: "chips" }, chip(NEW, "+ Game mới"), ...now.names.map((name) => chip(name, name)));
      row.setAttribute("role", "group"); row.setAttribute("aria-label", "Game cần sửa");
      box.replaceChildren(row,
        ...(known ? [] : [field("Tên game", "name", { maxLength: 40, placeholder: "Ví dụ: Bus Sand 2" })]),
        field("Đối thủ, mỗi dòng một app", "rivals", { rows: 5, placeholder: "Tidy Room!\nCozy Repair" }, "textarea"),
        make("small", { textContent: "Gõ tên app như trên store, Research sẽ tự tìm trên SocialPeta." }),
        field("Mã trong tên file (chưa có thì bỏ trống)", "codes", { placeholder: "Ví dụ: ISB" }),
        field("Tên app trên MGIS (chưa có thì bỏ trống)", "project", { placeholder: "Ví dụ: iB Sand Bus" }),
        make("small", { textContent: "Hai ô này để lấy số creative của game. Khai sau cũng được." }),
        make("p", { className: "editor-note" }),
        make("div", { className: "end" }, make("button", { type: "button", className: "save primary", textContent: known ? "Lưu" : "Thêm game", onclick: submit }),
          ...(known ? [make("button", { type: "button", className: "later text", id: "gameDrop", textContent: sure ? "Bấm lần nữa để xoá" : "Xoá game", onclick: drop })] : []),
          make("button", { type: "button", className: "later text", textContent: "Xong", onclick: onClose })));
      box.querySelector(".editor-note").setAttribute("role", "status");
    }
    draw();
    return box;
  }

  return { load, save, remove, addRival, renameRival, rivalsOf, editor };
})();
