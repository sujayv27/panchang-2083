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

const state = {
  data: null,
  flatDays: [],
  byDate: new Map(),
  lang: localStorage.getItem("panchang_lang") || "both",
  currentPakshaId: 1,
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
    state.currentPakshaId = match[match.length - 1].paksha.id;
  } else {
    state.currentPakshaId = 1;
  }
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
  els.installLabel.textContent = t("ऐप लगाएं", "Install");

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
      return `
        <article class="pdf-page-card ${isCurrent ? "pdf-page-card--current" : ""}" id="pdf-page-${p.id}">
          <button type="button" class="pdf-page-card__img-btn" data-zoom-idx="${idx}" aria-label="Zoom PDF Page ${p.pdfPage}">
            <img
              class="pdf-page-card__img"
              src="${pageImagePath(p.pdfPage)}"
              alt="${escapeHtml(p.titleHi)} (${escapeHtml(p.titleEn)}) - Page ${p.pdfPage}"
              ${idx > 1 ? 'loading="lazy"' : ""}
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
              <button type="button" class="btn-mini btn-mini--accent" data-sheet-paksha="${p.id}">📅 ${escapeHtml(t("तिथियाँ व .ics", "Dates & .ics"))}</button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  els.main.innerHTML = `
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

  els.main.querySelectorAll("[data-sheet-paksha]").forEach((btn) => {
    btn.addEventListener("click", () => openPakshaSheet(Number(btn.dataset.sheetPaksha)));
  });
}

function setupGlobalEvents() {
  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.lang = btn.dataset.lang;
      localStorage.setItem("panchang_lang", state.lang);
      if (state.data) renderSinglePageApp();
    });
  });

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
    els.installBtn.classList.remove("hidden");
  });

  els.installBtn.addEventListener("click", async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    els.installBtn.classList.add("hidden");
  });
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
