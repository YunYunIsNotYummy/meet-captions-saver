chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "download-export") {
    return false;
  }

  sendResponse({
    ok: false,
    error: "Download export is handled directly in the popup."
  });
  return false;
});
