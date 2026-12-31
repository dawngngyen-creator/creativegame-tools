// Chụp ảnh REF: khung hình của video, hoặc màn hình playable sau vài giây tự chạy.
(() => {
  const HOST = /^https:\/\/([\w-]+\.)*applovin\.com\//;
  const WIDTH = 270, HEIGHT = 480, PARALLEL = 3;
  const cache = new Map();
  const { sleep } = globalThis.MgisClock;
  const once = (target, good, ms, what) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${what} quá lâu`)), ms);
    target.addEventListener(good, () => { clearTimeout(timer); resolve(); }, { once: true });
    target.addEventListener("error", () => { clearTimeout(timer); reject(new Error(`${what} lỗi`)); }, { once: true });
  });

  // Hỏi hook.js link gốc theo ID của file.
  function links() {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { removeEventListener("message", listen); reject(new Error("Chưa đọc được link gốc. Tải lại trang rồi lấy số lại.")); }, 3000);
      function listen(event) {
        if (event.source !== window || event.data?.type !== "creative-tools-urls") return;
        clearTimeout(timer); removeEventListener("message", listen);
        resolve(Object.fromEntries(Object.entries(event.data.urls).filter(([, url]) => HOST.test(url))));
      }
      addEventListener("message", listen);
      window.postMessage({ type: "creative-tools-urls?" }, location.origin);
    });
  }

  async function videoFrame(url) {
    const video = Object.assign(document.createElement("video"), { crossOrigin: "anonymous", muted: true, preload: "auto", src: url });
    try {
      await once(video, "loadeddata", 20000, "Tải video");
      const seeked = once(video, "seeked", 10000, "Tua video");
      video.currentTime = video.duration * 0.35; // giữa gameplay, tránh màn hình mở đầu và end card
      await seeked;
      const scale = Math.min(WIDTH / video.videoWidth, HEIGHT / video.videoHeight);
      const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(video.videoWidth * scale), height: Math.round(video.videoHeight * scale) });
      canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.8);
    } finally {
      video.removeAttribute("src"); video.load();
    }
  }

  // Chạy bên trong playable: giữ lại hình WebGL để đọc được, và trả ảnh của canvas lớn nhất khi được hỏi.
  function insidePlayable(height) {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (type, options) { return getContext.call(this, type, /webgl/i.test(type) ? { ...options, preserveDrawingBuffer: true } : options); };
    // Tab bị che thì Chrome ngừng requestAnimationFrame, playable đứng im. Lúc đó vẽ theo nhịp trang ngoài gửi vào.
    const { requestAnimationFrame: realFrame, cancelAnimationFrame: realCancel } = window, frames = new Map();
    window.requestAnimationFrame = (callback) => {
      const id = realFrame((time) => { frames.delete(id); callback(time); });
      frames.set(id, callback);
      return id;
    };
    window.cancelAnimationFrame = (id) => { frames.delete(id); realCancel(id); };
    addEventListener("message", (event) => {
      if (event.data === "creative-tools-frame") {
        for (const [id, callback] of [...frames]) {
          window.cancelAnimationFrame(id);
          try { callback(performance.now()); } catch (error) { console.error(error); }
        }
        return;
      }
      if (event.data !== "creative-tools-shot?") return;
      const source = [...document.querySelectorAll("canvas")].filter((c) => c.width && c.height).sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (!source) return parent.postMessage({ type: "creative-tools-shot", image: "" }, "*");
      const out = document.createElement("canvas");
      out.height = height; out.width = Math.round(height * source.width / source.height);
      const context = getContext.call(out, "2d");
      context.drawImage(source, 0, 0, out.width, out.height);
      const { data } = context.getImageData(0, 0, out.width, out.height);
      const counts = {};
      let samples = 0;
      for (let i = 0; i < data.length; i += 404) { const color = [data[i] >> 4, data[i + 1] >> 4, data[i + 2] >> 4].join(); counts[color] = (counts[color] || 0) + 1; samples += 1; }
      const main = Math.max(...Object.values(counts)) / samples; // tỉ lệ của màu nhiều nhất
      // Một màu là chưa vẽ xong. Gần một màu thường là màn hình logo lúc đang tải.
      parent.postMessage({ type: "creative-tools-shot", image: main < 0.995 ? out.toDataURL("image/jpeg", 0.8) : "", loading: main > 0.6 }, "*");
    });
  }

  async function playableShot(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`Không tải được playable (HTTP ${response.status})`);
    const html = await response.text(), script = `<script>(${insidePlayable})(${HEIGHT})<\/script>`;
    const frame = document.createElement("iframe");
    frame.sandbox = "allow-scripts"; // không có allow-same-origin: playable không chạm được vào phiên MGIS
    // Phải nằm trong màn hình thì Chrome mới cho playable vẽ, nên để gần như trong suốt thay vì ẩn.
    frame.style.cssText = `position:fixed;left:0;bottom:0;width:${WIDTH}px;height:${HEIGHT}px;border:0;opacity:.01;pointer-events:none;z-index:2147482000`;
    frame.srcdoc = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (head) => head + script) : script + html;
    let answer, image;
    const listen = (event) => { if (event.source === frame.contentWindow && event.data?.type === "creative-tools-shot") answer = event.data; };
    addEventListener("message", listen);
    document.body.append(frame);
    const beat = async () => { while (frame.isConnected) { if (document.hidden) frame.contentWindow.postMessage("creative-tools-frame", "*"); await sleep(document.hidden ? 40 : 250); } };
    beat().catch((error) => console.warn("[Chỉ số creative]", error));
    try {
      await sleep(4500);
      for (let attempt = 0; attempt < 5; attempt++) {
        frame.contentWindow.postMessage("creative-tools-shot?", "*");
        await sleep(1500);
        if (/^data:image\/jpeg;base64,/.test(answer?.image)) { image = answer.image; if (!answer.loading) return image; }
      }
      if (image) return image; // playable vốn ít màu
      throw new Error("Playable không hiện hình");
    } finally {
      removeEventListener("message", listen); frame.remove();
    }
  }

  // Trả về { images: {id: dataURL}, urls: {id: link gốc}, failed: số file không chụp được }.
  async function capture(rows, onProgress) {
    const urls = await links(), images = {}, queue = [...rows];
    let done = 0, failed = 0;
    async function worker() {
      for (let row = queue.shift(); row; row = queue.shift()) {
        try {
          if (!cache.has(row.id)) {
            if (!urls[row.id]) throw new Error("Không có link gốc");
            cache.set(row.id, await (row.type === "video" ? videoFrame : playableShot)(urls[row.id]));
          }
          images[row.id] = cache.get(row.id);
        } catch (error) {
          failed += 1;
          console.warn("[Chỉ số creative] Không chụp được", row.name, error);
        }
        onProgress?.(`Đang chụp ảnh ${++done}/${rows.length}…`);
      }
    }
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    return { images, urls, failed };
  }

  globalThis.MgisThumbs = { capture };
})();
