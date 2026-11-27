(async function () {
  "use strict";

  const I18n = window.BatteryReportI18n;

  const els = {
    title: document.getElementById("ui-title"),
    subtitle: document.getElementById("ui-subtitle"),
    fileAccessBanner: document.getElementById("file-access-banner"),
    fileAccessTitle: document.getElementById("ui-file-access-title"),
    fileAccessHint: document.getElementById("ui-file-access-hint"),
    openSettingsBtn: document.getElementById("open-settings-btn"),
    statusBar: document.getElementById("status-bar"),
    statusText: document.getElementById("ui-status"),
    enabledLabel: document.getElementById("ui-enabled-label"),
    toggleEnabled: document.getElementById("toggle-enabled"),
    languageLabel: document.getElementById("ui-language-label"),
    selectLanguage: document.getElementById("select-language"),
    tooltipLabel: document.getElementById("ui-tooltip-label"),
    toggleTooltip: document.getElementById("toggle-tooltip")
  };

  let currentIndex = null;
  let currentSettings = null;
  let currentUi = I18n.FALLBACK_UI;
  let activeTabId = null;
  let tabIsReport = false;

  function applyUiStrings(ui) {
    currentUi = ui;
    els.title.textContent = ui.extensionTitle;
    els.subtitle.textContent = ui.subtitle;
    els.fileAccessTitle.textContent = ui.fileAccessTitle;
    els.fileAccessHint.textContent = ui.fileAccessHint;
    els.openSettingsBtn.textContent = ui.openSettings;
    els.enabledLabel.textContent = ui.enabledLabel;
    els.languageLabel.textContent = ui.languageLabel;
    els.tooltipLabel.textContent = ui.showOriginalTooltipLabel;
    renderStatus();
  }

  function renderStatus() {
    if (!tabIsReport) {
      els.statusBar.dataset.state = "idle";
      els.statusText.textContent = currentUi.statusNotReport;
      return;
    }
    if (currentSettings && currentSettings.enabled) {
      els.statusBar.dataset.state = "active";
      els.statusText.textContent = currentUi.statusActive;
    } else {
      els.statusBar.dataset.state = "disabled";
      els.statusText.textContent = currentUi.statusDisabled;
    }
  }

  function checkFileSchemeAccess() {
    if (
      typeof chrome === "undefined" ||
      !chrome.extension ||
      !chrome.extension.isAllowedFileSchemeAccess
    ) {
      return;
    }
    chrome.extension.isAllowedFileSchemeAccess((isAllowed) => {
      if (!isAllowed) {
        els.fileAccessBanner.classList.remove("hidden");
      } else {
        els.fileAccessBanner.classList.add("hidden");
      }
    });
  }

  function queryActiveTab() {
    return new Promise((resolve) => {
      if (typeof chrome === "undefined" || !chrome.tabs || !chrome.tabs.query) {
        resolve(null);
        return;
      }
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        resolve(tabs && tabs.length > 0 ? tabs[0] : null);
      });
    });
  }

  function sendTabMessage(tabId, message) {
    return new Promise((resolve) => {
      if (!tabId || typeof chrome === "undefined" || !chrome.tabs || !chrome.tabs.sendMessage) {
        resolve(null);
        return;
      }
      chrome.tabs.sendMessage(tabId, message, (response) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(response || null);
      });
    });
  }

  function populateLanguageSelect(index, selectedCode) {
    els.selectLanguage.innerHTML = "";
    for (const lang of index.languages) {
      const option = document.createElement("option");
      option.value = lang.code;
      option.textContent =
        lang.nativeName && lang.nativeName !== lang.name
          ? `${lang.nativeName} (${lang.name})`
          : lang.nativeName || lang.name || lang.code;
      if (lang.code === selectedCode) {
        option.selected = true;
      }
      els.selectLanguage.appendChild(option);
    }
  }

  async function refreshUiLocale(langCode) {
    try {
      const locale = await I18n.loadLocale(langCode);
      if (locale && locale.meta && locale.meta.code) {
        document.documentElement.lang = locale.meta.code;
        document.documentElement.dir = locale.meta.dir || "ltr";
      }
      applyUiStrings(I18n.getUiStrings(locale));
    } catch (_err) {
      applyUiStrings(I18n.FALLBACK_UI);
    }
  }

  async function updateAndSync(partial) {
    currentSettings = await I18n.saveSettings(partial);
    if (partial.language) {
      await refreshUiLocale(currentSettings.language);
    }
    if (activeTabId !== null && tabIsReport) {
      await sendTabMessage(activeTabId, {
        type: "BTR_APPLY_SETTINGS",
        settings: currentSettings
      });
    }
    renderStatus();
  }

  async function init() {
    checkFileSchemeAccess();

    try {
      currentIndex = await I18n.loadIndex();
      currentSettings = await I18n.getSettings();
      const resolvedLang = I18n.resolveLanguageCode(currentSettings.language, currentIndex);
      currentSettings.language = resolvedLang;

      populateLanguageSelect(currentIndex, resolvedLang);
      els.toggleEnabled.checked = Boolean(currentSettings.enabled);
      els.toggleTooltip.checked = Boolean(currentSettings.showOriginalTooltip);

      await refreshUiLocale(resolvedLang);

      const tab = await queryActiveTab();
      if (tab && typeof tab.id === "number") {
        activeTabId = tab.id;
        const status = await sendTabMessage(activeTabId, { type: "BTR_GET_STATUS" });
        tabIsReport = Boolean(status && status.isReport);
      }
      renderStatus();
    } catch (err) {
      console.error("[Battery Report Translator Popup]", err);
      applyUiStrings(I18n.FALLBACK_UI);
    }
  }

  els.toggleEnabled.addEventListener("change", () => {
    updateAndSync({ enabled: els.toggleEnabled.checked });
  });

  els.selectLanguage.addEventListener("change", () => {
    const lang = els.selectLanguage.value;
    els.toggleEnabled.checked = true;
    updateAndSync({ language: lang, enabled: true });
  });

  els.toggleTooltip.addEventListener("change", () => {
    updateAndSync({ showOriginalTooltip: els.toggleTooltip.checked });
  });

  els.openSettingsBtn.addEventListener("click", () => {
    if (typeof chrome !== "undefined" && chrome.tabs && chrome.runtime) {
      chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
    }
  });

  init();
})();
