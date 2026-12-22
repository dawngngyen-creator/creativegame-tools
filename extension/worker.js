// Trang chạy ngầm: gọi AI giúp bảng chỉ số, vì trang MGIS không được gọi thẳng cổng AI.
const IDLE = 120000;
let running = 0, idleTimer;

const JOBS = {
  models: ({ key }) => AI.goodModels(key),
  plan: ({ access, input, images }) => AI.weekPlan(access, input, images, () => false),
  next: ({ access, input, images }) => AI.nextSteps(access, input, images, () => false)
};

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message?.type !== "worker" || !JOBS[message.job]) return false;
  running += 1; clearTimeout(idleTimer);
  JOBS[message.job](message.data)
    .then((value) => reply({ ok: true, value }))
    .catch((error) => { console.error(error); reply({ ok: false, code: error.code, message: error.message }); })
    .finally(() => { running -= 1; if (!running) idleTimer = setTimeout(() => window.close(), IDLE); });
  return true;
});
