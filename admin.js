(function () {
  "use strict";

  const baseCfg = window.DEFAULT_HOTEL_CONFIG;
  if (!baseCfg) return;

  const ADMIN_SESSION_KEY = "pine_hotel_admin_unlocked_v1";
  const ADMIN_PIN_SESSION_KEY = "pine_hotel_admin_pin_v1";

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function mergeConfig(base, saved) {
    return {
      ...clone(base),
      ...saved,
      socials: { ...base.socials, ...(saved.socials || {}) },
      maps: { ...(base.maps || {}), ...(saved.maps || {}) },
      rooms: Array.isArray(saved.rooms) && saved.rooms.length ? saved.rooms : clone(base.rooms)
    };
  }

  function loadEditableConfig() {
    try {
      const raw = localStorage.getItem(window.PINE_STORAGE_KEY);
      if (!raw) return clone(baseCfg);
      return mergeConfig(baseCfg, JSON.parse(raw));
    } catch {
      return clone(baseCfg);
    }
  }

  let workingCfg = loadEditableConfig();

  function getActivePin() {
    try {
      const sessionPin = sessionStorage.getItem(ADMIN_PIN_SESSION_KEY);
      if (sessionPin) return sessionPin;
    } catch {
      // ignore
    }
    return String(workingCfg.adminPin || baseCfg.adminPin || "pine2026");
  }

  function setUnlocked(unlocked, verifiedPin = "") {
    const lockEl = document.getElementById("adminLockScreen");
    const appEl = document.getElementById("adminApp");
    if (lockEl) lockEl.hidden = unlocked;
    if (appEl) appEl.hidden = !unlocked;
    try {
      if (unlocked) {
        sessionStorage.setItem(ADMIN_SESSION_KEY, "1");
        if (verifiedPin) {
          sessionStorage.setItem(ADMIN_PIN_SESSION_KEY, verifiedPin);
        }
      } else {
        sessionStorage.removeItem(ADMIN_SESSION_KEY);
        sessionStorage.removeItem(ADMIN_PIN_SESSION_KEY);
      }
    } catch {
      // ignore sessionStorage errors
    }
  }

  async function loadRemoteConfigIntoAdmin() {
    try {
      const resp = await fetch("/api/config", { cache: "no-store" });
      if (!resp.ok) return;
      const data = await resp.json();
      if (!data?.ok || !data.config) return;
      workingCfg = mergeConfig(baseCfg, data.config);
      populateGeneralFields();
      renderRoomsEditor();
    } catch {
      // ignore if offline or local
    }
  }

  function extractEmbedSrc(input) {
    const val = String(input || "").trim();
    if (!val) return "";
    const match = val.match(/src=["']([^"']+)["']/i);
    return match ? match[1].trim() : val;
  }

  function showToast(msg) {
    const el = document.getElementById("adminToast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    setTimeout(() => { el.hidden = true; }, 3200);
  }

  function escapeAttr(val) {
    return String(val || "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function resizeImageFileToDataUrl(file, maxWidth = 1000) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", 0.82));
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function populateGeneralFields() {
    document.getElementById("admHotelName").value = workingCfg.hotelName || "Pine Hotel";
    document.getElementById("admWhatsappNumber").value = workingCfg.whatsappNumber || "";
    document.getElementById("admWhatsappDisplay").value = workingCfg.whatsappDisplay || "";
    document.getElementById("admAddress").value = workingCfg.address || "";
    document.getElementById("admEmail").value = workingCfg.email || "";
    document.getElementById("admAdminPin").value = getActivePin();

    const m = workingCfg.maps || {};
    document.getElementById("admMapLabel").value = m.placeLabel || workingCfg.address || "";
    document.getElementById("admMapShareUrl").value = m.shareUrl || "";
    document.getElementById("admMapEmbedUrl").value = m.embedUrl || "";
    const previewFrame = document.getElementById("admMapPreviewFrame");
    if (previewFrame && m.embedUrl) {
      previewFrame.src = m.embedUrl;
    }

    const s = workingCfg.socials || {};
    document.getElementById("socTiktok").value = s.tiktok || "";
    document.getElementById("socInstagram").value = s.instagram || "";
    document.getElementById("socFacebook").value = s.facebook || "";
    document.getElementById("socTwitter").value = s.twitter || "";
    document.getElementById("socYoutube").value = s.youtube || "";
  }

  function renderRoomsEditor() {
    const list = document.getElementById("adminRoomsList");
    if (!list) return;

    list.innerHTML = workingCfg.rooms.map((room, idx) => `
      <div class="admin-room-row" data-room-idx="${idx}">
        <div class="admin-room-preview">
          <img src="${escapeAttr(room.image)}" alt="${escapeAttr(room.title)}" id="admPreviewImg-${idx}" />
          <div class="form-field" style="margin-bottom:0">
            <label for="admRoomFile-${idx}">Upload New Photo</label>
            <input type="file" accept="image/*" id="admRoomFile-${idx}" class="js-room-file" data-idx="${idx}" />
          </div>
          <div class="form-field" style="margin-bottom:0">
            <label for="admRoomUrl-${idx}">Or Image Path / URL</label>
            <input type="text" id="admRoomUrl-${idx}" class="js-room-field" data-idx="${idx}" data-prop="image" value="${escapeAttr(room.image)}" />
          </div>
        </div>

        <div>
          <div class="admin-grid-3">
            <div class="form-field">
              <label>Room Title</label>
              <input type="text" class="js-room-field" data-idx="${idx}" data-prop="title" value="${escapeAttr(room.title)}" />
            </div>
            <div class="form-field">
              <label>Price per Night (GHC)</label>
              <input type="number" min="0" step="10" class="js-room-field" data-idx="${idx}" data-prop="rate" value="${escapeAttr(room.rate)}" />
            </div>
            <div class="form-field">
              <label>Category</label>
              <select class="js-room-field" data-idx="${idx}" data-prop="category">
                <option value="standard" ${room.category === "standard" ? "selected" : ""}>Standard</option>
                <option value="deluxe" ${room.category === "deluxe" ? "selected" : ""}>Deluxe</option>
                <option value="suite" ${room.category === "suite" ? "selected" : ""}>Suite</option>
              </select>
            </div>
          </div>

          <div class="admin-grid-3">
            <div class="form-field">
              <label>Badge Label</label>
              <input type="text" class="js-room-field" data-idx="${idx}" data-prop="badge" value="${escapeAttr(room.badge)}" />
            </div>
            <div class="form-field">
              <label>Bed Type</label>
              <input type="text" class="js-room-field" data-idx="${idx}" data-prop="bedType" value="${escapeAttr(room.bedType)}" />
            </div>
            <div class="form-field">
              <label>Capacity Label</label>
              <input type="text" class="js-room-field" data-idx="${idx}" data-prop="capacityLabel" value="${escapeAttr(room.capacityLabel)}" />
            </div>
          </div>

          <div class="form-field">
            <label>Short Description</label>
            <textarea rows="2" class="js-room-field" data-idx="${idx}" data-prop="shortDesc">${escapeAttr(room.shortDesc)}</textarea>
          </div>

          <div class="admin-room-footer">
            <button type="button" class="btn btn-secondary btn-sm js-delete-room" data-idx="${idx}">Remove Room</button>
          </div>
        </div>
      </div>
    `).join("");

    list.querySelectorAll(".js-room-field").forEach((input) => {
      const handler = () => {
        const idx = Number(input.dataset.idx);
        const prop = input.dataset.prop;
        const val = prop === "rate" ? Number(input.value || 0) : input.value;
        workingCfg.rooms[idx][prop] = val;
        if (prop === "image") {
          const img = document.getElementById(`admPreviewImg-${idx}`);
          if (img) img.src = val;
        }
      };
      input.addEventListener("input", handler);
      input.addEventListener("change", handler);
    });

    list.querySelectorAll(".js-room-file").forEach((fileInput) => {
      fileInput.addEventListener("change", async () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        const idx = Number(fileInput.dataset.idx);
        try {
          const dataUrl = await resizeImageFileToDataUrl(file);
          workingCfg.rooms[idx].image = dataUrl;
          const img = document.getElementById(`admPreviewImg-${idx}`);
          const urlInput = document.getElementById(`admRoomUrl-${idx}`);
          if (img) img.src = dataUrl;
          if (urlInput) urlInput.value = dataUrl;
          showToast("Photo loaded! Click Save Changes to publish.");
        } catch {
          showToast("Could not read that image file.");
        }
      });
    });

    list.querySelectorAll(".js-delete-room").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (workingCfg.rooms.length <= 1) {
          showToast("Keep at least one room listed.");
          return;
        }
        const idx = Number(btn.dataset.idx);
        workingCfg.rooms.splice(idx, 1);
        renderRoomsEditor();
      });
    });
  }

  function syncGeneralFieldsIntoWorkingCfg() {
    workingCfg.hotelName = document.getElementById("admHotelName").value.trim() || "Pine Hotel";
    workingCfg.whatsappNumber = document.getElementById("admWhatsappNumber").value.replace(/\D/g, "") || "233200000000";
    workingCfg.whatsappDisplay = document.getElementById("admWhatsappDisplay").value.trim() || workingCfg.whatsappNumber;
    workingCfg.address = document.getElementById("admAddress").value.trim() || "Pine Hotel, Kissi, Central Region, Ghana";
    workingCfg.email = document.getElementById("admEmail").value.trim() || "info@pinehotel.com";
    workingCfg.adminPin = document.getElementById("admAdminPin").value.trim() || getActivePin();

    const embedSrc = extractEmbedSrc(document.getElementById("admMapEmbedUrl").value);
    document.getElementById("admMapEmbedUrl").value = embedSrc;
    workingCfg.maps = {
      placeLabel: document.getElementById("admMapLabel").value.trim() || workingCfg.address,
      shareUrl: document.getElementById("admMapShareUrl").value.trim() || (baseCfg.maps?.shareUrl || ""),
      embedUrl: embedSrc || (baseCfg.maps?.embedUrl || "")
    };

    workingCfg.socials = {
      tiktok: document.getElementById("socTiktok").value.trim(),
      instagram: document.getElementById("socInstagram").value.trim(),
      facebook: document.getElementById("socFacebook").value.trim(),
      twitter: document.getElementById("socTwitter").value.trim(),
      youtube: document.getElementById("socYoutube").value.trim()
    };
  }

  async function saveAllChanges() {
    syncGeneralFieldsIntoWorkingCfg();

    try {
      localStorage.setItem(window.PINE_STORAGE_KEY, JSON.stringify(workingCfg));
    } catch {
      // ignore localStorage quota errors; remote publish can still succeed
    }

    const saveBtns = [
      document.getElementById("saveAllTopBtn"),
      document.getElementById("saveAllBottomBtn")
    ].filter(Boolean);

    saveBtns.forEach((b) => {
      b.disabled = true;
      b.dataset.origText = b.textContent;
      b.textContent = "Publishing...";
    });

    try {
      const resp = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          pin: getActivePin(),
          config: workingCfg
        })
      });
      const data = await resp.json().catch(() => ({}));

      if (resp.ok && data?.ok) {
        showToast("Published! All devices will now see your updates.");
      } else if (resp.status === 501) {
        showToast("Saved locally. Add Vercel GitHub env vars to publish to all devices.");
      } else if (resp.status === 401) {
        showToast("Passcode mismatch on server. Lock and unlock with your Vercel ADMIN_PIN.");
      } else {
        showToast(data?.error || "Saved locally, but remote publish failed.");
      }
    } catch {
      showToast("Saved locally (offline / local mode).");
    } finally {
      saveBtns.forEach((b) => {
        b.disabled = false;
        if (b.dataset.origText) b.textContent = b.dataset.origText;
      });
    }
  }

  function downloadConfigFile() {
    syncGeneralFieldsIntoWorkingCfg();
    const content = [
      'window.PINE_STORAGE_KEY = "pine_hotel_site_data_v1";',
      'window.PINE_REVIEWS_KEY = "pine_hotel_guest_reviews_v1";',
      `window.DEFAULT_HOTEL_CONFIG = ${JSON.stringify(workingCfg, null, 2)};`
    ].join("\n\n");

    const blob = new Blob([content], { type: "application/javascript" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "config.js";
    a.click();
    URL.revokeObjectURL(a.href);
    showToast("Downloaded updated config.js!");
  }

  document.getElementById("addRoomBtn")?.addEventListener("click", () => {
    workingCfg.rooms.push({
      id: `room-${Date.now()}`,
      category: "standard",
      badge: "New Room",
      title: "New Guest Room",
      rate: 500,
      capacityLabel: "Up to 2 Guests",
      bedType: "1 Queen Bed",
      size: "30 sqm",
      image: "./assets/images/room-king.jpg",
      shortDesc: "Modern air-conditioned room at Pine Hotel, Kissi.",
      amenities: ["Air conditioning", "En-suite bathroom", "High-speed Wi-Fi"]
    });
    renderRoomsEditor();
  });

  document.getElementById("admMapEmbedUrl")?.addEventListener("change", (e) => {
    const src = extractEmbedSrc(e.target.value);
    e.target.value = src;
    const previewFrame = document.getElementById("admMapPreviewFrame");
    if (previewFrame && src) {
      previewFrame.src = src;
    }
  });

  document.getElementById("adminUnlockForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("adminPinInput");
    const errEl = document.getElementById("adminPinError");
    const entered = String(input?.value || "").trim();
    if (!entered) return;

    let verified = false;
    let serverRejected = false;

    try {
      const resp = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", pin: entered })
      });
      if (resp.ok) {
        verified = true;
      } else if (resp.status === 401) {
        serverRejected = true;
      }
    } catch {
      // Offline / local mode: fall through to local PIN check
    }

    if (!verified && !serverRejected) {
      verified = entered === getActivePin();
    }

    if (verified) {
      if (errEl) errEl.hidden = true;
      if (input) input.value = "";
      setUnlocked(true, entered);
      populateGeneralFields();
      renderRoomsEditor();
      loadRemoteConfigIntoAdmin();
    } else {
      if (errEl) errEl.hidden = false;
      input?.focus();
    }
  });

  document.getElementById("lockAdminBtn")?.addEventListener("click", () => {
    setUnlocked(false);
  });

  document.getElementById("saveAllTopBtn")?.addEventListener("click", saveAllChanges);
  document.getElementById("saveAllBottomBtn")?.addEventListener("click", saveAllChanges);
  document.getElementById("exportConfigBtn")?.addEventListener("click", downloadConfigFile);
  document.getElementById("resetDefaultsBtn")?.addEventListener("click", () => {
    localStorage.removeItem(window.PINE_STORAGE_KEY);
    workingCfg = clone(baseCfg);
    populateGeneralFields();
    renderRoomsEditor();
    showToast("Reset to default Pine Hotel settings.");
  });

  let isSessionUnlocked = false;
  try {
    isSessionUnlocked = sessionStorage.getItem(ADMIN_SESSION_KEY) === "1";
  } catch {
    isSessionUnlocked = false;
  }
  setUnlocked(isSessionUnlocked);
  if (isSessionUnlocked) {
    populateGeneralFields();
    renderRoomsEditor();
    loadRemoteConfigIntoAdmin();
  }
})();
