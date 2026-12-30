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
      // File của tuần này đã có thì ghi đè đúng file đó, link và quyền chia sẻ giữ nguyên. Người dùng đã đổi tên file thì theo tên mới.
      await until(() => shown("[role=main] [data-id], [role=gridcell][data-id]")[0], "", 3000).catch(() => null); // không thấy gì là thư mục trống
      const [, base, ending = ""] = input.name.match(/^(.*?)(\.\w+)?$/);
      const textsOf = (root) => [...root.querySelectorAll("*")].flatMap((e) => [...e.childNodes]).filter((n) => n.nodeType === 3).map((n) => n.data.trim());
      const known = input.fileId && shown("[role=main] [data-id], [role=gridcell][data-id]").find((e) => e.dataset.id === input.fileId);
      const renamed = known && ending && textsOf(known).find((text) => text.endsWith(ending));
      const name = renamed || base + ending, old = renamed ? known : rowOf(base, name);
      // Ghi đè thì file vốn đã hiện sẵn, nên phải nghe chính lượt gửi dữ liệu của trang mới biết đã xong.
      let sent = false;
      const realSend = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.send = function (body) {
        if (body instanceof Blob) this.addEventListener("load", () => { if (this.status >= 200 && this.status < 300) sent = true; });
        return realSend.call(this, body);
      };
      const told = () => /(đã tải|tải) lên (xong|hoàn tất|1 mục)|hoàn tất (1 )?(lượt )?tải lên|uploads? complete/i.test(shown("[role=status], [role=alert], [role=alertdialog], [role=dialog], [aria-live]").map((e) => e.innerText).join(" "));
      const toldBefore = told();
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
      if (old) {
        try {
          // Trùng tên thì Drive hỏi: thay file cũ (lựa chọn đầu) hay giữ cả hai.
          const choices = (box) => [...box.querySelectorAll('[role=radio], input[type="radio"]')];
          const asked = await until(() => sent || shown("[role=dialog], [role=alertdialog]").find((box) => choices(box).length === 2), "Drive không hỏi thay file cũ", 20000);
          if (asked !== true) {
            choices(asked)[0].click();
            await wait(300);
            press(shown("button, [role=button]", asked).at(-1));
          }
          await until(() => sent || (!toldBefore && told()), "chưa chắc file cũ đã được ghi đè. Mở thư mục trên Drive xem lại", 120000);
          await wait(1500); // cho Drive chốt phiên bản mới trước khi tab đóng
        } finally {
          XMLHttpRequest.prototype.send = realSend;
        }
        return { value: { name, id: old.dataset.id, replaced: true } };
      }
      XMLHttpRequest.prototype.send = realSend;
      // File chỉ hiện trong thư mục khi đã tải xong. Drive có thể bỏ đuôi khi tự đổi sang Google Sheets.
      return { value: { name, id: (await until(() => rowOf(name, base), "chờ tải lên quá 2 phút", 120000)).dataset.id } };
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
  // key: tuần và tab của file, để lần sau ghi đè đúng file đó.
  // close: tự đóng tab Drive khi xong hoặc lỗi, dùng cho lúc tự lưu.
  async function save(blob, name, onProgress, { close = false, key } = {}) {
    const tab = await chrome.tabs.create({ url: "about:blank" });
    try {
      onProgress("Đang mở Drive");
      await openFolder(tab.id, onProgress);
      onProgress(`Đang lưu vào thư mục ${FOLDER}, đừng đóng tab Drive`);
      const { driveFiles = {} } = await chrome.storage.local.get("driveFiles");
      const saved = await run(tab.id, "upload", { name, fileId: driveFiles[key], type: blob.type, base64: await toBase64(blob) });
      if (key) await chrome.storage.local.set({ driveFiles: Object.fromEntries(Object.entries({ ...driveFiles, [key]: saved.id }).sort(([a], [b]) => b.localeCompare(a)).slice(0, 40)) });
      return { name: saved.name, replaced: Boolean(saved.replaced), link: `https://docs.google.com/spreadsheets/d/${saved.id}/edit` };
    } catch (error) {
      await chrome.storage.local.remove("driveFolder"); // lần sau tìm lại từ đầu, phòng khi thư mục đã nhớ bị xoá
      throw error;
    } finally {
      if (close) await chrome.tabs.remove(tab.id).catch(() => null); // người dùng có thể đã tự đóng
    }
  }

  return { save, FOLDER, inPage };
})();
