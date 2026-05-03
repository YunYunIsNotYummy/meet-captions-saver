const STORAGE_KEY = "meetCaptionsData";

const statusText = document.getElementById("statusText");
const meetingName = document.getElementById("meetingName");
const entryCount = document.getElementById("entryCount");
const lastUpdated = document.getElementById("lastUpdated");
const hintText = document.getElementById("hintText");
const toggleCaptureButton = document.getElementById("toggleCapture");
const clearDataButton = document.getElementById("clearData");
const downloadTxtButton = document.getElementById("downloadTxt");
const downloadJsonButton = document.getElementById("downloadJson");

function formatDate(value) {
  if (!value) {
    return "-";
  }

  return new Date(value).toLocaleString();
}

function sanitizeFilenamePart(value) {
  return (value || "meet-captions")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function getStoredData() {
  const result = await chrome.storage.local.get({
    [STORAGE_KEY]: { sessions: {}, activeMeetingId: null }
  });

  return {
    data: result[STORAGE_KEY]
  };
}

async function getActiveMeetTab() {
  const tabs = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });

  const activeTab = tabs[0];
  if (!activeTab?.id || !activeTab.url?.startsWith("https://meet.google.com/")) {
    return null;
  }

  return activeTab;
}

function getLatestSession(data) {
  const sessions = Object.values(data.sessions || {});
  if (!sessions.length) {
    return null;
  }

  return sessions.sort((left, right) => {
    const leftValue = left.lastUpdatedAt || left.startedAt || "";
    const rightValue = right.lastUpdatedAt || right.startedAt || "";
    return rightValue.localeCompare(leftValue);
  })[0];
}

async function getActiveTabCaptureState(activeTab) {
  if (!activeTab?.id) {
    return {
      isMeetTab: false,
      capturing: false,
      meetingId: null,
      available: false
    };
  }

  try {
    const response = await chrome.tabs.sendMessage(activeTab.id, {
      type: "get-capture-status"
    });

    return {
      isMeetTab: true,
      capturing: Boolean(response?.capturing),
      meetingId: response?.meetingId || null,
      available: Boolean(response?.ok)
    };
  } catch (error) {
    return {
      isMeetTab: true,
      capturing: false,
      meetingId: null,
      available: false,
      error: error?.message || "Unable to reach the Meet tab."
    };
  }
}

function render(session, captureState) {
  if (!captureState.isMeetTab) {
    statusText.textContent = "Open a Google Meet tab to start capture.";
  } else if (!captureState.available) {
    statusText.textContent = "Refresh the Google Meet tab once, then open the extension again.";
  } else if (captureState.capturing) {
    statusText.textContent = "Capture is ON. Keep Meet captions enabled while the meeting is running.";
  } else {
    statusText.textContent = "Capture is OFF. Open Meet captions, then click Start capture.";
  }

  meetingName.textContent = captureState.meetingId || session?.meetingId || "-";
  entryCount.textContent = String(session?.entryCount || 0);
  lastUpdated.textContent = formatDate(session?.lastUpdatedAt);

  toggleCaptureButton.textContent = captureState.capturing ? "Stop capture" : "Start capture";
  toggleCaptureButton.disabled = !captureState.isMeetTab || !captureState.available;
  downloadTxtButton.disabled = !session?.entries?.length;
  downloadJsonButton.disabled = !session?.entries?.length;
  clearDataButton.disabled = !session;

  hintText.textContent = captureState.isMeetTab
    ? "Visible captions are saved locally in your browser. Download them any time."
    : "Open a Google Meet tab to start or stop capture. Previously saved meetings can still be downloaded.";
}

function buildTxtExport(session) {
  const lines = [
    `Meeting ID: ${session.meetingId}`,
    `Meeting URL: ${session.meetingUrl}`,
    `Started At: ${session.startedAt}`,
    `Ended At: ${session.endedAt || ""}`,
    ""
  ];

  for (const entry of session.entries) {
    const parts = [
      `[${entry.timestamp}]`,
      entry.speaker || "Unknown"
    ];

    if (entry.translationNote) {
      parts.push(`(${entry.translationNote})`);
    }

    lines.push(`${parts.join(" ")}: ${entry.text}`);
  }

  return lines.join("\n");
}

async function buildDataUrl(content, mimeType) {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });

  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Failed to prepare download data."));
    reader.readAsDataURL(blob);
  });
}

async function triggerDownload(format, session) {
  const content =
    format === "json"
      ? JSON.stringify(session, null, 2)
      : buildTxtExport(session);
  const mimeType = format === "json" ? "application/json" : "text/plain";

  const filename = `${sanitizeFilenamePart(session.meetingId)}-${new Date()
    .toISOString()
    .slice(0, 19)
    .replace(/[:T]/g, "-")}`;

  try {
    const url = await buildDataUrl(content, mimeType);
    const downloadId = await chrome.downloads.download({
      url,
      filename: `${filename}.${format}`,
      saveAs: true
    });

    if (!downloadId) {
      statusText.textContent = "Download failed: Chrome did not start the export.";
      return;
    }

    statusText.textContent = `Download started for ${format.toUpperCase()} export.`;
  } catch (error) {
    statusText.textContent = `Download failed: ${error?.message || "unknown error"}`;
    return;
  }
}

async function refresh() {
  const [{ data }, activeTab] = await Promise.all([
    getStoredData(),
    getActiveMeetTab()
  ]);

  const captureState = await getActiveTabCaptureState(activeTab);
  const session = getLatestSession(data);
  render(session, captureState);

  return { data, activeTab, session, captureState };
}

async function setCaptureEnabled(enabled) {
  const activeTab = await getActiveMeetTab();
  if (!activeTab?.id) {
    statusText.textContent = "Open the target Google Meet tab first.";
    return;
  }

  try {
    const response = await chrome.tabs.sendMessage(activeTab.id, {
      type: "set-capture-enabled",
      enabled
    });

    if (!response?.ok) {
      statusText.textContent = response?.error || "Unable to update capture state.";
      return;
    }
  } catch (error) {
    statusText.textContent = "Refresh the Google Meet tab and try again.";
    return;
  }

  await refresh();
}

toggleCaptureButton.addEventListener("click", async () => {
  const { captureState } = await refresh();
  await setCaptureEnabled(!captureState.capturing);
});

clearDataButton.addEventListener("click", async () => {
  await chrome.storage.local.set({
    [STORAGE_KEY]: {
      sessions: {},
      activeMeetingId: null
    }
  });

  statusText.textContent = "Saved caption data cleared.";
  await refresh();
});

downloadTxtButton.addEventListener("click", async () => {
  const { data } = await getStoredData();
  const session = getLatestSession(data);
  if (session) {
    await triggerDownload("txt", session);
  }
});

downloadJsonButton.addEventListener("click", async () => {
  const { data } = await getStoredData();
  const session = getLatestSession(data);
  if (session) {
    await triggerDownload("json", session);
  }
});

refresh();
