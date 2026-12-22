// Khúc xạ ở mép kính: mỗi phần tử .liquid có một bản đồ dịch điểm ảnh đúng kích thước của nó,
// giữa phẳng, càng gần mép nền phía sau càng bị kéo cong như thấu kính.
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const defs = document.body.appendChild(document.createElementNS(NS, "svg"));
  defs.setAttribute("aria-hidden", "true");
  defs.style.cssText = "position:absolute;width:0;height:0";
  const node = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };

  function displacementMap(width, height, radius, band) {
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const context = canvas.getContext("2d"), image = context.createImageData(width, height);
    const halfW = width / 2, halfH = height / 2;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const px = x + .5 - halfW, py = y + .5 - halfH;
      const qx = Math.abs(px) - halfW + radius, qy = Math.abs(py) - halfH + radius;
      const corner = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const depth = radius - corner - Math.min(Math.max(qx, qy), 0); // khoảng cách từ điểm này tới mép
      const bend = depth > 0 && depth < band ? (1 - depth / band) ** 2 : 0;
      const nx = corner ? Math.max(qx, 0) / corner : Number(qx > qy), ny = corner ? Math.max(qy, 0) / corner : Number(qx <= qy);
      const i = (y * width + x) * 4;
      image.data.set([128 - Math.sign(px) * nx * bend * 127, 128 - Math.sign(py) * ny * bend * 127, 128, 255], i);
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL();
  }

  function refract(element, id) {
    const width = Math.round(element.offsetWidth), height = Math.round(element.offsetHeight);
    if (!width || !height) return;
    const { bend, blur } = element.dataset, radius = Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius), width / 2, height / 2);
    const filter = node("filter", { id, filterUnits: "userSpaceOnUse", x: 0, y: 0, width, height, "color-interpolation-filters": "sRGB" });
    filter.append(
      node("feImage", { href: displacementMap(width, height, radius, bend * .75), x: 0, y: 0, width, height, preserveAspectRatio: "none", result: "map" }),
      node("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: bend * 2, xChannelSelector: "R", yChannelSelector: "G" })
    );
    document.getElementById(id)?.remove();
    defs.append(filter);
    element.style.backdropFilter = `blur(${blur}px) url(#${id}) saturate(1.35)`;
  }

  // Ghi vị trí chuột để app.css vẽ vệt sáng trong kính.
  for (const pane of document.querySelectorAll(".glass > .pane")) pane.parentElement.addEventListener("pointermove", (event) => {
    const box = pane.getBoundingClientRect();
    pane.style.setProperty("--mx", `${event.clientX - box.left}px`);
    pane.style.setProperty("--my", `${event.clientY - box.top}px`);
  });

  let count = 0;
  const ids = new WeakMap();
  const observer = new ResizeObserver((entries) => { for (const { target } of entries) refract(target, ids.get(target)); });
  for (const element of document.querySelectorAll(".liquid")) { ids.set(element, `liquid-${count++}`); observer.observe(element); }
})();
