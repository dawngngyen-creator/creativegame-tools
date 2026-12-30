// Trang chạy của nút siêu lười. Nằm trong cửa sổ riêng, lần lượt mở Research và MGIS ở cửa sổ này rồi xuất file tuần.
// Tiến trình ghi ở storage.session "lazy" để màn hình chính vẽ thanh %.
const P = globalThis.LazyPlan, MGIS_MEDIA = "https://mgis-upload.ikameglobal.com/?view=media";
const $ = (id) => document.getElementById(id);
const state = { running: true, stopped: false, percent: 0, text: "Đang chuẩn bị", notes: [], link: "" };
let work = { all: [], index: 0 }, halt; // halt: ngắt việc đang chờ khi người dùng bấm Dừng
const stopping = new Promise((_, reject) => { halt = () => reject(Object.assign(new Error("Đã dừng."), { code: "STOPPED" })); });
stopping.catch(() => null); // lỗi này được bắt ở chỗ đang chờ, đây chỉ để Chrome không báo thừa

const clock = new Worker("clock.js"), waiting = new Map();
clock.onmessage = ({ data: id }) => { waiting.get(id)(); waiting.delete(id); };
const sleep = (ms) => new Promise((resolve) => { const id = crypto.randomUUID(); waiting.set(id, resolve); clock.postMessage({ id, ms }); });

function show(text, part) {
  if (text) state.text = text;
  if (work.all.length) state.percent = Math.max(state.percent, P.percent(work.all, work.index, part)); // không bao giờ chạy lùi
  $("text").textContent = state.text;
  $("percent").textContent = `${state.percent}%`;
  $("bar").value = state.percent;
  $("notes").replaceChildren(...state.notes.map((textContent) => Object.assign(document.createElement("li"), { textContent })));
  $("stop").hidden = !state.running;
  return chrome.storage.session.set({ lazy: { ...state } });
}
const say = (step, text, part) => show(`${P.label(step)}: ${text}`, part);

let listener = null; // việc đang chạy nghe tin từ tab của nó
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === "lazy-stop") stop();
  if (["lazy-progress", "lazy-done"].includes(message?.type)) listener?.(message, sender.tab?.id);
});
function stop() {
  if (!state.running || state.stopped) return;
  state.stopped = true;
  show("Đang dừng");
  halt();
}
$("stop").onclick = stop;

// ---------- Research: mở bảng Research toàn màn hình, bảng tự chạy rồi báo lại ----------
async function research(step) {
  const tab = await chrome.tabs.create({ url: chrome.runtime.getURL("research/panel.html?full&lazy") });
  await chrome.tabs.update(tab.id, { autoDiscardable: false });
  let closed, heard = Date.now(), over = false;
  const finished = new Promise((resolve, reject) => {
    listener = (message, from) => {
      if (from !== tab.id) return;
      heard = Date.now();
      if (message.type === "lazy-progress") return say(step, message.text, message.part);
      if (message.notes.length) state.notes.push(...message.notes.map((text) => `Research: ${text}`));
      if (message.stopped) stop(); // bấm Dừng ngay trong Research thì dừng cả chuỗi
      if (message.error) reject(new Error(message.error)); else resolve();
    };
    closed = (id) => { if (id === tab.id) reject(new Error("tab Research bị đóng giữa chừng")); };
    chrome.tabs.onRemoved.addListener(closed);
    // Bảng Research báo mỗi giây. Im 60 giây là đã hỏng, đừng chờ mãi.
    (async () => { while (!over && Date.now() - heard < 60000) await sleep(2000); reject(new Error("Research không phản hồi")); })();
  });
  finished.catch(() => null); // bấm Dừng thì không ai chờ nữa
  try {
    await Promise.race([finished, stopping]);
  } catch (error) {
    // Dừng thì để bảng tự lưu phần đã làm, quá 15 giây mới đóng.
    if (error.code === "STOPPED") await Promise.race([finished.catch(() => null), sleep(15000)]);
    throw error;
  } finally {
    over = true;
    chrome.tabs.onRemoved.removeListener(closed);
    listener = null;
    await chrome.tabs.remove(tab.id).catch(() => null); // có thể đã tự đóng
  }
}

// ---------- MGIS: một tab dùng chung cho các game ----------
let mgis = null, mgisPage = "";
async function openMgis() {
  const alive = mgis && await chrome.tabs.get(mgis).catch(() => null); // người dùng có thể đã đóng tab
  if (alive) await chrome.tabs.reload(mgis); // số mới nhất chỉ có sau khi tải lại trang
  else mgis = (await chrome.tabs.create({ url: MGIS_MEDIA })).id;
  await chrome.tabs.update(mgis, { active: true, autoDiscardable: false });
  for (const end = Date.now() + 45000; Date.now() < end; await sleep(400)) {
    if (state.stopped) return;
    const page = await chrome.tabs.sendMessage(mgis, { type: "lazy-ping" }).catch(() => null); // trang chưa tải xong
    if (page?.id && page.id !== mgisPage) { mgisPage = page.id; return; }
  }
  throw Object.assign(new Error("MGIS chưa mở được. Đăng nhập MGIS ở cửa sổ này rồi bấm chạy lại"), { code: "NOT_READY" });
}
async function onMgis(step, data) {
  say(step, "đang mở MGIS");
  await Promise.race([openMgis(), stopping]);
  listener = (message, from) => { if (from === mgis && message.type === "lazy-progress") say(step, message.text, P.partOf(message.text)); };
  try {
    const answer = await Promise.race([chrome.tabs.sendMessage(mgis, { type: "lazy-run", job: step.job, game: step.game, ...data }), stopping]);
    if (!answer?.ok) throw Object.assign(new Error(answer?.message || "MGIS không trả lời"), { code: answer?.code });
    if (/Chưa chụp đủ ảnh/.test(answer.message)) state.notes.push(`${P.label(step)}: chưa chụp đủ ảnh.`);
  } finally {
    listener = null;
  }
}

async function exportFile(step) {
  const me = await chrome.tabs.getCurrent();
  await chrome.tabs.update(me.id, { active: true });
  const data = await WeekFile.collect();
  const { blob, name, key, failedImages } = await WeekFile.build(data, (text) => say(step, text), "all");
  if (failedImages) state.notes.push(`${failedImages} ảnh không chèn được vào file.`);
  try {
    state.link = (await Drive.save(blob, name, (text) => say(step, text, 0.5), { key })).link;
    await WeekFile.markSaved(data);
  } catch (error) {
    console.error(error);
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement("a"), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    state.notes.push(`Chưa lưu lên Drive được: ${error.message}. File ${name} đã tải về máy.`);
  }
}

// Một việc lỗi thì ghi lại rồi làm việc sau. MGIS chưa đăng nhập thì các việc MGIS còn lại cũng sẽ lỗi nên bỏ qua luôn.
async function runAll() {
  const { lazyQty = {} } = await chrome.storage.local.get("lazyQty"), first = await WeekFile.collect(), failed = [];
  work = { all: P.steps(first), index: 0 };
  let mgisDown = false;
  for (const [index, step] of work.all.entries()) {
    work.index = index;
    if (state.stopped) break;
    if (step.game && mgisDown) { failed.push(P.label(step)); continue; }
    try {
      say(step, "đang bắt đầu");
      if (step.job === "research") await research(step);
      else if (step.job === "export") {
        const data = await WeekFile.collect();
        if (!data.saved.length && !data.plans.length && !data.reports.length) throw new Error("chưa có gì để xuất");
        await exportFile(step);
      } else {
        if (step.job === "order" && !(await WeekFile.collect()).reports.some(([game]) => game === step.game)) throw new Error("chưa có Báo cáo creative của game này");
        const { plans } = await chrome.storage.local.get("plans");
        await onMgis(step, step.job === "order" ? P.quantity(step.game, plans, lazyQty) : {});
      }
    } catch (error) {
      if (error.code === "STOPPED") break;
      console.error(P.label(step), error);
      mgisDown = error.code === "NOT_READY";
      failed.push(P.label(step));
      state.notes.push(`${P.label(step)}: ${error.message}`);
    }
  }
  return failed;
}

(async () => {
  let failed = ["mọi việc"];
  try {
    failed = await runAll();
  } catch (error) {
    console.error(error);
    state.notes.push(error.message);
  }
  state.running = false;
  if (!state.stopped && !failed.length) state.percent = 100;
  await show(state.stopped ? "Đã dừng. Phần đã làm vẫn còn, bấm chạy lại là làm tiếp." : failed.length ? `Còn ${failed.length} việc chưa được. Bấm chạy lại là làm tiếp phần đó.` : "Xong hết rồi!");
  $("title").textContent = state.stopped ? "Đã dừng" : failed.length ? "Gần xong" : "Xong";
  $("hint").hidden = true;
  const me = await chrome.tabs.getCurrent();
  if (failed.length && !state.stopped) return chrome.tabs.update(me.id, { active: true }); // để lại cửa sổ cho người dùng đăng nhập hoặc xem lỗi
  const tabs = await chrome.tabs.query({ windowId: me.windowId });
  await chrome.tabs.remove(tabs.filter((tab) => P.isOurs(tab.url, chrome.runtime.getURL(""))).map((tab) => tab.id));
})();
