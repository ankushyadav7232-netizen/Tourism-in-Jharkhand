var API_BASE = "http://127.0.0.1:3000";
var currentActiveBooking = null;
var selectedPaymentMethod = "UPI";
var allDestinationsData = [];

// ==========================================
// 1. NAVIGATION & GENERAL EVENT HANDLERS
// ==========================================

var backToTopBtn = document.getElementById("backToTop");
if (backToTopBtn) {
  backToTopBtn.addEventListener("click", function () {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

document.querySelectorAll('a[href^="#"]').forEach(function (link) {
  link.addEventListener("click", function (event) {
    var targetId = this.getAttribute("href");
    if (!targetId || targetId === "#") return;
    var target = document.querySelector(targetId);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  });
});

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDate(value) {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

// Fallback destinations in case backend server is cold-starting
var fallbackDestinations = [
  {
    id: 1,
    name: "Netarhat",
    category: "nature",
    district: "Latehar",
    description: "Known as Queen of Chotanagpur, famous for majestic sunrise & sunset views and pine forests.",
    best_time_to_visit: "Oct - Mar",
    entry_fee: "Free",
    lat: 23.4770,
    lng: 84.2713,
    image_url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&auto=format&fit=crop"
  },
  {
    id: 2,
    name: "Betla National Park",
    category: "nature",
    district: "Palamu",
    description: "Rich wildlife sanctuary offering tiger, elephant and bison safaris amidst dense sal forests.",
    best_time_to_visit: "Nov - Apr",
    entry_fee: "₹100",
    lat: 23.8500,
    lng: 84.2000,
    image_url: "https://images.unsplash.com/photo-1534177616072-ef7dc120449d?w=600&auto=format&fit=crop"
  },
  {
    id: 3,
    name: "Dassam Falls",
    category: "nature",
    district: "Ranchi",
    description: "Spectacular waterfall on Kanchi River cascading from a height of 144 feet amidst rocky terrain.",
    best_time_to_visit: "Sep - Feb",
    entry_fee: "₹20",
    lat: 23.2876,
    lng: 85.4916,
    image_url: "https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?w=600&auto=format&fit=crop"
  },
  {
    id: 4,
    name: "Hundru Falls",
    category: "nature",
    district: "Ranchi",
    description: "Major waterfall destination dropping 320 feet with scenic viewpoints on Subarnarekha River.",
    best_time_to_visit: "Oct - Feb",
    entry_fee: "₹20",
    lat: 23.4478,
    lng: 85.6033,
    image_url: "https://images.unsplash.com/photo-1546182990-dffeafbe841d?w=600&auto=format&fit=crop"
  },
  {
    id: 5,
    name: "Patratu Valley",
    category: "nature",
    district: "Ramgarh",
    description: "Scenic winding ghat roads overlooking the pristine Patratu Dam & lake.",
    best_time_to_visit: "All Year",
    entry_fee: "Free",
    lat: 23.6334,
    lng: 85.2982,
    image_url: "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=600&auto=format&fit=crop"
  },
  {
    id: 6,
    name: "Baidyanath Dham",
    category: "spiritual",
    district: "Deoghar",
    description: "Sacred Jyotirlinga and holy pilgrimage center with temple circuit and festivals.",
    best_time_to_visit: "Oct - Mar",
    entry_fee: "Free",
    lat: 24.4826,
    lng: 86.7011,
    image_url: "https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=600&auto=format&fit=crop"
  },
  {
    id: 7,
    name: "Parasnath / Shikharji",
    category: "spiritual",
    district: "Giridih",
    description: "Highest mountain peak in Jharkhand (1365m) and supreme holy pilgrimage site for Jains.",
    best_time_to_visit: "Oct - Mar",
    entry_fee: "Free",
    lat: 23.9627,
    lng: 86.1303,
    image_url: "https://images.unsplash.com/photo-1519681393784-d120267933ba?w=600&auto=format&fit=crop"
  },
  {
    id: 8,
    name: "Tribal Cultural Heritage Walk",
    category: "heritage",
    district: "Khunti",
    description: "Experience authentic Munda village culture, traditional Sohrai wall art, and crafts.",
    best_time_to_visit: "Oct - Apr",
    entry_fee: "₹150",
    lat: 23.0725,
    lng: 85.2792,
    image_url: "https://images.unsplash.com/photo-1516483638261-f4dbaf036963?w=600&auto=format&fit=crop"
  }
];

// ==========================================
// 2. USER AUTHENTICATION & SESSION
// ==========================================

function getUserSession() {
  try {
    var raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch (_e) {
    return null;
  }
}

function setupUserSession() {
  var authSlot = document.getElementById("authNavSlot");
  if (!authSlot) return;

  var user = getUserSession();

  if (user && user.name) {
    authSlot.innerHTML =
      '<div class="nav-user-badge">' +
        '<span>👤 <span class="nav-user-name">' + escapeHtml(user.name) + '</span></span>' +
        '<button id="logoutBtn" type="button" class="nav-logout-btn" title="Logout">Logout</button>' +
      '</div>';

    var logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function () {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        setupUserSession();
        var touristNameInput = document.getElementById("touristName");
        if (touristNameInput) touristNameInput.value = "";
      });
    }

    var touristNameInput = document.getElementById("touristName");
    if (touristNameInput && !touristNameInput.value) {
      touristNameInput.value = user.name;
    }
    var touristEmailInput = document.getElementById("touristEmail");
    if (touristEmailInput && !touristEmailInput.value && user.email) {
      touristEmailInput.value = user.email;
    }
  } else {
    authSlot.innerHTML = '<a href="login.html" class="nav-auth-link">Login</a>';
  }
}

// ==========================================
// 3. DESTINATIONS EXPLORER
// ==========================================

async function loadDestinations() {
  try {
    var res = await fetch(API_BASE + "/api/destinations");
    if (!res.ok) throw new Error("API error");
    var data = await res.json();
    allDestinationsData = data && data.length > 0 ? data : fallbackDestinations;
  } catch (e) {
    console.warn("Using fallback destinations:", e);
    allDestinationsData = fallbackDestinations;
  }
  renderExplorerList(allDestinationsData);
  initMapWithDestinations(allDestinationsData);
  populateMapRouteDropdowns(allDestinationsData);
}

function renderExplorerList(items) {
  var list = document.getElementById("homeDestinationsGrid") || document.getElementById("explorerList");
  if (!list) return;

  if (!items || items.length === 0) {
    list.innerHTML = "<p style='color: #64748b; grid-column: 1 / -1; text-align: center; padding: 28px; background: #ffffff; border-radius: 12px; border: 1px dashed #cbd5e1;'>No destinations currently available.</p>";
    return;
  }

  // On homepage preview, show top 4 destinations
  var previewItems = list.id === "homeDestinationsGrid" ? items.slice(0, 4) : items;

  list.innerHTML = previewItems
    .map(function (item) {
      var cat = item.category ? item.category.toLowerCase() : "nature";
      var img = item.image_url || "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&auto=format&fit=crop";
      var district = item.district ? escapeHtml(item.district) : "Jharkhand";
      var bestTime = escapeHtml(item.best_time_to_visit || item.best_time || "Oct - Mar");
      var entryFee = escapeHtml(item.entry_fee || item.fee || "Free");
      var desc = escapeHtml(item.description || item.details || "Discover breathtaking tourist sights, rich tribal culture, and serene nature in Jharkhand.");

      return (
        "<div class='destination-card' onclick=\"window.location.href='destination-details.html?id=" + item.id + "'\" title='Click to explore full details for " + escapeHtml(item.name) + "' style='cursor:pointer;'>" +
          "<div class='destination-card-img-wrap'>" +
            "<img src='" + escapeHtml(img) + "' alt='" + escapeHtml(item.name) + "' loading='lazy' onerror=\"this.src='https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&auto=format&fit=crop';\">" +
            "<span class='dest-category-pill'>" + escapeHtml(item.category || "Sightseeing") + "</span>" +
            "<span class='dest-district-tag'>📍 " + district + "</span>" +
          "</div>" +
          "<div class='destination-card-body'>" +
            "<h3 class='dest-card-title'>" + escapeHtml(item.name) + "</h3>" +
            "<p class='dest-card-desc'>" + desc + "</p>" +
            "<div class='dest-card-meta'>" +
              "<span>🕒 Best: " + bestTime + "</span>" +
              "<span style='font-weight:700; color:#0f766e;'>🎟️ " + entryFee + "</span>" +
            "</div>" +
            "<div class='dest-card-footer'>" +
              "<button type='button' class='btn-card-action'>View Full Details ➔</button>" +
            "</div>" +
          "</div>" +
        "</div>"
      );
    })
    .join("");
}

var searchInput = document.getElementById("searchInput");
var categoryFilter = document.getElementById("categoryFilter");

function applyExplorerFilter() {
  var query = (searchInput ? searchInput.value : "").trim().toLowerCase();
  var cat = categoryFilter ? categoryFilter.value.toLowerCase() : "all";

  var filtered = allDestinationsData.filter(function (d) {
    var matchCategory =
      cat === "all" ||
      (d.category && d.category.toLowerCase().includes(cat)) ||
      (cat === "heritage" && d.category && d.category.toLowerCase().includes("culture"));

    var text = (d.name + " " + (d.district || "") + " " + (d.description || d.details || "")).toLowerCase();
    var matchQuery = !query || text.includes(query);

    return matchCategory && matchQuery;
  });

  renderExplorerList(filtered);
}

if (searchInput) searchInput.addEventListener("input", applyExplorerFilter);
if (categoryFilter) categoryFilter.addEventListener("change", applyExplorerFilter);

window.bookThis = function (placeName) {
  var destInput = document.getElementById("bookingDestination");
  if (destInput) {
    destInput.value = placeName;
    destInput.classList.remove("input-highlight");
    void destInput.offsetWidth; // Trigger reflow for re-animation
    destInput.classList.add("input-highlight");
    destInput.scrollIntoView({ behavior: "smooth", block: "center" });
    destInput.focus();

    if (typeof updateBookingTotalFare === "function") {
      updateBookingTotalFare();
    }
  }
};

window.viewOnMapAndRoute = function (placeName, lat, lng) {
  var mapSection = document.getElementById("map-dashboard");
  if (mapSection) {
    mapSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  setTimeout(function () {
    if (mapInstance) {
      mapInstance.invalidateSize();
      if (lat != null && lng != null) {
        mapInstance.setView([lat, lng], 13);
        var marker = activeMapMarkers.find(function (m) {
          if (m.destinationData && m.destinationData.name === placeName) return true;
          var pos = m.getLatLng();
          return Math.abs(pos.lat - lat) < 0.005 && Math.abs(pos.lng - lng) < 0.005;
        });
        if (marker) {
          marker.openPopup();
        }
      }
    }
  }, 300);

  var routeDest = document.getElementById("routeDest");
  if (routeDest && lat != null && lng != null) {
    routeDest.value = lat + "," + lng;
  }

  showMapStatus("📍 Centered on <strong>" + escapeHtml(placeName) + "</strong>. Selected in Route Planner.");
};

// ==========================================
// 4. INTEGRATED INTERACTIVE LEAFLET MAP & OSRM
// ==========================================

var mapInstance = null;
var activeMapMarkers = [];
var userLocationCircle = null;
var userLocationMarker = null;
var routeControl = null;
var currentUserCoordinates = null;

function initMapWithDestinations(destList) {
  var mapEl = document.getElementById("map");
  if (!mapEl || typeof L === "undefined") return;

  if (!mapInstance) {
    mapInstance = L.map("map").setView([23.6102, 85.2799], 8);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, OSRM'
    }).addTo(mapInstance);
  }

  renderMapMarkers(destList);
}

function showMapStatus(msg, isWarning) {
  var bar = document.getElementById("statusBar");
  var text = document.getElementById("statusMessage");
  if (!bar || !text) return;
  text.innerHTML = msg;
  bar.className = "map-status-bar show" + (isWarning ? " warning" : "");
}

window.closeStatusBar = function () {
  var bar = document.getElementById("statusBar");
  if (bar) bar.className = "map-status-bar";
};

window.resetMapCenter = function () {
  if (mapInstance) {
    mapInstance.setView([23.6102, 85.2799], 8);
    showMapStatus("Map recentered on Jharkhand.");
  }
};

// Haversine Distance (in kilometers)
function getDistanceKm(lat1, lon1, lat2, lon2) {
  var R = 6371;
  var dLat = ((lat2 - lat1) * Math.PI) / 180;
  var dLon = ((lon2 - lon1) * Math.PI) / 180;
  var a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function createMapPopupHtml(d, distKm) {
  var img = d.image_url
    ? "<img src='" + escapeHtml(d.image_url) + "' class='map-popup-img' alt='" + escapeHtml(d.name) + "' onerror=\"this.style.display='none';\">"
    : "";
  var badge =
    distKm != null
      ? "<div style='margin-bottom: 6px;'><span class='distance-badge'>📍 " + distKm.toFixed(1) + " km from you</span></div>"
      : "";

  return (
    "<div style='max-width: 220px;'>" +
      img +
      "<div class='map-popup-title'>" + escapeHtml(d.name) + "</div>" +
      "<div style='font-size: 0.78rem; color: #0f766e; font-weight: 600; margin-bottom: 4px;'>" +
        escapeHtml(d.category || "Attraction") + (d.district ? " • " + escapeHtml(d.district) : "") +
      "</div>" +
      badge +
      "<div class='map-popup-desc'>" + escapeHtml(d.description || d.details || "") + "</div>" +
      "<div class='map-popup-meta'>" +
        "Best Season: <strong>" + escapeHtml(d.best_time_to_visit || d.best_time || "Anytime") + "</strong><br>" +
        "Fee: <strong>" + escapeHtml(d.entry_fee || d.fee || "Free") + "</strong>" +
      "</div>" +
      "<button type='button' onclick=\"planRouteDirectly('" + escapeHtml(d.name) + "', " + d.lat + ", " + d.lng + ")\" " +
        "style='margin-top: 8px; width: 100%; background: #0f766e; color: #fff; border: none; padding: 6px; border-radius: 4px; font-weight: 600; font-size: 0.78rem; cursor: pointer;'>" +
        "🚗 Drive Here with OSRM" +
      "</button>" +
    "</div>"
  );
}

function clearMapMarkers() {
  if (!mapInstance) return;
  activeMapMarkers.forEach(function (m) {
    mapInstance.removeLayer(m);
  });
  activeMapMarkers = [];
}

function renderMapMarkers(list, userCoords) {
  clearMapMarkers();
  if (!mapInstance) return;

  list.forEach(function (d) {
    if (d.lat != null && d.lng != null && !isNaN(d.lat) && !isNaN(d.lng)) {
      var dist = userCoords ? getDistanceKm(userCoords.lat, userCoords.lng, d.lat, d.lng) : null;
      var marker = L.marker([d.lat, d.lng]).addTo(mapInstance);
      marker.destinationData = d;
      marker.bindPopup(createMapPopupHtml(d, dist));
      activeMapMarkers.push(marker);
    }
  });
}

function populateMapRouteDropdowns(destList) {
  var destSelect = document.getElementById("routeDest");
  var originSelect = document.getElementById("routeOrigin");
  if (!destSelect) return;

  destSelect.innerHTML = "";
  var sorted = [...destList].sort(function (a, b) {
    return a.name.localeCompare(b.name);
  });

  sorted.forEach(function (d) {
    if (d.lat != null && d.lng != null) {
      var opt = document.createElement("option");
      opt.value = d.lat + "," + d.lng;
      opt.textContent = d.name + " (" + (d.district || d.category || "Jharkhand") + ")";
      destSelect.appendChild(opt);

      if (originSelect) {
        var origOpt = document.createElement("option");
        origOpt.value = d.lat + "," + d.lng;
        origOpt.textContent = "Place: " + d.name + " (" + (d.district || "") + ")";
        originSelect.appendChild(origOpt);
      }
    }
  });

  var netarhat = sorted.find(function (d) {
    return d.name.toLowerCase().includes("netarhat");
  });
  if (netarhat) {
    destSelect.value = netarhat.lat + "," + netarhat.lng;
  }
}

window.filterMapCategory = function (category, buttonEl) {
  document.querySelectorAll(".filter-pill").forEach(function (p) {
    p.classList.remove("active");
  });
  if (buttonEl) buttonEl.classList.add("active");

  if (category === "all") {
    renderMapMarkers(allDestinationsData, currentUserCoordinates);
    if (mapInstance) mapInstance.setView([23.6102, 85.2799], 8);
    showMapStatus("Showing all " + allDestinationsData.length + " destinations across Jharkhand.");
  } else {
    var filtered = allDestinationsData.filter(function (d) {
      var cat = (d.category || "").toLowerCase();
      if (category === "heritage") return cat.includes("heritage") || cat.includes("culture");
      return cat.includes(category);
    });
    renderMapMarkers(filtered, currentUserCoordinates);
    showMapStatus("Filtered by category '" + category + "': " + filtered.length + " locations found.");
  }
};

window.searchMapPlace = function () {
  var input = document.getElementById("mapSearchBox");
  if (!input) return;
  var query = input.value.trim().toLowerCase();
  if (!query) return;

  var found = allDestinationsData.find(function (d) {
    return (d.name + " " + (d.district || "") + " " + (d.description || d.details || "")).toLowerCase().includes(query);
  });

  if (found && found.lat != null && found.lng != null && mapInstance) {
    mapInstance.setView([found.lat, found.lng], 12);
    var dist = currentUserCoordinates ? getDistanceKm(currentUserCoordinates.lat, currentUserCoordinates.lng, found.lat, found.lng) : null;
    var marker = L.marker([found.lat, found.lng]).addTo(mapInstance);
    marker.bindPopup(createMapPopupHtml(found, dist)).openPopup();
    activeMapMarkers.push(marker);
    showMapStatus("Found <strong>" + escapeHtml(found.name) + "</strong> in " + escapeHtml(found.district || "Jharkhand") + ".");
  } else {
    showMapStatus("Destination not found in database. Try searching Netarhat, Betla, or Dassam.", true);
  }
};

var mapSearchInput = document.getElementById("mapSearchBox");
if (mapSearchInput) {
  mapSearchInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") searchMapPlace();
  });
}

// ---------------- NEAR ME 30 KM RADIUS FILTER ----------------

window.findNearMe = function () {
  var radiusEl = document.getElementById("radiusSelect");
  var radiusKm = radiusEl ? parseFloat(radiusEl.value) || 30 : 30;
  showMapStatus("📡 Requesting browser GPS coordinates for " + radiusKm + " km radius...");

  if (!navigator.geolocation) {
    showMapStatus("Geolocation not supported. Click 'Test from Ranchi Hub' below.", true);
    return;
  }

  navigator.geolocation.getCurrentPosition(
    function (position) {
      var userLat = position.coords.latitude;
      var userLng = position.coords.longitude;
      currentUserCoordinates = { lat: userLat, lng: userLng };
      processNearMeSearch(userLat, userLng, radiusKm, false);
    },
    function (error) {
      var errDetail = error.code === error.PERMISSION_DENIED ? "Permission denied." : "Timeout or unavailable.";
      showMapStatus("⚠️ Could not detect your GPS location (" + errDetail + "). Click 'Test from Ranchi Hub' to simulate.", true);
    },
    { enableHighAccuracy: true, timeout: 8000 }
  );
};

window.simulateNearRanchi = function () {
  var radiusEl = document.getElementById("radiusSelect");
  var radiusKm = radiusEl ? parseFloat(radiusEl.value) || 30 : 30;
  var ranchiLat = 23.3441;
  var ranchiLng = 85.3096;
  currentUserCoordinates = { lat: ranchiLat, lng: ranchiLng };
  processNearMeSearch(ranchiLat, ranchiLng, radiusKm, true);
};

function processNearMeSearch(centerLat, centerLng, radiusKm, isSimulated) {
  if (!mapInstance) return;

  if (userLocationCircle) mapInstance.removeLayer(userLocationCircle);
  if (userLocationMarker) mapInstance.removeLayer(userLocationMarker);

  userLocationCircle = L.circle([centerLat, centerLng], {
    radius: radiusKm * 1000,
    color: "#0f766e",
    fillColor: "#10b981",
    fillOpacity: 0.12,
    weight: 2,
    dashArray: "6, 6"
  }).addTo(mapInstance);

  userLocationMarker = L.circleMarker([centerLat, centerLng], {
    radius: 9,
    color: "#ffffff",
    fillColor: "#0284c7",
    fillOpacity: 1,
    weight: 3
  }).addTo(mapInstance);

  var locationLabel = isSimulated ? "📍 Simulated Hub: Ranchi Center" : "📍 You are here";
  userLocationMarker.bindPopup("<b>" + locationLabel + "</b><br><small>Radius: " + radiusKm + " km search area</small>").openPopup();

  var nearbyResults = [];
  allDestinationsData.forEach(function (d) {
    if (d.lat != null && d.lng != null) {
      var dist = getDistanceKm(centerLat, centerLng, d.lat, d.lng);
      if (dist <= radiusKm) {
        nearbyResults.push({ ...d, distance: dist });
      }
    }
  });

  nearbyResults.sort(function (a, b) {
    return a.distance - b.distance;
  });

  renderMapMarkers(nearbyResults, { lat: centerLat, lng: centerLng });

  var listContainer = document.getElementById("nearbyContainer");
  var listElement = document.getElementById("nearbyList");
  var countElement = document.getElementById("nearbyCount");

  if (listContainer && listElement && countElement) {
    listContainer.style.display = "block";
    countElement.textContent = nearbyResults.length;
    listElement.innerHTML = "";

    if (nearbyResults.length > 0) {
      nearbyResults.forEach(function (item) {
        var div = document.createElement("div");
        div.className = "nearby-item";
        div.innerHTML =
          "<div>" +
            "<div class='nearby-title'>" + escapeHtml(item.name) + "</div>" +
            "<div class='nearby-meta'>" + escapeHtml(item.category || "Attraction") + " • " + escapeHtml(item.district || "Jharkhand") + "</div>" +
          "</div>" +
          "<div style='text-align: right;'>" +
            "<span class='distance-badge'>" + item.distance.toFixed(1) + " km</span>" +
            "<div style='margin-top: 4px;'>" +
              "<button type='button' onclick=\"zoomToSpot(" + item.lat + ", " + item.lng + ", '" + escapeHtml(item.name) + "')\" " +
                "style='border: none; background: #e2e8f0; font-size: 0.72rem; padding: 2px 6px; border-radius: 4px; cursor: pointer;'>" +
                "Zoom 🔍" +
              "</button>" +
            "</div>" +
          "</div>";
        listElement.appendChild(div);
      });

      mapInstance.fitBounds(userLocationCircle.getBounds(), { padding: [20, 20] });
      showMapStatus("🎯 Found <strong>" + nearbyResults.length + " attraction(s)</strong> within " + radiusKm + " km of " + (isSimulated ? "Ranchi Hub" : "your location") + ".");
    } else {
      listElement.innerHTML =
        "<div style='padding: 10px; color: #64748b; font-size: 0.82rem; text-align: center;'>" +
          "No attractions within " + radiusKm + " km of coordinates (" + centerLat.toFixed(2) + ", " + centerLng.toFixed(2) + ").<br>" +
          "<button type='button' onclick='simulateNearRanchi()' class='btn-action btn-secondary' style='margin-top: 8px;'>" +
            "🔄 Try 30 km search around Ranchi Hub" +
          "</button>" +
        "</div>";
      mapInstance.fitBounds(userLocationCircle.getBounds(), { padding: [20, 20] });
      showMapStatus("No attractions found within " + radiusKm + " km. Try 'Test from Ranchi Hub' to view nearby spots.", true);
    }
  }
}

window.zoomToSpot = function (lat, lng, name) {
  if (!mapInstance) return;
  mapInstance.setView([lat, lng], 13);
  var marker = activeMapMarkers.find(function (m) {
    var pos = m.getLatLng();
    return Math.abs(pos.lat - lat) < 0.001 && Math.abs(pos.lng - lng) < 0.001;
  });
  if (marker) marker.openPopup();
};

// ---------------- TURN-BY-TURN DRIVING ROUTE (OSRM) ----------------

window.clearDrivingRoute = function () {
  if (routeControl && mapInstance) {
    mapInstance.removeControl(routeControl);
    routeControl = null;
  }
  var summaryBox = document.getElementById("routeSummaryBox");
  if (summaryBox) summaryBox.classList.remove("active");
  var stepsList = document.getElementById("routeStepsList");
  if (stepsList) stepsList.innerHTML = "";
  showMapStatus("Route cleared.");
};

window.calculateDrivingRoute = function () {
  var originVal = document.getElementById("routeOrigin").value;
  var destVal = document.getElementById("routeDest").value;

  if (!destVal) {
    showMapStatus("Please select a destination for the route.", true);
    return;
  }

  if (originVal === "my_location") {
    if (!currentUserCoordinates) {
      showMapStatus("📡 Detecting your GPS location for route starting point...");
      navigator.geolocation.getCurrentPosition(
        function (pos) {
          currentUserCoordinates = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          drawOSRMRoute(currentUserCoordinates.lat, currentUserCoordinates.lng, destVal);
        },
        function () {
          showMapStatus("Could not detect location. Defaulting route start to Ranchi (Capital).", true);
          drawOSRMRoute(23.3441, 85.3096, destVal);
        }
      );
      return;
    } else {
      drawOSRMRoute(currentUserCoordinates.lat, currentUserCoordinates.lng, destVal);
    }
  } else {
    var parts = originVal.split(",").map(Number);
    drawOSRMRoute(parts[0], parts[1], destVal);
  }
};

window.presetRoute = function (origStr, destSubstring) {
  var origSelect = document.getElementById("routeOrigin");
  if (origSelect) origSelect.value = origStr;

  var destSelect = document.getElementById("routeDest");
  if (destSelect) {
    for (var i = 0; i < destSelect.options.length; i++) {
      if (destSelect.options[i].text.toLowerCase().includes(destSubstring.toLowerCase())) {
        destSelect.selectedIndex = i;
        break;
      }
    }
  }
  calculateDrivingRoute();
};

window.planRouteDirectly = function (name, lat, lng) {
  var destSelect = document.getElementById("routeDest");
  if (destSelect) {
    destSelect.value = lat + "," + lng;
  }
  calculateDrivingRoute();
};

function drawOSRMRoute(startLat, startLng, destStr) {
  if (!mapInstance || typeof L.Routing === "undefined") {
    showMapStatus("Routing machine loading. Please try again.", true);
    return;
  }

  var endParts = destStr.split(",").map(Number);
  var endLat = endParts[0];
  var endLng = endParts[1];

  if (routeControl) {
    mapInstance.removeControl(routeControl);
    routeControl = null;
  }

  showMapStatus("🚗 Calculating real road route via Open Source Routing Machine (OSRM)...");

  var start = L.latLng(startLat, startLng);
  var end = L.latLng(endLat, endLng);

  var osrmRouter = L.Routing.osrmv1({
    serviceUrl: "https://router.project-osrm.org/route/v1",
    profile: "driving"
  });

  routeControl = L.Routing.control({
    router: osrmRouter,
    waypoints: [start, end],
    lineOptions: {
      styles: [
        { color: "#ffffff", opacity: 0.9, weight: 8 },
        { color: "#0f766e", opacity: 0.9, weight: 5 }
      ]
    },
    routeWhileDragging: false,
    addWaypoints: false,
    showAlternatives: false,
    collapsible: true
  }).addTo(mapInstance);

  routeControl.on("routesfound", function (e) {
    var route = e.routes[0];
    var distKm = (route.summary.totalDistance / 1000).toFixed(1);
    var totalMinutes = Math.round(route.summary.totalTime / 60);
    var hours = Math.floor(totalMinutes / 60);
    var mins = totalMinutes % 60;
    var timeStr = (hours > 0 ? hours + "h " : "") + mins + " mins";

    showMapStatus("✅ Turn-by-Turn Road Route Ready: <strong>" + distKm + " km</strong> (~" + timeStr + ") via highway network.");

    var summaryBox = document.getElementById("routeSummaryBox");
    var distanceEl = document.getElementById("routeDistance");
    var durationEl = document.getElementById("routeDuration");
    var stepsList = document.getElementById("routeStepsList");

    if (summaryBox && distanceEl && durationEl && stepsList) {
      summaryBox.classList.add("active");
      distanceEl.textContent = "📏 Road Distance: " + distKm + " km";
      durationEl.textContent = "⏱️ Est. Driving Time: " + timeStr;

      stepsList.innerHTML = "";
      if (route.instructions && route.instructions.length > 0) {
        route.instructions.forEach(function (step) {
          var li = document.createElement("li");
          var stepDist =
            step.distance < 1000
              ? Math.round(step.distance) + " m"
              : (step.distance / 1000).toFixed(1) + " km";
          li.innerHTML = "<strong>" + escapeHtml(step.text) + "</strong> <span style='color:#64748b; font-size:0.75rem;'>(" + stepDist + ")</span>";
          stepsList.appendChild(li);
        });
      }
    }
  });

  routeControl.on("routingerror", function (err) {
    console.warn("OSRM routing warning:", err);
    showMapStatus("⚠️ OSRM public service is taking longer to respond. Retrying with fallback polyline...", true);
  });
}

// ==========================================
// 5. BOOKING LIFECYCLE & TEST PAYMENT GATEWAY
// ==========================================

var rateMap = {
  "Verified Guide": 800,
  "Community Homestay": 1200,
  "Cultural Event": 350,
  "Eco-Tour Package": 2500
};

function updateBookingTotalFare() {
  var typeSelect = document.getElementById("bookingType");
  var travelersInput = document.getElementById("travelersCount");
  var priceLabel = document.getElementById("pricePerUnit");
  var totalLabel = document.getElementById("bookingTotalAmount");

  if (!typeSelect || !travelersInput || !priceLabel || !totalLabel) return;

  var type = typeSelect.value;
  var rate = rateMap[type] || 800;
  var travelers = parseInt(travelersInput.value, 10) || 1;
  var total = rate * travelers;

  priceLabel.textContent = "₹" + rate.toLocaleString("en-IN") + (type.includes("Homestay") ? " / person/night" : " / person");
  totalLabel.textContent = "₹" + total.toLocaleString("en-IN");
  return total;
}

var bookingTypeEl = document.getElementById("bookingType");
var travelersCountEl = document.getElementById("travelersCount");
if (bookingTypeEl) bookingTypeEl.addEventListener("change", updateBookingTotalFare);
if (travelersCountEl) travelersCountEl.addEventListener("input", updateBookingTotalFare);

var bookingForm = document.getElementById("bookingForm");
if (bookingForm) {
  bookingForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    var result = document.getElementById("bookingResult");
    result.textContent = "Processing reservation...";

    var touristName = document.getElementById("touristName").value.trim();
    var touristEmail = document.getElementById("touristEmail").value.trim();
    var touristPhone = document.getElementById("touristPhone").value.trim();
    var serviceType = document.getElementById("bookingType").value;
    var destination = document.getElementById("bookingDestination").value.trim();
    var tourDate = document.getElementById("tourDate").value;
    var travelers = parseInt(document.getElementById("travelersCount").value, 10) || 1;
    var specialRequests = document.getElementById("specialRequests").value.trim();
    var totalAmount = updateBookingTotalFare() || 800;

    var payload = {
      tourist_name: touristName,
      email: touristEmail,
      phone: touristPhone,
      service_type: serviceType,
      destination: destination,
      tour_date: tourDate,
      travelers: travelers,
      total_amount: totalAmount,
      special_requests: specialRequests
    };

    try {
      var res = await fetch(API_BASE + "/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      var data = await res.json();
      if (!res.ok) throw new Error(data.error || "Booking failed");

      result.innerHTML =
        "<span style='color: #166534;'>✅ Booking initiated (ID: #" +
        data.booking.id +
        "). Status: <strong>" +
        data.booking.status +
        "</strong></span>";

      currentActiveBooking = data.booking;
      loadBookings();
      openPaymentModal(data.booking);
    } catch (err) {
      result.textContent = "Error: " + err.message;
    }
  });
}

async function loadBookings() {
  var list = document.getElementById("bookingList");
  if (!list) return;
  try {
    var res = await fetch(API_BASE + "/api/bookings");
    if (!res.ok) throw new Error("API error");
    var bookings = await res.json();
    if (!bookings.length) {
      list.innerHTML = "<li>No recent bookings yet.</li>";
      return;
    }
    list.innerHTML = bookings
      .slice(0, 5)
      .map(function (b) {
        var statusBadge = "<span class='status-badge status-" + (b.status || "pending").toLowerCase() + "'>" + (b.status || "Pending") + "</span>";
        return (
          "<li>" +
            "<div>" +
              "<strong>#" + b.id + " " + escapeHtml(b.service_type || b.destination) + "</strong> (" + escapeHtml(b.tourist_name) + ")" +
              "<div style='font-size: 0.8rem; color: #64748b;'>" + (b.tour_date || "Date TBA") + " • " + (b.travelers || 1) + " travelers • ₹" + (b.total_amount || 0) + "</div>" +
            "</div>" +
            statusBadge +
          "</li>"
        );
      })
      .join("");
  } catch (err) {
    list.innerHTML = "<li>Offline mode - bookings saved locally.</li>";
  }
}

window.openPaymentModal = function (booking) {
  var modal = document.getElementById("paymentModal");
  if (!modal || !booking) return;

  document.getElementById("modalBookingId").textContent = "#JHK-" + booking.id;
  document.getElementById("modalTouristName").textContent = booking.tourist_name || "-";
  document.getElementById("modalDestination").textContent = (booking.destination || "") + " (" + (booking.service_type || "") + ")";
  document.getElementById("modalDateTravelers").textContent = (booking.tour_date || "-") + " • " + (booking.travelers || 1) + " Traveler(s)";
  document.getElementById("modalAmount").textContent = "₹" + (booking.total_amount || 800).toLocaleString("en-IN");

  document.getElementById("paymentStepCheckout").classList.remove("hidden");
  document.getElementById("paymentStepSuccess").classList.add("hidden");
  modal.classList.remove("hidden");
  modal.style.display = "flex";
};

window.closePaymentModal = function () {
  var modal = document.getElementById("paymentModal");
  if (modal) {
    modal.classList.add("hidden");
    modal.style.display = "none";
  }
};

window.selectPaymentMethod = function (el, method) {
  selectedPaymentMethod = method;
  document.querySelectorAll(".payment-method-option").forEach(function (opt) {
    opt.classList.remove("selected");
  });
  el.classList.add("selected");

  var upiBox = document.getElementById("upiSimBox");
  if (upiBox) {
    if (method === "UPI") {
      upiBox.innerHTML =
        "<div style='font-size: 0.88rem; color: #475569; margin-bottom: 8px;'>Scan Simulated QR or approve UPI request</div>" +
        "<div style='display: inline-block; background: #fff; padding: 10px; border: 1px dashed #0f766e; border-radius: 8px;'>" +
        "<span style='font-size: 40px;'>📲</span><div style='font-size: 0.75rem; color: #0f766e; font-weight: 600;'>tourism.jharkhand@upi</div></div>";
    } else if (method === "Card") {
      upiBox.innerHTML =
        "<div style='font-size: 0.85rem; color: #475569; text-align: left; max-width: 320px; margin: 0 auto;'>" +
        "<input type='text' placeholder='Card Number: 4532 •••• •••• 9812' style='width:100%; padding:8px; border:1px solid #cbd5e1; border-radius:6px; margin-bottom:8px;' value='4532 •••• •••• 9812' disabled>" +
        "<div style='display:flex; gap:8px;'><input type='text' value='12/28' disabled style='flex:1; padding:8px; border:1px solid #cbd5e1; border-radius:6px;'><input type='password' value='•••' disabled style='width:80px; padding:8px; border:1px solid #cbd5e1; border-radius:6px;'></div></div>";
    } else {
      upiBox.innerHTML =
        "<div style='font-size: 0.85rem; color: #475569;'>" +
        "Redirecting via <strong>State Bank of India / HDFC Bank</strong> Simulated Gateway</div>";
    }
  }
};

window.processTestPayment = async function () {
  var payBtn = document.getElementById("payNowBtn");
  if (!currentActiveBooking) return;

  payBtn.disabled = true;
  payBtn.textContent = "Verifying Transaction...";

  try {
    var res = await fetch(API_BASE + "/api/bookings/" + currentActiveBooking.id + "/pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        payment_method: selectedPaymentMethod,
        payment_gateway: "SimulatedGateway"
      })
    });
    var data = await res.json();
    if (!res.ok) throw new Error(data.error || "Payment processing failed");

    currentActiveBooking = data.booking;
    document.getElementById("successPaymentId").textContent = data.booking.payment_id || "PAY_JHK_SUCCESS";
    document.getElementById("paymentStepCheckout").classList.add("hidden");
    document.getElementById("paymentStepSuccess").classList.remove("hidden");
    loadBookings();
    if (isAdminAuthenticated()) loadAdminBookings();
  } catch (err) {
    alert("Payment simulation error: " + err.message);
  } finally {
    payBtn.disabled = false;
    payBtn.textContent = "Pay Now (Test Mode)";
  }
};

window.downloadReceiptPdf = function () {
  if (!currentActiveBooking) return;
  var b = currentActiveBooking;

  if (typeof window.jspdf === "undefined") {
    alert("PDF library is loading. Please try again in a few moments.");
    return;
  }

  var doc = new window.jspdf.jsPDF();
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, 210, 36, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text("Government of Jharkhand - Tourism Department", 14, 18);
  doc.setFontSize(11);
  doc.text("Official E-Booking Confirmation & Payment Tax Invoice", 14, 27);

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(11);

  doc.text("Booking Reference:", 14, 48);
  doc.setFont(undefined, "bold");
  doc.text("#JHK-" + b.id, 65, 48);
  doc.setFont(undefined, "normal");

  doc.text("Payment Transaction ID:", 14, 56);
  doc.setFont(undefined, "bold");
  doc.text(String(b.payment_id || "PAY_JHK_OFFLINE"), 65, 56);
  doc.setFont(undefined, "normal");

  doc.text("Booking Status:", 14, 64);
  doc.setFont(undefined, "bold");
  doc.setTextColor(22, 101, 52);
  doc.text(String(b.status || "Confirmed").toUpperCase(), 65, 64);
  doc.setTextColor(30, 41, 59);
  doc.setFont(undefined, "normal");

  doc.line(14, 70, 196, 70);

  doc.text("Tourist Name:", 14, 80);
  doc.text(String(b.tourist_name || "-"), 65, 80);

  doc.text("Contact Phone:", 14, 88);
  doc.text(String(b.phone || "-"), 65, 88);

  doc.text("Service Type:", 14, 96);
  doc.text(String(b.service_type || "-"), 65, 96);

  doc.text("Destination:", 14, 104);
  doc.text(String(b.destination || "-"), 65, 104);

  doc.text("Tour / Check-in Date:", 14, 112);
  doc.text(String(b.tour_date || "-"), 65, 112);

  doc.text("Number of Travelers:", 14, 120);
  doc.text(String(b.travelers || 1), 65, 120);

  doc.text("Payment Method:", 14, 128);
  doc.text(String(b.payment_method || selectedPaymentMethod), 65, 128);

  doc.line(14, 134, 196, 134);

  doc.setFontSize(13);
  doc.setFont(undefined, "bold");
  doc.text("Total Paid:", 14, 144);
  doc.setTextColor(15, 118, 110);
  doc.text("INR " + Number(b.total_amount || 0).toLocaleString("en-IN"), 65, 144);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.setFont(undefined, "normal");
  doc.text("Issued by Smart Tourism Jharkhand Portal • Helpline: 1800-345-6555 / 112", 14, 160);
  doc.text("Please present this receipt along with a valid Government Photo ID at the destination.", 14, 166);

  doc.save("Jharkhand_Tourism_Booking_JHK-" + b.id + ".pdf");
};

// ==========================================
// 6. LIVE METEOROLOGY & WEATHER ADVISORY
// ==========================================

async function loadLiveWeather() {
  var grid = document.getElementById("weatherGrid");
  if (!grid) return;
  grid.innerHTML = "<div class='weather-card'><p>Fetching real-time weather from Open-Meteo...</p></div>";

  try {
    var res = await fetch(API_BASE + "/api/weather");
    if (!res.ok) throw new Error("API error");
    var data = await res.json();
    var spots = data.spots || [];

    if (!spots.length) throw new Error("No weather data");

    grid.innerHTML = spots
      .map(function (s) {
        return (
          "<div class='weather-card'>" +
            "<div class='weather-header'>" +
              "<div>" +
                "<h4 style='margin: 0 0 2px; color:#0f766e;'>" + escapeHtml(s.name) + "</h4>" +
                "<span style='font-size: 0.8rem; color:#64748b;'>" + escapeHtml(s.district) + " • " + escapeHtml(s.altitude) + "</span>" +
              "</div>" +
              "<span style='font-size: 28px;'>" + escapeHtml(s.icon) + "</span>" +
            "</div>" +
            "<div style='display: flex; align-items: baseline; gap: 8px; margin: 10px 0 6px;'>" +
              "<span class='weather-temp'>" + (s.temp_c != null ? s.temp_c + "°C" : "--") + "</span>" +
              "<span style='font-weight: 600; color: #334155; font-size: 0.95rem;'>" + escapeHtml(s.condition) + "</span>" +
            "</div>" +
            "<div style='font-size: 0.82rem; color: #64748b;'>" +
              "💨 Wind: " + (s.wind_kph != null ? s.wind_kph + " km/h" : "--") + " • Humidity: " + (s.humidity != null ? s.humidity + "%" : "--") +
            "</div>" +
            "<div class='weather-advisory'>" +
              "<strong>Advisory:</strong> " + escapeHtml(s.advisory) +
            "</div>" +
          "</div>"
        );
      })
      .join("");
  } catch (err) {
    grid.innerHTML = "<div class='weather-card'><p style='color:#dc2626;'>Weather service currently unavailable. Please check back later.</p></div>";
  }
}

// ==========================================
// 7. CONVERSATIONAL AI TOURIST GUIDE
// ==========================================

var chatInput = document.getElementById("chatInput");
var chatSend = document.getElementById("chatSend");
var chatMessages = document.getElementById("chatMessages");
var chatLanguage = document.getElementById("chatLanguage");

async function sendChatMessage(promptText) {
  var text = promptText || (chatInput ? chatInput.value.trim() : "");
  if (!text || !chatMessages) return;

  var userBubble = document.createElement("div");
  userBubble.className = "chat-bubble user";
  userBubble.textContent = text;
  chatMessages.appendChild(userBubble);
  if (chatInput) chatInput.value = "";
  chatMessages.scrollTop = chatMessages.scrollHeight;

  var loadingBubble = document.createElement("div");
  loadingBubble.className = "chat-bubble assistant";
  loadingBubble.textContent = "AI Guide is thinking...";
  chatMessages.appendChild(loadingBubble);
  chatMessages.scrollTop = chatMessages.scrollHeight;

  var lang = chatLanguage ? chatLanguage.value : "en";

  try {
    var res = await fetch(API_BASE + "/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, language: lang })
    });
    var data = await res.json();
    loadingBubble.innerHTML =
      (data.reply || "Sorry, I could not process your query.").replace(/\n/g, "<br>") +
      "<div style='font-size: 0.72rem; color: #64748b; margin-top: 6px; text-align: right;'>" +
      (data.source === "Gemini AI" ? "✨ Powered by Gemini 1.5 Flash" : "🌿 Jharkhand Tourism Guide Knowledgebase") +
      "</div>";
  } catch (err) {
    loadingBubble.textContent = "Unable to connect to AI server. Please try again.";
  }
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

if (chatSend) {
  chatSend.addEventListener("click", function () {
    sendChatMessage();
  });
}
if (chatInput) {
  chatInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") sendChatMessage();
  });
}

window.sendQuickPrompt = function (promptText) {
  sendChatMessage(promptText);
};

// ==========================================
// 8. VOCAL FOR LOCAL & FESTIVAL MODULES
// ==========================================

window.filterFestivals = function (season, btn) {
  var cards = document.querySelectorAll(".festival-card");
  var buttons = document.querySelectorAll(".festival-filter-btn");

  buttons.forEach(function (b) {
    b.classList.remove("active");
  });
  if (btn) btn.classList.add("active");

  cards.forEach(function (card) {
    if (season === "all" || card.getAttribute("data-season") === season) {
      card.style.display = "block";
    } else {
      card.style.display = "none";
    }
  });
};

window.verifyAndTakePledge = function () {
  var p1 = document.getElementById("pledge1");
  var p2 = document.getElementById("pledge2");
  var p3 = document.getElementById("pledge3");
  var p4 = document.getElementById("pledge4");

  if (!p1.checked || !p2.checked || !p3.checked || !p4.checked) {
    alert("Please check all 4 eco-pledge commitments to earn your Green Traveler certificate badge.");
    return;
  }

  localStorage.setItem("jharkhandGreenPledge", "true");
  renderPledgeBadge();
};

function renderPledgeBadge() {
  var slot = document.getElementById("pledgeBadgeSlot");
  if (!slot) return;
  var user = getUserSession();
  var userName = user && user.name ? user.name : "Responsible Traveler";

  slot.innerHTML =
    '<div class="pledge-badge">' +
      "<span>🌱 <strong>Green Traveler Verified</strong> (" + escapeHtml(userName) + ")</span>" +
    "</div>";
}

window.openCraftModal = function (craftName, shgName, phone, location) {
  document.getElementById("craftModalTitle").textContent = "Inquire: " + craftName;
  document.getElementById("craftModalShg").textContent = shgName;
  document.getElementById("craftModalPhone").textContent = phone;
  document.getElementById("craftModalLocation").textContent = location;

  var user = getUserSession();
  if (user && user.name) {
    document.getElementById("craftInquirerName").value = user.name;
  }
  document.getElementById("craftInquiryMsg").textContent = "";
  var modal = document.getElementById("craftModal");
  if (modal) {
    modal.classList.remove("hidden");
    modal.style.display = "flex";
  }
};

window.closeCraftModal = function () {
  var modal = document.getElementById("craftModal");
  if (modal) {
    modal.classList.add("hidden");
    modal.style.display = "none";
  }
};

window.sendCraftInquiry = function (e) {
  e.preventDefault();
  var msg = document.getElementById("craftInquiryMsg");
  msg.style.color = "#166534";
  msg.textContent = "✅ Inquiry submitted! The artisan cooperative will contact you shortly on WhatsApp/Phone.";
  setTimeout(function () {
    closeCraftModal();
    msg.textContent = "";
  }, 2200);
};

// ==========================================
// 9. PROVIDERS & SENTIMENT FEEDBACK
// ==========================================

async function loadProviders() {
  var list = document.getElementById("providerList");
  if (!list) return;
  try {
    var res = await fetch(API_BASE + "/api/providers");
    if (!res.ok) throw new Error("API error");
    var providers = await res.json();
    if (!providers.length) {
      list.innerHTML = "<li>No registered providers yet.</li>";
      return;
    }
    list.innerHTML = providers
      .map(function (p) {
        return "<li><strong>" + escapeHtml(p.name) + "</strong> (" + escapeHtml(p.category) + ") - " + escapeHtml(p.location) + "</li>";
      })
      .join("");
  } catch (err) {
    list.innerHTML = "<li>Offline mode - sample providers loaded.</li>";
  }
}

var providerForm = document.getElementById("providerForm");
if (providerForm) {
  providerForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    var name = document.getElementById("providerName").value.trim();
    var category = document.getElementById("providerCategory").value;
    var location = document.getElementById("providerLocation").value.trim();

    try {
      var res = await fetch(API_BASE + "/api/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, category, location })
      });
      if (!res.ok) throw new Error("Failed to register provider");
      providerForm.reset();
      loadProviders();
      if (isAdminAuthenticated()) loadAdminStats();
    } catch (err) {
      alert("Error: " + err.message);
    }
  });
}

async function loadFeedback() {
  var list = document.getElementById("feedbackList");
  var summary = document.getElementById("sentimentSummary");
  if (!list) return;

  try {
    var res = await fetch(API_BASE + "/api/feedback");
    if (!res.ok) throw new Error("API error");
    var feedbacks = await res.json();
    if (!feedbacks.length) {
      list.innerHTML = "<li>No feedback submitted yet.</li>";
      if (summary) summary.textContent = "Awaiting feedback.";
      return;
    }

    var posCount = feedbacks.filter(function (f) {
      return (f.sentiment || "").toLowerCase() === "positive";
    }).length;
    var pct = Math.round((posCount / feedbacks.length) * 100);

    if (summary) {
      summary.innerHTML = "<strong>" + pct + "% Positive Sentiment</strong> based on " + feedbacks.length + " traveler reviews.";
    }

    list.innerHTML = feedbacks
      .slice(0, 5)
      .map(function (f) {
        return "<li>" + escapeHtml(f.message) + " <em>(" + escapeHtml(f.sentiment || "Neutral") + ")</em></li>";
      })
      .join("");
  } catch (err) {
    list.innerHTML = "<li>Feedback service offline.</li>";
  }
}

var feedbackForm = document.getElementById("feedbackForm");
if (feedbackForm) {
  feedbackForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    var message = document.getElementById("feedbackMessage").value.trim();
    try {
      var res = await fetch(API_BASE + "/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message })
      });
      if (!res.ok) throw new Error("Failed to submit feedback");
      feedbackForm.reset();
      loadFeedback();
    } catch (err) {
      alert("Error: " + err.message);
    }
  });
}

// ==========================================
// 10. PUBLIC MOBILE NAVIGATION & INTERACTION
// ==========================================

var mobileToggle = document.getElementById("mobileNavToggle");
if (mobileToggle) {
  mobileToggle.addEventListener("click", function() {
    var menu = document.getElementById("travelNavMenu");
    if (menu) menu.classList.toggle("mobile-open");
  });
}

document.querySelectorAll(".travel-nav-item a").forEach(function(link) {
  link.addEventListener("click", function() {
    var menu = document.getElementById("travelNavMenu");
    if (menu) menu.classList.remove("mobile-open");
  });
});

// ==========================================
// 12. FEATURED HOTELS SHOWCASE (INDEX.HTML)
// ==========================================
async function loadFeaturedHotels() {
  var grid = document.getElementById("featuredHotelsGrid");
  if (!grid) return;

  grid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 30px; color: #64748b;">⏳ Loading verified eco-resorts &amp; stays...</div>';

  try {
    var res = await fetch(API_BASE + "/api/hotels");
    if (!res.ok) throw new Error("Failed to fetch hotels");
    var hotels = await res.json();
    var featured = hotels.slice(0, 3);

    if (!featured.length) {
      grid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 20px; color: #64748b;">No hotels found.</div>';
      return;
    }

    grid.innerHTML = featured.map(function (h) {
      var amenitiesList = (h.amenities || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean);
      var amenityBadges = amenitiesList.slice(0, 3).map(function (a) {
        return '<span class="hotel-amenity-tag">' + escapeHtml(a) + '</span>';
      }).join("");

      var fallbackImg = "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=700&auto=format&fit=crop";

      return (
        '<div class="hotel-card">' +
          '<div class="hotel-card-image-wrap">' +
            '<img src="' + escapeHtml(h.image_url || fallbackImg) + '" alt="' + escapeHtml(h.name) + '" onerror="this.src=\'' + fallbackImg + '\'">' +
            '<span class="hotel-type-badge">' + escapeHtml(h.hotel_type || "Eco Resort") + '</span>' +
            '<span class="hotel-district-badge">📍 ' + escapeHtml(h.district) + '</span>' +
            '<span class="hotel-rating-badge">★ ' + (h.rating ? Number(h.rating).toFixed(1) : "4.8") + '</span>' +
          '</div>' +
          '<div class="hotel-card-body">' +
            '<h4 class="hotel-card-title">' + escapeHtml(h.name) + '</h4>' +
            '<div class="hotel-card-location">📌 ' + escapeHtml(h.address) + '</div>' +
            '<p class="hotel-card-desc">' + escapeHtml(h.description || "Comfortable eco retreat amidst lush forests.") + '</p>' +
            '<div class="hotel-card-amenities">' + amenityBadges + '</div>' +
            '<div class="hotel-card-footer">' +
              '<div class="hotel-price-block">' +
                '<span class="hotel-price-label">Starting From</span>' +
                '<span class="hotel-price-val">₹' + Number(h.price_per_night).toLocaleString("en-IN") + '<small> / night</small></span>' +
              '</div>' +
              '<div>' +
                '<a href="hotel-details.html?id=' + h.id + '" class="btn btn-dark" style="padding: 8px 14px; font-size: 0.85rem;">' +
                  'View &amp; Book ➔' +
                '</a>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join("");
  } catch (err) {
    console.error("Error loading featured hotels:", err);
    grid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 20px; color: #dc2626;">Unable to load featured hotels.</div>';
  }
}

// ==========================================
// 13. HOME TOUR PACKAGES (INDEX.HTML)
// ==========================================
async function loadHomePackages() {
  var grid = document.getElementById("homePackagesGrid");
  if (!grid) return;

  grid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 30px; color: #64748b;">⏳ Loading handcrafted holiday packages...</div>';

  try {
    var res = await fetch(API_BASE + "/api/packages");
    if (!res.ok) throw new Error("Failed to load packages");
    var pkgs = await res.json();

    if (!pkgs.length) {
      grid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 20px; color: #64748b;">No packages currently available.</div>';
      return;
    }

    var featuredPkgs = pkgs.slice(0, 3);
    grid.innerHTML = featuredPkgs.map(function (p) {
      return (
        '<div class="pkg-card">' +
          '<div class="pkg-card-img-wrap">' +
            '<img src="' + escapeHtml(p.image_url) + '" alt="' + escapeHtml(p.title) + '" loading="lazy">' +
            '<span class="pkg-duration-badge">' + p.duration_days + ' Days / ' + p.duration_nights + ' Nights</span>' +
            '<span class="pkg-category-badge">' + escapeHtml(p.badge || p.category) + '</span>' +
          '</div>' +
          '<div class="pkg-card-body">' +
            '<h4 class="pkg-card-title"><a href="package-details.html?id=' + p.id + '" style="color:inherit; text-decoration:none;">' + escapeHtml(p.title) + '</a></h4>' +
            '<div class="pkg-route-line">📍 ' + escapeHtml(p.destinations_covered) + '</div>' +
            '<div class="pkg-inclusions-strip">' +
              '<span class="pkg-inc-tag">🏨 Stay</span>' +
              '<span class="pkg-inc-tag">🚗 AC Cab</span>' +
              '<span class="pkg-inc-tag">🍽️ Breakfast</span>' +
              '<span class="pkg-inc-tag">🎟️ Sightseeing</span>' +
            '</div>' +
            '<p class="pkg-card-desc">' + escapeHtml(p.description) + '</p>' +
            '<div class="pkg-card-footer">' +
              '<div class="pkg-price-block">' +
                '<span class="pkg-price-label">Starting From</span>' +
                '<span class="pkg-price-val">' + formatINR(p.starting_price) + '<small> / person*</small></span>' +
                '<span class="pkg-price-sample">*Sample tariff</span>' +
              '</div>' +
              '<div class="pkg-card-actions">' +
                '<a href="package-details.html?id=' + p.id + '" class="btn btn-dark" style="padding: 9px 14px; font-size: 0.85rem; text-decoration:none;">' +
                  'View Details ➔' +
                '</a>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join("");
  } catch (err) {
    console.error("Error loading home packages:", err);
    grid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 20px; color: #dc2626;">Unable to load tour packages.</div>';
  }
}

// Toggle FAQ item
window.toggleFaq = function (buttonEl) {
  var faqItem = buttonEl.closest(".faq-item");
  if (!faqItem) return;
  var isActive = faqItem.classList.contains("active");

  document.querySelectorAll(".faq-item").forEach(function (item) {
    item.classList.remove("active");
  });

  if (!isActive) {
    faqItem.classList.add("active");
  }
};

// ==========================================
// 11. INITIALIZATION ON PAGE LOAD
// ==========================================

setupUserSession();
loadDestinations();
loadHomePackages();
