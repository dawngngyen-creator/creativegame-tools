// Kiểm tra bản mới trên GitHub và ghi đè file trong thư mục extension.
// Chrome không tự cập nhật extension cài bằng "Load unpacked", nên người dùng phải trỏ tới thư mục đó một lần.
const Updater = (() => {
  // Thiếu config.js thì coi như tắt cập nhật. Để hàm này lỗi giữa chừng là trang nào nhắc tới Updater cũng hỏng theo.
  const REPO = typeof UPDATE_REPO === "undefined" ? "" : UPDATE_REPO;
  const BASE = `https://raw.githubusercontent.com/${REPO}/main/`;
  const ZIP = `https://github.com/${REPO}/archive/refs/heads/main.zip`;
  const SAFE_PATH = /^(?!.*\.\.)[\w-][\w.-]*(\/[\w-][\w.-]*)*$/;
  const enabled = Boolean(REPO);
  const current = () => chrome.runtime.getManifest().version;

  function isNewer(a, b) {
    const x = a.split(".").map(Number), y = b.split(".").map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  }

  async function download(path) {
    const response = await fetch(BASE + path, { cache: "no-store", signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error(`Không tải được ${path} từ GitHub (HTTP ${response.status}).`);
    return response.arrayBuffer();
  }

  // Trả về thông tin bản mới, hoặc null nếu đang dùng bản mới nhất.
  async function check() {
    const info = JSON.parse(new TextDecoder().decode(await download("update.json")));
    if (!/^\d+(\.\d+)*$/.test(info.version) || !info.files?.length || !info.files.every((f) => SAFE_PATH.test(f.path))) throw new Error("File update.json trên GitHub không hợp lệ.");
    return isNewer(info.version, current()) ? info : null;
  }

  const sha256 = async (data) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].map((b) => b.toString(16).padStart(2, "0")).join("");

  // Tải đủ và kiểm từng file trước khi ghi, để không bao giờ cài dở một bản thiếu file.
  async function fetchFiles(info, onProgress) {
    const files = [];
    for (const [i, { path, sha256: expected }] of info.files.entries()) {
      onProgress(`Đang tải ${i + 1}/${info.files.length}…`);
      const data = await download(`extension/${path}`);
      if (await sha256(data) !== expected) throw new Error(`File ${path} trên GitHub chưa khớp bản ${info.version}. Bản mới có thể đang được đưa lên, thử lại sau 5 phút.`);
      files.push({ path, data });
    }
    return files;
  }

  async function write(folder, path, data) {
    const parts = path.split("/"), name = parts.pop();
    for (const part of parts) folder = await folder.getDirectoryHandle(part, { create: true });
    const stream = await (await folder.getFileHandle(name, { create: true })).createWritable();
    await stream.write(data);
    await stream.close();
  }

  // Ghi một file dấu rồi đọc lại qua địa chỉ của extension: đọc được đúng nội dung nghĩa là đúng thư mục đang chạy.
  async function isOwnFolder(folder) {
    const name = "update-check.txt", mark = crypto.randomUUID();
    const isExtension = await folder.getFileHandle("manifest.json").then(() => true, () => false);
    if (!isExtension) return false;
    await write(folder, name, mark);
    try {
      const response = await fetch(chrome.runtime.getURL(name), { cache: "no-store" }).catch(() => null); // thư mục khác thì không có file này
      return Boolean(response?.ok) && await response.text() === mark;
    } finally {
      await folder.removeEntry(name);
    }
  }

  async function install(folder, info, onProgress) {
    if (!await isOwnFolder(folder)) throw new Error("Đây không phải thư mục Chrome đang chạy extension này. Chọn đúng thư mục có file manifest.json mà bạn đã Load unpacked.");
    const files = await fetchFiles(info, onProgress);
    onProgress("Đang ghi file…");
    files.sort((a, b) => (a.path === "manifest.json") - (b.path === "manifest.json")); // manifest ghi sau cùng
    for (const { path, data } of files) await write(folder, path, data);
  }

  // Nhớ thư mục đã chọn cho lần sau. Handle chỉ lưu được trong IndexedDB.
  function store(mode, action) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open("updater", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("kv");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const request = action(open.result.transaction("kv", mode).objectStore("kv"));
        request.onsuccess = () => { resolve(request.result); open.result.close(); };
        request.onerror = () => { reject(request.error); open.result.close(); };
      };
    });
  }
  const savedFolder = () => store("readonly", (s) => s.get("folder"));
  const saveFolder = (folder) => store("readwrite", (s) => s.put(folder, "folder"));

  return { enabled, ZIP, current, isNewer, check, install, savedFolder, saveFolder };
})();
