const $ = (id) => document.getElementById(id);
let info = null;

function message(text, isError = false) {
  $("message").textContent = text;
  $("message").className = isError ? "error" : "";
}

async function chooseFolder() {
  const saved = await Updater.savedFolder();
  if (saved && await saved.requestPermission({ mode: "readwrite" }) === "granted") return saved;
  return showDirectoryPicker({ id: "extension", mode: "readwrite" });
}

$("go").onclick = async () => {
  $("go").disabled = true;
  try {
    const folder = await chooseFolder();
    message("Đang kiểm tra thư mục…");
    await Updater.install(folder, info, message);
    await Updater.saveFolder(folder);
    message("Đã cài xong, extension đang khởi động lại. Bấm icon extension để mở lại.");
    setTimeout(() => chrome.runtime.reload(), 1500);
  } catch (error) {
    $("go").disabled = false;
    if (error.name === "AbortError") return message("Bạn chưa chọn thư mục.");
    console.error(error);
    message(error.message, true);
    $("manual").hidden = false;
    // Thư mục đã nhớ có thể bị chuyển chỗ: lần sau hỏi lại.
    await Updater.saveFolder(null);
  }
};

(async () => {
  if (!Updater.enabled) { $("title").textContent = "Bản này chưa được gắn địa chỉ cập nhật"; return; }
  $("zip").href = Updater.ZIP;
  try {
    info = await Updater.check();
    $("title").textContent = info ? `Cập nhật từ ${Updater.current()} lên ${info.version}` : `Bạn đang dùng bản mới nhất (${Updater.current()})`;
    $("notes").textContent = info?.notes || "";
    $("go").hidden = $("hint").hidden = !info;
  } catch (error) {
    console.error(error);
    $("title").textContent = "Không kiểm tra được bản mới";
    message(error.message, true);
  }
})();
