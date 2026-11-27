(function (global) {
  "use strict";

  const STORAGE_KEY = "btrSettings";

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    language: null,
    showOriginalTooltip: true
  });

  const FALLBACK_UI = Object.freeze({
    extensionTitle: "Battery Report Translator",
    subtitle: "Translates labels only, preserving all values",
    enabledLabel: "Enable translation",
    languageLabel: "Language",
    originalOption: "Original (English)",
    showOriginalTooltipLabel: "Show original English on hover",
    statusActive: "Translation is active on this report",
    statusDisabled: "Showing original English report",
    statusNotReport: "Open battery-report.html to translate automatically",
    fileAccessTitle: "File URL access required",
    fileAccessHint:
      'Enable "Allow access to file URLs" in Chrome extension settings, then reload battery-report.html.',
    openSettings: "Open Extension Settings"
  });

  let cachedIndex = null;
  const localeCache = new Map();

  function getRuntimeUrl(relativePath) {
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.getURL) {
      return chrome.runtime.getURL(relativePath);
    }
    return relativePath.startsWith("/") ? relativePath : "/" + relativePath;
  }

  async function fetchJson(relativePath) {
    const url = getRuntimeUrl(relativePath);
    const response = await fetch(url, { cache: "no-cache" });
    if (!response.ok) {
      throw new Error(`Failed to load ${relativePath}: HTTP ${response.status}`);
    }
    return response.json();
  }

  async function loadIndex() {
    if (cachedIndex) {
      return cachedIndex;
    }
    const index = await fetchJson("locales/index.json");
    if (!index || !Array.isArray(index.languages)) {
      throw new Error("Invalid locales/index.json format");
    }
    cachedIndex = index;
    return cachedIndex;
  }

  function resolveLanguageCode(preferredCode, index) {
    const languages = (index && index.languages) || [];
    if (languages.length === 0) {
      return null;
    }
    if (preferredCode) {
      const exact = languages.find(
        (lang) => lang.code.toLowerCase() === preferredCode.toLowerCase()
      );
      if (exact) {
        return exact.code;
      }
      const base = preferredCode.split("-")[0].toLowerCase();
      const baseMatch = languages.find(
        (lang) => lang.code.split("-")[0].toLowerCase() === base
      );
      if (baseMatch) {
        return baseMatch.code;
      }
    }
    if (index.defaultLanguage) {
      const def = languages.find((lang) => lang.code === index.defaultLanguage);
      if (def) {
        return def.code;
      }
    }
    return languages[0].code;
  }

  async function loadLocale(langCode) {
    const index = await loadIndex();
    const resolved = resolveLanguageCode(langCode, index);
    if (!resolved) {
      return null;
    }
    if (localeCache.has(resolved)) {
      return localeCache.get(resolved);
    }
    const entry = index.languages.find((lang) => lang.code === resolved);
    if (!entry || !entry.file) {
      return null;
    }
    const data = await fetchJson(entry.file);
    localeCache.set(resolved, data);
    return data;
  }

  function getUiStrings(locale) {
    return Object.assign({}, FALLBACK_UI, (locale && locale.ui) || {});
  }

  function getSettings() {
    return new Promise((resolve) => {
      if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
        resolve(Object.assign({}, DEFAULT_SETTINGS));
        return;
      }
      chrome.storage.local.get(STORAGE_KEY, (result) => {
        const stored = (result && result[STORAGE_KEY]) || {};
        resolve(Object.assign({}, DEFAULT_SETTINGS, stored));
      });
    });
  }

  function saveSettings(partial) {
    return new Promise((resolve) => {
      getSettings().then((current) => {
        const next = Object.assign({}, current, partial);
        if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
          resolve(next);
          return;
        }
        chrome.storage.local.set({ [STORAGE_KEY]: next }, () => {
          resolve(next);
        });
      });
    });
  }

  global.BatteryReportI18n = {
    STORAGE_KEY,
    DEFAULT_SETTINGS,
    FALLBACK_UI,
    loadIndex,
    loadLocale,
    resolveLanguageCode,
    getUiStrings,
    getSettings,
    saveSettings
  };
})(typeof window !== "undefined" ? window : globalThis);
