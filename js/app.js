const MONTHS_EN = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
];

const MONTHS_FULL_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const MONTHS_HI = [
  "जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून",
  "जुलाई", "अगस्त", "सितम्बर", "अक्टूबर", "नवम्बर", "दिसम्बर"
];

function safeGetStorage(key, fallback = "") {
  try {
    return localStorage.getItem(key) || fallback;
  } catch (_) {
    return fallback;
  }
}

function safeSetStorage(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch (_) {}
}

const state = {
  data: null,
  flatDays: [],
  byDate: new Map(),
  lang: safeGetStorage("panchang_lang", "both"),
  currentPakshaId: 1,
  focusPakshaId: null,
  focusDate: null,
  sharedBy: "",
  todayEntry: null,
  searchQuery: "",
  lightboxIndex: -1, // 0..25 for calendar pages, 26 for cover
  deferredInstallPrompt: null
};

const els = {
  main: document.getElementById("mainContent"),
  brandTitle: document.getElementById("brandTitle"),
  brandSub: document.getElementById("brandSub"),
  jumpTodayBtn: document.getElementById("jumpTodayBtn"),
  jumpTodayLabel: document.getElementById("jumpTodayLabel"),
  topWaBtn: document.getElementById("topWaBtn"),
  topWaLabel: document.getElementById("topWaLabel"),
  installBtn: document.getElementById("installBtn"),
  installLabel: document.getElementById("installLabel"),
  lightboxBackdrop: document.getElementById("lightboxBackdrop"),
  lightboxTitle: document.getElementById("lightboxTitle"),
  lightboxImg: document.getElementById("lightboxImg"),
  lbPrevBtn: document.getElementById("lbPrevBtn"),
  lbNextBtn: document.getElementById("lbNextBtn"),
  lbCloseBtn: document.getElementById("lbCloseBtn"),
  sheetBackdrop: document.getElementById("sheetBackdrop"),
  sheetEyebrow: document.getElementById("sheetEyebrow"),
  sheetTitle: document.getElementById("sheetTitle"),
  sheetBody: document.getElementById("sheetBody"),
  sheetCloseBtn: document.getElementById("sheetCloseBtn")
};

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getLocalIsoDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseIsoParts(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return { year: y, month: m, day: d };
}

function t(hi, en) {
  if (state.lang === "hi") return hi || en || "";
  if (state.lang === "en") return en || hi || "";
  if (hi && en && hi !== en) return `${hi} · ${en}`;
  return hi || en || "";
}

function formatShortDate(iso) {
  const { day, month } = parseIsoParts(iso);
  return `${day} ${MONTHS_EN[month - 1]}`;
}

function formatDateLabel(iso) {
  const { year, month, day } = parseIsoParts(iso);
  if (state.lang === "hi") return `${day} ${MONTHS_HI[month - 1]} ${year}`;
  if (state.lang === "en") return `${day} ${MONTHS_FULL_EN[month - 1]} ${year}`;
  return `${day} ${MONTHS_EN[month - 1]} ${year}`;
}

function pageImagePath(pdfPage) {
  return `./assets/pages/page-${String(pdfPage).padStart(2, "0")}.jpg`;
}

function indexCalendarData(data) {
  state.data = data;
  state.flatDays = [];
  state.byDate = new Map();

  for (const paksha of data.pakshas) {
    for (const day of paksha.days) {
      day.paksha = paksha;
      state.flatDays.push(day);
      if (!state.byDate.has(day.date)) {
        state.byDate.set(day.date, []);
      }
      state.byDate.get(day.date).push(day);
    }
  }

  const todayIso = getLocalIsoDate();
  const match = state.byDate.get(todayIso);
  if (match && match.length) {
    state.todayEntry = match[match.length - 1];
    state.currentPakshaId = state.todayEntry.paksha.id;
  } else {
    state.todayEntry = state.flatDays[0] || null;
    state.currentPakshaId = 1;
  }

  applyUrlCustomization();
}

function applyUrlCustomization() {
  if (typeof window === "undefined" || !window.location || !window.location.search) return;
  try {
    const params = new URLSearchParams(window.location.search);
    const langParam = params.get("lang");
    if (langParam && ["both", "hi", "en"].includes(langParam)) {
      state.lang = langParam;
    }

    const fromParam = (params.get("from") || "").trim().slice(0, 40);
    if (fromParam) {
      state.sharedBy = fromParam;
    }

    const dateParam = (params.get("date") || "").trim();
    if (dateParam && state.byDate.has(dateParam)) {
      const list = state.byDate.get(dateParam);
      state.focusDate = dateParam;
      state.focusPakshaId = list[list.length - 1].paksha.id;
    }

    const pageParam = Number(params.get("page"));
    if (Number.isInteger(pageParam) && pageParam >= 1 && pageParam <= 26) {
      state.focusPakshaId = pageParam;
    }
  } catch (_) {}
}

function updateChromeText() {
  els.brandTitle.textContent =
    state.lang === "en" ? "Vishwasagar Hindu Panchang ®" : "विश्वसागर हिन्दू पंचांग ®";
  els.brandSub.textContent =
    state.lang === "en"
      ? "Vikram Samvat 2083 • All 26 PDF Pages"
      : state.lang === "hi"
        ? "विक्रम संवत 2083 • सभी 26 PDF पृष्ठ"
        : "विक्रम संवत 2083 • 26 Pages (PDF)";

  els.jumpTodayLabel.textContent = t(`पृष्ठ ${state.currentPakshaId}`, `Pg ${state.currentPakshaId} (Today)`);
  els.topWaLabel.textContent = t("शेयर", "Share");
  els.installLabel.textContent = t("ऐप / APK", "App / APK");

  const isNativeAndroid = Boolean(window.AndroidBridge) || location.hostname === "appassets.androidplatform.net";
  els.installBtn.classList.toggle("hidden", isNativeAndroid);

  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.lang === state.lang);
  });
}

function buildIcsEvent(entry) {
  const dt = entry.date.replace(/-/g, "");
  const nextDateObj = new Date(`${entry.date}T00:00:00`);
  nextDateObj.setDate(nextDateObj.getDate() + 1);
  const dtEnd = getLocalIsoDate(nextDateObj).replace(/-/g, "");
  const titles = (entry.festivals || []).map((x) => t(x.hi, x.en)).join(", ");
  const summary = titles
    ? `${entry.paksha.titleHi} ${entry.tithiHi} — ${titles}`
    : `${entry.paksha.titleHi} ${entry.tithiHi} (${entry.paksha.titleEn})`;

  return [
    "BEGIN:VEVENT",
    `UID:vs2083-${entry.date}-${entry.paksha.id}@vishwasagarpanchang`,
    `DTSTART;VALUE=DATE:${dt}`,
    `DTEND;VALUE=DATE:${dtEnd}`,
    `SUMMARY:${summary.replace(/\n/g, " ")}`,
    `DESCRIPTION:विश्वसागर हिन्दू पंचांग 2083 | ${entry.paksha.titleHi} (${entry.paksha.titleEn}) | तिथि ${entry.tithiNumber} (${entry.tithiHi})`,
    "END:VEVENT"
  ].join("\r\n");
}

function downloadIcs(entries, filename) {
  const calLines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Vishwasagar Hindu Panchang//Vikram Samvat 2083//HI",
    "CALSCALE:GREGORIAN",
    ...entries.map(buildIcsEvent),
    "END:VCALENDAR"
  ];
  const icsText = calLines.join("\r\n");
  if (window.AndroidBridge && typeof window.AndroidBridge.saveIcsFile === "function") {
    window.AndroidBridge.saveIcsFile(filename, icsText);
    return;
  }
  const blob = new Blob([icsText], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function openPakshaSheet(pakshaId) {
  const paksha = state.data.pakshas.find((p) => p.id === pakshaId);
  if (!paksha) return;

  els.sheetEyebrow.textContent = `PDF Page ${paksha.pdfPage}/26 • ${formatShortDate(paksha.startDate)} – ${formatDateLabel(paksha.endDate)}`;
  els.sheetTitle.textContent = t(paksha.titleHi, paksha.titleEn);

  const rowsHtml = paksha.days
    .map((d) => {
      const wd = state.data.meta.weekdays[d.weekdayIndex];
      const fests = (d.festivals || []).map((f) => t(f.hi, f.en)).join(" • ");
      return `
        <div class="sheet-day-row">
          <div class="sheet-day-row__left">
            <div class="sheet-tithi-box">
              <strong>${escapeHtml(d.tithiNumber)}</strong>
              <span>${escapeHtml(formatShortDate(d.date))}</span>
            </div>
            <div>
              <div class="sheet-day-row__title">${escapeHtml(d.tithiHi)}${fests ? ` — ${escapeHtml(fests)}` : ""}</div>
              <div class="sheet-day-row__sub">${escapeHtml(t(wd.hi, wd.en))}${d.note ? ` • ${escapeHtml(d.note)}` : ""}</div>
            </div>
          </div>
          <button type="button" class="btn-mini" data-day-ics="${d.date}">📥 .ics</button>
        </div>
      `;
    })
    .join("");

  els.sheetBody.innerHTML = `
    <button type="button" class="btn btn-accent" id="sheetAllIcsBtn">
      📆 ${escapeHtml(t(`पूरा पृष्ठ ${paksha.pdfPage} कैलेंडर में जोड़ें (.ics)`, `Add All Dates on Page ${paksha.pdfPage} (.ics)`))}
    </button>
    ${rowsHtml}
  `;

  document.getElementById("sheetAllIcsBtn").addEventListener("click", () => {
    downloadIcs(paksha.days, `vishwasagar-2083-page-${paksha.pdfPage}.ics`);
  });

  els.sheetBody.querySelectorAll("[data-day-ics]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dayObj = paksha.days.find((x) => x.date === btn.dataset.dayIcs);
      if (dayObj) downloadIcs([dayObj], `panchang-${dayObj.date}.ics`);
    });
  });

  els.sheetBackdrop.classList.remove("hidden");
  els.sheetBackdrop.setAttribute("aria-hidden", "false");
}

function closeSheet() {
  els.sheetBackdrop.classList.add("hidden");
  els.sheetBackdrop.setAttribute("aria-hidden", "true");
}

function openAppDownloadSheet() {
  els.sheetEyebrow.textContent = t("Android ऐप डाउनलोड एवं इंस्टॉल", "Android App Download & Install");
  els.sheetTitle.textContent = t("विश्वसागर हिन्दू पंचांग 2083 ऐप", "Vishwasagar Panchang 2083 App");

  const apkUrl = "./downloads/Vishwasagar-Panchang-2083.apk";
  const actionsFallbackUrl = "https://github.com/sujayv27/panchang-2083/actions/workflows/android-apk.yml";
  const hasPwaPrompt = Boolean(state.deferredInstallPrompt);

  els.sheetBody.innerHTML = `
    <div class="sheet-day-row" style="flex-direction:column;align-items:stretch;gap:10px;">
      <div>
        <div class="sheet-day-row__title">🤖 ${escapeHtml(t("Android APK डाउनलोड करें (ऑफ़लाइन ऐप)", "Download Android APK (Offline Native App)"))}</div>
        <div class="sheet-day-row__sub" style="margin-top:3px;">
          ${escapeHtml(t("सभी 26 पंचांग पृष्ठ व कैलेंडर .ics सुविधा सहित सीधा Android APK। इंस्टॉल करते समय 'Install unknown apps' अनुमति दें।", "Standalone offline APK with all 26 Panchang PDF pages and native Calendar export. Allow 'Install unknown apps' if prompted by Android."))}
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <a
          class="btn btn-accent"
          id="directApkLink"
          href="${apkUrl}"
          download="Vishwasagar-Panchang-2083.apk"
          style="text-decoration:none;text-align:center;flex:1;"
        >
          ⬇️ ${escapeHtml(t("APK डाउनलोड करें", "Download APK"))}
        </a>
        <a
          class="btn"
          href="${actionsFallbackUrl}"
          target="_blank"
          rel="noopener noreferrer"
          style="text-decoration:none;text-align:center;"
        >
          ⚙️ ${escapeHtml(t("GitHub Actions APK", "GitHub Actions"))}
        </a>
      </div>
      <div class="sheet-day-row__sub" id="apkStatusNote"></div>
    </div>

    <div class="sheet-day-row" style="flex-direction:column;align-items:stretch;gap:10px;">
      <div>
        <div class="sheet-day-row__title">🌐 ${escapeHtml(t("ब्राउज़र से 1-Tap होम स्क्रीन इंस्टॉल (PWA)", "1-Tap Browser Home Screen Install (PWA)"))}</div>
        <div class="sheet-day-row__sub" style="margin-top:3px;">
          ${escapeHtml(t("Android Chrome में बिना APK डाउनलोड किए ऑफ़लाइन होम स्क्रीन ऐप के रूप में जोड़ें (⋮ → Add to Home screen / Install app)।", "Install directly from Android Chrome for offline full-screen use without sideloading an APK (Chrome ⋮ → Add to Home screen / Install app)."))}
        </div>
      </div>
      ${hasPwaPrompt ? `<button type="button" class="btn btn-accent" id="triggerPwaInstallBtn">📲 ${escapeHtml(t("अभी होम स्क्रीन पर जोड़ें", "Install to Home Screen Now"))}</button>` : ""}
    </div>
  `;

  const noteEl = document.getElementById("apkStatusNote");
  if (typeof fetch === "function") {
    fetch(apkUrl, { method: "HEAD" })
      .then((res) => {
        if (!noteEl) return;
        if (res.ok) {
          noteEl.textContent = "✅ " + t("सीधा APK डाउनलोड उपलब्ध है।", "Direct APK download ready on this site.");
        } else {
          noteEl.textContent = "ℹ️ " + t("स्थानीय/गैर-डिप्लॉयड दृश्य: GitHub Pages पर डिप्लॉय होने के बाद सीधा APK यहाँ उपलब्ध होगा; तब तक GitHub Actions से डाउनलोड करें।", "Direct APK link becomes active once deployed on GitHub Pages; until then use the GitHub Actions button.");
        }
      })
      .catch(() => {});
  }

  document.getElementById("triggerPwaInstallBtn")?.addEventListener("click", async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    closeSheet();
  });

  els.sheetBackdrop.classList.remove("hidden");
  els.sheetBackdrop.setAttribute("aria-hidden", "false");
}

function openLightbox(index) {
  state.lightboxIndex = index;
  if (index === 26) {
    els.lightboxTitle.textContent = t("मुख्य आवरण पृष्ठ • विक्रम संवत 2083", "Cover Page • Vikram Samvat 2083");
    els.lightboxImg.src = "./assets/pages/cover.jpg";
    els.lightboxImg.alt = "Vishwasagar Hindu Panchang 2083 Cover";
  } else {
    const p = state.data.pakshas[index];
    if (!p) return;
    els.lightboxTitle.textContent = `Page ${p.pdfPage}/26 • ${t(p.titleHi, p.titleEn)} (${formatShortDate(p.startDate)} – ${formatShortDate(p.endDate)})`;
    els.lightboxImg.src = pageImagePath(p.pdfPage);
    els.lightboxImg.alt = `${p.titleEn} PDF Page ${p.pdfPage}`;
  }
  els.lightboxBackdrop.classList.remove("hidden");
  els.lightboxBackdrop.setAttribute("aria-hidden", "false");
}

function closeLightbox() {
  els.lightboxBackdrop.classList.add("hidden");
  els.lightboxBackdrop.setAttribute("aria-hidden", "true");
}

function openWhatsAppShareSheet(defaultPageId = null) {
  const initialPage = defaultPageId || state.focusPakshaId || state.currentPakshaId || "";
  const savedSender = safeGetStorage("panchang_sender_name", "");

  els.sheetEyebrow.textContent = t("WhatsApp पर मोबाइल लिंक भेजें", "Send Mobile Link on WhatsApp");
  els.sheetTitle.textContent = t("कस्टम पंचांग लिंक बनाएं", "Share Customized Panchang Link");

  const pageOptions = [
    `<option value="">${escapeHtml(t("सभी 26 पृष्ठ (पूरा पंचांग)", "All 26 Pages (Full Calendar)"))}</option>`,
    ...state.data.pakshas.map(
      (p) => `<option value="${p.id}" ${Number(initialPage) === p.id ? "selected" : ""}>${p.pdfPage}. ${escapeHtml(t(p.titleHi, p.titleEn))} (${escapeHtml(formatShortDate(p.startDate))})</option>`
    )
  ].join("");

  els.sheetBody.innerHTML = `
    <div class="sheet-day-row" style="flex-direction:column;align-items:stretch;gap:10px;">
      <label style="font-size:12.5px;font-weight:700;color:var(--primary-deep);">
        ${escapeHtml(t("आपका नाम (वैकल्पिक — खुलने पर दिखेगा)", "Your Name (optional — shown as greeting on mobile)"))}
        <input type="text" id="waSenderInput" class="search-input" style="margin-top:4px;width:100%;" placeholder="${escapeHtml(t("जैसे: सुजय विश्वकर्मा", "e.g. Sujay"))}" value="${escapeHtml(savedSender)}" />
      </label>

      <label style="font-size:12.5px;font-weight:700;color:var(--primary-deep);">
        ${escapeHtml(t("कौन-सा पृष्ठ खोलें?", "Which page should open directly?"))}
        <select id="waPageSelect" class="search-input" style="margin-top:4px;width:100%;">
          ${pageOptions}
        </select>
      </label>

      <div style="background:var(--bg-soft);border:1px solid var(--border);border-radius:10px;padding:8px 10px;font-size:11.5px;word-break:break-all;">
        <strong style="color:var(--primary-deep);">${escapeHtml(t("लिंक पूर्वावलोकन:", "Link Preview:"))}</strong>
        <div id="waUrlPreview" style="margin-top:2px;color:var(--ink-muted);"></div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <a id="waSendAnchor" class="btn-wa" href="#" target="_blank" rel="noopener noreferrer" style="flex:1;justify-content:center;text-decoration:none;">
          📤 ${escapeHtml(t("WhatsApp पर भेजें", "Send on WhatsApp"))}
        </a>
        <button type="button" class="btn" id="waCopyBtn">
          📋 ${escapeHtml(t("कॉपी करें", "Copy"))}
        </button>
      </div>
      <div id="waCopyStatus" class="sheet-day-row__sub"></div>
    </div>
  `;

  const senderEl = document.getElementById("waSenderInput");
  const pageEl = document.getElementById("waPageSelect");
  const urlPreviewEl = document.getElementById("waUrlPreview");
  const waAnchorEl = document.getElementById("waSendAnchor");
  const copyBtnEl = document.getElementById("waCopyBtn");
  const statusEl = document.getElementById("waCopyStatus");

  function computeShareUrl() {
    const base =
      typeof window !== "undefined" && window.location && window.location.protocol.startsWith("http") && window.location.hostname !== "appassets.androidplatform.net"
        ? `${window.location.origin}${window.location.pathname}`
        : "https://sujayv27.github.io/panchang-2083/";
    const params = new URLSearchParams();
    const pid = pageEl.value;
    const from = senderEl.value.trim();
    if (pid) params.set("page", pid);
    if (state.lang !== "both") params.set("lang", state.lang);
    if (from) params.set("from", from);
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  }

  function refreshShareTargets() {
    const from = senderEl.value.trim();
    safeSetStorage("panchang_sender_name", from);
    const link = computeShareUrl();
    urlPreviewEl.textContent = link;
    const selectedPaksha = state.data.pakshas.find((p) => String(p.id) === pageEl.value);
    const prefix = from ? `${from} की ओर से ` : "";
    const focusNote = selectedPaksha
      ? ` (${selectedPaksha.titleHi} • पृष्ठ ${selectedPaksha.pdfPage})`
      : " (सभी 26 पृष्ठ)";
    const msg = `🙏 ${prefix}ॐ विश्वसागर हिन्दू पंचांग 2083${focusNote}\nमोबाइल पर देखने या ऑफ़लाइन इंस्टॉल करने के लिए खोलें:\n${link}`;
    waAnchorEl.href = `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }

  senderEl.addEventListener("input", refreshShareTargets);
  pageEl.addEventListener("change", refreshShareTargets);

  waAnchorEl.addEventListener("click", (e) => {
    const link = computeShareUrl();
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      e.preventDefault();
      navigator.share({
        title: "विश्वसागर हिन्दू पंचांग 2083",
        text: "ॐ विश्वसागर हिन्दू पंचांग विक्रम संवत 2083 — मोबाइल पर देखें:",
        url: link
      }).catch(() => {});
    }
  });

  copyBtnEl.addEventListener("click", async () => {
    const link = computeShareUrl();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(link);
        statusEl.textContent = "✅ " + t("लिंक कॉपी हो गया!", "Link copied!");
      }
    } catch (_) {}
  });

  refreshShareTargets();
  els.sheetBackdrop.classList.remove("hidden");
  els.sheetBackdrop.setAttribute("aria-hidden", "false");
}

function getSearchHitsHtml() {
  const q = state.searchQuery.trim().toLowerCase();
  if (!q) return "";
  const hits = state.flatDays
    .filter((d) => {
      const hay = [
        d.date,
        formatShortDate(d.date),
        d.tithiHi,
        d.paksha.titleHi,
        d.paksha.titleEn,
        ...(d.festivals || []).flatMap((f) => [f.hi, f.en || ""])
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    })
    .slice(0, 12);

  if (!hits.length) {
    return `<div class="search-results"><span style="font-size:12px;color:var(--ink-muted);">${escapeHtml(t("कोई परिणाम नहीं मिला", "No matches found"))}</span></div>`;
  }

  return `
    <div class="search-results">
      ${hits
        .map((d) => {
          const label = (d.festivals && d.festivals.length) ? t(d.festivals[0].hi, d.festivals[0].en) : d.tithiHi;
          return `
            <button type="button" class="search-hit" data-hit-paksha="${d.paksha.id}">
              Pg ${d.paksha.pdfPage}: ${escapeHtml(d.tithiNumber)} (${escapeHtml(formatShortDate(d.date))}) — ${escapeHtml(label)}
            </button>`;
        })
        .join("")}
    </div>
  `;
}

function renderSinglePageApp() {
  updateChromeText();
  const pakshas = state.data.pakshas;

  const stripHtml = pakshas
    .map(
      (p) => `
      <button type="button" class="strip-pill ${p.pakshaEn === "Shukla" ? "strip-pill--shukla" : "strip-pill--krishna"} ${p.id === state.currentPakshaId ? "is-active" : ""} ${p.isAdhikMaas ? "is-adhik" : ""}" data-jump-page="${p.id}">
        ${p.pdfPage}. ${escapeHtml(state.lang === "en" ? p.titleEn : p.titleHi)}
      </button>`
    )
    .join("");

  const pagesHtml = pakshas
    .map((p, idx) => {
      const isCurrent = p.id === state.currentPakshaId;
      const isFocused = state.focusPakshaId && p.id === state.focusPakshaId;
      return `
        <article class="pdf-page-card ${isCurrent ? "pdf-page-card--current" : ""} ${isFocused ? "pdf-page-card--focused" : ""}" id="pdf-page-${p.id}">
          <button type="button" class="pdf-page-card__img-btn" data-zoom-idx="${idx}" aria-label="Zoom PDF Page ${p.pdfPage}">
            <img
              class="pdf-page-card__img"
              src="${pageImagePath(p.pdfPage)}"
              alt="${escapeHtml(p.titleHi)} (${escapeHtml(p.titleEn)}) - Page ${p.pdfPage}"
              ${idx > 1 && !isFocused ? 'loading="lazy"' : ""}
              decoding="async"
            />
          </button>
          <div class="pdf-page-card__bar">
            <div class="pdf-page-card__meta">
              <span class="page-tag">Pg ${p.pdfPage}/26</span>
              ${isCurrent ? `<span class="page-tag page-tag--current">${escapeHtml(t("वर्तमान पक्ष", "Current"))}</span>` : ""}
              ${p.isAdhikMaas ? `<span class="page-tag page-tag--adhik">${escapeHtml(t("अधिक मास", "Adhika Maas"))}</span>` : ""}
              <span>${escapeHtml(t(p.titleHi, p.titleEn))}</span>
              <span style="color:var(--ink-muted);font-weight:600;">(${escapeHtml(formatShortDate(p.startDate))} – ${escapeHtml(formatDateLabel(p.endDate))})</span>
            </div>
            <div class="pdf-page-card__actions">
              <button type="button" class="btn-mini" data-zoom-idx="${idx}">🔍 ${escapeHtml(t("ज़ूम", "Zoom"))}</button>
              <button type="button" class="btn-mini" data-wa-page="${p.id}">📤 ${escapeHtml(t("शेयर", "Share"))}</button>
              <button type="button" class="btn-mini btn-mini--accent" data-sheet-paksha="${p.id}">📅 ${escapeHtml(t("तिथियाँ व .ics", "Dates & .ics"))}</button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  const sharedBannerHtml = state.sharedBy
    ? `
    <section class="shared-banner">
      <div>
        <div class="shared-banner__text">🙏 ${escapeHtml(t(`${state.sharedBy} ने आपके साथ पंचांग 2083 साझा किया है`, `Shared with you by ${state.sharedBy}`))}</div>
        <div class="shared-banner__sub">${escapeHtml(t("टैप करके ज़ूम करें या फ़ोन पर ऑफ़लाइन सेव करें", "Tap any page to zoom or install offline on mobile"))}</div>
      </div>
      <button type="button" class="btn-mini" id="dismissSharedBtn">✕</button>
    </section>`
    : "";

  const todayEntry = state.todayEntry;
  const todayFests = todayEntry && todayEntry.festivals && todayEntry.festivals.length
    ? " • " + todayEntry.festivals.map((f) => t(f.hi, f.en)).join(", ")
    : "";
  const todayStripHtml = todayEntry
    ? `
    <section class="mobile-today-strip">
      <div>
        <div class="mobile-today-strip__info">🪔 ${escapeHtml(t("आज", "Today"))}: ${escapeHtml(t(todayEntry.paksha.titleHi, todayEntry.paksha.titleEn))} ${escapeHtml(todayEntry.tithiNumber)} (${escapeHtml(todayEntry.tithiHi)})${escapeHtml(todayFests)}</div>
        <div class="mobile-today-strip__sub">${escapeHtml(formatDateLabel(todayEntry.date))} • ${escapeHtml(t(`पृष्ठ ${todayEntry.paksha.pdfPage}`, `Page ${todayEntry.paksha.pdfPage}`))}</div>
      </div>
      <button type="button" class="btn-wa" id="openWaShareBtn">
        📤 ${escapeHtml(t("WhatsApp पर भेजें", "Share on WhatsApp"))}
      </button>
    </section>`
    : "";

  els.main.innerHTML = `
    ${sharedBannerHtml}
    ${todayStripHtml}
    <section class="toolbar-panel">
      <div class="search-row">
        <input
          type="search"
          class="search-input"
          id="quickSearchInput"
          placeholder="${escapeHtml(t("पर्व, तिथि या तारीख़ खोजें (जैसे Diwali, होली, एकादशी, 19 Mar)…", "Jump to festival, tithi, or date (Diwali, Holi, Ekadashi, 19 Mar)…"))}"
          value="${escapeHtml(state.searchQuery)}"
        />
        <button type="button" class="btn-cover" id="openCoverBtn">📖 ${escapeHtml(t("आवरण", "Cover"))}</button>
      </div>
      <div id="searchResultsWrap">${getSearchHitsHtml()}</div>
      <div class="paksha-strip">${stripHtml}</div>
    </section>

    <section class="pdf-pages-stack">
      ${pagesHtml}
    </section>
  `;

  const searchInput = document.getElementById("quickSearchInput");
  searchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    document.getElementById("searchResultsWrap").innerHTML = getSearchHitsHtml();
    bindSearchHits();
  });

  function bindSearchHits() {
    els.main.querySelectorAll("[data-hit-paksha]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = Number(btn.dataset.hitPaksha);
        document.getElementById(`pdf-page-${pid}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }
  bindSearchHits();

  document.getElementById("openCoverBtn").addEventListener("click", () => openLightbox(26));

  els.main.querySelectorAll("[data-jump-page]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pid = Number(btn.dataset.jumpPage);
      els.main.querySelectorAll("[data-jump-page]").forEach((x) => x.classList.remove("is-active"));
      btn.classList.add("is-active");
      document.getElementById(`pdf-page-${pid}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  els.main.querySelectorAll("[data-zoom-idx]").forEach((btn) => {
    btn.addEventListener("click", () => openLightbox(Number(btn.dataset.zoomIdx)));
  });

  document.getElementById("dismissSharedBtn")?.addEventListener("click", () => {
    state.sharedBy = "";
    renderSinglePageApp();
  });

  document.getElementById("openWaShareBtn")?.addEventListener("click", () => openWhatsAppShareSheet());

  els.main.querySelectorAll("[data-wa-page]").forEach((btn) => {
    btn.addEventListener("click", () => openWhatsAppShareSheet(Number(btn.dataset.waPage)));
  });

  els.main.querySelectorAll("[data-sheet-paksha]").forEach((btn) => {
    btn.addEventListener("click", () => openPakshaSheet(Number(btn.dataset.sheetPaksha)));
  });
}

function setupGlobalEvents() {
  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.lang = btn.dataset.lang;
      safeSetStorage("panchang_lang", state.lang);
      if (state.data) renderSinglePageApp();
    });
  });

  els.topWaBtn?.addEventListener("click", () => openWhatsAppShareSheet());

  els.jumpTodayBtn.addEventListener("click", () => {
    document.getElementById(`pdf-page-${state.currentPakshaId}`)?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  });

  els.sheetCloseBtn.addEventListener("click", closeSheet);
  els.sheetBackdrop.addEventListener("click", (e) => {
    if (e.target === els.sheetBackdrop) closeSheet();
  });

  els.lbCloseBtn.addEventListener("click", closeLightbox);
  els.lbPrevBtn.addEventListener("click", () => {
    if (state.lightboxIndex === 26) openLightbox(25);
    else if (state.lightboxIndex > 0) openLightbox(state.lightboxIndex - 1);
  });
  els.lbNextBtn.addEventListener("click", () => {
    if (state.lightboxIndex >= 0 && state.lightboxIndex < 25) openLightbox(state.lightboxIndex + 1);
    else if (state.lightboxIndex === 25) openLightbox(26);
  });

  let touchStartX = 0;
  els.lightboxBackdrop.addEventListener("touchstart", (e) => {
    if (e.touches && e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
    }
  }, { passive: true });
  els.lightboxBackdrop.addEventListener("touchend", (e) => {
    if (!e.changedTouches || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 55) {
      if (dx < 0) els.lbNextBtn.click();
      else els.lbPrevBtn.click();
    }
  }, { passive: true });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeSheet();
      closeLightbox();
    } else if (!els.lightboxBackdrop.classList.contains("hidden")) {
      if (e.key === "ArrowLeft") els.lbPrevBtn.click();
      if (e.key === "ArrowRight") els.lbNextBtn.click();
    }
  });

  window.__handleAndroidBack = () => {
    if (!els.lightboxBackdrop.classList.contains("hidden")) {
      closeLightbox();
      return "handled";
    }
    if (!els.sheetBackdrop.classList.contains("hidden")) {
      closeSheet();
      return "handled";
    }
    return "none";
  };

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
  });

  els.installBtn.addEventListener("click", openAppDownloadSheet);
}

async function init() {
  setupGlobalEvents();

  if ("serviceWorker" in navigator && location.hostname !== "appassets.androidplatform.net") {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  try {
    const res = await fetch("./data/panchang_2083.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    indexCalendarData(data);
    renderSinglePageApp();
    if (state.focusPakshaId) {
      document.getElementById(`pdf-page-${state.focusPakshaId}`)?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }
  } catch (err) {
    els.main.innerHTML = `
      <div class="empty-state">
        <strong>डेटा लोड नहीं हो सका / Failed to load Panchang data</strong>
        <p>${escapeHtml(err.message)}</p>
      </div>
    `;
  }
}

init();
