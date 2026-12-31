// Màn hình chính: chuẩn bị một lần, rồi ba việc của tuần.
const MGIS = "https://mgis-upload.ikameglobal.com/";
const SOCIALPETA = "https://socialpeta.com/", SOCIALPETA_LIST = `${SOCIALPETA}modules/creative/display-ads`;
// Mỗi tab của file tuần là một nút. Trạng thái và chữ dưới nút lấy từ WeekFile.checklist().
const OPEN = { research: openResearch, report: () => openMetrics("report"), order: () => openMetrics("order") };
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
async function openMetrics(view) {
  const url = `${MGIS}?view=media`;
  const tabs = await chrome.tabs.query({ currentWindow: true, url: `${MGIS}*` });
  const tab = tabs.find((t) => new URL(t.url).searchParams.get("view") === "media") || tabs[0];
  const onMedia = tab && new URL(tab.url).searchParams.get("view") === "media";
  if (onMedia) {
    await chrome.tabs.update(tab.id, { active: true });
    const reply = await chrome.tabs.sendMessage(tab.id, { type: "open-report", view }).catch(() => null); // trang chưa có bảng
    if (reply?.ok) return window.close();
  }
  await chrome.storage.local.set({ openReport: Date.now(), openView: view });
  if (onMedia) await chrome.tabs.reload(tab.id);
  else if (tab) await chrome.tabs.update(tab.id, { url, active: true });
  else await chrome.tabs.create({ url });
  window.close();
}

// ---------- Chuẩn bị: Google để xuất file vào Drive, key AI cho cả hai tính năng ----------
const DRIVE = "https://drive.google.com/drive/my-drive";
async function drawSetup() {
  const { aiKey, googleReady } = await chrome.storage.local.get(["aiKey", "googleReady"]), ready = Boolean(aiKey && googleReady);
  $("googleText").textContent = googleReady ? "✓ Đã đăng nhập Google" : "1. Đăng nhập Google";
  $("googleOpen").hidden = Boolean(googleReady);
  $("keyText").textContent = aiKey ? "✓ Đã có key AI" : "2. Nhập key AI";
  $("keyOpen").disabled = !googleReady; // đúng thứ tự: Google trước, key sau
  $("keyOpen").textContent = aiKey ? "Đổi key" : "Nhập key";
  $("setupHint").hidden = $("googleRow").hidden = ready; // lần sau vào là dùng luôn, chỉ còn chỗ đổi key
  $("week").hidden = $("petToggle").hidden = !ready;
}

// ---------- File tuần ----------
async function drawWeek() {
  const data = await WeekFile.collect();
  const steps = WeekFile.checklist(data), next = steps.find((step) => !step.ok);
  $("weekTitle").textContent = `Việc ${data.label.toLowerCase()}`;
  $("weekList").replaceChildren(...steps.map((step, i) => {
    const make = (tag, props, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
    const open = () => Promise.resolve(OPEN[step.tab]()).catch((error) => { console.error(error); message(`Không mở được: ${error.message}`, true); });
    return make("li", { className: step.ok ? "done" : step === next ? "next" : "" },
      make("button", { type: "button", className: "step", id: `open-${step.tab}`, onclick: open }, make("i", { textContent: step.ok ? "✓" : i + 1 }),
        make("span", {}, make("b", { textContent: step.name }), make("small", { textContent: step.text }))),
      ...(step.has ? [make("div", { className: "acts" }, make("button", { type: "button", className: "one", textContent: "Xuất", title: `Xuất riêng tab ${step.name}`, onclick: () => exportWeek(step.tab) }),
        make("button", { type: "button", className: "one drop", textContent: "Xoá", title: `Xoá ${step.name} để làm lại`, onclick: () => clearWeek(step.tab, step.name) }))] : []));
  }));
  const empty = !data.saved.length && !data.plans.length && !data.reports.length;
  $("weekExport").disabled = empty;
  $("weekClear").hidden = empty && !data.brief;
  askClear(false);
  await drawAutoSave();
  return data;
}

// Đang lấy số ở tab MGIS thì báo ở đây, để biết nó vẫn chạy khi đang xem tab khác.
function drawMetrics(text) {
  $("metricsNow").hidden = !text;
  if (text) $("metricsNow").textContent = `Đang chạy ở tab MGIS: ${text}`;
}
chrome.storage.session.get("metricsNow").then(({ metricsNow }) => drawMetrics(metricsNow)).catch(console.error);
chrome.storage.session.onChanged.addListener(({ metricsNow }) => { if (metricsNow) drawMetrics(metricsNow.newValue); });

async function drawAutoSave() {
  const { autoSave } = await chrome.storage.local.get("autoSave"), line = $("autoSaved");
  if (!autoSave) return line.replaceChildren("Tuần cũ được tự lưu lên Drive, bạn không cần làm gì.");
  if (autoSave.error) return line.replaceChildren(`Chưa tự lưu được ${autoSave.label} lên Drive: ${autoSave.error}. Dữ liệu vẫn còn trên máy, lát nữa sẽ tự thử lại.`);
  line.replaceChildren(`Đã tự lưu ${autoSave.label} lên Drive. `, Object.assign(document.createElement("button"), { type: "button", className: "text", textContent: "Mở file", onclick: () => chrome.tabs.create({ url: autoSave.link }) }));
}

// Xoá xong vẫn hoàn tác được, cho tới khi có thông báo khác hoặc đóng khung này.
async function clearWeek(tab, name) {
  try {
    const undo = await WeekFile.clear(tab);
    message(`Đã xoá ${name}. `);
    const back = Object.assign(document.createElement("button"), { type: "button", id: "undo", className: "text", textContent: "Hoàn tác" });
    back.onclick = () => { back.disabled = true; undo().then(() => message(`Đã lấy lại ${name}.`), (error) => { console.error(error); message(`Không hoàn tác được: ${error.message}`, true); }); };
    $("message").append(back);
  } catch (error) {
    console.error(error);
    message(`Không xoá được: ${error.message}`, true);
  }
}

// Xoá hết thì phải bấm hai lần.
function askClear(sure) {
  $("weekClear").dataset.sure = sure ? "1" : "";
  $("weekClear").textContent = sure ? "Chắc chưa? Bấm lần nữa để xoá hết" : "Xoá hết dữ liệu tuần này";
}

// Chỉ nạp bộ dựng Excel khi cần, vì nó nặng.
const loadScript = (src) => new Promise((resolve, reject) => {
  if (document.querySelector(`script[src="${src}"]`)) return resolve();
  document.body.append(Object.assign(document.createElement("script"), { src, async: false, onload: resolve, onerror: () => reject(new Error(`Không nạp được ${src}`)) }));
});

async function exportWeek(tab) {
  $("weekExport").disabled = true;
  try {
    message("Đang chuẩn bị file…");
    for (const src of ["lib/exceljs.min.js", "sheet.js", "overview.js"]) await loadScript(`research/${src}`);
    const data = await WeekFile.collect();
    const { blob, name, key, failedImages } = await WeekFile.build(data, message, tab);
    const lost = failedImages ? ` ${failedImages} ảnh không chèn được.` : "";
    try {
      const { link, name: saved, replaced } = await Drive.save(blob, name, message, { key });
      if (tab === "all") await WeekFile.markSaved(data);
      message(`${replaced ? "Đã ghi đè" : "Đã lưu"} ${saved.replace(/\.xlsx$/, "")} ${replaced ? "trong" : "vào"} thư mục ${Drive.FOLDER} trên Drive của bạn.${lost} `);
      $("message").append(Object.assign(document.createElement("button"), { type: "button", id: "openFile", className: "text", textContent: "Mở file", onclick: () => chrome.tabs.create({ url: link }) }));
    } catch (error) {
      // Không lưu được lên Drive thì file vẫn phải tới tay người dùng.
      console.error(error);
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement("a"), { href: url, download: name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      message(`Chưa tự lưu lên Drive được: ${error.message}. File ${name} đã tải về máy để không mất.${lost}`, true);
    }
  } catch (error) {
    console.error(error);
    message(`Không xuất được file: ${error.message}`, true);
  } finally {
    await drawWeek();
  }
}

// Đổi máy hoặc cài lại: lấy lại mẫu đã dùng, hướng đánh và Creative Order các tuần từ file đã để trên Drive.
async function restoreWeeks(file) {
  $("weekRestore").disabled = true;
  try {
    message("Đang đọc file…");
    await loadScript("research/lib/exceljs.min.js");
    const { weeks, items } = await WeekFile.restore(await file.arrayBuffer());
    message(`Đã lấy lại ${weeks} tuần, ${items} mẫu đã dùng. Lần Research sau sẽ tự bỏ qua các mẫu này.`);
  } catch (error) {
    console.error(error);
    message(`Không khôi phục được: ${error.message}`, true);
  } finally {
    $("weekRestore").disabled = false;
    $("weekFile").value = "";
  }
}

// updater.js hoặc config.js có thể bị thiếu (diệt virus xoá, chép sót): chỉ mất phần cập nhật, mọi việc khác vẫn phải chạy. boot.js báo tên file thiếu.
const canUpdate = typeof Updater !== "undefined" && Updater.enabled;
async function checkUpdate(byUser) {
  if (!canUpdate) { if (byUser) message("Chưa kiểm tra được bản mới vì extension thiếu file hoặc chưa được gắn địa chỉ cập nhật.", true); return; }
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

$("version").textContent = `Phiên bản ${chrome.runtime.getManifest().version}`;
$("check").onclick = () => checkUpdate(true);
$("update").onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL("update.html") });
$("weekExport").onclick = () => exportWeek("all");
$("weekClear").onclick = () => $("weekClear").dataset.sure ? clearWeek("all", "hết dữ liệu tuần này") : askClear(true);
$("weekRestore").onclick = () => $("weekFile").click();
$("weekFile").onchange = () => { if ($("weekFile").files[0]) restoreWeeks($("weekFile").files[0]); };
$("weekClear").onblur = () => askClear(false);
// Research xong bấm "Làm tiếp": sang bước đầu tiên chưa xong, đủ cả rồi thì xuất file tuần.
async function goNext() {
  const next = WeekFile.checklist(await WeekFile.collect()).find((step) => step.tab !== "research" && !step.ok);
  await (next ? OPEN[next.tab]() : exportWeek("all"));
}
const query = new URLSearchParams(location.search), asked = query.get("export"); // bấm xuất từ bảng Chỉ số hoặc Research
if (query.get("go") === "next") { history.replaceState(null, "", "home.html"); goNext().catch((error) => { console.error(error); message(`Không mở được bước sau: ${error.message}`, true); }); }
if (asked) { history.replaceState(null, "", "home.html"); exportWeek(asked); } // bỏ khỏi địa chỉ để tải lại trang không xuất lần nữa
$("keyOpen").onclick = () => { location.href = "research/panel.html#settings"; };
$("googleOpen").onclick = () => chrome.tabs.create({ url: DRIVE }).catch((error) => { console.error(error); message(`Không mở được Google: ${error.message}`, true); });
drawSetup().catch((error) => { console.error(error); message(`Không đọc được phần chuẩn bị: ${error.message}`, true); });
Pet.draw();
drawWeek().catch((error) => { console.error(error); message(`Không đọc được dữ liệu tuần: ${error.message}`, true); });
chrome.storage.local.onChanged.addListener((changes) => {
  if (changes.aiKey || changes.googleReady) drawSetup().catch(console.error);
  if (changes.briefs || changes.userName || changes.retired) Pet.draw();
  if (changes.autoSave) drawAutoSave().catch(console.error);
  if (["saved", "savedAt", "plans", "reports", "briefs", "games"].some((key) => changes[key])) drawWeek().catch(console.error);
});
checkUpdate(false);
// Trang MGIS chỉ hiện nút nổi khi thanh bên đang mở. Màn hình này mở dạng tab (lúc xuất file) thì không tính.
chrome.tabs.getCurrent().then((tab) => {
  if (tab) return;
  // Giữ một kết nối để background biết lúc thanh bên đóng. Background ngủ thì kết nối đứt, nối lại là được.
  // Chờ một nhịp: file đã mới mà Chrome chưa tải lại extension thì background cũ từ chối ngay, nối liền tay sẽ lặp hàng nghìn lần mỗi giây.
  const hold = () => chrome.runtime.connect({ name: "home" }).onDisconnect.addListener(() => setTimeout(hold, 1000));
  hold();
}).catch(console.error);
