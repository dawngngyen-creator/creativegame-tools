importScripts("metrics/core.js", "metrics/next.js");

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
chrome.alarms.onAlarm.addListener(refreshMark);
chrome.runtime.onStartup.addListener(refreshMark);

// Thanh bên đang mở thì trang MGIS hiện nút nổi. Trang tự ghi lúc đóng thì Chrome không chờ ghi xong, nên theo dõi kết nối ở đây.
const homes = new Set(); // mỗi cửa sổ Chrome có thể mở một thanh bên
const markHome = () => chrome.storage.local.set({ homeOpen: homes.size > 0 }).catch(console.error);
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "home") return;
  homes.add(port);
  port.onDisconnect.addListener(() => { homes.delete(port); markHome(); });
  markHome();
});
chrome.runtime.onStartup.addListener(markHome); // Chrome tắt đột ngột thì cờ cũ còn sót
chrome.storage.local.onChanged.addListener((changes) => { if (changes.briefs) refreshMark(); });
refreshMark();
