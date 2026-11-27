(function () {
  "use strict";

  const I18n = window.BatteryReportI18n;
  const Translator = window.BatteryReportTranslator;

  if (!I18n || !Translator) {
    return;
  }

  if (!Translator.isBatteryReportDocument(document)) {
    return;
  }

  const state = {
    isReport: true,
    enabled: true,
    language: null,
    showOriginalTooltip: true,
    translatedCount: 0
  };

  async function syncTranslation(settingsOverride) {
    try {
      const settings = settingsOverride || (await I18n.getSettings());
      state.enabled = Boolean(settings.enabled);
      state.showOriginalTooltip = Boolean(settings.showOriginalTooltip);

      if (!state.enabled) {
        Translator.restoreOriginal(document);
        state.translatedCount = 0;
        return state;
      }

      const index = await I18n.loadIndex();
      const resolvedLang = I18n.resolveLanguageCode(settings.language, index);
      state.language = resolvedLang;

      const locale = await I18n.loadLocale(resolvedLang);
      if (!locale) {
        Translator.restoreOriginal(document);
        state.translatedCount = 0;
        return state;
      }

      const result = Translator.applyTranslation(document, locale, {
        showOriginalTooltip: state.showOriginalTooltip
      });
      state.translatedCount = result.translatedCount;
      return state;
    } catch (err) {
      console.error("[Battery Report Translator]", err);
      return state;
    }
  }

  if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message !== "object") {
        return false;
      }
      if (message.type === "BTR_GET_STATUS") {
        sendResponse(Object.assign({}, state));
        return false;
      }
      if (message.type === "BTR_APPLY_SETTINGS") {
        syncTranslation(message.settings).then((updated) => {
          sendResponse(Object.assign({}, updated));
        });
        return true;
      }
      return false;
    });
  }

  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === "local" && changes[I18n.STORAGE_KEY]) {
        const next = Object.assign(
          {},
          I18n.DEFAULT_SETTINGS,
          changes[I18n.STORAGE_KEY].newValue || {}
        );
        syncTranslation(next);
      }
    });
  }

  syncTranslation();
})();
