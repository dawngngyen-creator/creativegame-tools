importScripts("metrics/core.js", "metrics/next.js", "week-file.js");

chrome.action.onClicked.addListener((tab) => {
  if (tab.windowId !== undefined) chrome.sidePanel.open({ windowId: tab.windowId }).catch(console.error);
});

let starting; // hai yêu cầu cùng lúc thì dùng chung một lần mở, Chrome chỉ cho một trang ngầm
async function openWorker() {
  if (await chrome.offscreen.hasDocument()) return;
  await chrome.offscreen.createDocument({ url: "worker.html", reasons: ["BLOBS"], justification: "Gọi AI và gửi ảnh cho bảng chỉ số creative" });
}

// Yêu cầu từ bảng chỉ số trong trang MGIS.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!sender.tab) return false;
  // Phải gọi open() ngay, chờ việc khác là Chrome coi như không phải người dùng bấm.
  if (message?.type === "open-home") chrome.sidePanel.open({ windowId: sender.tab.windowId }).catch(console.error);
  if (message?.type === "open-ai-settings") chrome.tabs.create({ url: chrome.runtime.getURL("research/panel.html?full#settings") });
  if (message?.type === "export") chrome.tabs.create({ url: chrome.runtime.getURL(`home.html?export=${encodeURIComponent(message.tab)}`) });
  if (message?.type !== "worker-start") return false;
  starting ??= openWorker().finally(() => { starting = undefined; });
  starting.then(() => reply({ ok: true }), (error) => { console.error(error); reply({ ok: false, message: error.message }); });
  return true;
});

// Vào được Drive nghĩa là Chrome đã đăng nhập Google (chưa đăng nhập thì Google chuyển sang trang khác).
// Chỉ ghi lại có/không, không đọc email hay nội dung Drive.
chrome.tabs.onUpdated.addListener((_id, change, tab) => {
  if (change.status === "complete" && tab.url?.startsWith("https://drive.google.com/drive")) chrome.storage.local.set({ googleReady: true });
});

// Dọn game đã bỏ khỏi bộ có sẵn, một lần sau khi cập nhật.
async function retireGames() {
  const stored = await chrome.storage.local.get(["retired", "games", "rivals", "settings", "apps", "knownApps"]);
  const change = globalThis.MgisNext.retire(stored);
  if (change) await chrome.storage.local.set(change);
}
retireGames().catch(console.error);

// Thứ 2 mà chưa trả lời 3 câu của pet thì icon có dấu "?". Ngày khác không nhắc.
async function markWeek() {
  const { briefs } = await chrome.storage.local.get("briefs"), nudge = globalThis.MgisNext.needsBrief(briefs);
  await chrome.action.setBadgeBackgroundColor({ color: "#fcd34d" });
  await chrome.action.setBadgeText({ text: nudge ? "?" : "" });
}
const refreshMark = () => markWeek().catch(console.error);
chrome.alarms.create("week", { periodInMinutes: 60 });
chrome.alarms.onAlarm.addListener(({ name }) => { if (name === "autosave") autoSave().catch(console.error); else refreshMark(); });

// Tự lưu tuần chưa có trên Drive. Trang Drive phải hiện ra mới chạy được, nên chỉ làm khi đang mở Creative Tools và không vướng việc khác.
const RETRY = 6 * 3600000, BUSY = [chrome.runtime.getURL(""), "https://socialpeta.com/", "https://mgis-upload.ikameglobal.com/", "https://drive.google.com/"];
let checking = false;
async function autoSave() {
  if (checking) return;
  checking = true;
  try {
    const { googleReady, autoSave: last } = await chrome.storage.local.get(["googleReady", "autoSave"]);
    if (!homes.size || !googleReady || (last?.error && Date.now() - last.at < RETRY)) return;
    const pages = await chrome.runtime.getContexts({ contextTypes: ["TAB"] });
    if (pages.some((p) => /\/(lazy\/run|autosave)\.html/.test(p.documentUrl))) return;
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab || !(await globalThis.WeekFile.unsaved())) return;
    // Đang lấy số, đang tìm mẫu hoặc đang xuất file thì chờ.
    if (metricsRuns.size || BUSY.some((start) => tab.url?.startsWith(start))) { chrome.alarms.create("autosave", { delayInMinutes: 3 }); return; }
    await chrome.tabs.create({ url: chrome.runtime.getURL(`autosave.html?back=${tab.id}`), windowId: tab.windowId });
  } finally {
    checking = false;
  }
}
chrome.runtime.onStartup.addListener(refreshMark);

// Bảng chỉ số đang chạy trong trang MGIS: đếm giờ giúp (tab bị che thì đồng hồ của trang bị hãm), không cho Chrome tự tắt tab, chuyển lời cho màn hình chính.
const metricsRuns = new Set();
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "metrics-run") return;
  metricsRuns.add(port);
  const keepTab = (on) => chrome.tabs.update(port.sender.tab.id, { autoDiscardable: !on });
  keepTab(true).catch(console.error);
  port.onMessage.addListener(({ id, ms, text }) => {
    if (text !== undefined) chrome.storage.session.set({ metricsNow: text }).catch(console.error);
    else setTimeout(() => { if (metricsRuns.has(port)) port.postMessage(id); }, ms);
  });
  port.onDisconnect.addListener(() => {
    metricsRuns.delete(port);
    keepTab(false).catch(() => null); // tab có thể đã đóng
    if (!metricsRuns.size) chrome.storage.session.remove("metricsNow").catch(console.error);
  });
});

// Thanh bên đang mở thì trang MGIS hiện nút nổi. Trang tự ghi lúc đóng thì Chrome không chờ ghi xong, nên theo dõi kết nối ở đây.
const homes = new Set(); // mỗi cửa sổ Chrome có thể mở một thanh bên
const markHome = () => chrome.storage.local.set({ homeOpen: homes.size > 0 }).catch(console.error);
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "home") return;
  homes.add(port);
  setTimeout(() => autoSave().catch(console.error), 3000); // mở lại Creative Tools: tuần cũ còn thiếu trên Drive thì lưu ngay
  port.onDisconnect.addListener(() => { homes.delete(port); markHome(); });
  markHome();
});
chrome.runtime.onStartup.addListener(markHome); // Chrome tắt đột ngột thì cờ cũ còn sót
chrome.storage.local.onChanged.addListener((changes) => { 
  if (changes.briefs) refreshMark();
  // Vừa xong một phần của tuần: chờ một phút cho người dùng sửa nốt rồi mới xem có cần lưu không.
  if (changes.plans || changes.reports || changes.saved) chrome.alarms.create("autosave", { delayInMinutes: 1 });
});
refreshMark();
