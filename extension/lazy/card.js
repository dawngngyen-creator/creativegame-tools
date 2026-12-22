// Ô nút siêu lười ở màn hình chính. Mặc định ẩn: bấm vào pet 10 lần liền thì hiện, 10 lần nữa thì ẩn (pet.js phát "pet-secret").
(() => {
  const P = globalThis.LazyPlan, box = document.getElementById("lazy");
  const make = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
  const RUN_URL = chrome.runtime.getURL("lazy/run.html");
  const fail = (error) => { console.error(error); box.append(make("p", { textContent: `Không chạy được: ${error.message}` })); };
  const runners = () => chrome.runtime.getContexts({ contextTypes: ["TAB"], documentUrls: [RUN_URL] });

  function drawRunning(now) {
    // Đang hiện rồi thì chỉ thay chữ và thanh, để nút Dừng không bị vẽ lại lúc đang bấm.
    const bar = box.querySelector("progress");
    if (bar) {
      box.querySelector(".lazy-line span").textContent = now.text;
      box.querySelector(".lazy-line b").textContent = `${now.percent}%`;
      bar.value = now.percent;
      return;
    }
    const stop = make("button", { type: "button", className: "text", textContent: "Dừng", onclick: () => { stop.disabled = true; chrome.runtime.sendMessage({ type: "lazy-stop" }).catch(() => null); } }); // trang chạy vừa đóng thì không còn gì để dừng
    stop.disabled = now.stopped;
    box.replaceChildren(make("strong", { textContent: "Đang làm giúp bạn" }), make("div", { className: "lazy-line" }, make("span", { textContent: now.text }), make("b", { textContent: `${now.percent}%` })),
      make("progress", { max: 100, value: now.percent, ariaLabel: "Tiến trình" }), make("p", { className: "soft", textContent: "Đừng thu nhỏ hay che kín cửa sổ đang chạy." }), stop);
  }

  async function drawReady(last) {
    const data = await WeekFile.collect(), stored = await chrome.storage.local.get(["plans", "lazyQty", "settings"]);
    const steps = P.steps(data), ready = Boolean(data.brief && data.userName), typed = { ...stored.lazyQty };
    const start = make("button", { type: "button", className: "pill", textContent: steps.length > 1 ? "Làm hết tuần này" : "Đủ rồi, xuất file tuần" });
    const check = () => { start.disabled = !ready || !steps.filter((s) => s.job === "order").every(({ game }) => P.goodQuantity(P.quantity(game, stored.plans, typed))); };
    const rows = !ready ? [] : steps.filter((s) => s.job === "order").map(({ game }) => {
      const field = (key, name) => {
        const input = make("input", { type: "number", min: 0, max: 99, value: P.quantity(game, stored.plans, typed)[key] ?? "", ariaLabel: `Số ${name} cho ${game}`, oninput: () => {
          typed[game] = { ...P.quantity(game, stored.plans, typed), [key]: Number.isNaN(input.valueAsNumber) ? null : input.valueAsNumber };
          check();
          chrome.storage.local.set({ lazyQty: typed }).catch(fail); // lưu ngay, ô này có thể vẽ lại lúc đang gõ
        } });
        return make("label", {}, name, input);
      };
      return make("div", { className: "lazy-game" }, make("span", { textContent: game }), field("video", "Video"), field("pla", "PLA"));
    });
    start.onclick = () => run(data, stored).catch(fail);
    check();
    const skipped = P.unknown(data);
    box.replaceChildren(make("strong", { textContent: "Nút siêu lười" }),
      make("p", { className: "soft", textContent: !ready ? "Bấm vào pet, chốt game của tuần trước đã." : steps.length > 1 ? `Sẽ làm: ${steps.map(P.label).join(", ")}.` : "Cả 3 bước đã có." }),
      ...(rows.length ? [make("p", { textContent: "Mỗi game cần làm bao nhiêu?" }), ...rows] : []),
      ...(skipped.length ? [make("p", { className: "soft", textContent: `Bỏ qua ${skipped.join(", ")} vì chưa khai trong Sửa game ở MGIS.` })] : []), start);
    if (!last) return;
    const result = make("p", { textContent: last.running ? "Lần trước bị đóng giữa chừng. Bấm lại là làm tiếp phần còn thiếu." : last.text });
    if (last.link) result.append(" ", make("button", { type: "button", className: "text", textContent: "Mở file", onclick: () => chrome.tabs.create({ url: last.link }) }));
    box.append(result, ...last.notes.map((text) => make("p", { className: "soft", textContent: `• ${text}` })));
  }

  async function run(data, stored) {
    // Quyền chụp phải xin ngay trong cú bấm. Từ chối thì vẫn chạy, chỉ thiếu ảnh cap.
    if (stored.settings?.capture !== false) await chrome.permissions.request({ origins: ["<all_urls>"] });
    if (data.saved.length && data.stale && !confirm(`Bảng Research tuần cũ có ${data.saved.length} creative sẽ bị thay bằng bảng mới, kể cả nhận xét bạn tự viết. Tiếp tục?`)) return;
    const old = await runners();
    if ((await chrome.storage.session.get("lazy")).lazy?.running && old.length) return draw();
    for (const { windowId } of old) { // cửa sổ còn để lại từ lần trước
      const tabs = await chrome.tabs.query({ windowId });
      await chrome.tabs.remove(tabs.filter((tab) => P.isOurs(tab.url, chrome.runtime.getURL("lazy/"))).map((tab) => tab.id));
    }
    await chrome.windows.create({ url: RUN_URL, width: 1240, height: 860 });
  }

  let turn = 0;
  async function draw() {
    const mine = ++turn, { lazyOn } = await chrome.storage.local.get("lazyOn");
    const { lazy } = await chrome.storage.session.get("lazy"), alive = lazy?.running && (await runners()).length > 0;
    if (mine !== turn) return; // có lần vẽ mới hơn
    box.hidden = !lazyOn;
    if (!lazyOn) return;
    if (alive) drawRunning(lazy); else await drawReady(lazy);
  }
  const redraw = () => draw().catch(fail);

  document.addEventListener("pet-secret", () => chrome.storage.local.get("lazyOn").then(({ lazyOn }) => chrome.storage.local.set({ lazyOn: !lazyOn })).catch(fail));
  chrome.storage.session.onChanged.addListener((changes) => { if (changes.lazy) redraw(); });
  chrome.storage.local.onChanged.addListener((changes) => { if (["lazyOn", "saved", "savedAt", "plans", "reports", "briefs", "games", "userName"].some((key) => changes[key])) redraw(); });
  chrome.tabs.onRemoved.addListener(redraw); // cửa sổ chạy bị đóng giữa chừng
  redraw();
})();
