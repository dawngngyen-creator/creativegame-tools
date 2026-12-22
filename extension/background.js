chrome.action.onClicked.addListener((tab) => {
  if (tab.windowId !== undefined) chrome.sidePanel.open({ windowId: tab.windowId }).catch(console.error);
});

// Nút quay lại trên bảng chỉ số trong trang MGIS. Phải gọi open() ngay, chờ việc khác là Chrome coi như không phải người dùng bấm.
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === "open-home" && sender.tab) chrome.sidePanel.open({ windowId: sender.tab.windowId }).catch(console.error);
});
