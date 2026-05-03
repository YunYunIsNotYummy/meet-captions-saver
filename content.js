const STORAGE_KEY = "meetCaptionsData";
const SESSION_SAVE_DELAY_MS = 700;
const OBSERVER_DEBOUNCE_MS = 450;
const LIVE_SCAN_INTERVAL_MS = 2000;

let observer = null;
let scanTimer = null;
let saveTimer = null;
let processTimer = null;
let capturing = false;
let pendingNodes = new Set();
let recentKeys = new Map();
let sessionCache = null;

const meetingId = location.pathname.replace(/\//g, "") || "unknown-meeting";

function normalizeText(value) {
  return (value || "")
    .replace(/\u200b/g, "")
    .replace(/\s+\n/g, "\n")
    .replace(/\n\s+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function isVisible(element) {
  if (!(element instanceof HTMLElement)) {
    return false;
  }

  const style = window.getComputedStyle(element);
  if (
    style.display === "none" ||
    style.visibility === "hidden" ||
    Number(style.opacity) === 0
  ) {
    return false;
  }

  const rect = element.getBoundingClientRect();
  return rect.width > 80 && rect.height > 18;
}

function isNoise(text) {
  const compact = text.toLowerCase();
  if (!compact || compact.length < 4 || compact.length > 500) {
    return true;
  }

  const banned = [
    "microphone",
    "camera",
    "raise hand",
    "meeting details",
    "present now",
    "turn on captions",
    "leave call",
    "you are presenting",
    "host controls",
    "chat with everyone"
  ];

  return banned.some((entry) => compact.includes(entry));
}

function getSessionBase() {
  return {
    meetingId,
    meetingUrl: location.href,
    meetingTitle: document.title,
    startedAt: new Date().toISOString(),
    lastUpdatedAt: null,
    endedAt: null,
    entryCount: 0,
    entries: []
  };
}

async function getStoredState() {
  const stored = await chrome.storage.local.get({
    [STORAGE_KEY]: { sessions: {}, activeMeetingId: null }
  });

  return {
    data: stored[STORAGE_KEY]
  };
}

async function ensureSession() {
  if (sessionCache) {
    return sessionCache;
  }

  const { data } = await getStoredState();
  const sessions = data.sessions || {};
  const existing = sessions[meetingId];
  if (existing) {
    sessionCache = existing;
    return sessionCache;
  }

  const session = getSessionBase();
  sessions[meetingId] = session;
  sessionCache = session;

  await chrome.storage.local.set({
    [STORAGE_KEY]: {
      sessions,
      activeMeetingId: meetingId
    }
  });

  return sessionCache;
}

function looksLikeCaptionBlock(element) {
  if (!isVisible(element)) {
    return false;
  }

  const text = normalizeText(element.innerText);
  if (isNoise(text)) {
    return false;
  }

  const rect = element.getBoundingClientRect();
  const isReasonableSize = rect.height < 320 && rect.width < window.innerWidth * 0.95;
  const hasLineBreak = text.includes("\n");
  const mentionsTranslation = /translated from/i.test(text);

  return isReasonableSize && (hasLineBreak || mentionsTranslation || text.length > 30);
}

function extractEntry(element) {
  const raw = normalizeText(element.innerText);
  if (isNoise(raw)) {
    return null;
  }

  const lines = raw
    .split("\n")
    .map((line) => normalizeText(line))
    .filter(Boolean);

  if (!lines.length) {
    return null;
  }

  let speaker = "";
  let translationNote = "";
  const textLines = [];

  for (const line of lines) {
    if (!speaker && line.length <= 40 && !/[.!?]$/.test(line) && !/translated from/i.test(line)) {
      speaker = line;
      continue;
    }

    if (/translated from/i.test(line)) {
      translationNote = line;
      continue;
    }

    textLines.push(line);
  }

  const text = normalizeText(textLines.join(" "));
  if (!text || text.length < 2) {
    return null;
  }

  return {
    id: "",
    timestamp: new Date().toISOString(),
    speaker: speaker || "Unknown",
    translationNote,
    text,
    raw
  };
}

function queueNode(node) {
  if (!(node instanceof HTMLElement)) {
    return;
  }

  pendingNodes.add(node);

  window.clearTimeout(processTimer);
  processTimer = window.setTimeout(() => {
    const nodes = Array.from(pendingNodes);
    pendingNodes.clear();

    for (const candidate of nodes) {
      processCandidateTree(candidate);
    }
  }, OBSERVER_DEBOUNCE_MS);
}

function findCaptionCandidates(root) {
  const candidates = [];
  const maybeAdd = (element) => {
    if (looksLikeCaptionBlock(element)) {
      candidates.push(element);
    }
  };

  maybeAdd(root);

  root
    .querySelectorAll?.('[aria-live="polite"], [aria-live="assertive"], [role="listitem"], [role="alert"]')
    .forEach((element) => maybeAdd(element));

  return candidates;
}

function makeEntryKey(entry) {
  const minuteBucket = entry.timestamp.slice(0, 16);
  return `${entry.speaker}::${entry.translationNote}::${entry.text}::${minuteBucket}`;
}

async function saveEntry(entry) {
  const key = makeEntryKey(entry);
  if (recentKeys.has(key)) {
    return;
  }

  recentKeys.set(key, Date.now());
  for (const [recentKey, timestamp] of recentKeys.entries()) {
    if (Date.now() - timestamp > 5 * 60 * 1000) {
      recentKeys.delete(recentKey);
    }
  }

  const session = await ensureSession();

  entry.id = `${meetingId}-${session.entries.length + 1}`;
  session.entries.push(entry);
  session.entryCount = session.entries.length;
  session.lastUpdatedAt = entry.timestamp;
  session.endedAt = null;
  sessionCache = session;

  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    const { data } = await getStoredState();
    const sessions = data.sessions || {};
    sessions[meetingId] = sessionCache || session;

    await chrome.storage.local.set({
      [STORAGE_KEY]: {
        sessions,
        activeMeetingId: meetingId
      }
    });
  }, SESSION_SAVE_DELAY_MS);
}

function processCandidateTree(root) {
  const candidates = findCaptionCandidates(root);
  for (const candidate of candidates) {
    const entry = extractEntry(candidate);
    if (entry) {
      saveEntry(entry);
    }
  }
}

function fullPageScan() {
  const regions = document.querySelectorAll(
    '[aria-live="polite"], [aria-live="assertive"], [role="listitem"], [role="alert"]'
  );
  regions.forEach((element) => processCandidateTree(element));
}

async function markMeetingEnded() {
  const session = sessionCache || (await ensureSession());
  if (!session) {
    return;
  }

  const { data } = await getStoredState();
  const sessions = data.sessions || {};
  session.endedAt = new Date().toISOString();
  session.lastUpdatedAt = session.lastUpdatedAt || session.endedAt;
  sessions[meetingId] = session;
  sessionCache = session;

  await chrome.storage.local.set({
    [STORAGE_KEY]: {
      sessions,
      activeMeetingId: data.activeMeetingId === meetingId ? meetingId : data.activeMeetingId
    }
  });
}

async function startCapture() {
  if (capturing) {
    return;
  }

  capturing = true;
  await ensureSession();

  observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      if (mutation.target instanceof HTMLElement) {
        queueNode(mutation.target);
      }

      mutation.addedNodes.forEach((node) => {
        if (node instanceof HTMLElement) {
          queueNode(node);
        }
      });
    });
  });

  observer.observe(document.body, {
    childList: true,
    characterData: true,
    subtree: true
  });

  fullPageScan();
  scanTimer = window.setInterval(fullPageScan, LIVE_SCAN_INTERVAL_MS);
}

function stopCapture() {
  capturing = false;

  if (observer) {
    observer.disconnect();
    observer = null;
  }

  if (scanTimer) {
    window.clearInterval(scanTimer);
    scanTimer = null;
  }

  if (processTimer) {
    window.clearTimeout(processTimer);
    processTimer = null;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "set-capture-enabled") {
    Promise.resolve()
      .then(async () => {
        if (Boolean(message.enabled)) {
          await startCapture();
        } else {
          stopCapture();
          await markMeetingEnded();
        }

        sendResponse({
          ok: true,
          capturing,
          meetingId
        });
      })
      .catch((error) => {
        sendResponse({
          ok: false,
          error: error?.message || "Failed to update capture state."
        });
      });

    return true;
  }

  if (message?.type === "get-capture-status") {
    sendResponse({
      ok: true,
      capturing,
      meetingId
    });
  }

  return false;
});

window.addEventListener("beforeunload", () => {
  stopCapture();
  markMeetingEnded();
});
