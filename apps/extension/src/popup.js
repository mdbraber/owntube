import { DEFAULT_SETTINGS, normalizeInstanceUrl } from "./redirect-rules.js";

const api = globalThis.browser ?? globalThis.chrome;

const form = document.getElementById("settings-form");
const urlInput = document.getElementById("instance-url");
const enabledInput = document.getElementById("enabled");
const musicInput = document.getElementById("redirect-music");
const statusEl = document.getElementById("status");

function setStatus(message, tone = "neutral") {
  statusEl.textContent = message;
  statusEl.dataset.tone = tone;
}

async function loadSettings() {
  const settings = await api.storage.sync.get(DEFAULT_SETTINGS);
  urlInput.value = settings.instanceUrl;
  enabledInput.checked = Boolean(settings.enabled);
  musicInput.checked = Boolean(settings.redirectMusic);

  if (!settings.instanceUrl) {
    setStatus("Enter your OwnTube URL to activate redirects.");
  } else if (!settings.enabled) {
    setStatus("Redirects are paused.");
  } else {
    setStatus(`Active: ${settings.instanceUrl}`, "ok");
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const rawUrl = urlInput.value.trim();
  const normalized = normalizeInstanceUrl(rawUrl);

  if (rawUrl && !normalized) {
    setStatus("Please enter a valid http:// or https:// URL.", "error");
    return;
  }

  const nextSettings = {
    instanceUrl: normalized ?? "",
    enabled: enabledInput.checked,
    redirectMusic: musicInput.checked,
  };

  urlInput.value = nextSettings.instanceUrl;
  await api.storage.sync.set(nextSettings);

  if (!nextSettings.instanceUrl) {
    setStatus("Cleared — redirects are disabled.");
  } else if (!nextSettings.enabled) {
    setStatus("Saved — redirects are paused.");
  } else {
    setStatus(`Saved — redirecting to ${nextSettings.instanceUrl}`, "ok");
  }
});

void loadSettings();
