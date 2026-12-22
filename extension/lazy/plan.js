// Nút siêu lười: tính những việc còn thiếu của tuần và phần trăm. Không đụng tới Chrome nên kiểm được riêng.
(() => {
  const N = globalThis.MgisNext;
  const WEIGHT = { research: 40, report: 15, order: 8, export: 5 }; // ước theo độ lâu của từng việc, chỉ để vẽ thanh %
  const NAME = { research: "Research Creative", report: "Báo cáo creative", order: "Creative Order", export: "Xuất file tuần" };
  const label = ({ job, game }) => game ? `${NAME[job]} · ${game}` : NAME[job];

  // data là WeekFile.collect(). Việc nào có rồi thì bỏ qua, nên bấm lại là làm tiếp phần còn thiếu.
  function steps(data) {
    const has = data.reports.map(([game]) => game), ordered = data.plans.flatMap(([, games]) => Object.keys(games));
    const research = !data.saved.length || data.stale || data.saved.some((r) => !r.ai && !r.aiError);
    const games = (data.brief?.order || []).filter((game) => data.games.includes(game));
    return [...(research ? [{ job: "research" }] : []),
      ...N.briefLeft(data.brief, data.games, has).map((game) => ({ job: "report", game })),
      ...games.filter((game) => !ordered.includes(game)).map((game) => ({ job: "order", game })), { job: "export" }];
  }
  const unknown = (data) => (data.brief?.order || []).filter((game) => !data.games.includes(game)); // chưa khai trong "Sửa game" nên không đọc số được

  // part: phần đã xong của việc đang làm, 0 đến 1.
  function percent(all, index, part = 0) {
    const sum = (list) => list.reduce((total, { job }) => total + WEIGHT[job], 0);
    if (index >= all.length) return 100;
    return Math.min(99, Math.floor((sum(all.slice(0, index)) + WEIGHT[all[index].job] * Math.min(1, Math.max(0, part))) / sum(all) * 100));
  }
  // "Đang chụp ảnh 3/40" là đã đọc số xong, đang ở nửa sau.
  const partOf = (text) => { const [, done, total] = text.match(/chụp ảnh (\d+)\/(\d+)/) || []; return total ? 0.5 + 0.5 * done / total : 0; };

  // Số lượng cần làm: đã nhập ở đây thì theo đó, không thì lấy của Creative Order gần nhất.
  function quantity(game, plans, typed) {
    const week = Object.keys(plans || {}).sort().reverse().find((key) => plans[key][game]?.quantity);
    return typed?.[game] || (week ? plans[week][game].quantity : { video: null, pla: null });
  }
  const goodQuantity = (q) => [q?.video, q?.pla].every((n) => Number.isInteger(n) && n >= 0 && n <= 99) && q.video + q.pla > 0;

  // Tab do nút này mở, để dọn khi xong. Tab khác trong cùng cửa sổ là của người dùng.
  const isOurs = (url, home) => [home, "https://socialpeta.com/", "https://mgis-upload.ikameglobal.com/", "https://drive.google.com/"].some((start) => url?.startsWith(start));

  globalThis.LazyPlan = { isOurs, steps, unknown, percent, partOf, quantity, goodQuantity, label };
})();
