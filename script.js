// MINZA Mini – Full Interactive JS Controls

const BASE_STATIONS = [
  {
    id: 1,
    name: "MINZA Point – Pollachi Rd",
    area: "Ukkadam · Pollachi",
    lat: 10.9885,
    lng: 76.9612,
    distanceKm: 1.2,
    available: 4,
    total: 6,
    pricePerKwh: 20,
    maxKw: 60,
    connectors: ["CCS2 (60 kW)", "Type 2 (22 kW)"],
    pin: { left: "34%", top: "68%" }
  },
  {
    id: 2,
    name: "MINZA Hub – Brookefields",
    area: "RS Puram · Coimbatore",
    lat: 11.0085,
    lng: 76.9497,
    distanceKm: 2.4,
    available: 3,
    total: 4,
    pricePerKwh: 18,
    maxKw: 60,
    connectors: ["CCS2 (60 kW)", "Type 2 (22 kW)"],
    pin: { left: "26%", top: "30%" }
  },
  {
    id: 3,
    name: "MINZA Supercharge – Race Course",
    area: "Gopalapuram · Coimbatore",
    lat: 10.9986,
    lng: 76.9765,
    distanceKm: 3.1,
    available: 2,
    total: 3,
    pricePerKwh: 21,
    maxKw: 120,
    connectors: ["CCS2 (120 kW)", "CHAdeMO (50 kW)"],
    pin: { left: "66%", top: "28%" }
  },
  {
    id: 4,
    name: "MINZA Express – Peelamedu",
    area: "Avinashi Rd · Coimbatore",
    lat: 11.0247,
    lng: 77.0028,
    distanceKm: 4.8,
    available: 3,
    total: 4,
    pricePerKwh: 17,
    maxKw: 90,
    connectors: ["CCS2 (90 kW)", "Type 2 (22 kW)"],
    pin: { left: "78%", top: "73%" }
  },
  {
    id: 5,
    name: "MINZA Urban – Saibaba Colony",
    area: "Mettupalayam Rd · Coimbatore",
    lat: 11.0282,
    lng: 76.9458,
    distanceKm: 3.9,
    available: 2,
    total: 3,
    pricePerKwh: 12,
    maxKw: 22,
    connectors: ["Type 2 (22 kW)", "Bharat AC (3.3 kW)"],
    pin: { left: "46%", top: "24%" }
  }
];

const TIME_SLOTS = ["09:00", "10:30", "12:00", "14:00", "15:30", "17:00", "18:30", "20:00"];
const BOOKINGS_KEY = "minza_mini_bookings_v2";
const DRIVER_KEY = "minza_mini_driver_v1";

let stations = BASE_STATIONS.map((s) => ({ ...s }));
let selectedStationId = 1;
let activeFilter = "all";
let activeSort = "distance";
let bookingFilter = "all";
let searchQuery = "";
let selectedTimeSlot = TIME_SLOTS[1];
let currentBookingStation = null;
let mapZoom = 1;

function loadBookings() {
  try {
    return JSON.parse(localStorage.getItem(BOOKINGS_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveBookings(list) {
  localStorage.setItem(BOOKINGS_KEY, JSON.stringify(list));
}

function loadDriver() {
  try {
    return JSON.parse(localStorage.getItem(DRIVER_KEY) || "null") || {
      name: "Karthik Subramanian",
      ev: "Tata Nexon EV Max"
    };
  } catch {
    return { name: "Karthik Subramanian", ev: "Tata Nexon EV Max" };
  }
}

function saveDriver(driver) {
  localStorage.setItem(DRIVER_KEY, JSON.stringify(driver));
}

function getEffectiveAvailability(station) {
  const activeForStation = loadBookings().filter(
    (b) => b.stationId === station.id && b.status === "Confirmed"
  ).length;
  return Math.max(0, station.available - activeForStation);
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return Number((2 * 6371 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.remove("show"), 2600);
}

function switchTab(tabName) {
  document.querySelectorAll(".tab-panel").forEach((el) => {
    el.classList.toggle("active", el.id === `tab-${tabName}`);
  });
  document.querySelectorAll(".bnav-item, .dnav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setActiveConnectorFilter(filterVal) {
  activeFilter = filterVal;
  document.querySelectorAll("#connector-filters .chip").forEach((c) => {
    c.classList.toggle("active", c.dataset.filter === filterVal);
  });
}

function renderMapPins() {
  const container = document.getElementById("mini-map-pins");
  container.innerHTML = "";
  stations.forEach((st) => {
    const avail = getEffectiveAvailability(st);
    const pin = document.createElement("button");
    pin.type = "button";
    pin.className = `map-pin ${st.id === selectedStationId ? "selected" : ""}`;
    pin.style.left = st.pin.left;
    pin.style.top = st.pin.top;
    pin.title = `${st.name} (${avail}/${st.total} free)`;
    pin.setAttribute("aria-label", st.name);
    pin.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h7l-1 8 10-12h-7V2z"/></svg>`;
    pin.addEventListener("click", () => {
      selectedStationId = st.id;
      renderMapPins();
      renderActiveStationCard();
    });
    container.appendChild(pin);
  });
}

function createStationCardHTML(st, isFeatured = false) {
  const avail = getEffectiveAvailability(st);
  const fullBooked = avail <= 0;
  return `
    <div class="station-card ${isFeatured ? "featured" : ""}">
      <div class="station-left">
        <div class="station-badge-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor" width="24" height="24">
            <path d="M6 3a2 2 0 0 0-2 2v14h2v2h10v-2h1a2 2 0 0 0 2-2v-7.5l1.3 1.3 1.4-1.4L18 5.7V3h-2v4l1.5 1.5V17h-1.5V5a2 2 0 0 0-2-2H6Zm5 4-3 5h2.5L9.8 16l3.7-5H11V7Z"/>
          </svg>
        </div>
        <div style="min-width:0;">
          <div class="station-title">${st.name}</div>
          <div class="station-meta">&#128205; ${st.distanceKm} km &bull; ${st.area}</div>
          <div class="station-avail" style="${fullBooked ? "color:#b91c1c;" : ""}">
            &#9889; Available: ${avail}/${st.total} &middot; ${st.maxKw} kW
          </div>
        </div>
      </div>
      <div class="station-right">
        <div class="station-price">&#8377;${st.pricePerKwh}/kWh</div>
        <button type="button" class="btn-book-now" data-book-id="${st.id}" ${fullBooked ? "disabled style='opacity:0.55;cursor:not-allowed;'" : ""}>
          ${fullBooked ? "Full" : "Book Now"}
        </button>
      </div>
    </div>
  `;
}

function bindBookButtons(scope = document) {
  scope.querySelectorAll("[data-book-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openBookingSheet(Number(btn.dataset.bookId));
    });
  });
}

function renderActiveStationCard() {
  const slot = document.getElementById("active-station-slot");
  const desktopNearby = document.getElementById("desktop-nearby-list");

  let candidate = stations.find((s) => s.id === selectedStationId) || stations[0];

  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    const match = stations.find(
      (s) => s.name.toLowerCase().includes(q) || s.area.toLowerCase().includes(q)
    );
    if (match) {
      candidate = match;
      selectedStationId = match.id;
      renderMapPins();
    }
  }

  slot.innerHTML = createStationCardHTML(candidate, true);
  bindBookButtons(slot);

  if (desktopNearby) {
    const others = stations.filter((s) => s.id !== candidate.id).slice(0, 2);
    desktopNearby.innerHTML = others.map((st) => createStationCardHTML(st, false)).join("");
    bindBookButtons(desktopNearby);
  }
}

function renderAllStationsList() {
  const listEl = document.getElementById("all-stations-list");
  let items = [...stations];

  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    items = items.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.area.toLowerCase().includes(q) ||
        s.connectors.some((c) => c.toLowerCase().includes(q))
    );
  }

  if (activeFilter === "available") {
    items = items.filter((s) => getEffectiveAvailability(s) > 0);
  } else if (activeFilter !== "all") {
    items = items.filter((s) => s.connectors.some((c) => c.includes(activeFilter)));
  }

  if (activeSort === "price_asc") {
    items.sort((a, b) => a.pricePerKwh - b.pricePerKwh);
  } else if (activeSort === "available_desc") {
    items.sort((a, b) => getEffectiveAvailability(b) - getEffectiveAvailability(a));
  } else if (activeSort === "power_desc") {
    items.sort((a, b) => b.maxKw - a.maxKw);
  } else {
    items.sort((a, b) => a.distanceKm - b.distanceKm);
  }

  if (!items.length) {
    listEl.innerHTML = `<div class="empty-msg">No stations match your search or filter.</div>`;
    return;
  }

  listEl.innerHTML = items.map((st) => createStationCardHTML(st, false)).join("");
  bindBookButtons(listEl);
}

function renderBookings() {
  const listEl = document.getElementById("bookings-list");
  const pill = document.getElementById("booking-count-pill");
  const allBookings = loadBookings();

  const activeCount = allBookings.filter((b) => b.status === "Confirmed").length;
  pill.textContent = `${activeCount} Active`;

  const visible =
    bookingFilter === "all"
      ? allBookings
      : allBookings.filter((b) => b.status === bookingFilter);

  if (!visible.length) {
    listEl.innerHTML = `
      <div class="empty-msg">
        No ${bookingFilter === "all" ? "" : bookingFilter.toLowerCase() + " "}bookings found.<br>
        Tap <strong>Book Now</strong> on any station to reserve a slot.
      </div>
    `;
    return;
  }

  listEl.innerHTML = visible
    .map(
      (b) => `
      <div class="booking-item">
        <div class="booking-top">
          <span>${b.ref}</span>
          <span style="color:${b.status === "Confirmed" ? "#15803d" : "#6b7280"};">${b.status}</span>
        </div>
        <div class="booking-title">${b.stationName}</div>
        <div class="booking-sub">${b.connector} &bull; ${b.date} at ${b.time} (${b.duration} mins)</div>
        <div class="booking-actions">
          <strong style="font-size:13.5px;color:#15803d;">Est. &#8377;${b.estCost}</strong>
          ${
            b.status === "Confirmed"
              ? `<button type="button" class="btn-cancel-sm" data-cancel-ref="${b.ref}">Cancel</button>`
              : ""
          }
        </div>
      </div>
    `
    )
    .join("");

  listEl.querySelectorAll("[data-cancel-ref]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ref = btn.dataset.cancelRef;
      const updated = loadBookings().map((b) =>
        b.ref === ref ? { ...b, status: "Cancelled" } : b
      );
      saveBookings(updated);
      refreshAllViews();
      showToast(`Cancelled booking ${ref}`);
    });
  });
}

function renderDriverAndStats() {
  const driver = loadDriver();
  document.getElementById("header-driver-name").textContent = driver.name.split(" ")[0] || "Driver";
  document.getElementById("driver-name-input").value = driver.name;
  document.getElementById("driver-ev-input").value = driver.ev;

  const totalFree = stations.reduce((acc, s) => acc + getEffectiveAvailability(s), 0);
  const confirmed = loadBookings().filter((b) => b.status === "Confirmed").length;

  document.getElementById("stat-stations").textContent = stations.length;
  document.getElementById("stat-available").textContent = totalFree;
  document.getElementById("stat-bookings").textContent = confirmed;
  document.getElementById("stat-co2").textContent = `${confirmed * 6} kg`;
}

function refreshAllViews() {
  renderMapPins();
  renderActiveStationCard();
  renderAllStationsList();
  renderBookings();
  renderDriverAndStats();
}

function isSlotBooked(stationId, connector, date, time) {
  return loadBookings().some(
    (b) =>
      b.status === "Confirmed" &&
      b.stationId === stationId &&
      b.connector === connector &&
      b.date === date &&
      b.time === time
  );
}

function renderBookingTimeChips() {
  if (!currentBookingStation) return;
  const connector = document.getElementById("slot-connector").value;
  const date = document.getElementById("slot-date").value;
  const chipsEl = document.getElementById("time-chips");
  const hintEl = document.getElementById("slot-status-hint");

  let firstOpen = null;
  let openCount = 0;

  chipsEl.innerHTML = TIME_SLOTS.map((t) => {
    const taken = isSlotBooked(currentBookingStation.id, connector, date, t);
    if (!taken) {
      openCount++;
      if (!firstOpen) firstOpen = t;
    }
    const isSel = !taken && t === selectedTimeSlot;
    return `<button type="button" class="time-chip ${isSel ? "selected" : ""}" data-time="${t}" ${taken ? "disabled title='Already reserved'" : ""}>${t}</button>`;
  }).join("");

  if (isSlotBooked(currentBookingStation.id, connector, date, selectedTimeSlot)) {
    selectedTimeSlot = firstOpen || "";
    const firstBtn = chipsEl.querySelector(`.time-chip[data-time="${selectedTimeSlot}"]`);
    if (firstBtn) firstBtn.classList.add("selected");
  }

  hintEl.textContent = `(${openCount} open)`;
  document.getElementById("confirm-booking-btn").disabled = openCount === 0;

  chipsEl.querySelectorAll(".time-chip:not(:disabled)").forEach((chip) => {
    chip.addEventListener("click", () => {
      selectedTimeSlot = chip.dataset.time;
      chipsEl.querySelectorAll(".time-chip").forEach((c) => c.classList.remove("selected"));
      chip.classList.add("selected");
    });
  });
}

function updateEstimate() {
  if (!currentBookingStation) return;
  const durationMins = Number(document.getElementById("slot-duration").value || 60);
  const connectorLabel = document.getElementById("slot-connector").value || "";
  const kwMatch = connectorLabel.match(/([\d.]+)\s*kW/);
  const kw = kwMatch ? parseFloat(kwMatch[1]) : 30;
  const est = (kw * (durationMins / 60) * 0.85 * currentBookingStation.pricePerKwh).toFixed(2);
  document.getElementById("est-cost-text").innerHTML = `&#8377;${est}`;
}

function openBookingSheet(stationId) {
  const st = stations.find((s) => s.id === stationId);
  if (!st || getEffectiveAvailability(st) <= 0) {
    showToast("No bays free at this station right now.");
    return;
  }
  currentBookingStation = st;

  document.getElementById("sheet-station-name").textContent = st.name;
  document.getElementById("sheet-station-meta").textContent = `${st.area} · ₹${st.pricePerKwh}/kWh`;

  const sel = document.getElementById("slot-connector");
  sel.innerHTML = st.connectors.map((c) => `<option value="${c}">${c}</option>`).join("");

  const today = new Date().toISOString().split("T")[0];
  const dateInput = document.getElementById("slot-date");
  dateInput.min = today;
  if (!dateInput.value || dateInput.value < today) dateInput.value = today;

  selectedTimeSlot = TIME_SLOTS[1];
  renderBookingTimeChips();
  updateEstimate();
  document.getElementById("booking-sheet").classList.add("open");
}

function closeBookingSheet() {
  document.getElementById("booking-sheet").classList.remove("open");
}

function applyMapZoom(nextZoom) {
  mapZoom = Math.min(1.6, Math.max(0.9, Number(nextZoom.toFixed(2))));
  document.getElementById("map-viewport").style.transform = `scale(${mapZoom})`;
}

document.addEventListener("DOMContentLoaded", () => {
  refreshAllViews();

  // Tab Navigation
  document.querySelectorAll(".bnav-item, .dnav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
  document.getElementById("brand-home-btn").addEventListener("click", () => switchTab("home"));
  document.getElementById("profile-btn").addEventListener("click", () => switchTab("more"));

  // Search Input & Clear Button
  const searchInput = document.getElementById("station-search");
  const clearBtn = document.getElementById("clear-search-btn");
  searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    clearBtn.hidden = !searchQuery.trim();
    renderActiveStationCard();
    renderAllStationsList();
  });
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && searchQuery.trim()) {
      e.preventDefault();
      switchTab("map");
    }
  });
  clearBtn.addEventListener("click", () => {
    searchQuery = "";
    searchInput.value = "";
    clearBtn.hidden = true;
    renderActiveStationCard();
    renderAllStationsList();
  });

  // Real Geolocation + Nearest Sort
  document.getElementById("locate-btn").addEventListener("click", () => {
    const updateDistances = (lat, lng, label) => {
      stations.forEach((st) => {
        st.distanceKm = haversineKm(lat, lng, st.lat, st.lng);
      });
      stations.sort((a, b) => a.distanceKm - b.distanceKm);
      selectedStationId = stations[0].id;
      activeSort = "distance";
      document.getElementById("station-sort").value = "distance";
      refreshAllViews();
      showToast(`${label}: Nearest is ${stations[0].name} (${stations[0].distanceKm} km)`);
    };

    if (!navigator.geolocation) {
      updateDistances(11.0168, 76.9558, "Coimbatore Center");
      return;
    }

    showToast("Checking your GPS location...");
    navigator.geolocation.getCurrentPosition(
      (pos) => updateDistances(pos.coords.latitude, pos.coords.longitude, "GPS Updated"),
      () => updateDistances(11.0168, 76.9558, "Coimbatore Center"),
      { timeout: 5000 }
    );
  });

  // Map Zoom Controls
  document.getElementById("zoom-in-btn").addEventListener("click", () => applyMapZoom(mapZoom + 0.2));
  document.getElementById("zoom-out-btn").addEventListener("click", () => applyMapZoom(mapZoom - 0.2));
  document.getElementById("zoom-reset-btn").addEventListener("click", () => applyMapZoom(1));

  // Station Filters & Sort
  document.querySelectorAll("#connector-filters .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      setActiveConnectorFilter(chip.dataset.filter);
      renderAllStationsList();
    });
  });

  document.getElementById("station-sort").addEventListener("change", (e) => {
    activeSort = e.target.value;
    renderAllStationsList();
  });

  // Booking Filters
  document.querySelectorAll("#booking-filters .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      bookingFilter = chip.dataset.bfilter;
      document.querySelectorAll("#booking-filters .chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      renderBookings();
    });
  });

  // 4 Quick Feature Tiles
  document.querySelectorAll(".tile-btn").forEach((tile) => {
    tile.addEventListener("click", () => {
      const action = tile.dataset.action;
      if (action === "available") {
        setActiveConnectorFilter("available");
        activeSort = "available_desc";
        document.getElementById("station-sort").value = "available_desc";
        renderAllStationsList();
        switchTab("map");
        showToast("Filtered to available chargers");
      } else if (action === "prices") {
        setActiveConnectorFilter("all");
        activeSort = "price_asc";
        document.getElementById("station-sort").value = "price_asc";
        renderAllStationsList();
        switchTab("map");
        showToast("Sorted by lowest ₹/kWh tariff");
      } else if (action === "eco") {
        switchTab("more");
        showToast("Clean EV charging saves ~6 kg CO₂ per session");
      } else if (action === "fast") {
        openBookingSheet(selectedStationId);
      }
    });
  });

  // Booking Modal Controls
  document.getElementById("close-sheet-btn").addEventListener("click", closeBookingSheet);
  document.getElementById("booking-sheet").addEventListener("click", (e) => {
    if (e.target.id === "booking-sheet") closeBookingSheet();
  });
  document.getElementById("slot-duration").addEventListener("change", updateEstimate);
  document.getElementById("slot-connector").addEventListener("change", () => {
    updateEstimate();
    renderBookingTimeChips();
  });
  document.getElementById("slot-date").addEventListener("change", renderBookingTimeChips);

  document.getElementById("mini-booking-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!currentBookingStation || !selectedTimeSlot) return;

    const connector = document.getElementById("slot-connector").value;
    const date = document.getElementById("slot-date").value;
    const duration = document.getElementById("slot-duration").value;

    if (isSlotBooked(currentBookingStation.id, connector, date, selectedTimeSlot)) {
      showToast("That slot is already reserved. Pick another time.");
      renderBookingTimeChips();
      return;
    }

    const estCost = document.getElementById("est-cost-text").textContent.replace("₹", "");
    const ref = "MNZ-" + Math.random().toString(36).substring(2, 8).toUpperCase();

    const bookings = loadBookings();
    bookings.unshift({
      ref,
      stationId: currentBookingStation.id,
      stationName: currentBookingStation.name,
      connector,
      date,
      time: selectedTimeSlot,
      duration,
      estCost,
      status: "Confirmed"
    });
    saveBookings(bookings);

    closeBookingSheet();
    refreshAllViews();
    switchTab("bookings");
    showToast(`Reserved ${ref} at ${currentBookingStation.name}`);
  });

  // Driver Profile Save & Reset
  document.getElementById("driver-profile-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("driver-name-input").value.trim() || "Driver";
    const ev = document.getElementById("driver-ev-input").value.trim() || "Electric Vehicle";
    saveDriver({ name, ev });
    renderDriverAndStats();
    showToast("Driver profile saved");
  });

  document.getElementById("reset-demo-btn").addEventListener("click", () => {
    localStorage.removeItem(BOOKINGS_KEY);
    localStorage.removeItem(DRIVER_KEY);
    stations = BASE_STATIONS.map((s) => ({ ...s }));
    refreshAllViews();
    showToast("Demo data reset");
  });
});
