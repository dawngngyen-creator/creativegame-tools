// Đồng hồ cho tab đang bị che: Chrome làm chậm setTimeout của tab nền tới 1 phút một lần, còn worker thì không.
onmessage = ({ data: { id, ms } }) => setTimeout(() => postMessage(id), ms);
