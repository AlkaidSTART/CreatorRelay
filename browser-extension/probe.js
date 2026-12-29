const code = document.querySelector("code");
code.textContent = location.hash.slice(1);
async function check() {
  for (let i = 0; i < 20; i++) {
    if (await chrome.runtime.sendMessage({ marker: code.textContent })) {
      document.body.dataset.state = "ok";
      document.querySelector("p").textContent =
        "已加入回传队列。请回到 CreatorRelay 查看验证结果。";
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  document.body.dataset.state = "warn";
  document.querySelector("p").textContent = "未匹配测试任务，请从桌面端重新发起。";
}
check();
