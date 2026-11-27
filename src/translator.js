(function (global) {
  "use strict";

  const STYLE_ELEMENT_ID = "btr-i18n-style";

  const VALUE_CELL_CLASSES = [
    "dateTime",
    "state",
    "acdc",
    "percent",
    "mw",
    "hms",
    "nullValue",
    "colBreak",
    "label"
  ];

  // Store original DOM text/attributes so translation is 100% reversible and repeatable.
  const originalElementText = new WeakMap();
  const originalDocumentMeta = new WeakMap();

  function normalizeText(text) {
    return String(text || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function captureDocumentMeta(doc) {
    if (!originalDocumentMeta.has(doc)) {
      originalDocumentMeta.set(doc, {
        title: doc.title,
        lang: doc.documentElement ? doc.documentElement.getAttribute("lang") : null,
        dir: doc.documentElement ? doc.documentElement.getAttribute("dir") : null
      });
    }
    return originalDocumentMeta.get(doc);
  }

  function isBatteryReportDocument(doc) {
    if (!doc || !doc.documentElement) {
      return false;
    }

    // 1. Official Windows powercfg /batteryreport XML namespace
    const batNs = doc.documentElement.getAttribute("xmlns:bat") || "";
    if (batNs.includes("schemas.microsoft.com/battery")) {
      return true;
    }

    // 2. ReportUtcOffset meta tag combined with report markers
    const hasUtcOffset = Boolean(doc.querySelector('meta[name="ReportUtcOffset"]'));
    const hasDrainGraph = Boolean(doc.getElementById("drain-graph"));
    const h1 = doc.querySelector("h1");
    const h1Orig = h1
      ? normalizeText(originalElementText.has(h1) ? originalElementText.get(h1) : h1.textContent)
      : "";

    if (hasUtcOffset && (hasDrainGraph || h1Orig.toLowerCase() === "battery report")) {
      return true;
    }

    // 3. Structural fallback if namespaces/meta tags were stripped when saving
    const meta = originalDocumentMeta.get(doc);
    const titleOrig = normalizeText(meta ? meta.title : doc.title);
    if (
      titleOrig.toLowerCase() === "battery report" &&
      h1Orig.toLowerCase() === "battery report" &&
      doc.querySelectorAll("td.label, span.label").length >= 3
    ) {
      return true;
    }

    return false;
  }

  function buildScopeDictionary(dictObj) {
    const exact = new Map();
    const lower = new Map();
    if (!dictObj || typeof dictObj !== "object") {
      return { exact, lower };
    }
    for (const [key, value] of Object.entries(dictObj)) {
      if (typeof value !== "string") {
        continue;
      }
      const normKey = normalizeText(key);
      if (!normKey) {
        continue;
      }
      exact.set(normKey, value);
      lower.set(normKey.toLowerCase(), value);
    }
    return { exact, lower };
  }

  function compilePatterns(patterns) {
    const byScope = new Map();
    if (!Array.isArray(patterns)) {
      return byScope;
    }
    for (const item of patterns) {
      if (!item || typeof item.match !== "string" || typeof item.replace !== "string") {
        continue;
      }
      try {
        const regex = new RegExp(item.match, item.flags || "");
        const scope = item.scope || "*";
        if (!byScope.has(scope)) {
          byScope.set(scope, []);
        }
        byScope.get(scope).push({ regex, replace: item.replace });
      } catch (_err) {
        // Ignore invalid regex in custom locale JSON rather than failing the page.
      }
    }
    return byScope;
  }

  function lookupTranslation(normalizedOriginal, scopeName, dictionaries, compiledPatterns) {
    const scopeDict = dictionaries[scopeName];
    if (scopeDict) {
      if (scopeDict.exact.has(normalizedOriginal)) {
        return scopeDict.exact.get(normalizedOriginal);
      }
      const lowerKey = normalizedOriginal.toLowerCase();
      if (scopeDict.lower.has(lowerKey)) {
        return scopeDict.lower.get(lowerKey);
      }
    }

    const scopedPatterns = [
      ...(compiledPatterns.get(scopeName) || []),
      ...(compiledPatterns.get("*") || [])
    ];
    for (const pattern of scopedPatterns) {
      if (pattern.regex.test(normalizedOriginal)) {
        return normalizedOriginal.replace(pattern.regex, pattern.replace);
      }
    }

    return null;
  }

  function resolveLeafTarget(el) {
    if (!el) {
      return null;
    }
    // Preserve simple wrapper <span> inside table headers, e.g. <td><span>PERIOD</span></td>
    if (el.children.length === 1 && el.children[0].tagName.toLowerCase() === "span") {
      return el.children[0];
    }
    if (el.children.length > 0) {
      return null;
    }
    return el;
  }

  function getOriginalText(el) {
    if (!originalElementText.has(el)) {
      originalElementText.set(el, el.textContent);
    }
    return originalElementText.get(el);
  }

  function setTooltip(el, originalNormalized, translated, showOriginalTooltip) {
    if (showOriginalTooltip && translated !== originalNormalized) {
      if (!el.hasAttribute("title") || el.dataset.btrTooltip === "1") {
        el.setAttribute("title", originalNormalized);
        el.dataset.btrTooltip = "1";
      }
    } else if (el.dataset.btrTooltip === "1") {
      el.removeAttribute("title");
      delete el.dataset.btrTooltip;
    }
  }

  function translateElement(el, scopeName, dictionaries, compiledPatterns, options) {
    const target = resolveLeafTarget(el);
    if (!target) {
      return false;
    }
    const rawOriginal = getOriginalText(target);
    const normalizedOriginal = normalizeText(rawOriginal);
    if (!normalizedOriginal) {
      return false;
    }

    const translated = lookupTranslation(
      normalizedOriginal,
      scopeName,
      dictionaries,
      compiledPatterns
    );

    if (translated !== null) {
      target.textContent = translated;
      target.dataset.btrTranslated = "1";
      setTooltip(target, normalizedOriginal, translated, Boolean(options.showOriginalTooltip));
      return true;
    }

    // If switching to a locale missing this key, fall back cleanly to original English.
    if (target.dataset.btrTranslated === "1") {
      target.textContent = rawOriginal;
      delete target.dataset.btrTranslated;
      setTooltip(target, normalizedOriginal, normalizedOriginal, false);
    }
    return false;
  }

  function hasAnyValueClass(el) {
    return VALUE_CELL_CLASSES.some((cls) => el.classList.contains(cls));
  }

  function injectLocaleStyle(doc, locale) {
    let styleEl = doc.getElementById(STYLE_ELEMENT_ID);
    if (!styleEl) {
      styleEl = doc.createElement("style");
      styleEl.id = STYLE_ELEMENT_ID;
      styleEl.type = "text/css";
      (doc.head || doc.documentElement).appendChild(styleEl);
    }

    const fontFamily = (locale && locale.meta && locale.meta.fontFamily) || {};
    const bodyFont =
      fontFamily.body || '"Segoe UI Light", "Yu Gothic UI", "Meiryo", sans-serif';
    const boldFont =
      fontFamily.bold ||
      '"Segoe UI Semibold", "Yu Gothic UI Semibold", "Yu Gothic UI", "Meiryo", sans-serif';

    // Only enhance font fallback & clean header wrapping; preserve all original widths/colors/alignment.
    styleEl.textContent = [
      `body, table { font-family: ${bodyFont}; }`,
      `thead, .label, .nobatts { font-family: ${boldFont}; }`,
      `thead th, thead td { word-break: keep-all; overflow-wrap: break-word; }`
    ].join("\n");
  }

  function removeLocaleStyle(doc) {
    const styleEl = doc.getElementById(STYLE_ELEMENT_ID);
    if (styleEl && styleEl.parentNode) {
      styleEl.parentNode.removeChild(styleEl);
    }
  }

  function applyTranslation(doc, locale, options) {
    if (!doc || !locale || !locale.report) {
      return { translatedCount: 0 };
    }

    const opts = Object.assign({ showOriginalTooltip: true }, options || {});
    const meta = captureDocumentMeta(doc);
    const report = locale.report;

    const dictionaries = {
      headings: buildScopeDictionary(report.headings),
      explanations: buildScopeDictionary(report.explanations),
      labels: buildScopeDictionary(report.labels),
      headers: buildScopeDictionary(report.headers),
      rowLabels: buildScopeDictionary(report.rowLabels)
    };
    const compiledPatterns = compilePatterns(report.patterns);

    let translatedCount = 0;

    // 1. Document <title>
    if (typeof report.title === "string" && report.title.trim()) {
      doc.title = report.title;
      translatedCount++;
    } else {
      doc.title = meta.title;
    }

    // 2. Document language & direction attributes
    if (doc.documentElement && locale.meta) {
      if (locale.meta.code) {
        doc.documentElement.setAttribute("lang", locale.meta.code);
      }
      if (locale.meta.dir) {
        doc.documentElement.setAttribute("dir", locale.meta.dir);
      }
    }

    // 3. Section headings (h1, h2)
    doc.querySelectorAll("h1, h2").forEach((el) => {
      if (translateElement(el, "headings", dictionaries, compiledPatterns, opts)) {
        translatedCount++;
      }
    });

    // 4. Section explanations & no-battery notice (.explanation, .explanation2, .nobatts)
    doc.querySelectorAll(".explanation, .explanation2, .nobatts").forEach((el) => {
      if (translateElement(el, "explanations", dictionaries, compiledPatterns, opts)) {
        translatedCount++;
      }
    });

    // 5. Key-value item labels (td.label, span.label) — value cells are never touched
    doc.querySelectorAll("td.label, span.label").forEach((el) => {
      if (translateElement(el, "labels", dictionaries, compiledPatterns, opts)) {
        translatedCount++;
      }
    });

    // 6. Table column headers (thead th, thead td)
    doc.querySelectorAll("thead th, thead td").forEach((el) => {
      if (translateElement(el, "headers", dictionaries, compiledPatterns, opts)) {
        translatedCount++;
      }
    });

    // 7. Summary row labels (e.g. "Since OS install" in the first column of the final summary table)
    doc.querySelectorAll("table tr > td:first-child").forEach((el) => {
      if (el.closest("thead") || hasAnyValueClass(el) || el.querySelector(".label")) {
        return;
      }
      if (translateElement(el, "rowLabels", dictionaries, compiledPatterns, opts)) {
        translatedCount++;
      }
    });

    injectLocaleStyle(doc, locale);

    return { translatedCount };
  }

  function restoreOriginal(doc) {
    if (!doc) {
      return;
    }
    const meta = originalDocumentMeta.get(doc);
    if (meta) {
      doc.title = meta.title;
      if (doc.documentElement) {
        if (meta.lang === null) {
          doc.documentElement.removeAttribute("lang");
        } else {
          doc.documentElement.setAttribute("lang", meta.lang);
        }
        if (meta.dir === null) {
          doc.documentElement.removeAttribute("dir");
        } else {
          doc.documentElement.setAttribute("dir", meta.dir);
        }
      }
    }

    doc.querySelectorAll('[data-btr-translated="1"]').forEach((el) => {
      if (originalElementText.has(el)) {
        el.textContent = originalElementText.get(el);
      }
      delete el.dataset.btrTranslated;
      if (el.dataset.btrTooltip === "1") {
        el.removeAttribute("title");
        delete el.dataset.btrTooltip;
      }
    });

    removeLocaleStyle(doc);
  }

  global.BatteryReportTranslator = {
    STYLE_ELEMENT_ID,
    normalizeText,
    isBatteryReportDocument,
    applyTranslation,
    restoreOriginal
  };
})(typeof window !== "undefined" ? window : globalThis);
