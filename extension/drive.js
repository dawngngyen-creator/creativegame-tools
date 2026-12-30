// Tự lưu file vào thư mục "Data Research" trên Drive của chính người dùng, bằng trang Drive họ đang đăng nhập.
// Không xin quyền Google nào: extension chỉ bấm nút Mới > Thư mục mới / Tải tệp lên như người dùng tự bấm. Google đổi giao diện thì báo lỗi để màn hình chính tải file về máy.
const Drive = (() => {
  const FOLDER = "Data Research", HOME = "https://drive.google.com/drive/";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Chạy trong trang Drive nên phải tự đủ, không dùng được gì ở ngoài hàm.
  async function inPage(command, input) {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (check, what, ms) => { for (const end = Date.now() + ms; Date.now() < end; await wait(150)) { const value = check(); if (value) return value; } throw new Error(what); };
    const shown = (selector, root = document) => [...root.querySelectorAll(selector)].filter((e) => e.checkVisibility());
    const press = (node) => {
      const box = node.getBoundingClientRect(), at = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
      for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) node.dispatchEvent(new (type.startsWith("pointer") ? PointerEvent : MouseEvent)(type, { ...at, buttons: type.endsWith("down") ? 1 : 0 }));
    };
    const hasText = (root, text) => [...root.querySelectorAll("*")].some((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim() === text));
    const rowOf = (...names) => shown("[role=main] [data-id], [role=gridcell][data-id]").find((e) => names.some((name) => hasText(e, name)));
    const newButton = () => shown('button[guidedhelpid="new_menu_button"]')[0];
    // Tên mục đổi theo ngôn ngữ, còn chữ cuối của phím tắt (Alt+C rồi F, U) thì không.
    const openMenu = async (key, what) => {
      press(newButton());
      press(await until(() => shown("li[role=menuitem]").find((e) => new RegExp(`C.*\\b${key}$`).test(e.innerText.replace(/\s+/g, " ").trim())), `không thấy mục ${what}`, 6000));
    };
    try {
      await until(newButton, "trang Drive không có nút Mới", 20000);
      if (command === "find") {
        const row = await until(() => rowOf(input.name), "", 5000).catch(() => null); // không thấy là chưa có thư mục
        return { value: row?.dataset.id || "" };
      }
      if (command === "create") {
        await openMenu("F", "Thư mục mới");
        const field = await until(() => shown('[role=dialog] input[type="text"]')[0], "không thấy ô tên thư mục", 6000), dialog = field.closest("[role=dialog]");
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, input.name);
        field.dispatchEvent(new Event("input", { bubbles: true }));
        press(shown("button", dialog).at(-1));
        return { value: (await until(() => rowOf(input.name), "tạo thư mục không xong", 15000)).dataset.id };
      }
      // Trong thư mục có file cùng tên rồi thì thêm "(bản 2)", để không đè lên file đã sửa.
      await until(() => shown("[role=main] [data-id], [role=gridcell][data-id]")[0], "", 3000).catch(() => null); // không thấy gì là thư mục trống
      const [, base, ending] = input.name.match(/^(.*?)(\.\w+)?$/);
      let title = base;
      for (let copy = 2; rowOf(title, title + ending); copy += 1) title = `${base} (bản ${copy})`;
      const name = title + (ending || "");
      // Tải lên: khi Drive mở hộp chọn file thì đưa thẳng file vào, nên người dùng không thấy hộp nào.
      const bytes = Uint8Array.from(atob(input.base64), (c) => c.charCodeAt(0)), files = new DataTransfer();
      files.items.add(new File([bytes], name, { type: input.type }));
      const realClick = HTMLInputElement.prototype.click;
      let given = false;
      HTMLInputElement.prototype.click = function () {
        if (this.type !== "file") return realClick.call(this);
        this.files = files.files;
        given = true;
        this.dispatchEvent(new Event("change", { bubbles: true }));
      };
      try {
        await openMenu("U", "Tải tệp lên");
        await until(() => given, "Drive không nhận file", 6000);
      } finally {
        HTMLInputElement.prototype.click = realClick;
      }
      // File chỉ hiện trong thư mục khi đã tải xong. Drive có thể bỏ đuôi khi tự đổi sang Google Sheets.
      return { value: { name, id: (await until(() => rowOf(name, title), "chờ tải lên quá 2 phút", 120000)).dataset.id } };
    } catch (error) {
      return { error: error.message };
    }
  }

  async function open(tabId, path) {
    await chrome.tabs.update(tabId, { url: HOME + path });
    await sleep(400);
    for (const end = Date.now() + 40000; Date.now() < end; await sleep(200)) if ((await chrome.tabs.get(tabId)).status === "complete") break;
    // Chưa đăng nhập thì Google chuyển sang trang khác, là trang extension không được xem địa chỉ.
    if (!(await chrome.tabs.get(tabId)).url?.startsWith(HOME)) throw new Error("Chrome chưa đăng nhập Google. Đăng nhập ở trang vừa mở rồi xuất lại");
  }
  async function run(tabId, command, input) {
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func: inPage, args: [command, input] });
    if (!result) throw new Error("trang Drive bị đóng hoặc tải lại giữa chừng");
    if (result.error) throw new Error(result.error);
    return result.value;
  }

  // Thư mục đã nhớ mà không còn thì tìm theo tên, vẫn không có mới tạo.
  async function openFolder(tabId, onProgress) {
    const { driveFolder } = await chrome.storage.local.get("driveFolder");
    if (driveFolder) {
      await open(tabId, `folders/${driveFolder}`);
      if ((await chrome.tabs.get(tabId)).title?.startsWith(FOLDER)) return;
    }
    onProgress(`Đang tìm thư mục ${FOLDER} trên Drive`);
    await open(tabId, `search?q=${encodeURIComponent(`type:folder owner:me title:"${FOLDER}"`)}`);
    let id = await run(tabId, "find", { name: FOLDER });
    if (!id) {
      onProgress(`Đang tạo thư mục ${FOLDER} trên Drive`);
      await open(tabId, "my-drive");
      id = await run(tabId, "create", { name: FOLDER });
    }
    await chrome.storage.local.set({ driveFolder: id });
    await open(tabId, `folders/${id}`);
  }

  const toBase64 = (blob) => new Promise((resolve, reject) => {
    const reader = Object.assign(new FileReader(), { onload: () => resolve(reader.result.split(",")[1]), onerror: () => reject(reader.error) });
    reader.readAsDataURL(blob);
  });

  // Trả về tên file đã lưu và địa chỉ mở bằng Google Sheets. Tab Drive phải ở phía trước, vì tab nền thì trang không vẽ.
  // close: tự đóng tab Drive khi xong hoặc lỗi, dùng cho lúc tự lưu.
  async function save(blob, name, onProgress, { close = false } = {}) {
    const tab = await chrome.tabs.create({ url: "about:blank" });
    try {
      onProgress("Đang mở Drive");
      await openFolder(tab.id, onProgress);
      onProgress(`Đang lưu vào thư mục ${FOLDER}, đừng đóng tab Drive`);
      const saved = await run(tab.id, "upload", { name, type: blob.type, base64: await toBase64(blob) });
      return { name: saved.name, link: `https://docs.google.com/spreadsheets/d/${saved.id}/edit` };
    } catch (error) {
      await chrome.storage.local.remove("driveFolder"); // lần sau tìm lại từ đầu, phòng khi thư mục đã nhớ bị xoá
      throw error;
    } finally {
      if (close) await chrome.tabs.remove(tab.id).catch(() => null); // người dùng có thể đã tự đóng
    }
  }

  return { save, FOLDER, inPage };
})();
