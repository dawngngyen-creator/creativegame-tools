// 10 bạn pet, vẽ riêng cho Creative Tools, cùng một nét: tròn, mắt to, má hồng. Khung vẽ 96x84.
const PetKinds = (() => {
  const INK = "#2b1d5c", PINK = "#fb7185";
  // y: dời khuôn mặt lên xuống cho hợp thân. mouth = "" khi nhân vật có mỏ riêng.
  const face = (y = 0, mouth = `<path d="M42 55q3 4.5 6 0q3 4.5 6 0" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`) => `<g transform="translate(0 ${y})">
    <g class="eyes"><ellipse cx="34" cy="34" rx="8" ry="10" fill="${INK}"/><ellipse cx="62" cy="34" rx="8" ry="10" fill="${INK}"/><circle cx="37" cy="29.5" r="3.4" fill="#fff"/><circle cx="65" cy="29.5" r="3.4" fill="#fff"/><circle cx="31" cy="38.5" r="1.8" fill="#fff"/><circle cx="59" cy="38.5" r="1.8" fill="#fff"/></g>
    <g fill="${PINK}" opacity=".85"><ellipse cx="22" cy="54" rx="6" ry="4"/><ellipse cx="74" cy="54" rx="6" ry="4"/></g>${mouth}</g>`;
  const BODY = 'fill="url(#petBody)"';
  // Mỗi bạn: [mã, tên, câu chào, màu trên, màu dưới, hình]
  const KINDS = [
    ["bus", "Xe bus Vàng", "Bíp bíp!", "#ffe681", "#fbbf24", `<ellipse cx="27" cy="74" rx="9" ry="8" fill="#3b2f63"/><ellipse cx="69" cy="74" rx="9" ry="8" fill="#3b2f63"/><circle cx="27" cy="75" r="3.2" fill="#cfd3ee"/><circle cx="69" cy="75" r="3.2" fill="#cfd3ee"/>
      <ellipse cx="6" cy="44" rx="5" ry="8" fill="#f59e0b"/><ellipse cx="90" cy="44" rx="5" ry="8" fill="#f59e0b"/><rect x="36" y="3" width="24" height="12" rx="6" fill="${PINK}"/>
      <rect x="8" y="9" width="80" height="64" rx="29" ${BODY}/><rect x="17" y="17" width="62" height="33" rx="16.5" fill="#fffdf3"/>${face()}`],
    ["dino", "Khủng long Mầm", "Gừ gừ!", "#b9f6a5", "#3fc47a", `<path d="M78 52q16 2 15 18q-12 6-22-2z" ${BODY}/><path d="M24 14l7-13 9 10zM40 10l8-10 8 10zM56 11l9-10 7 13z" fill="#fb923c"/>
      <ellipse cx="32" cy="76" rx="10" ry="6" fill="#2f9e60"/><ellipse cx="64" cy="76" rx="10" ry="6" fill="#2f9e60"/><rect x="10" y="9" width="76" height="66" rx="31" ${BODY}/><ellipse cx="48" cy="64" rx="20" ry="9" fill="#e9fcd9"/>${face(-1)}`],
    ["penguin", "Cánh cụt Len", "Lạch bạch!", "#7f95f5", "#3a49b4", `<ellipse cx="33" cy="78" rx="10" ry="5" fill="#fb923c"/><ellipse cx="63" cy="78" rx="10" ry="5" fill="#fb923c"/><ellipse cx="9" cy="52" rx="6" ry="14" fill="#3a49b4"/><ellipse cx="87" cy="52" rx="6" ry="14" fill="#3a49b4"/>
      <rect x="11" y="9" width="74" height="68" rx="33" ${BODY}/><ellipse cx="34" cy="42" rx="17" ry="20" fill="#fff"/><ellipse cx="62" cy="42" rx="17" ry="20" fill="#fff"/><ellipse cx="48" cy="59" rx="25" ry="15" fill="#fff"/>
      <path d="M17 22q5-17 31-17t31 17z" fill="#34d399"/><rect x="14" y="18" width="68" height="8" rx="4" fill="#d1fae5"/><circle cx="48" cy="5" r="5" fill="#d1fae5"/>${face(5, '<path d="M43 47h10l-5 7z" fill="#fb923c" stroke="#fb923c" stroke-width="2" stroke-linejoin="round"/>')}`],
    ["octopus", "Bạch tuộc Mực", "Bụp bụp!", "#f5b8ff", "#b45cf0", `<g ${BODY}><circle cx="16" cy="69" r="10"/><circle cx="32" cy="74" r="9"/><circle cx="48" cy="75" r="9"/><circle cx="64" cy="74" r="9"/><circle cx="80" cy="69" r="10"/></g><ellipse cx="48" cy="39" rx="40" ry="36" ${BODY}/>
      <g fill="#fff" opacity=".45"><circle cx="24" cy="14" r="4"/><circle cx="35" cy="9" r="2.6"/></g><g fill="#fde4ff"><circle cx="16" cy="72" r="2.6"/><circle cx="32" cy="77" r="2.4"/><circle cx="64" cy="77" r="2.4"/><circle cx="80" cy="72" r="2.6"/></g>${face(-1)}`],
    ["cactus", "Xương rồng Gai", "Ui da!", "#a5efc1", "#2fae7d", `<path d="M15 50q-13-2-12-20q9-4 11 4l4 5zM81 46q13-2 12-20q-9-4-11 4l-4 5z" ${BODY}/><rect x="13" y="8" width="70" height="66" rx="30" ${BODY}/>
      <path d="M22 62h52l-5 19q-1 3-5 3H32q-4 0-5-3z" fill="#e8784f"/><rect x="18" y="59" width="60" height="8" rx="4" fill="#f59a72"/><g fill="#f472b6"><circle cx="41" cy="7" r="5"/><circle cx="55" cy="7" r="5"/><circle cx="48" cy="3" r="4.5"/><circle cx="48" cy="11" r="4.5"/></g><circle cx="48" cy="7" r="3.2" fill="#fde047"/>
      <g stroke="#e9fff2" stroke-width="2" stroke-linecap="round"><path d="M22 20l-3-2M74 20l3-2M48 19v3"/></g>${face(-3)}`],
    ["boba", "Trà sữa Trân", "Rột rột!", "#f8dfc0", "#d79a63", `<path d="M56 16L64-1" stroke="#22c1c3" stroke-width="7" stroke-linecap="round"/><path d="M12 18h72l-7 56q-1 8-10 8H29q-9 0-10-8z" ${BODY}/><rect x="7" y="11" width="82" height="11" rx="5.5" fill="#fff"/><rect x="7" y="17" width="82" height="5" rx="2.5" fill="#d8e3f5"/>
      <g fill="#4a2b1b"><circle cx="29" cy="74" r="4.6"/><circle cx="39" cy="77" r="4.6"/><circle cx="49" cy="74" r="4.6"/><circle cx="59" cy="77" r="4.6"/><circle cx="68" cy="73" r="4.6"/><circle cx="34" cy="68" r="3.8"/><circle cx="63" cy="68" r="3.8"/></g>${face(5)}`],
    ["rocket", "Tên lửa Vù", "Vù vù!", "#ffffff", "#c3d5f7", `<path d="M36 70q12 24 24 0z" fill="#fb923c"/><path d="M42 70q6 14 12 0z" fill="#fde047"/><path d="M16 42Q0 52 5 74q12-1 18-10zM80 42q16 10 11 32q-12-1-18-10z" fill="#6d5df6"/>
      <path d="M48-1Q86 14 82 52q-2 21-16 22H30Q16 73 14 52Q10 14 48-1z" ${BODY}/><path d="M48-1q17 7 26 19H22Q31 6 48-1z" fill="#6d5df6"/><rect x="28" y="67" width="40" height="7" rx="3.5" fill="#8a97c4"/>${face(5)}`],
    ["fox", "Cáo Cam", "Hí hí!", "#ffb977", "#f4762c", `<path d="M10 34L13 2q15 3 24 15zM86 34L83 2q-15 3-24 15z" ${BODY}/><path d="M17 20l1-10q7 2 11 8zM79 20l-1-10q-7 2-11 8z" fill="#5b2a4a"/><path d="M48 10q38 0 40 32q0 34-40 36Q8 76 8 42q2-32 40-32z" ${BODY}/>
      <path d="M9 47q18-2 39 12q21-14 39-12q-3 29-39 31Q12 76 9 47z" fill="#fff6ea"/><ellipse cx="48" cy="50" rx="4.4" ry="3.2" fill="${INK}"/>${face(2)}`],
    ["snail", "Ốc sên Kẹo", "Từ từ nha!", "#fff0b8", "#ffcf7a", `<circle cx="67" cy="32" r="29" fill="#38bdf8"/><circle cx="68" cy="31" r="20" fill="#a5e8ff"/><circle cx="69" cy="30" r="11" fill="#f9a8d4"/><g stroke="#f0b04f" stroke-width="4" stroke-linecap="round"><path d="M24 22L17 7M46 20l3-14"/></g><circle cx="16" cy="6" r="5" fill="${PINK}"/><circle cx="50" cy="5" r="5" fill="${PINK}"/>
      <rect x="3" y="64" width="90" height="17" rx="8.5" ${BODY}/><rect x="3" y="17" width="66" height="62" rx="28" ${BODY}/><g transform="translate(-6 6) scale(.88)">${face(4)}</g>`],
    ["cloud", "Mây Mưa", "Tí tách!", "#ffffff", "#b7dcff", `<g fill="none" stroke-width="5"><path d="M54 20q26-20 38 14" stroke="#fb7185"/><path d="M56 25q20-15 30 11" stroke="#fde047"/></g><g ${BODY}><circle cx="24" cy="46" r="21"/><circle cx="44" cy="28" r="25"/><circle cx="70" cy="42" r="23"/><rect x="5" y="36" width="87" height="33" rx="16.5"/></g>
      <g fill="#38bdf8"><path d="M24 72q-5 8 0 10q5-2 0-10zM48 73q-5 8 0 10q5-2 0-10zM72 72q-5 8 0 10q5-2 0-10z"/></g>${face(3)}`]
  ].map(([id, name, hello, top, bottom, shape]) => ({ id, name, hello, svg: `<svg viewBox="0 0 96 84" aria-hidden="true"><defs><linearGradient id="petBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><g stroke="none">${shape}</g></svg>` }));

  const random = (not) => { const rest = KINDS.filter((k) => k.id !== not); return rest[Math.floor(Math.random() * rest.length)]; };
  return { KINDS, random, find: (id) => KINDS.find((k) => k.id === id) };
})();
