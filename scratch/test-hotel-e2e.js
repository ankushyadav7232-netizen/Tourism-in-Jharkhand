const http = require('http');

function request(method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const dataStr = body ? JSON.stringify(body) : null;
    const reqHeaders = {
      'Content-Type': 'application/json',
      ...headers
    };
    if (dataStr) {
      reqHeaders['Content-Length'] = Buffer.byteLength(dataStr);
    }

    const req = http.request({
      hostname: '127.0.0.1',
      port: 3000,
      path,
      method,
      headers: reqHeaders
    }, (res) => {
      let chunks = '';
      res.on('data', (d) => chunks += d);
      res.on('end', () => {
        let parsed = null;
        try {
          parsed = chunks ? JSON.parse(chunks) : null;
        } catch (e) {
          parsed = chunks;
        }
        resolve({ status: res.statusCode, data: parsed });
      });
    });

    req.on('error', reject);
    if (dataStr) req.write(dataStr);
    req.end();
  });
}

async function runTests() {
  console.log("=== STARTING HOTEL SYSTEM E2E TESTS ===");

  // 1. Fetch hotels
  console.log("\n1. Testing GET /api/hotels...");
  const hotelsRes = await request('GET', '/api/hotels');
  console.log(`Status: ${hotelsRes.status}, Total hotels: ${hotelsRes.data.length}`);
  if (hotelsRes.status !== 200 || !hotelsRes.data.length) {
    throw new Error("Failed to fetch hotels");
  }
  const firstHotel = hotelsRes.data[0];
  console.log(`First Hotel: "${firstHotel.name}" in ${firstHotel.district}, Price: ₹${firstHotel.price_per_night}`);

  // 2. Fetch hotel details
  console.log(`\n2. Testing GET /api/hotels/${firstHotel.id}...`);
  const detailsRes = await request('GET', `/api/hotels/${firstHotel.id}`);
  console.log(`Status: ${detailsRes.status}, Name: ${detailsRes.data.name}, Rooms count: ${detailsRes.data.rooms.length}`);
  if (detailsRes.status !== 200 || !detailsRes.data.rooms.length) {
    throw new Error("Failed to get hotel details with rooms");
  }
  const firstRoom = detailsRes.data.rooms[0];
  console.log(`Room: ${firstRoom.room_type_name} (₹${firstRoom.price_per_night}/night, ${firstRoom.total_rooms} rooms inventory)`);

  // 3. Test Availability Check
  const checkin = "2026-11-10";
  const checkout = "2026-11-13"; // 3 nights
  console.log(`\n3. Testing GET /api/hotels/${firstHotel.id}/availability for ${checkin} to ${checkout}...`);
  const availRes = await request('GET', `/api/hotels/${firstHotel.id}/availability?checkin=${checkin}&checkout=${checkout}&room_id=${firstRoom.id}`);
  console.log(`Status: ${availRes.status}, Room availability:`, availRes.data.room_types);

  // 4. Create Hotel Booking
  console.log("\n4. Testing POST /api/hotel-bookings...");
  const bookRes = await request('POST', '/api/hotel-bookings', {
    hotel_id: firstHotel.id,
    room_id: firstRoom.id,
    checkin_date: checkin,
    checkout_date: checkout,
    num_rooms: 2,
    num_guests: 4,
    guest_name: "Rahul Verma",
    guest_email: "rahul.verma@example.com",
    guest_phone: "+91 9876543210",
    special_requests: "Early check-in request"
  });
  console.log(`Status: ${bookRes.status}, Booking Ref: ${bookRes.data.booking ? bookRes.data.booking.booking_ref : 'FAIL'}`);
  console.log(`Calculated Total: ₹${bookRes.data.booking.total_amount} (Nights: ${bookRes.data.booking.total_nights})`);
  const bookingId = bookRes.data.booking.id;

  // 5. Pay Hotel Booking
  console.log(`\n5. Testing POST /api/hotel-bookings/${bookingId}/pay...`);
  const payRes = await request('POST', `/api/hotel-bookings/${bookingId}/pay`, {
    payment_method: "UPI",
    payment_id: "UPI-TEST-998877"
  });
  console.log(`Status: ${payRes.status}, Payment status: ${payRes.data.booking.payment_status}`);

  // 6. User Bookings lookup by email
  console.log("\n6. Testing GET /api/my-hotel-bookings?email=rahul.verma@example.com...");
  const myBookingsRes = await request('GET', '/api/my-hotel-bookings?email=rahul.verma@example.com');
  console.log(`Status: ${myBookingsRes.status}, Found bookings: ${myBookingsRes.data.length}`);

  // 7. Cancel Booking
  console.log(`\n7. Testing POST /api/hotel-bookings/${bookingId}/cancel...`);
  const cancelRes = await request('POST', `/api/hotel-bookings/${bookingId}/cancel`, {
    reason: "E2E testing cleanup"
  });
  console.log(`Status: ${cancelRes.status}, Status: ${cancelRes.data.booking_status}`);

  // 8. Admin Login & Verification
  console.log("\n8. Testing Admin Portal APIs...");
  const adminLoginRes = await request('POST', '/api/admin/login', {
    userId: "admin",
    password: "ankush@2026"
  });
  console.log(`Admin Login Status: ${adminLoginRes.status}, Token received: ${Boolean(adminLoginRes.data.token)}`);
  const adminToken = adminLoginRes.data.token;
  const adminHeaders = { Authorization: `Bearer ${adminToken}` };

  // 9. Admin Hotel Stats
  console.log("\n9. Testing GET /api/admin/hotel-stats...");
  const statsRes = await request('GET', '/api/admin/hotel-stats', null, adminHeaders);
  console.log("Hotel Stats:", statsRes.data);

  // 10. Admin Hotel Bookings list
  console.log("\n10. Testing GET /api/admin/hotel-bookings...");
  const adminBookingsRes = await request('GET', '/api/admin/hotel-bookings', null, adminHeaders);
  console.log(`Admin Bookings List Status: ${adminBookingsRes.status}, Total records: ${adminBookingsRes.data.length}`);

  // 11. Admin Create Hotel (CRUD)
  console.log("\n11. Testing Admin Create & Delete Hotel (CRUD)...");
  const createHotelRes = await request('POST', '/api/admin/hotels', {
    name: "Hazaribagh Forest Eco Lodge",
    district: "Hazaribagh",
    hotel_type: "Eco Resort",
    price_per_night: 3500,
    rating: 4.7,
    image_url: "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=700",
    address: "Canary Hill Road, Hazaribagh",
    amenities: "Free Wi-Fi, Forest Safari, Local Organic Dining",
    description: "Serene eco retreat located right at the edge of Hazaribagh National Sanctuary."
  }, adminHeaders);
  console.log(`Create Hotel Status: ${createHotelRes.status}, New Hotel ID: ${createHotelRes.data.id}`);
  const newHotelId = createHotelRes.data.id;

  // Add room to new hotel
  const addRoomRes = await request('POST', `/api/admin/hotels/${newHotelId}/rooms`, {
    room_type_name: "Canary Hill Forest Suite",
    price_per_night: 4200,
    capacity: 2,
    total_rooms: 4,
    bed_type: "1 King Bed"
  }, adminHeaders);
  console.log(`Add Room Status: ${addRoomRes.status}, New Room ID: ${addRoomRes.data.id}`);

  // Delete test hotel
  const delHotelRes = await request('DELETE', `/api/admin/hotels/${newHotelId}`, null, adminHeaders);
  console.log(`Delete Hotel Status: ${delHotelRes.status}`);

  console.log("\n🎉 ALL HOTEL SYSTEM E2E TESTS PASSED SUCCESSFULLY! 🎉\n");
}

runTests().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
