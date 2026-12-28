// Nạp trước mọi file khác của màn hình chính. Thư mục extension thiếu hoặc hỏng file thì phải nói rõ, không đứng im.
// Khung "broken" tự hiện sau vài giây bằng CSS (app.css), nên thiếu cả file này thì vẫn có hướng dẫn. home.js chạy hết thì gỡ khung đó.
(() => {
  const bad = new Set();
  const report = (url) => {
    const file = String(url || "").replace(chrome.runtime.getURL(""), "");
    if (!file) return;
    bad.add(file);
    const box = document.getElementById("broken"), list = document.getElementById("brokenFiles");
    if (list) list.textContent = `File có vấn đề: ${[...bad].join(", ")}.`;
    if (box) box.classList.add("now");
  };
  // capture: file script không tải được chỉ báo lỗi ở chính thẻ đó, không nổi lên window.
  const onError = (event) => { if (event.target?.tagName === "SCRIPT") report(event.target.src); else if (event.filename) report(event.filename); };
  addEventListener("error", onError, true);
  globalThis.Boot = { done() { removeEventListener("error", onError, true); if (!bad.size) document.getElementById("broken").remove(); } };
})();
