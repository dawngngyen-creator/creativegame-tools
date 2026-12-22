// Chạy trong trang SocialPeta. Chỉ ĐỌC các phản hồi dữ liệu creative mà trang tự tải về.
// Không đọc header, cookie, token hay mật khẩu; không tự gửi request nào.
(() => {
  const WANTED = /\/napi\/v1\/(creative\/(list|detail-v2|strategy-analysis)|advertiser\/association)(\?|$)/;
  const { open, send } = XMLHttpRequest.prototype;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__crUrl = String(url);
    return open.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (body) {
    if (WANTED.test(this.__crUrl || "")) {
      this.addEventListener("load", () => {
        const isText = this.responseType === "" || this.responseType === "text";
        window.postMessage({
          source: "creative-research",
          url: this.__crUrl,
          body: typeof body === "string" ? body : "",
          status: this.status,
          response: isText ? this.responseText : JSON.stringify(this.response)
        }, window.location.origin);
      });
    }
    return send.call(this, body);
  };
})();
