// Tự lưu file tuần vào thư mục Data Research trên Drive rồi tự đóng. background.js mở trang này khi có tuần chưa lưu.
(async () => {
  const say = (text) => { document.getElementById("text").textContent = text; };
  const back = Number(new URLSearchParams(location.search).get("back")), me = await chrome.tabs.getCurrent();
  let data;
  try {
    data = await WeekFile.unsaved();
    if (data) {
      const { blob, name, key, failedImages } = await WeekFile.build(data, say);
      const { link } = await Drive.save(blob, name, say, { close: true, key });
      await WeekFile.markSaved(data);
      await chrome.storage.local.set({ autoSave: { at: Date.now(), label: data.label, link, failedImages } });
    }
  } catch (error) {
    console.error(error);
    await chrome.storage.local.set({ autoSave: { at: Date.now(), label: data?.label || "", error: error.message } });
  }
  if (back) await chrome.tabs.update(back, { active: true }).catch(() => null); // tab cũ có thể đã đóng
  await chrome.tabs.remove(me.id);
})();
