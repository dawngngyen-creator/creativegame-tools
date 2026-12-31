// Giữ cho việc lấy số vẫn chạy khi người dùng sang tab khác: Chrome hãm setTimeout của tab bị che (1 giây, che lâu thì tới 1 phút một nhịp),
// nên lúc đang chạy thì nhờ background.js đếm giờ. Kết nối này cũng để background biết trang đang bận.
(() => {
  const waits = new Map();
  let port = null, running = 0, next = 0, last = '';

  function connect() {
    try {
      port = chrome.runtime.connect({ name: 'metrics-run' });
    } catch (error) {
      console.warn('[Chỉ số creative] Extension vừa cập nhật, đếm giờ bằng trang', error);
      return;
    }
    port.onMessage.addListener((id) => waits.get(id)?.());
    // Background ngủ thì kết nối đứt, còn đang chạy thì nối lại.
    port.onDisconnect.addListener(() => { port = null; setTimeout(() => { if (running && !port) connect(); }, 1000); });
    if (last) port.postMessage({ text: last });
  }

  // setTimeout của trang vẫn chạy kèm: background không trả lời thì chỉ chậm chứ không treo.
  const sleep = (ms) => new Promise((resolve) => {
    const id = ++next;
    const done = () => { clearTimeout(timer); waits.delete(id); resolve(); };
    const timer = setTimeout(done, ms);
    waits.set(id, done);
    if (running && !port) connect();
    port?.postMessage({ id, ms });
  });

  // Chạy một việc với đồng hồ này. Khoá giữ cho Chrome không đóng băng tab, và cho tab MGIS khác biết đang có việc.
  const LOCK = 'creative-tools-run';
  async function keepAwake(work) {
    running += 1;
    if (!port) connect();
    try {
      return await navigator.locks.request(LOCK, { mode: 'shared' }, work);
    } finally {
      running -= 1;
      if (!running) { last = ''; port?.disconnect(); port = null; }
    }
  }
  const isBusy = async () => (await navigator.locks.query()).held.some(({ name }) => name === LOCK);

  // Báo đang làm gì cho màn hình chính của extension.
  function say(text) { if (running) { last = text; port?.postMessage({ text }); } }

  globalThis.MgisClock = { sleep, keepAwake, isBusy, say };
})();
