(function () {
  "use strict";

  const baseCfg = window.DEFAULT_HOTEL_CONFIG;
  if (!baseCfg) return;

  function loadEffectiveConfig() {
    try {
      const raw = localStorage.getItem(window.PINE_STORAGE_KEY);
      if (!raw) return structuredCloneSafe(baseCfg);
      const saved = JSON.parse(raw);
      return {
        ...baseCfg,
        ...saved,
        socials: { ...baseCfg.socials, ...(saved.socials || {}) },
        maps: { ...baseCfg.maps, ...(saved.maps || {}) },
        rooms: Array.isArray(saved.rooms) && saved.rooms.length ? saved.rooms : baseCfg.rooms
      };
    } catch {
      return structuredCloneSafe(baseCfg);
    }
  }

  function structuredCloneSafe(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function mergeConfig(base, remote) {
    return {
      ...base,
      ...remote,
      socials: { ...base.socials, ...(remote.socials || {}) },
      maps: { ...base.maps, ...(remote.maps || {}) },
      rooms: Array.isArray(remote.rooms) && remote.rooms.length ? remote.rooms : base.rooms
    };
  }

  let cfg = loadEffectiveConfig();

  const state = {
    heroIndex: 0,
    galleryIndex: 0,
    roomFilter: "all"
  };

  /* --------------------------------------------------------------------------
     WhatsApp & Price Helpers
     -------------------------------------------------------------------------- */
  function formatPrice(amount) {
    const num = Number(amount) || 0;
    return `${cfg.currencyLabel || "GHC"} ${num.toLocaleString("en-US")}`;
  }

  function buildWhatsAppUrl(text) {
    const cleanPhone = String(cfg.whatsappNumber || "").replace(/\D/g, "");
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* --------------------------------------------------------------------------
     Branding & Direct WhatsApp Links
     -------------------------------------------------------------------------- */
  function initBrandingAndLinks() {
    document.querySelectorAll(".js-hotel-name").forEach((el) => {
      el.textContent = (cfg.hotelName || "Pine Hotel").toUpperCase();
    });
    document.querySelectorAll(".js-hotel-name-plain, .js-hotel-title").forEach((el) => {
      el.textContent = cfg.hotelName || "Pine Hotel";
    });
    document.querySelectorAll(".js-address-full").forEach((el) => {
      el.textContent = cfg.address || "Pine Hotel, Kissi, Central Region, Ghana";
    });
    document.querySelectorAll(".js-checkout-time").forEach((el) => {
      el.textContent = cfg.checkOutTime || "12:00 PM";
    });

    // Google Maps embed & share links
    const mapFrame = document.getElementById("googleMapFrame");
    if (mapFrame && cfg.maps?.embedUrl) {
      mapFrame.src = cfg.maps.embedUrl;
    }
    const shareUrl = cfg.maps?.shareUrl || "https://www.google.com/maps/search/?api=1&query=Kissi+Central+Region+Ghana";
    document.querySelectorAll(".js-maps-share").forEach((link) => {
      link.setAttribute("href", shareUrl);
    });

    const locPhone = document.getElementById("locationPhoneLink");
    const footerWa = document.getElementById("footerWhatsapp");
    const footerEmail = document.getElementById("footerEmail");
    const footerYear = document.getElementById("footerYear");
    if (locPhone) locPhone.textContent = cfg.whatsappDisplay || cfg.whatsappNumber;
    if (footerWa) footerWa.textContent = cfg.whatsappDisplay || cfg.whatsappNumber;
    if (footerEmail) footerEmail.textContent = cfg.email || "info@pinehotel.com";
    if (footerYear) footerYear.textContent = String(new Date().getFullYear());

    // Lowest room rate display
    const rates = cfg.rooms.map((r) => Number(r.rate) || 0).filter((n) => n > 0);
    const lowest = rates.length ? Math.min(...rates) : 450;
    const lowestEl = document.getElementById("roomsLowestRate");
    if (lowestEl) lowestEl.textContent = formatPrice(lowest);
    document.querySelectorAll(".js-lowest-rate-inline").forEach((el) => {
      el.textContent = formatPrice(lowest);
    });

    // Attach direct WhatsApp links everywhere
    document.querySelectorAll(".js-direct-whatsapp").forEach((link) => {
      const customText = link.dataset.waText ||
        `Hello ${cfg.hotelName}, I would like to book a room. Please share availability.`;
      link.setAttribute("href", buildWhatsAppUrl(customText));
    });
  }

  /* --------------------------------------------------------------------------
     Hero Carousel
     -------------------------------------------------------------------------- */
  function initHeroCarousel() {
    const slides = Array.from(document.querySelectorAll(".hero-slide"));
    const dots = Array.from(document.querySelectorAll(".hero-dot"));
    if (!slides.length) return;

    function showSlide(idx) {
      state.heroIndex = (idx + slides.length) % slides.length;
      slides.forEach((s, i) => s.classList.toggle("active", i === state.heroIndex));
      dots.forEach((d, i) => d.classList.toggle("active", i === state.heroIndex));
    }

    document.getElementById("heroPrev")?.addEventListener("click", () => showSlide(state.heroIndex - 1));
    document.getElementById("heroNext")?.addEventListener("click", () => showSlide(state.heroIndex + 1));
    dots.forEach((d) => {
      d.addEventListener("click", () => showSlide(Number(d.dataset.slide)));
    });

    let timer = setInterval(() => showSlide(state.heroIndex + 1), 5500);
    const heroEl = document.getElementById("hero");
    heroEl?.addEventListener("mouseenter", () => clearInterval(timer));
    heroEl?.addEventListener("mouseleave", () => {
      timer = setInterval(() => showSlide(state.heroIndex + 1), 5500);
    });
  }

  /* --------------------------------------------------------------------------
     Rooms & Suites Grid (GHC pricing + straight-to-WhatsApp buttons)
     -------------------------------------------------------------------------- */
  function renderRooms() {
    const grid = document.getElementById("roomsGrid");
    const counterEl = document.getElementById("roomsCounter");
    if (!grid) return;

    const filtered = state.roomFilter === "all"
      ? cfg.rooms
      : cfg.rooms.filter((r) => r.category === state.roomFilter);

    grid.innerHTML = filtered.map((room) => {
      const waMsg = `Hello ${cfg.hotelName}, I would like to book the ${room.title} (${formatPrice(room.rate)} / night). Please let me know availability.`;
      const waHref = buildWhatsAppUrl(waMsg);
      return `
        <article class="room-card" data-room-id="${escapeHtml(room.id)}">
          <div class="room-card__media">
            <img src="${escapeHtml(room.image)}" alt="${escapeHtml(room.title)}" loading="lazy" />
            <span class="room-card__badge">${escapeHtml(room.badge || "Room")}</span>
            <button type="button" class="room-card__expand" data-expand-room="${escapeHtml(room.id)}" aria-label="Expand photo for ${escapeHtml(room.title)}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="15 3 21 3 21 9"></polyline>
                <polyline points="9 21 3 21 3 15"></polyline>
                <line x1="21" y1="3" x2="14" y2="10"></line>
                <line x1="3" y1="21" x2="10" y2="14"></line>
              </svg>
            </button>
          </div>
          <div class="room-card__body">
            <h3 class="room-card__title">${escapeHtml(room.title)}</h3>
            <div class="room-card__meta">${escapeHtml(room.capacityLabel || "")}${room.size ? ` · ${escapeHtml(room.size)}` : ""}</div>
            <p class="room-card__desc">${escapeHtml(room.shortDesc || "")}</p>
            <div class="room-card__divider"></div>
            <div class="room-card__footer">
              <div class="room-card__price">
                <strong>${formatPrice(room.rate)}</strong>
                <span>/ night</span>
              </div>
              <div class="room-card__btns">
                <button type="button" class="btn btn-secondary btn-sm js-room-details" data-room-id="${escapeHtml(room.id)}">Details</button>
                <a href="${waHref}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Book</a>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join("");

    if (counterEl) {
      counterEl.textContent = `01 / ${String(filtered.length).padStart(2, "0")}`;
    }

    grid.querySelectorAll(".js-room-details").forEach((btn) => {
      btn.addEventListener("click", () => openRoomModal(btn.dataset.roomId));
    });
    grid.querySelectorAll("[data-expand-room]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const room = cfg.rooms.find((r) => r.id === btn.dataset.expandRoom);
        if (!room) return;
        const idx = cfg.gallery.findIndex((g) => g.src === room.image);
        openGalleryModal(idx >= 0 ? idx : 0, room);
      });
    });
  }

  function initRoomsControls() {
    document.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        document.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        state.roomFilter = pill.dataset.filter || "all";
        renderRooms();
      });
    });

    const grid = document.getElementById("roomsGrid");
    const counterEl = document.getElementById("roomsCounter");
    document.getElementById("roomsPrev")?.addEventListener("click", () => {
      grid?.scrollBy({ left: -360, behavior: "smooth" });
    });
    document.getElementById("roomsNext")?.addEventListener("click", () => {
      grid?.scrollBy({ left: 360, behavior: "smooth" });
    });
    grid?.addEventListener("scroll", () => {
      if (!counterEl) return;
      const cards = grid.querySelectorAll(".room-card");
      if (!cards.length) return;
      const cardWidth = cards[0].getBoundingClientRect().width + 20;
      const idx = Math.min(cards.length, Math.max(1, Math.round(grid.scrollLeft / cardWidth) + 1));
      counterEl.textContent = `${String(idx).padStart(2, "0")} / ${String(cards.length).padStart(2, "0")}`;
    });
  }

  /* --------------------------------------------------------------------------
     Offers Grid (Direct WhatsApp Links)
     -------------------------------------------------------------------------- */
  function renderOffers() {
    const grid = document.getElementById("offersGrid");
    if (!grid) return;

    grid.innerHTML = (cfg.offers || []).map((offer) => {
      const waHref = buildWhatsAppUrl(`Hello ${cfg.hotelName}, I am interested in the "${offer.title}" offer. Please share availability.`);
      return `
        <article class="offer-card">
          <img class="offer-card__img" src="${escapeHtml(offer.image)}" alt="${escapeHtml(offer.title)}" loading="lazy" />
          <div class="offer-card__body">
            <span class="offer-card__dates">${escapeHtml(offer.dates)}</span>
            <h3>${escapeHtml(offer.title)}</h3>
            <p>${escapeHtml(offer.description)}</p>
            <a href="${waHref}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm btn-block">
              Book on WhatsApp
            </a>
          </div>
        </article>
      `;
    }).join("");
  }

  /* --------------------------------------------------------------------------
     Guest Reviews + Leave a Review Form
     -------------------------------------------------------------------------- */
  function getStoredReviews() {
    try {
      const raw = localStorage.getItem(window.PINE_REVIEWS_KEY);
      const custom = raw ? JSON.parse(raw) : [];
      return Array.isArray(custom) ? [...custom, ...(cfg.defaultReviews || [])] : (cfg.defaultReviews || []);
    } catch {
      return cfg.defaultReviews || [];
    }
  }

  function saveCustomReview(review) {
    try {
      const raw = localStorage.getItem(window.PINE_REVIEWS_KEY);
      const custom = raw ? JSON.parse(raw) : [];
      const next = Array.isArray(custom) ? [review, ...custom] : [review];
      localStorage.setItem(window.PINE_REVIEWS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues
    }
  }

  function renderReviews() {
    const grid = document.getElementById("reviewsGrid");
    const avgEl = document.getElementById("avgRatingValue");
    const starsEl = document.getElementById("avgRatingStars");
    const countEl = document.getElementById("totalReviewsLabel");
    if (!grid) return;

    const reviews = getStoredReviews();
    const total = reviews.length;
    const avg = total
      ? (reviews.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) / total).toFixed(1)
      : "5.0";

    if (avgEl) avgEl.textContent = avg;
    if (starsEl) {
      const rounded = Math.round(Number(avg));
      starsEl.textContent = "★".repeat(rounded) + "☆".repeat(Math.max(0, 5 - rounded));
    }
    if (countEl) {
      countEl.textContent = `Based on ${total} guest ${total === 1 ? "review" : "reviews"}`;
    }

    grid.innerHTML = reviews.slice(0, 6).map((rev) => {
      const starsCount = Math.min(5, Math.max(1, Number(rev.rating) || 5));
      const stars = "★".repeat(starsCount) + "☆".repeat(5 - starsCount);
      return `
        <article class="review-card">
          <div class="review-card__top">
            <span class="stars">${stars}</span>
            <span class="review-date">${escapeHtml(rev.date || "Just now")}</span>
          </div>
          <h4>${escapeHtml(rev.title)}</h4>
          <p>"${escapeHtml(rev.comment)}"</p>
          <footer><strong>${escapeHtml(rev.name)}</strong> · Guest</footer>
        </article>
      `;
    }).join("");
  }

  function initReviewForm() {
    const form = document.getElementById("leaveReviewForm");
    const statusEl = document.getElementById("reviewStatusMsg");
    if (!form) return;

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("revName")?.value.trim();
      const rating = Number(document.getElementById("revRating")?.value || 5);
      const title = document.getElementById("revTitle")?.value.trim();
      const comment = document.getElementById("revComment")?.value.trim();

      if (!name || !title || !comment) return;

      saveCustomReview({
        id: `rev-${Date.now()}`,
        name,
        rating,
        title,
        comment,
        date: "Just now"
      });

      form.reset();
      renderReviews();

      if (statusEl) {
        statusEl.textContent = "Thank you! Your review has been posted.";
        statusEl.hidden = false;
        setTimeout(() => { statusEl.hidden = true; }, 4000);
      }
    });
  }

  /* --------------------------------------------------------------------------
     Social Media Section (TikTok, Instagram, Facebook, X, YouTube, WhatsApp)
     -------------------------------------------------------------------------- */
  function renderSocialMedia() {
    const grid = document.getElementById("socialGrid");
    if (!grid) return;

    const socials = cfg.socials || {};
    const platforms = [
      {
        key: "tiktok",
        label: "TikTok",
        handle: "Room tours & reels",
        url: socials.tiktok,
        icon: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.01-.07z"/></svg>'
      },
      {
        key: "instagram",
        label: "Instagram",
        handle: "Photos & promos",
        url: socials.instagram,
        icon: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>'
      },
      {
        key: "facebook",
        label: "Facebook",
        handle: "Events & updates",
        url: socials.facebook,
        icon: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>'
      },
      {
        key: "twitter",
        label: "X (Twitter)",
        handle: "Quick news",
        url: socials.twitter,
        icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>'
      },
      {
        key: "youtube",
        label: "YouTube",
        handle: "Property walkthroughs",
        url: socials.youtube,
        icon: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8zM9.6 15.6V8.4L15.8 12l-6.2 3.6z"/></svg>'
      },
      {
        key: "whatsapp",
        label: "WhatsApp",
        handle: cfg.whatsappDisplay || "Chat & Book Directly",
        url: buildWhatsAppUrl(`Hello ${cfg.hotelName}, I found you on your website and would like to inquire about a room.`),
        icon: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12.03 2C6.5 2 2 6.48 2 12c0 1.94.55 3.76 1.52 5.31L2 22l4.84-1.48A9.95 9.95 0 0 0 12.03 22c5.52 0 10-4.48 10-10S17.55 2 12.03 2zm5.82 14.2c-.25.7-1.43 1.34-1.99 1.42-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.29-4.91-4.32-5.06-4.52-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.85 2.08.92 2.23.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.53-.15.15-.31.31-.13.61.18.3.79 1.3 1.7 2.11 1.17 1.04 2.16 1.36 2.46 1.51.3.15.48.13.66-.08.18-.2.76-.89.96-1.19.2-.3.4-.25.67-.15.27.1 1.75.83 2.05.98.3.15.5.22.57.35.08.13.08.73-.17 1.43z"/></svg>'
      }
    ];

    const active = platforms.filter((p) => p.url && String(p.url).trim() !== "");

    grid.innerHTML = active.map((p) => `
      <a href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer" class="social-card">
        <span class="social-card__icon social-card__icon--${p.key}" aria-hidden="true">${p.icon}</span>
        <span class="social-card__info">
          <strong>${p.label}</strong>
          <small>${escapeHtml(p.handle)}</small>
        </span>
      </a>
    `).join("");
  }

  /* --------------------------------------------------------------------------
     Welcome Toggle, Accordions & Mobile Drawer
     -------------------------------------------------------------------------- */
  function initPageWidgets() {
    const moreText = document.getElementById("welcomeMoreText");
    const toggleBtn = document.getElementById("welcomeToggleBtn");
    if (moreText && toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        const isHidden = moreText.hidden;
        moreText.hidden = !isHidden;
        toggleBtn.textContent = isHidden ? "See Less" : "See More";
      });
    }

    document.querySelectorAll(".accordion-trigger").forEach((trigger) => {
      trigger.addEventListener("click", () => {
        const item = trigger.closest(".accordion-item");
        const panel = item?.querySelector(".accordion-panel");
        const sign = trigger.querySelector(".accordion-plus");
        if (!item || !panel) return;
        const willOpen = panel.hidden;
        panel.hidden = !willOpen;
        item.classList.toggle("open", willOpen);
        trigger.setAttribute("aria-expanded", String(willOpen));
        if (sign) sign.textContent = willOpen ? "−" : "+";
      });
    });

    const menuBtn = document.getElementById("mobileMenuBtn");
    const drawer = document.getElementById("mobileDrawer");
    if (menuBtn && drawer) {
      menuBtn.addEventListener("click", () => {
        const willOpen = drawer.hidden;
        drawer.hidden = !willOpen;
        menuBtn.setAttribute("aria-expanded", String(willOpen));
      });
      drawer.querySelectorAll("a").forEach((el) => {
        el.addEventListener("click", () => {
          drawer.hidden = true;
          menuBtn.setAttribute("aria-expanded", "false");
        });
      });
    }
  }

  /* --------------------------------------------------------------------------
     Modals: Room Details & Gallery Lightbox
     -------------------------------------------------------------------------- */
  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = true;
    if (document.querySelectorAll(".modal-backdrop:not([hidden])").length === 0) {
      document.body.style.overflow = "";
    }
  }

  function openRoomModal(roomId) {
    const room = cfg.rooms.find((r) => r.id === roomId);
    if (!room) return;

    document.getElementById("roomModalBadge").textContent = (room.badge || "ROOM").toUpperCase();
    document.getElementById("roomModalTitle").textContent = room.title;
    const img = document.getElementById("roomModalImg");
    img.src = room.image;
    img.alt = room.title;
    document.getElementById("roomModalMeta").textContent = [room.bedType, room.capacityLabel, room.size].filter(Boolean).join(" · ");
    document.getElementById("roomModalDesc").textContent = room.shortDesc || "";
    document.getElementById("roomModalPrice").textContent = formatPrice(room.rate);
    document.getElementById("roomModalAmenities").innerHTML = (room.amenities || [])
      .map((a) => `<li>${escapeHtml(a)}</li>`)
      .join("");

    const bookLink = document.getElementById("roomModalBookLink");
    if (bookLink) {
      const msg = `Hello ${cfg.hotelName}, I would like to book the ${room.title} (${formatPrice(room.rate)} / night). Please let me know availability.`;
      bookLink.setAttribute("href", buildWhatsAppUrl(msg));
    }

    openModal("roomModal");
  }

  function renderGallerySlide(customRoom) {
    const imgEl = document.getElementById("galleryImg");
    const capEl = document.getElementById("galleryCaptionText");
    const countEl = document.getElementById("galleryCounter");
    if (customRoom) {
      imgEl.src = customRoom.image;
      imgEl.alt = customRoom.title;
      capEl.textContent = `${customRoom.title} — ${formatPrice(customRoom.rate)} / night`;
      countEl.textContent = "Room Photo";
      return;
    }
    const item = (cfg.gallery || [])[state.galleryIndex];
    if (!item) return;
    imgEl.src = item.src;
    imgEl.alt = item.caption;
    capEl.textContent = item.caption;
    countEl.textContent = `${state.galleryIndex + 1} / ${cfg.gallery.length}`;
  }

  function openGalleryModal(startIdx = 0, customRoom = null) {
    state.galleryIndex = startIdx;
    renderGallerySlide(customRoom);
    openModal("galleryModal");
  }

  function initModals() {
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeModal(backdrop.id);
      });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.querySelectorAll(".modal-backdrop:not([hidden])").forEach((m) => closeModal(m.id));
      }
    });

    document.querySelectorAll(".js-open-gallery").forEach((btn) => {
      btn.addEventListener("click", () => openGalleryModal(0));
    });
    document.getElementById("galleryPrev")?.addEventListener("click", () => {
      state.galleryIndex = (state.galleryIndex - 1 + cfg.gallery.length) % cfg.gallery.length;
      renderGallerySlide();
    });
    document.getElementById("galleryNext")?.addEventListener("click", () => {
      state.galleryIndex = (state.galleryIndex + 1) % cfg.gallery.length;
      renderGallerySlide();
    });
  }

  async function syncRemoteConfig() {
    try {
      const resp = await fetch("/api/config", { cache: "no-store" });
      if (!resp.ok) return;
      const data = await resp.json();
      if (!data?.ok || !data.config) return;
      cfg = mergeConfig(structuredCloneSafe(baseCfg), data.config);
      initBrandingAndLinks();
      renderRooms();
      renderOffers();
      renderSocialMedia();
    } catch {
      // Offline or local file mode: keep local config
    }
  }

  /* --------------------------------------------------------------------------
     Boot
     -------------------------------------------------------------------------- */
  initBrandingAndLinks();
  initHeroCarousel();
  renderRooms();
  initRoomsControls();
  renderOffers();
  renderReviews();
  initReviewForm();
  renderSocialMedia();
  initPageWidgets();
  initModals();
  syncRemoteConfig();
})();
