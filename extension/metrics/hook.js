// Chạy trong trang MGIS. Chỉ ĐỌC danh sách file mà trang tự tải về để biết link gốc của từng creative.
// Không đọc header, cookie hay token; không tự gửi request nào.
(() => {
  const WANTED = /\/api\/media-libraries\/axon\/assets\?/;
  const urls = {};
  function keep(text) {
    try {
      for (const { id, url } of JSON.parse(text).data || []) if (id && url) urls[id] = url;
    } catch (error) {
      console.warn("[Chỉ số creative] Không đọc được link gốc", error);
    }
  }
  const { fetch: originalFetch } = window;
  window.fetch = async function (...args) {
    const response = await originalFetch.apply(this, args);
    if (response.ok && WANTED.test(response.url)) response.clone().text().then(keep);
    return response;
  };
  const { send } = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener("load", () => {
      if (this.status === 200 && WANTED.test(this.responseURL)) keep(this.responseType === "json" ? JSON.stringify(this.response) : this.responseText);
    });
    return send.apply(this, args);
  };
  addEventListener("message", (event) => {
    if (event.source === window && event.data?.type === "creative-tools-urls?") window.postMessage({ type: "creative-tools-urls", urls }, location.origin);
  });
})();
