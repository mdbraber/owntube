import {
  buildRedirectRules,
  DEFAULT_SETTINGS,
  normalizeInstanceUrl,
  RULE_IDS,
} from "./redirect-rules.js";

const api = globalThis.browser ?? globalThis.chrome;

async function syncRules() {
  const settings = await api.storage.sync.get(DEFAULT_SETTINGS);
  const addRules = buildRedirectRules(settings.instanceUrl, {
    enabled: settings.enabled,
    redirectMusic: settings.redirectMusic,
  });

  await api.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: RULE_IDS,
    addRules,
  });

  await updateBadge(settings);
}

async function updateBadge(settings) {
  if (!api.action?.setBadgeText) return;

  if (!normalizeInstanceUrl(settings.instanceUrl)) {
    await api.action.setBadgeText({ text: "!" });
    await api.action.setBadgeBackgroundColor({ color: "#d97706" });
    return;
  }

  if (!settings.enabled) {
    await api.action.setBadgeText({ text: "OFF" });
    await api.action.setBadgeBackgroundColor({ color: "#6b7280" });
    return;
  }

  await api.action.setBadgeText({ text: "" });
}

api.runtime.onInstalled.addListener(() => {
  void syncRules();
});

api.runtime.onStartup.addListener(() => {
  void syncRules();
});

api.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "sync") return;
  if (changes.instanceUrl || changes.enabled || changes.redirectMusic) {
    void syncRules();
  }
});

// Ensure rules are synchronized when the service worker / background script starts.
void syncRules();
