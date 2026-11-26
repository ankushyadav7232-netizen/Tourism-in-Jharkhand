var API_BASE = "http://127.0.0.1:3000";
var adminToken = sessionStorage.getItem("adminToken") || "";
var allDestinations = [];
var allHotels = [];
var activeHotelForRooms = null;
var currentAdminTab = "overview";

function formatDate(value) {
  if (!value) return "-";
  return new Date(value).toLocaleString();
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatINR(val) {
  return "₹" + Number(val || 0).toLocaleString("en-IN");
}

function renderRows(targetId, rows, rowBuilder, emptyMessage, colSpan) {
  var body = document.getElementById(targetId);
  if (!body) return;
  if (!rows || !rows.length) {
    body.innerHTML = "<tr><td colspan='" + colSpan + "' style='text-align:center; padding: 28px; color: #64748b; font-weight: 500;'>" + emptyMessage + "</td></tr>";
    return;
  }
  body.innerHTML = rows.map(rowBuilder).join("");
}

// ==========================================
// 1. HOTEL STATS OVERVIEW
// ==========================================
async function loadHotelStats() {
  try {
    var res = await fetch(API_BASE + "/api/admin/hotel-stats", {
      headers: { Authorization: "Bearer " + adminToken }
    });
    if (!res.ok) return;
    var stats = await res.json();

    var statHotels = document.getElementById("statHotelsCount");
    var statRooms = document.getElementById("statRoomsCount");
    var statBookings = document.getElementById("statHotelBookings");
    var statConfirmed = document.getElementById("statConfirmedBookings");
    var statRev = document.getElementById("statHotelRevenue");

    if (statHotels) statHotels.textContent = stats.total_hotels || 0;
    if (statRooms) statRooms.textContent = stats.total_room_types || 0;
    if (statBookings) statBookings.textContent = stats.total_hotel_bookings || 0;
    if (statConfirmed) statConfirmed.textContent = stats.confirmed_hotel_bookings || 0;
    if (statRev) statRev.textContent = formatINR(stats.total_hotel_revenue || 0);

    // Also update destinations count if element exists
    var destRes = await fetch(API_BASE + "/api/destinations");
    if (destRes.ok) {
      var dests = await destRes.json();
      var statDest = document.getElementById("statDestCount");
      if (statDest) statDest.textContent = dests.length || 0;
    }
  } catch (err) {
    console.error("Error loading hotel stats:", err);
  }
}

// ==========================================
// 2. HOTEL BOOKINGS MANAGEMENT
// ==========================================
async function loadHotelBookings() {
  try {
    var res = await fetch(API_BASE + "/api/admin/hotel-bookings", {
      headers: { Authorization: "Bearer " + adminToken }
    });
    if (!res.ok) throw new Error("Unauthorized");
    var rows = await res.json();

    renderRows(
      "hotelBookingsBody",
      rows,
      function (b) {
        var statusBadge = "";
        if (b.booking_status === "Confirmed") {
          statusBadge = "<span style='background:#dcfce7; color:#166534; padding:3px 8px; border-radius:12px; font-size:0.75rem; font-weight:700;'>🟢 Confirmed</span>";
        } else if (b.booking_status === "Cancelled") {
          statusBadge = "<span style='background:#fee2e2; color:#dc2626; padding:3px 8px; border-radius:12px; font-size:0.75rem; font-weight:700;'>🔴 Cancelled</span>";
        } else if (b.booking_status === "Completed") {
          statusBadge = "<span style='background:#e0f2fe; color:#0369a1; padding:3px 8px; border-radius:12px; font-size:0.75rem; font-weight:700;'>🏁 Completed</span>";
        } else {
          statusBadge = "<span style='background:#fef3c7; color:#92400e; padding:3px 8px; border-radius:12px; font-size:0.75rem; font-weight:700;'>⏳ " + escapeHtml(b.booking_status) + "</span>";
        }

        var payBadge = b.payment_status === "Paid"
          ? "<span style='color:#16a34a; font-weight:700;'>Paid</span>"
          : "<span style='color:#d97706; font-weight:700;'>Pending</span>";

        var actions = "";
        if (b.booking_status === "Confirmed") {
          actions =
            "<button type='button' class='btn-sm' style='background:#0284c7; color:#fff;' onclick='updateHotelBookingStatus(" + b.id + ", \"Completed\")' title='Mark as Completed'>🏁 Check-out</button> " +
            "<button type='button' class='btn-sm btn-delete' onclick='updateHotelBookingStatus(" + b.id + ", \"Cancelled\")' title='Cancel Booking'>Cancel</button>";
        } else if (b.booking_status === "Cancelled") {
          actions = "<button type='button' class='btn-sm' style='background:#10b981; color:#fff;' onclick='updateHotelBookingStatus(" + b.id + ", \"Confirmed\")'>Re-confirm</button>";
        } else {
          actions = "<span style='color:#64748b; font-size:0.75rem;'>No action</span>";
        }

        return (
          "<tr>" +
          "<td><strong style='color:#0f766e;'>#" + b.id + "</strong><br><span style='font-size:0.72rem; color:#64748b;'>" + escapeHtml(b.booking_ref || "") + "</span></td>" +
          "<td><strong>" + escapeHtml(b.guest_name) + "</strong><br><span style='font-size:0.78rem; color:#64748b;'>" + escapeHtml(b.guest_email) + "<br>" + escapeHtml(b.guest_phone || "") + "</span></td>" +
          "<td><strong>" + escapeHtml(b.hotel_name || "Hotel #" + b.hotel_id) + "</strong><br><span style='font-size:0.78rem; color:#0f766e;'>" + escapeHtml(b.room_name || b.room_type_name || "Standard Room") + "</span></td>" +
          "<td><span style='font-size:0.8rem;'>" + escapeHtml(b.check_in_date) + " → " + escapeHtml(b.check_out_date) + "<br>(" + b.total_nights + " nights)</span></td>" +
          "<td>" + b.number_of_rooms + "R / " + b.number_of_guests + "G</td>" +
          "<td><strong style='color:#0f766e;'>" + formatINR(b.total_amount || b.total_price) + "</strong></td>" +
          "<td>" + payBadge + "</td>" +
          "<td>" + statusBadge + "</td>" +
          "<td>" + actions + "</td>" +
          "</tr>"
        );
      },
      "No hotel bookings found in database.",
      9
    );
  } catch (err) {
    console.error("Error loading hotel bookings:", err);
  }
}

async function updateHotelBookingStatus(bookingId, newStatus) {
  if (!confirm("Are you sure you want to mark this booking as " + newStatus + "?")) return;
  try {
    var res = await fetch(API_BASE + "/api/admin/hotel-bookings/" + bookingId + "/status", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + adminToken
      },
      body: JSON.stringify({ status: newStatus })
    });
    if (!res.ok) throw new Error("Failed to update status");
    await loadHotelBookings();
    await loadHotelStats();
  } catch (err) {
    alert("Error updating booking status: " + err.message);
  }
}

// ==========================================
// 3. HOTELS CRUD MANAGEMENT
// ==========================================
async function loadHotelsAdmin() {
  try {
    var res = await fetch(API_BASE + "/api/admin/hotels", {
      headers: { Authorization: "Bearer " + adminToken }
    });
    if (!res.ok) throw new Error("Unauthorized");
    allHotels = await res.json();

    renderRows(
      "hotelsBody",
      allHotels,
      function (h) {
        var img = h.image_url || "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=100";
        var roomCount = h.total_rooms != null ? h.total_rooms : (h.room_types_count || 1);
        return (
          "<tr>" +
          "<td>#" + h.id + "</td>" +
          "<td><img src='" + escapeHtml(img) + "' alt='" + escapeHtml(h.name) + "' style='width:52px; height:38px; object-fit:cover; border-radius:6px;'></td>" +
          "<td><strong>" + escapeHtml(h.name) + "</strong></td>" +
          "<td>📍 " + escapeHtml(h.district) + "</td>" +
          "<td><span class='artisan-shg-badge' style='background:#ccfbf1; color:#0f766e;'>" + escapeHtml(h.hotel_type || "Eco Resort") + "</span></td>" +
          "<td>⭐ " + Number(h.rating || 4.5).toFixed(1) + "</td>" +
          "<td><strong style='color:#0f766e;'>" + formatINR(h.price_per_night || h.base_price) + "</strong></td>" +
          "<td>" + roomCount + " Rooms</td>" +
          "<td>" +
          "<button type='button' class='btn-sm' style='background:#0f766e; color:#fff;' onclick='manageRoomsForHotel(" + h.id + ")'>🛏️ Rooms</button> " +
          "<button type='button' class='btn-sm' style='background:#334155; color:#fff;' onclick='editHotel(" + h.id + ")'>Edit</button> " +
          "<button type='button' class='btn-sm btn-delete' onclick='deleteHotel(" + h.id + ")'>Delete</button>" +
          "</td>" +
          "</tr>"
        );
      },
      "No hotel properties registered in database.",
      9
    );
  } catch (err) {
    console.error("Error loading admin hotels:", err);
  }
}

function editHotel(id) {
  var h = allHotels.find(function (item) { return item.id == id; });
  if (!h) return;

  var idEl = document.getElementById("hotelFormId");
  if (!idEl) return;

  idEl.value = h.id;
  document.getElementById("hotelNameInput").value = h.name || "";
  document.getElementById("hotelDistrictInput").value = h.district || "";
  document.getElementById("hotelTypeInput").value = h.hotel_type || "Eco Resort";
  document.getElementById("hotelPriceInput").value = h.price_per_night || "";
  document.getElementById("hotelRatingInput").value = h.rating != null ? h.rating : 4.8;
  document.getElementById("hotelImageUrlInput").value = h.image_url || "";
  document.getElementById("hotelAddressInput").value = h.address || "";
  document.getElementById("hotelAmenitiesInput").value = h.amenities || "";
  document.getElementById("hotelDescInput").value = h.description || "";

  document.getElementById("hotelFormTitle").textContent = "Edit Hotel: " + h.name + " (#" + h.id + ")";
  document.getElementById("hotelSaveBtn").textContent = "Update Hotel Property";
  document.getElementById("hotelCancelBtn").classList.remove("hidden");

  var formCard = document.getElementById("hotelFormCard");
  if (formCard) formCard.scrollIntoView({ behavior: "smooth" });
}

function cancelHotelEdit() {
  var form = document.getElementById("hotelForm");
  if (!form) return;
  form.reset();
  document.getElementById("hotelFormId").value = "";
  document.getElementById("hotelFormTitle").textContent = "Add New Hotel Property";
  document.getElementById("hotelSaveBtn").textContent = "Save Hotel Property";
  document.getElementById("hotelCancelBtn").classList.add("hidden");
  document.getElementById("hotelFormMessage").textContent = "";
}

async function deleteHotel(id) {
  if (!confirm("Are you sure you want to delete Hotel #" + id + "? All associated rooms will also be deleted.")) return;
  try {
    var res = await fetch(API_BASE + "/api/admin/hotels/" + id, {
      method: "DELETE",
      headers: { Authorization: "Bearer " + adminToken }
    });
    if (!res.ok) throw new Error("Delete failed");
    await loadHotelsAdmin();
    await loadHotelStats();
    if (document.getElementById("hotelFormId") && document.getElementById("hotelFormId").value == id) {
      cancelHotelEdit();
    }
  } catch (err) {
    alert("Failed to delete hotel: " + err.message);
  }
}

function bindHotelForm() {
  var form = document.getElementById("hotelForm");
  if (!form || form.__bound) return;
  form.__bound = true;

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    var hotelId = document.getElementById("hotelFormId").value;
    var msgEl = document.getElementById("hotelFormMessage");

    var payload = {
      name: document.getElementById("hotelNameInput").value.trim(),
      district: document.getElementById("hotelDistrictInput").value.trim(),
      hotel_type: document.getElementById("hotelTypeInput").value,
      price_per_night: parseFloat(document.getElementById("hotelPriceInput").value) || 0,
      rating: parseFloat(document.getElementById("hotelRatingInput").value) || 4.5,
      image_url: document.getElementById("hotelImageUrlInput").value.trim(),
      address: document.getElementById("hotelAddressInput").value.trim(),
      amenities: document.getElementById("hotelAmenitiesInput").value.trim(),
      description: document.getElementById("hotelDescInput").value.trim()
    };

    var method = hotelId ? "PUT" : "POST";
    var endpoint = hotelId ? API_BASE + "/api/admin/hotels/" + hotelId : API_BASE + "/api/admin/hotels";

    msgEl.style.color = "#0f766e";
    msgEl.textContent = "Saving hotel...";

    try {
      var res = await fetch(endpoint, {
        method: method,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + adminToken
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        var errData = await res.json().catch(function () { return {}; });
        throw new Error(errData.error || "Save failed");
      }

      msgEl.style.color = "#16a34a";
      msgEl.textContent = hotelId ? "Hotel updated successfully!" : "Hotel created successfully!";

      cancelHotelEdit();
      await loadHotelsAdmin();
      await loadHotelStats();
      setTimeout(function () { msgEl.textContent = ""; }, 4000);
    } catch (err) {
      msgEl.style.color = "#dc2626";
      msgEl.textContent = err.message;
    }
  });
}

// ==========================================
// 4. ROOM INVENTORY MODAL MANAGEMENT
// ==========================================
async function manageRoomsForHotel(hotelId) {
  try {
    var res = await fetch(API_BASE + "/api/hotels/" + hotelId);
    if (!res.ok) throw new Error("Could not fetch hotel details");
    activeHotelForRooms = await res.json();

    document.getElementById("roomModalHotelTitle").textContent = "Manage Rooms: " + activeHotelForRooms.name;
    document.getElementById("roomModalHotelSub").textContent = "Total configured rooms: " + (activeHotelForRooms.rooms ? activeHotelForRooms.rooms.length : 0);

    renderHotelRoomsTable(activeHotelForRooms.rooms || []);
    document.getElementById("roomModalOverlay").classList.remove("hidden");
  } catch (err) {
    alert("Failed to load rooms: " + err.message);
  }
}

function closeRoomModal() {
  document.getElementById("roomModalOverlay").classList.add("hidden");
  activeHotelForRooms = null;
}

function renderHotelRoomsTable(rooms) {
  var tbody = document.getElementById("hotelRoomsTableBody");
  if (!tbody) return;

  if (!rooms.length) {
    tbody.innerHTML = "<tr><td colspan='6' style='text-align:center; padding:16px; color:#64748b;'>No room types configured. Add your first room type below.</td></tr>";
    return;
  }

  tbody.innerHTML = rooms
    .map(function (r) {
      return (
        "<tr>" +
        "<td><strong>" + escapeHtml(r.room_name || r.room_type_name) + "</strong></td>" +
        "<td><strong style='color:#0f766e;'>" + formatINR(r.price_per_night) + "</strong></td>" +
        "<td>" + (r.capacity_guests || r.capacity || 2) + " Guests</td>" +
        "<td>" + (r.total_rooms || 5) + " Rooms</td>" +
        "<td>" + escapeHtml(r.bed_type || "1 King Bed") + "</td>" +
        "<td><button type='button' class='btn-sm btn-delete' onclick='deleteRoomType(" + r.id + ")'>Remove</button></td>" +
        "</tr>"
      );
    })
    .join("");
}

async function submitNewRoomType(e) {
  e.preventDefault();
  if (!activeHotelForRooms) return;

  var msgEl = document.getElementById("roomFormMsg");
  msgEl.style.color = "#0f766e";
  msgEl.textContent = "Adding room...";

  var payload = {
    room_type_name: document.getElementById("newRoomName").value.trim(),
    price_per_night: parseFloat(document.getElementById("newRoomPrice").value) || 0,
    capacity: parseInt(document.getElementById("newRoomCapacity").value, 10) || 2,
    total_rooms: parseInt(document.getElementById("newRoomTotal").value, 10) || 5,
    bed_type: document.getElementById("newRoomBed").value.trim() || "1 King Bed",
    image_url: document.getElementById("newRoomImg").value.trim()
  };

  try {
    var res = await fetch(API_BASE + "/api/admin/hotels/" + activeHotelForRooms.id + "/rooms", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + adminToken
      },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      var errData = await res.json().catch(function () { return {}; });
      throw new Error(errData.error || "Failed to add room type");
    }

    msgEl.style.color = "#16a34a";
    msgEl.textContent = "Room type added successfully!";
    document.getElementById("addRoomForm").reset();

    await manageRoomsForHotel(activeHotelForRooms.id);
    await loadHotelsAdmin();
    await loadHotelStats();
    setTimeout(function () { msgEl.textContent = ""; }, 3000);
  } catch (err) {
    msgEl.style.color = "#dc2626";
    msgEl.textContent = err.message;
  }
}

async function deleteRoomType(roomId) {
  if (!confirm("Are you sure you want to remove this room type?")) return;
  try {
    var res = await fetch(API_BASE + "/api/admin/rooms/" + roomId, {
      method: "DELETE",
      headers: { Authorization: "Bearer " + adminToken }
    });

    if (!res.ok) throw new Error("Delete failed");
    if (activeHotelForRooms) {
      await manageRoomsForHotel(activeHotelForRooms.id);
      await loadHotelsAdmin();
      await loadHotelStats();
    }
  } catch (err) {
    alert("Error deleting room: " + err.message);
  }
}

// ==========================================
// 5. DESTINATIONS CRUD MANAGEMENT
// ==========================================
async function loadDestinations() {
  try {
    var response = await fetch(API_BASE + "/api/destinations");
    if (!response.ok) throw new Error("Failed to fetch destinations");
    allDestinations = await response.json();

    renderRows(
      "destinationsBody",
      allDestinations,
      function (item) {
        var defaultImg = "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=100";
        var imgUrl = item.image_url || defaultImg;
        var coords = (item.lat && item.lng) ? (Number(item.lat).toFixed(2) + ", " + Number(item.lng).toFixed(2)) : "None";

        return (
          "<tr>" +
          "<td>#" + item.id + "</td>" +
          "<td><img src='" + escapeHtml(imgUrl) + "' alt='" + escapeHtml(item.name) + "' style='width:52px; height:38px; object-fit:cover; border-radius:6px;' onerror=\"this.src='" + defaultImg + "'\"></td>" +
          "<td><strong>" + escapeHtml(item.name) + "</strong></td>" +
          "<td><span class='artisan-shg-badge' style='background:#ccfbf1; color:#0f766e;'>" + escapeHtml(item.category) + "</span></td>" +
          "<td>📍 " + escapeHtml(item.district || "-") + "</td>" +
          "<td>" + escapeHtml(item.best_time_to_visit || "-") + "</td>" +
          "<td><strong style='color:#0f766e;'>" + escapeHtml(item.entry_fee || "Free") + "</strong></td>" +
          "<td><span style='font-size:0.75rem; color:#64748b;'>" + coords + "</span></td>" +
          "<td>" +
          "<button type='button' class='btn-sm' style='background:#334155; color:#fff;' onclick='editDest(" + item.id + ")'>Edit</button> " +
          "<button type='button' class='btn-sm btn-delete' onclick='deleteDest(" + item.id + ")'>Delete</button>" +
          "</td>" +
          "</tr>"
        );
      },
      "No destinations found in database.",
      9
    );
  } catch (error) {
    console.error("Error loading destinations:", error);
  }
}

function editDest(id) {
  var d = allDestinations.find(function (item) { return item.id == id; });
  if (!d) return;

  var idEl = document.getElementById("destId");
  if (!idEl) return;

  idEl.value = d.id;
  document.getElementById("destName").value = d.name || "";
  document.getElementById("destCategory").value = d.category || "Nature";
  document.getElementById("destDistrict").value = d.district || "";
  document.getElementById("destDescription").value = d.description || "";
  document.getElementById("destImageUrl").value = d.image_url || "";
  document.getElementById("destBestTime").value = d.best_time_to_visit || "";
  document.getElementById("destEntryFee").value = d.entry_fee || "";
  document.getElementById("destLat").value = d.lat != null ? d.lat : "";
  document.getElementById("destLng").value = d.lng != null ? d.lng : "";

  document.getElementById("destFormTitle").textContent = "Edit Destination: " + d.name + " (#" + d.id + ")";
  document.getElementById("destSaveBtn").textContent = "Update Destination";
  document.getElementById("destCancelBtn").classList.remove("hidden");

  var formCard = document.getElementById("destinationFormCard");
  if (formCard) formCard.scrollIntoView({ behavior: "smooth" });
}

function cancelDestEdit() {
  var form = document.getElementById("destForm");
  if (!form) return;
  form.reset();
  document.getElementById("destId").value = "";
  document.getElementById("destFormTitle").textContent = "Add New Destination";
  document.getElementById("destSaveBtn").textContent = "Save Destination";
  document.getElementById("destCancelBtn").classList.add("hidden");
  document.getElementById("destMessage").textContent = "";
}

async function deleteDest(id) {
  if (!confirm("Are you sure you want to delete Destination #" + id + "?")) return;
  try {
    var response = await fetch(API_BASE + "/api/destinations/" + id, {
      method: "DELETE",
      headers: { Authorization: "Bearer " + adminToken }
    });
    if (!response.ok) throw new Error("Failed to delete");
    await loadDestinations();
    if (document.getElementById("destId") && document.getElementById("destId").value == id) {
      cancelDestEdit();
    }
  } catch (error) {
    alert("Failed to delete destination: " + error.message);
  }
}

function bindDestForm() {
  var form = document.getElementById("destForm");
  if (!form || form.__bound) return;
  form.__bound = true;

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    var destId = document.getElementById("destId").value;
    var msgEl = document.getElementById("destMessage");

    var payload = {
      name: document.getElementById("destName").value.trim(),
      category: document.getElementById("destCategory").value,
      district: document.getElementById("destDistrict").value.trim(),
      description: document.getElementById("destDescription").value.trim(),
      image_url: document.getElementById("destImageUrl").value.trim(),
      best_time_to_visit: document.getElementById("destBestTime").value.trim(),
      entry_fee: document.getElementById("destEntryFee").value.trim(),
      lat: document.getElementById("destLat").value,
      lng: document.getElementById("destLng").value
    };

    var method = destId ? "PUT" : "POST";
    var endpoint = destId ? API_BASE + "/api/destinations/" + destId : API_BASE + "/api/destinations";

    msgEl.style.color = "#0f766e";
    msgEl.textContent = "Saving destination...";

    try {
      var response = await fetch(endpoint, {
        method: method,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + adminToken
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        var errData = await response.json().catch(function () { return {}; });
        throw new Error(errData.error || "Failed to save destination");
      }

      msgEl.style.color = "#16a34a";
      msgEl.textContent = destId ? "Destination updated successfully!" : "Destination created successfully!";

      cancelDestEdit();
      await loadDestinations();
      setTimeout(function () { msgEl.textContent = ""; }, 4000);
    } catch (error) {
      msgEl.style.color = "#dc2626";
      msgEl.textContent = error.message;
    }
  });
}

// ==========================================
// 6. TOUR BOOKINGS MANAGEMENT
// ==========================================
async function loadBookings() {
  try {
    var response = await fetch(API_BASE + "/api/admin/bookings", {
      headers: { Authorization: "Bearer " + adminToken }
    });
    if (!response.ok) throw new Error("Unauthorized");
    var rows = await response.json();

    renderRows(
      "bookingsBody",
      rows,
      function (item) {
        var statusBadge = "";
        if (item.status === "Approved") {
          statusBadge = "<span style='background:#dcfce7; color:#166534; padding:3px 8px; border-radius:12px; font-size:0.75rem; font-weight:700;'>🟢 Approved</span>";
        } else if (item.status === "Rejected") {
          statusBadge = "<span style='background:#fee2e2; color:#dc2626; padding:3px 8px; border-radius:12px; font-size:0.75rem; font-weight:700;'>🔴 Rejected</span>";
        } else if (item.status === "Completed") {
          statusBadge = "<span style='background:#e0f2fe; color:#0369a1; padding:3px 8px; border-radius:12px; font-size:0.75rem; font-weight:700;'>🏁 Completed</span>";
        } else {
          statusBadge = "<span style='background:#fef3c7; color:#92400e; padding:3px 8px; border-radius:12px; font-size:0.75rem; font-weight:700;'>⏳ Pending</span>";
        }

        var payBadge = item.payment_status === "Paid"
          ? "<span style='color:#16a34a; font-weight:700;'>Paid</span>"
          : "<span style='color:#d97706; font-weight:700;'>Pending</span>";

        var actionBtns = "";
        if (item.status !== "Approved") {
          actionBtns += "<button type='button' class='btn-sm' style='background:#10b981; color:#fff;' onclick='updateStatus(" + item.id + ", \"Approved\")'>Approve</button> ";
        }
        if (item.status !== "Rejected") {
          actionBtns += "<button type='button' class='btn-sm btn-delete' onclick='updateStatus(" + item.id + ", \"Rejected\")'>Reject</button> ";
        }
        if (item.status === "Approved") {
          actionBtns += "<button type='button' class='btn-sm' style='background:#0284c7; color:#fff;' onclick='updateStatus(" + item.id + ", \"Completed\")'>Complete</button>";
        }

        return (
          "<tr>" +
          "<td><strong style='color:#0f766e;'>#" + item.id + "</strong></td>" +
          "<td><strong>" + escapeHtml(item.name) + "</strong></td>" +
          "<td><span style='font-size:0.78rem;'>" + escapeHtml(item.email || "-") + "<br>" + escapeHtml(item.phone || "-") + "</span></td>" +
          "<td>" + escapeHtml(item.type) + " - " + escapeHtml(item.destination) + "</td>" +
          "<td>" + escapeHtml(item.tour_date || "-") + "</td>" +
          "<td>" + (item.travelers || 1) + " Pax</td>" +
          "<td><strong style='color:#0f766e;'>" + formatINR(item.amount) + "</strong></td>" +
          "<td>" + payBadge + "</td>" +
          "<td>" + statusBadge + "</td>" +
          "<td>" + actionBtns + "</td>" +
          "</tr>"
        );
      },
      "No tour bookings recorded in database.",
      10
    );
  } catch (error) {
    console.error("Error loading tour bookings:", error);
  }
}

async function updateStatus(id, newStatus) {
  if (!confirm("Are you sure you want to mark this booking as " + newStatus + "?")) return;
  try {
    var response = await fetch(API_BASE + "/api/admin/bookings/" + id + "/status", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + adminToken
      },
      body: JSON.stringify({ status: newStatus })
    });
    if (!response.ok) throw new Error("Failed to update status");
    await loadBookings();
  } catch (error) {
    alert("Error updating booking status: " + error.message);
  }
}

// ==========================================
// 7. REGISTERED USERS MANAGEMENT
// ==========================================
async function loadUsersAdmin() {
  try {
    var res = await fetch(API_BASE + "/api/admin/users", {
      headers: { Authorization: "Bearer " + adminToken }
    });
    if (!res.ok) return;
    var rows = await res.json();
    renderRows(
      "usersBody",
      rows,
      function (u) {
        var roleBadge = u.role === "admin"
          ? "<span style='background:#fef3c7; color:#92400e; padding:3px 10px; border-radius:12px; font-size:0.75rem; font-weight:700;'>👑 Admin</span>"
          : "<span style='background:#f1f5f9; color:#475569; padding:3px 10px; border-radius:12px; font-size:0.75rem; font-weight:600;'>👤 User</span>";
        return (
          "<tr>" +
          "<td>#" + u.id + "</td>" +
          "<td><strong>" + escapeHtml(u.name) + "</strong></td>" +
          "<td>" + escapeHtml(u.email) + "</td>" +
          "<td>" + roleBadge + "</td>" +
          "<td>" + formatDate(u.created_at) + "</td>" +
          "</tr>"
        );
      },
      "No registered user accounts found.",
      5
    );
  } catch (err) {
    console.error("Error loading users:", err);
  }
}

// ==========================================
// 8. TOUR PACKAGES MANAGEMENT
// ==========================================
async function loadPackagesAdmin() {
  try {
    var res = await fetch(API_BASE + "/api/admin/packages", {
      headers: { Authorization: "Bearer " + adminToken }
    });
    if (!res.ok) return;
    var rows = await res.json();
    renderRows(
      "packagesBody",
      rows,
      function (p) {
        var img = p.image_url || "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=120";
        return (
          "<tr>" +
          "<td>#" + p.id + "</td>" +
          "<td><img src='" + escapeHtml(img) + "' style='width:52px; height:38px; object-fit:cover; border-radius:6px;'></td>" +
          "<td><strong>" + escapeHtml(p.title) + "</strong></td>" +
          "<td>" + escapeHtml(p.duration_days + " Days / " + p.duration_nights + " Nights") + "</td>" +
          "<td>" + escapeHtml(p.destinations_covered || "-") + "</td>" +
          "<td><strong style='color:#0f766e;'>" + formatINR(p.starting_price) + "</strong></td>" +
          "<td><span class='artisan-shg-badge' style='background:#ccfbf1; color:#0f766e;'>" + escapeHtml(p.category || "Holiday") + "</span></td>" +
          "</tr>"
        );
      },
      "No tour packages found in database.",
      7
    );
  } catch (err) {
    console.error("Error loading packages:", err);
  }
}

// ==========================================
// 9. RESTAURANTS MANAGEMENT
// ==========================================
async function loadRestaurantsAdmin() {
  try {
    var res = await fetch(API_BASE + "/api/admin/restaurants", {
      headers: { Authorization: "Bearer " + adminToken }
    });
    if (!res.ok) return;
    var rows = await res.json();
    renderRows(
      "restaurantsBody",
      rows,
      function (r) {
        var img = r.image_url || "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=120";
        return (
          "<tr>" +
          "<td>#" + r.id + "</td>" +
          "<td><img src='" + escapeHtml(img) + "' style='width:52px; height:38px; object-fit:cover; border-radius:6px;'></td>" +
          "<td><strong>" + escapeHtml(r.name) + "</strong></td>" +
          "<td>📍 " + escapeHtml(r.district) + "</td>" +
          "<td>" + escapeHtml(r.cuisine) + "</td>" +
          "<td>⭐ " + escapeHtml(r.rating || "4.5") + "</td>" +
          "<td>" + escapeHtml(r.specialties || "-") + "</td>" +
          "</tr>"
        );
      },
      "No restaurants found in database.",
      7
    );
  } catch (err) {
    console.error("Error loading restaurants:", err);
  }
}

// ==========================================
// 10. PROVIDERS MANAGEMENT
// ==========================================
async function loadProviders() {
  try {
    var response = await fetch(API_BASE + "/api/admin/providers", {
      headers: { Authorization: "Bearer " + adminToken }
    });
    if (!response.ok) throw new Error("Unauthorized");
    var rows = await response.json();
    renderRows(
      "providersBody",
      rows,
      function (item) {
        return (
          "<tr>" +
          "<td>#" + item.id + "</td>" +
          "<td><strong>" + escapeHtml(item.name) + "</strong></td>" +
          "<td><span class='artisan-shg-badge' style='background:#f0fdfa; color:#0f766e;'>" + escapeHtml(item.category) + "</span></td>" +
          "<td>📍 " + escapeHtml(item.location) + "</td>" +
          "<td>" + formatDate(item.created_at) + "</td>" +
          "</tr>"
        );
      },
      "No providers registered.",
      5
    );
  } catch (error) {
    console.error("Error loading providers:", error);
  }
}

// ==========================================
// 11. FEEDBACK MANAGEMENT
// ==========================================
async function loadFeedback() {
  try {
    var response = await fetch(API_BASE + "/api/admin/feedback", {
      headers: { Authorization: "Bearer " + adminToken }
    });
    if (!response.ok) throw new Error("Unauthorized");
    var rows = await response.json();
    renderRows(
      "feedbackBody",
      rows,
      function (item) {
        var sentimentBadge = "";
        if (item.sentiment === "positive") {
          sentimentBadge = "<span style='background:#dcfce7; color:#166534; padding:3px 8px; border-radius:12px; font-size:0.75rem; font-weight:700;'>😊 Positive</span>";
        } else if (item.sentiment === "negative") {
          sentimentBadge = "<span style='background:#fee2e2; color:#dc2626; padding:3px 8px; border-radius:12px; font-size:0.75rem; font-weight:700;'>😟 Negative</span>";
        } else {
          sentimentBadge = "<span style='background:#f1f5f9; color:#475569; padding:3px 8px; border-radius:12px; font-size:0.75rem; font-weight:600;'>😐 Neutral</span>";
        }

        return (
          "<tr>" +
          "<td>#" + item.id + "</td>" +
          "<td>" + escapeHtml(item.message) + "</td>" +
          "<td>" + sentimentBadge + "</td>" +
          "<td>" + formatDate(item.created_at) + "</td>" +
          "</tr>"
        );
      },
      "No visitor feedback recorded.",
      4
    );
  } catch (error) {
    console.error("Error loading feedback:", error);
  }
}

// ==========================================================
// 12. DYNAMIC COMPONENT DEFINITIONS FOR THE 11 SIDEBAR ITEMS
// ==========================================================
var ADMIN_COMPONENTS = {
  "overview": {
    title: "Dashboard Overview",
    render: function () {
      return (
        '<div class="admin-panel-card">' +
          '<div class="admin-page-header">' +
            '<div>' +
              '<span class="artisan-shg-badge" style="background:#ccfbf1; color:#0f766e;">Executive Summary</span>' +
              '<h2>Tourism Operations Dashboard</h2>' +
              '<p style="margin: 4px 0 0; color: #64748b; font-size: 0.92rem;">Real-time monitoring of accommodation bookings, inventory, revenue, and destinations.</p>' +
            '</div>' +
            '<div>' +
              '<span style="font-size: 0.85rem; color: #16a34a; font-weight: 700; background: #dcfce7; padding: 4px 12px; border-radius: 20px;">🟢 SQLite Database Connected</span>' +
            '</div>' +
          '</div>' +
          '<div class="admin-stats-grid">' +
            '<div class="admin-stat-card">' +
              '<div class="admin-stat-number" id="statHotelsCount">0</div>' +
              '<div class="admin-stat-label">Verified Hotels</div>' +
            '</div>' +
            '<div class="admin-stat-card">' +
              '<div class="admin-stat-number" id="statRoomsCount">0</div>' +
              '<div class="admin-stat-label">Total Room Types</div>' +
            '</div>' +
            '<div class="admin-stat-card">' +
              '<div class="admin-stat-number" id="statHotelBookings">0</div>' +
              '<div class="admin-stat-label">Hotel Bookings</div>' +
            '</div>' +
            '<div class="admin-stat-card">' +
              '<div class="admin-stat-number" id="statConfirmedBookings" style="color: #16a34a;">0</div>' +
              '<div class="admin-stat-label">Confirmed Stays</div>' +
            '</div>' +
            '<div class="admin-stat-card">' +
              '<div class="admin-stat-number" id="statHotelRevenue" style="color: #0f766e;">₹0</div>' +
              '<div class="admin-stat-label">Hotel Revenue</div>' +
            '</div>' +
            '<div class="admin-stat-card">' +
              '<div class="admin-stat-number" id="statDestCount" style="color: #0f766e;">0</div>' +
              '<div class="admin-stat-label">Active Destinations</div>' +
            '</div>' +
          '</div>' +
          '<div style="margin-top: 32px;">' +
            '<h3 style="font-size: 1.15rem; color: #0f766e; margin-bottom: 14px;">Quick Management Shortcuts</h3>' +
            '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px;">' +
              '<div onclick="switchAdminTab(\'hotel-reservations\')" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:16px; cursor:pointer; transition:all 0.2s;" onmouseover="this.style.borderColor=\'#0f766e\'" onmouseout="this.style.borderColor=\'#e2e8f0\'">' +
                '<div style="font-size: 1.5rem; margin-bottom: 6px;">🏨</div>' +
                '<strong>Hotel Reservations</strong>' +
                '<p style="margin:4px 0 0; font-size:0.82rem; color:#64748b;">Review guest manifests &amp; check-outs</p>' +
              '</div>' +
              '<div onclick="switchAdminTab(\'destinations\')" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:16px; cursor:pointer; transition:all 0.2s;" onmouseover="this.style.borderColor=\'#0f766e\'" onmouseout="this.style.borderColor=\'#e2e8f0\'">' +
                '<div style="font-size: 1.5rem; margin-bottom: 6px;">🏔️</div>' +
                '<strong>Destinations CRUD</strong>' +
                '<p style="margin:4px 0 0; font-size:0.82rem; color:#64748b;">Manage waterfalls, parks &amp; fees</p>' +
              '</div>' +
              '<div onclick="switchAdminTab(\'hotels-inventory\')" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:16px; cursor:pointer; transition:all 0.2s;" onmouseover="this.style.borderColor=\'#0f766e\'" onmouseout="this.style.borderColor=\'#e2e8f0\'">' +
                '<div style="font-size: 1.5rem; margin-bottom: 6px;">🏡</div>' +
                '<strong>Hotels &amp; Inventory</strong>' +
                '<p style="margin:4px 0 0; font-size:0.82rem; color:#64748b;">Configure tariffs &amp; room types</p>' +
              '</div>' +
              '<div onclick="switchAdminTab(\'tour-bookings\')" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:16px; cursor:pointer; transition:all 0.2s;" onmouseover="this.style.borderColor=\'#0f766e\'" onmouseout="this.style.borderColor=\'#e2e8f0\'">' +
                '<div style="font-size: 1.5rem; margin-bottom: 6px;">🎫</div>' +
                '<strong>Tour Bookings</strong>' +
                '<p style="margin:4px 0 0; font-size:0.82rem; color:#64748b;">Approve tour packages &amp; guides</p>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    },
    mount: function () {
      loadHotelStats();
    }
  },

  "hotel-reservations": {
    title: "Hotel Reservations",
    render: function () {
      return (
        '<div class="admin-panel-card">' +
          '<div class="admin-panel-card-header">' +
            '<div>' +
              '<span class="artisan-shg-badge" style="background:#ccfbf1; color:#0f766e;">🏨 Reservations</span>' +
              '<h3 style="margin: 4px 0 0; font-size: 1.35rem; color: #0f766e;">Hotel Bookings &amp; Guest Manifest</h3>' +
              '<p style="margin: 2px 0 0; color: #64748b; font-size: 0.88rem;">Manage guest check-ins, approvals, and cancellations.</p>' +
            '</div>' +
          '</div>' +
          '<div class="table-wrap">' +
            '<table class="data-table">' +
              '<thead>' +
                '<tr>' +
                  '<th>Ref ID</th>' +
                  '<th>Guest Details</th>' +
                  '<th>Hotel &amp; Room</th>' +
                  '<th>Stay Dates</th>' +
                  '<th>Qty</th>' +
                  '<th>Total</th>' +
                  '<th>Payment</th>' +
                  '<th>Status</th>' +
                  '<th>Actions</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody id="hotelBookingsBody">' +
                '<tr><td colspan="9" style="text-align:center; padding: 20px; color: #64748b;">⏳ Loading reservations...</td></tr>' +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>'
      );
    },
    mount: function () {
      loadHotelBookings();
    }
  },

  "hotels-inventory": {
    title: "Hotels & Inventory",
    render: function () {
      return (
        '<div class="admin-panel-card">' +
          '<div class="admin-panel-card-header">' +
            '<div>' +
              '<span class="artisan-shg-badge" style="background:#0f766e; color:#ffffff;">🏡 Inventory Management</span>' +
              '<h3 style="margin: 4px 0 0; font-size: 1.35rem; color: #0f766e;">Verified Hotel Listings &amp; Tariffs (CRUD)</h3>' +
              '<p style="margin: 2px 0 0; color: #64748b; font-size: 0.88rem;">Add, update, and manage hotel properties and room tariffs.</p>' +
            '</div>' +
            '<a href="#hotelFormCard" class="btn btn-dark" style="padding: 8px 16px; font-size: 0.88rem;">+ Add New Hotel</a>' +
          '</div>' +
          '<div class="table-wrap">' +
            '<table class="data-table">' +
              '<thead>' +
                '<tr>' +
                  '<th>ID</th>' +
                  '<th>Image</th>' +
                  '<th>Hotel Name</th>' +
                  '<th>District</th>' +
                  '<th>Type</th>' +
                  '<th>Rating</th>' +
                  '<th>Base Price</th>' +
                  '<th>Total Rooms</th>' +
                  '<th>Actions</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody id="hotelsBody">' +
                '<tr><td colspan="9" style="text-align:center; padding: 20px; color: #64748b;">⏳ Loading hotels...</td></tr>' +
              '</tbody>' +
            '</table>' +
          '</div>' +
          '<div class="tool-card" id="hotelFormCard" style="margin-top: 28px; border: 1px solid #cbd5e1;">' +
            '<h4 id="hotelFormTitle" style="font-size: 1.25rem; margin: 0 0 16px; color:#0f766e;">Add New Hotel Property</h4>' +
            '<form id="hotelForm">' +
              '<input type="hidden" id="hotelFormId" value="">' +
              '<div class="form-grid-two">' +
                '<div>' +
                  '<label for="hotelNameInput">Hotel Name *</label>' +
                  '<input type="text" id="hotelNameInput" placeholder="e.g. Netarhat Pine Retreat" required>' +
                '</div>' +
                '<div>' +
                  '<label for="hotelDistrictInput">District / Location *</label>' +
                  '<input type="text" id="hotelDistrictInput" placeholder="e.g. Latehar" required>' +
                '</div>' +
                '<div>' +
                  '<label for="hotelTypeInput">Property Type *</label>' +
                  '<select id="hotelTypeInput" required>' +
                    '<option value="Eco Resort">Eco Resort</option>' +
                    '<option value="Nature Camp">Nature Camp</option>' +
                    '<option value="Luxury Hotel">Luxury Hotel</option>' +
                    '<option value="Heritage Stay">Heritage Stay</option>' +
                    '<option value="Budget Lodge">Budget Lodge</option>' +
                  '</select>' +
                '</div>' +
                '<div>' +
                  '<label for="hotelPriceInput">Base Price Per Night (₹) *</label>' +
                  '<input type="number" id="hotelPriceInput" placeholder="e.g. 3200" required>' +
                '</div>' +
                '<div>' +
                  '<label for="hotelRatingInput">Rating (1.0 - 5.0)</label>' +
                  '<input type="number" step="0.1" id="hotelRatingInput" placeholder="4.8" value="4.8">' +
                '</div>' +
                '<div>' +
                  '<label for="hotelImageUrlInput">Cover Image URL *</label>' +
                  '<input type="url" id="hotelImageUrlInput" placeholder="https://images.unsplash.com/..." required>' +
                '</div>' +
                '<div class="form-full">' +
                  '<label for="hotelAddressInput">Full Address *</label>' +
                  '<input type="text" id="hotelAddressInput" placeholder="e.g. Pine View Road, Netarhat, Latehar - 829221" required>' +
                '</div>' +
                '<div class="form-full">' +
                  '<label for="hotelAmenitiesInput">Amenities (comma-separated)</label>' +
                  '<input type="text" id="hotelAmenitiesInput" placeholder="e.g. Free Wi-Fi, Swimming Pool, Veg Dining, Forest Safari, Bonfire">' +
                '</div>' +
                '<div class="form-full">' +
                  '<label for="hotelDescInput">Description *</label>' +
                  '<textarea id="hotelDescInput" rows="3" style="width: 100%; padding: 10px; border: 1.5px solid #cbd5e1; border-radius: 8px; font-family: inherit; margin-bottom: 12px;" placeholder="Highlight property features, nature views, and hospitality..." required></textarea>' +
                '</div>' +
              '</div>' +
              '<div style="display: flex; gap: 10px; align-items: center; margin-top: 10px;">' +
                '<button type="submit" class="btn btn-dark" id="hotelSaveBtn">Save Hotel Property</button>' +
                '<button type="button" class="btn btn-secondary hidden" id="hotelCancelBtn" onclick="cancelHotelEdit()">Cancel Edit</button>' +
                '<span id="hotelFormMessage" style="font-weight: 600; margin-left: 10px;"></span>' +
              '</div>' +
            '</form>' +
          '</div>' +
        '</div>'
      );
    },
    mount: function () {
      loadHotelsAdmin();
      bindHotelForm();
    }
  },

  "destinations": {
    title: "Destinations (CRUD)",
    render: function () {
      return (
        '<div class="admin-panel-card">' +
          '<div class="admin-panel-card-header">' +
            '<div>' +
              '<span class="artisan-shg-badge" style="background:#ccfbf1; color:#0f766e;">🏔️ Sights &amp; Heritage</span>' +
              '<h3 style="margin: 4px 0 0; font-size: 1.35rem; color: #0f766e;">Tourist Destinations (CRUD)</h3>' +
              '<p style="margin: 2px 0 0; color: #64748b; font-size: 0.88rem;">Manage tourist destinations, waterfalls, temples, coordinates, and entry fees.</p>' +
            '</div>' +
            '<a href="#destinationFormCard" class="btn btn-dark" style="padding: 8px 16px; font-size: 0.88rem;">+ Add New Place</a>' +
          '</div>' +
          '<div class="table-wrap">' +
            '<table class="data-table">' +
              '<thead>' +
                '<tr>' +
                  '<th>ID</th>' +
                  '<th>Image</th>' +
                  '<th>Name</th>' +
                  '<th>Category</th>' +
                  '<th>District</th>' +
                  '<th>Best Time</th>' +
                  '<th>Entry Fee</th>' +
                  '<th>Coordinates</th>' +
                  '<th>Actions</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody id="destinationsBody">' +
                '<tr><td colspan="9" style="text-align:center; padding: 20px; color: #64748b;">⏳ Loading destinations...</td></tr>' +
              '</tbody>' +
            '</table>' +
          '</div>' +
          '<div class="tool-card" id="destinationFormCard" style="margin-top: 28px; border: 1px solid #cbd5e1;">' +
            '<h4 id="destFormTitle" style="font-size: 1.25rem; margin: 0 0 16px; color:#0f766e;">Add New Destination</h4>' +
            '<form id="destForm">' +
              '<input type="hidden" id="destId" value="">' +
              '<div class="form-grid-two">' +
                '<div>' +
                  '<label for="destName">Destination Name *</label>' +
                  '<input type="text" id="destName" placeholder="e.g. Netarhat" required>' +
                '</div>' +
                '<div>' +
                  '<label for="destCategory">Category *</label>' +
                  '<select id="destCategory" required>' +
                    '<option value="Nature">Nature</option>' +
                    '<option value="Heritage">Heritage</option>' +
                    '<option value="Spiritual">Spiritual</option>' +
                    '<option value="Service">Service</option>' +
                  '</select>' +
                '</div>' +
                '<div>' +
                  '<label for="destDistrict">District</label>' +
                  '<input type="text" id="destDistrict" placeholder="e.g. Latehar">' +
                '</div>' +
                '<div>' +
                  '<label for="destEntryFee">Entry Fee</label>' +
                  '<input type="text" id="destEntryFee" placeholder="e.g. Free or ₹20">' +
                '</div>' +
                '<div>' +
                  '<label for="destBestTime">Best Time to Visit</label>' +
                  '<input type="text" id="destBestTime" placeholder="e.g. Oct - Mar">' +
                '</div>' +
                '<div>' +
                  '<label for="destImageUrl">Image URL</label>' +
                  '<input type="url" id="destImageUrl" placeholder="https://example.com/photo.jpg">' +
                '</div>' +
                '<div>' +
                  '<label for="destLat">Latitude (e.g. 23.4770)</label>' +
                  '<input type="number" step="any" id="destLat" placeholder="23.4770">' +
                '</div>' +
                '<div>' +
                  '<label for="destLng">Longitude (e.g. 84.2713)</label>' +
                  '<input type="number" step="any" id="destLng" placeholder="84.2713">' +
                '</div>' +
                '<div class="form-full">' +
                  '<label for="destDescription">Description *</label>' +
                  '<textarea id="destDescription" rows="3" style="width: 100%; padding: 10px; border: 1.5px solid #cbd5e1; border-radius: 8px; font-family: inherit; margin-bottom: 12px;" placeholder="Describe the destination highlights..." required></textarea>' +
                '</div>' +
              '</div>' +
              '<div style="display: flex; gap: 10px; align-items: center; margin-top: 10px;">' +
                '<button type="submit" class="btn btn-dark" id="destSaveBtn">Save Destination</button>' +
                '<button type="button" class="btn btn-secondary hidden" id="destCancelBtn" onclick="cancelDestEdit()">Cancel Edit</button>' +
                '<span id="destMessage" style="font-weight: 600; margin-left: 10px;"></span>' +
              '</div>' +
            '</form>' +
          '</div>' +
        '</div>'
      );
    },
    mount: function () {
      loadDestinations();
      bindDestForm();
    }
  },

  "tour-packages": {
    title: "Tour Packages",
    render: function () {
      return (
        '<div class="admin-panel-card">' +
          '<div class="admin-panel-card-header">' +
            '<div>' +
              '<span class="artisan-shg-badge" style="background:#ccfbf1; color:#0f766e;">🎒 Holiday Packages</span>' +
              '<h3 style="margin: 4px 0 0; font-size: 1.35rem; color: #0f766e;">Curated Tour Packages</h3>' +
              '<p style="margin: 2px 0 0; color: #64748b; font-size: 0.88rem;">Review multi-day packages, itineraries, and starting pricing.</p>' +
            '</div>' +
          '</div>' +
          '<div class="table-wrap">' +
            '<table class="data-table">' +
              '<thead>' +
                '<tr>' +
                  '<th>ID</th>' +
                  '<th>Image</th>' +
                  '<th>Package Title</th>' +
                  '<th>Duration</th>' +
                  '<th>Destinations Covered</th>' +
                  '<th>Starting Price</th>' +
                  '<th>Theme</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody id="packagesBody">' +
                '<tr><td colspan="7" style="text-align:center; padding: 20px; color: #64748b;">⏳ Loading packages...</td></tr>' +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>'
      );
    },
    mount: function () {
      loadPackagesAdmin();
    }
  },

  "restaurants": {
    title: "Restaurants & Dining",
    render: function () {
      return (
        '<div class="admin-panel-card">' +
          '<div class="admin-panel-card-header">' +
            '<div>' +
              '<span class="artisan-shg-badge" style="background:#ccfbf1; color:#0f766e;">🍽️ Regional Flavors</span>' +
              '<h3 style="margin: 4px 0 0; font-size: 1.35rem; color: #0f766e;">Verified Dining &amp; Restaurants</h3>' +
              '<p style="margin: 2px 0 0; color: #64748b; font-size: 0.88rem;">Approved regional eateries offering authentic tribal gastronomy.</p>' +
            '</div>' +
          '</div>' +
          '<div class="table-wrap">' +
            '<table class="data-table">' +
              '<thead>' +
                '<tr>' +
                  '<th>ID</th>' +
                  '<th>Image</th>' +
                  '<th>Restaurant Name</th>' +
                  '<th>District</th>' +
                  '<th>Cuisine</th>' +
                  '<th>Rating</th>' +
                  '<th>Specialties</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody id="restaurantsBody">' +
                '<tr><td colspan="7" style="text-align:center; padding: 20px; color: #64748b;">⏳ Loading restaurants...</td></tr>' +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>'
      );
    },
    mount: function () {
      loadRestaurantsAdmin();
    }
  },

  "tour-bookings": {
    title: "Tour Bookings",
    render: function () {
      return (
        '<div class="admin-panel-card">' +
          '<div class="admin-panel-card-header">' +
            '<div>' +
              '<span class="artisan-shg-badge" style="background:#ccfbf1; color:#0f766e;">🎫 Tour Enquiries</span>' +
              '<h3 style="margin: 4px 0 0; font-size: 1.35rem; color: #0f766e;">Tour Experience Bookings</h3>' +
              '<p style="margin: 2px 0 0; color: #64748b; font-size: 0.88rem;">Manage customer approvals, itineraries, and guide allocations.</p>' +
            '</div>' +
          '</div>' +
          '<div class="table-wrap">' +
            '<table class="data-table">' +
              '<thead>' +
                '<tr>' +
                  '<th>ID</th>' +
                  '<th>Customer</th>' +
                  '<th>Contact</th>' +
                  '<th>Service &amp; Place</th>' +
                  '<th>Tour Date</th>' +
                  '<th>Travelers</th>' +
                  '<th>Amount</th>' +
                  '<th>Payment</th>' +
                  '<th>Status</th>' +
                  '<th>Workflow Actions</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody id="bookingsBody">' +
                '<tr><td colspan="10" style="text-align:center; padding: 20px; color: #64748b;">⏳ Loading bookings...</td></tr>' +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>'
      );
    },
    mount: function () {
      loadBookings();
    }
  },

  "users": {
    title: "Registered Users",
    render: function () {
      return (
        '<div class="admin-panel-card">' +
          '<div class="admin-panel-card-header">' +
            '<div>' +
              '<span class="artisan-shg-badge" style="background:#ccfbf1; color:#0f766e;">👥 User Directory</span>' +
              '<h3 style="margin: 4px 0 0; font-size: 1.35rem; color: #0f766e;">Registered Accounts &amp; Access Roles</h3>' +
              '<p style="margin: 2px 0 0; color: #64748b; font-size: 0.88rem;">Overview of registered tourists and verified platform administrators.</p>' +
            '</div>' +
          '</div>' +
          '<div class="table-wrap">' +
            '<table class="data-table">' +
              '<thead>' +
                '<tr>' +
                  '<th>User ID</th>' +
                  '<th>Full Name</th>' +
                  '<th>Email Address</th>' +
                  '<th>Role</th>' +
                  '<th>Registered On</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody id="usersBody">' +
                '<tr><td colspan="5" style="text-align:center; padding: 20px; color: #64748b;">⏳ Loading registered accounts...</td></tr>' +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>'
      );
    },
    mount: function () {
      loadUsersAdmin();
    }
  },

  "providers": {
    title: "Tourism Providers",
    render: function () {
      return (
        '<div class="admin-panel-card">' +
          '<div class="admin-panel-card-header">' +
            '<div>' +
              '<span class="artisan-shg-badge" style="background:#ccfbf1; color:#0f766e;">🤝 Local Partners</span>' +
              '<h3 style="margin: 4px 0 0; font-size: 1.35rem; color: #0f766e;">Registered Tourism Providers</h3>' +
              '<p style="margin: 2px 0 0; color: #64748b; font-size: 0.88rem;">Local tribal guides, cab drivers, and rural SHG cooperatives.</p>' +
            '</div>' +
          '</div>' +
          '<div class="table-wrap">' +
            '<table class="data-table">' +
              '<thead>' +
                '<tr>' +
                  '<th>ID</th>' +
                  '<th>Name</th>' +
                  '<th>Category</th>' +
                  '<th>Location</th>' +
                  '<th>Registered</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody id="providersBody">' +
                '<tr><td colspan="5" style="text-align:center; padding: 20px; color: #64748b;">⏳ Loading providers...</td></tr>' +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>'
      );
    },
    mount: function () {
      loadProviders();
    }
  },

  "feedback": {
    title: "Visitor Feedback",
    render: function () {
      return (
        '<div class="admin-panel-card">' +
          '<div class="admin-panel-card-header">' +
            '<div>' +
              '<span class="artisan-shg-badge" style="background:#ccfbf1; color:#0f766e;">💬 Feedback Analysis</span>' +
              '<h3 style="margin: 4px 0 0; font-size: 1.35rem; color: #0f766e;">Visitor Feedback &amp; Sentiments</h3>' +
              '<p style="margin: 2px 0 0; color: #64748b; font-size: 0.88rem;">Automated sentiment classification of traveler testimonials.</p>' +
            '</div>' +
          '</div>' +
          '<div class="table-wrap">' +
            '<table class="data-table">' +
              '<thead>' +
                '<tr>' +
                  '<th>ID</th>' +
                  '<th>Message</th>' +
                  '<th>Sentiment</th>' +
                  '<th>Created</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody id="feedbackBody">' +
                '<tr><td colspan="4" style="text-align:center; padding: 20px; color: #64748b;">⏳ Loading feedback...</td></tr>' +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>'
      );
    },
    mount: function () {
      loadFeedback();
    }
  },

  "settings": {
    title: "Settings & Security",
    render: function () {
      var email = "ankushyadav7232@gmail.com";
      try {
        var raw = sessionStorage.getItem("adminUser");
        if (raw) {
          var u = JSON.parse(raw);
          if (u && u.email) email = u.email;
        }
      } catch (_e) {}

      return (
        '<div class="admin-panel-card">' +
          '<div class="admin-panel-card-header">' +
            '<div>' +
              '<span class="artisan-shg-badge" style="background:#ccfbf1; color:#0f766e;">⚙️ Platform Security</span>' +
              '<h3 style="margin: 4px 0 0; font-size: 1.35rem; color: #0f766e;">Administrator Settings &amp; Health</h3>' +
              '<p style="margin: 2px 0 0; color: #64748b; font-size: 0.88rem;">Cryptographic security status, session token validity, and database integrity.</p>' +
            '</div>' +
          '</div>' +
          '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px;">' +
            '<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px;">' +
              '<h4 style="margin: 0 0 8px; color: #0f766e;">🔐 Admin Security Status</h4>' +
              '<p style="font-size: 0.85rem; color: #475569; margin: 0 0 10px;">Authentication is secured via <strong>bcryptjs 10-round salted hashing</strong> with stateless <strong>JSON Web Tokens (JWT)</strong> valid for 24 hours.</p>' +
              '<div style="font-size: 0.82rem; color: #16a34a; font-weight: 700;">✔ Active Admin: <span>' + escapeHtml(email) + '</span></div>' +
            '</div>' +
            '<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px;">' +
              '<h4 style="margin: 0 0 8px; color: #0f766e;">🗄️ SQLite Database</h4>' +
              '<p style="font-size: 0.85rem; color: #475569; margin: 0 0 10px;">Storage file: <code>tourism.db</code> with WAL journaling and foreign key constraints enabled.</p>' +
              '<div style="font-size: 0.82rem; color: #0f766e; font-weight: 700;">✔ Tables: 10 Operational Schemas</div>' +
            '</div>' +
            '<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px;">' +
              '<h4 style="margin: 0 0 8px; color: #0f766e;">🛡️ Public Separation</h4>' +
              '<p style="font-size: 0.85rem; color: #475569; margin: 0 0 10px;">Admin management routes are strictly isolated from the public website with server-side authorization middleware.</p>' +
              '<div style="font-size: 0.82rem; color: #16a34a; font-weight: 700;">✔ Public Homepage Safe &amp; Separated</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    },
    mount: function () {}
  }
};

// ==========================================
// 13. COMPONENT ROUTER & TAB SWITCHING
// ==========================================
function switchAdminTab(tabKey, pushHash) {
  if (!ADMIN_COMPONENTS[tabKey]) {
    tabKey = "overview";
  }
  currentAdminTab = tabKey;

  // 1. Update URL hash
  if (pushHash !== false) {
    if (window.location.hash !== "#" + tabKey) {
      window.location.hash = tabKey;
    }
  }

  // 2. Update active sidebar item
  document.querySelectorAll(".admin-sidebar-link").forEach(function (link) {
    if (link.getAttribute("data-tab") === tabKey) {
      link.classList.add("active");
    } else {
      link.classList.remove("active");
    }
  });

  // 3. Update document title
  document.title = ADMIN_COMPONENTS[tabKey].title + " | Jharkhand Holidays Admin";

  // 4. Render ONLY the selected component into #adminMainContent
  var mainEl = document.getElementById("adminMainContent");
  if (mainEl) {
    mainEl.innerHTML = ADMIN_COMPONENTS[tabKey].render();
  }

  // 5. Mount / load data for this component
  if (typeof ADMIN_COMPONENTS[tabKey].mount === "function") {
    ADMIN_COMPONENTS[tabKey].mount();
  }

  // 6. Close mobile sidebar if open
  closeMobileSidebar();

  // 7. Scroll main content area to top
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// Mobile sidebar toggle handlers
function toggleMobileSidebar() {
  var sidebar = document.getElementById("adminSidebar");
  var overlay = document.getElementById("adminSidebarOverlay");
  if (sidebar) sidebar.classList.toggle("mobile-open");
  if (overlay) overlay.classList.toggle("mobile-open");
}

function closeMobileSidebar() {
  var sidebar = document.getElementById("adminSidebar");
  var overlay = document.getElementById("adminSidebarOverlay");
  if (sidebar) sidebar.classList.remove("mobile-open");
  if (overlay) overlay.classList.remove("mobile-open");
}

// Window popstate / hashchange listener for browser Back/Forward navigation
window.addEventListener("hashchange", function () {
  var hash = window.location.hash.replace(/^#/, "");
  if (hash && ADMIN_COMPONENTS[hash] && hash !== currentAdminTab) {
    switchAdminTab(hash, false);
  }
});

// Bind sidebar click listeners
function initSidebarLinks() {
  document.querySelectorAll(".admin-sidebar-link").forEach(function (link) {
    link.addEventListener("click", function (e) {
      e.preventDefault();
      var tab = this.getAttribute("data-tab");
      if (tab) {
        switchAdminTab(tab, true);
      }
    });
  });
}

// ==========================================
// 14. AUTHENTICATION & SESSION HANDLING
// ==========================================
function updateAdminHeader(user) {
  var nameEl = document.getElementById("adminUserDisplay");
  if (user && nameEl) {
    var displayName = user.name ? user.name + " (" + (user.role || "Admin") + ")" : "Administrator";
    nameEl.textContent = displayName;
  }
}

function setLoggedInState(isLoggedIn) {
  var loginSection = document.getElementById("loginSection");
  var dashboardSection = document.getElementById("dashboardSection");

  if (isLoggedIn) {
    loginSection.classList.add("hidden");
    dashboardSection.classList.remove("hidden");

    // Restore cached user
    try {
      var raw = sessionStorage.getItem("adminUser");
      if (raw) updateAdminHeader(JSON.parse(raw));
    } catch (_e) {}

    initSidebarLinks();

    // Determine initial tab from URL hash or default to overview
    var initialTab = window.location.hash.replace(/^#/, "");
    if (!initialTab || !ADMIN_COMPONENTS[initialTab]) {
      initialTab = "overview";
    }
    switchAdminTab(initialTab, false);
  } else {
    loginSection.classList.remove("hidden");
    dashboardSection.classList.add("hidden");
  }
}

async function loginAdmin() {
  var userId = document.getElementById("adminUserId").value.trim();
  var password = document.getElementById("adminPassword").value.trim();
  var loginMessage = document.getElementById("loginMessage");

  if (!userId || !password) {
    loginMessage.style.color = "#dc2626";
    loginMessage.textContent = "Please enter both administrator email/username and password.";
    return;
  }

  loginMessage.style.color = "#0f766e";
  loginMessage.textContent = "Verifying administrator credentials...";

  try {
    var response = await fetch(API_BASE + "/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: userId, userId: userId, password: password })
    });

    var data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.error || "Invalid administrator credentials.");
    }

    adminToken = data.token;
    sessionStorage.setItem("adminToken", adminToken);
    var userObj = data.user || { name: "Ankush", email: userId, role: "admin" };
    sessionStorage.setItem("adminUser", JSON.stringify(userObj));
    loginMessage.textContent = "";

    updateAdminHeader(userObj);
    setLoggedInState(true);
  } catch (err) {
    loginMessage.style.color = "#dc2626";
    loginMessage.textContent = err.message || "Invalid login credentials.";
  }
}

async function logoutAdmin() {
  try {
    if (adminToken) {
      await fetch(API_BASE + "/api/admin/logout", {
        method: "POST",
        headers: { Authorization: "Bearer " + adminToken }
      });
    }
  } catch (_error) {}
  adminToken = "";
  sessionStorage.removeItem("adminToken");
  sessionStorage.removeItem("adminUser");
  setLoggedInState(false);
}

document.getElementById("loginBtn").addEventListener("click", loginAdmin);
document.getElementById("refreshAll").addEventListener("click", function () {
  if (currentAdminTab && ADMIN_COMPONENTS[currentAdminTab]) {
    ADMIN_COMPONENTS[currentAdminTab].mount();
  }
});
document.getElementById("logoutBtn").addEventListener("click", logoutAdmin);

if (adminToken) {
  setLoggedInState(true);
} else {
  setLoggedInState(false);
}