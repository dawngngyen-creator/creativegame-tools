// Màn hình chọn tính năng. Thêm tính năng mới: thêm một mục vào FEATURES.
const MGIS = "https://mgis-upload.ikameglobal.com/";
const SOCIALPETA = "https://socialpeta.com/", SOCIALPETA_LIST = `${SOCIALPETA}modules/creative/display-ads`;
const FEATURES = [
  { id: "research", title: "Research thị trường", note: "Tìm và phân tích creative đối thủ trên SocialPeta", icon: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20", open: openResearch },
  { id: "metrics", title: "Chỉ số creative", note: "Đọc impression, CTR trên MGIS và so theo tuần", icon: "M4 20h16M7 16v-5M12 16V6M17 16v-8", open: openMetrics }
];
const $ = (id) => document.getElementById(id);

function message(text, isError = false) {
  $("message").textContent = text;
  $("message").className = isError ? "error" : "soft";
}

const showResearch = () => { location.href = "research/panel.html"; };

// Research nằm ngay trong thanh bên và điều khiển tab SocialPeta, nên mở sẵn tab đó bên cạnh.
async function openResearch() {
  const tabs = await chrome.tabs.query({ currentWindow: true, url: `${SOCIALPETA}*` });
  const tab = tabs.find((t) => t.url.startsWith(SOCIALPETA_LIST)) || tabs[0];
  if (tab) await chrome.tabs.update(tab.id, { active: true });
  else await chrome.tabs.create({ url: SOCIALPETA_LIST });
  showResearch();
}

// Bảng chỉ số nằm ngay trong trang MGIS, nên mở xong thì đóng thanh bên cho rộng chỗ. Tab mở từ trước khi cài/cập nhật chưa có bảng thì tải lại, trang đọc "openReport" rồi tự mở.
async function openMetrics() {
  const url = `${MGIS}?view=media`;
  const tabs = await chrome.tabs.query({ currentWindow: true, url: `${MGIS}*` });
  const tab = tabs.find((t) => new URL(t.url).searchParams.get("view") === "media") || tabs[0];
  const onMedia = tab && new URL(tab.url).searchParams.get("view") === "media";
  if (onMedia) {
    await chrome.tabs.update(tab.id, { active: true });
    const reply = await chrome.tabs.sendMessage(tab.id, { type: "open-report" }).catch(() => null); // trang chưa có bảng
    if (reply?.ok) return window.close();
  }
  await chrome.storage.local.set({ openReport: Date.now() });
  if (onMedia) await chrome.tabs.reload(tab.id);
  else if (tab) await chrome.tabs.update(tab.id, { url, active: true });
  else await chrome.tabs.create({ url });
  window.close();
}

function drawFeatures() {
  $("features").append(...FEATURES.map((f) => {
    const button = Object.assign(document.createElement("button"), { type: "button", className: "feature rim liquid", id: `open-${f.id}` });
    Object.assign(button.dataset, { bend: 16, blur: 1 }); // glass.js đọc
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${f.icon}"/></svg><span><b></b><small></small></span>`;
    button.querySelector("b").textContent = f.title;
    button.querySelector("small").textContent = f.note;
    button.onclick = () => Promise.resolve(f.open()).catch((error) => { console.error(error); message(`Không mở được: ${error.message}`, true); });
    return button;
  }));
}

async function checkUpdate(byUser) {
  if (!Updater.enabled) { if (byUser) message("Bản này chưa được gắn địa chỉ cập nhật."); return; }
  $("check").disabled = true;
  try {
    const info = await Updater.check();
    $("new").hidden = !info;
    if (info) { $("newTitle").textContent = `Có bản mới ${info.version}`; $("newNotes").textContent = info.notes || ""; }
    else if (byUser) message("Bạn đang dùng bản mới nhất.");
  } catch (error) {
    console.warn("Không kiểm tra được bản mới", error);
    if (byUser) message(`Không kiểm tra được bản mới: ${error.message}`, true);
  } finally {
    $("check").disabled = false;
  }
}

// Bản toàn màn hình của Research thu về thanh bên thì vào thẳng Research.
function followRequest(view) {
  if (view !== "research") return;
  chrome.storage.session.remove("openView");
  showResearch();
}
chrome.storage.session.get("openView").then(({ openView }) => followRequest(openView));
chrome.storage.session.onChanged.addListener((changes) => followRequest(changes.openView?.newValue));

$("version").textContent = `Phiên bản ${Updater.current()}`;
$("check").onclick = () => checkUpdate(true);
$("update").onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL("update.html") });
drawFeatures();
checkUpdate(false);
