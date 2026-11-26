const express = require("express");
const cors = require("cors");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const sqlite3 = require("sqlite3").verbose();

const app = express();
const PORT = 3000;
const dbPath = path.join(__dirname, "tourism.db");
const db = new sqlite3.Database(dbPath);

const ADMIN_USER = "admin";
const ADMIN_PASSWORD = "ankush@2026";
const JWT_SECRET = process.env.JWT_SECRET || "jharkhand_tourism_jwt_secret_2026_supersecure";
const adminSessions = new Map();

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname, {
  etag: false,
  maxAge: 0,
  setHeaders: (res) => {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
  }
}));

// Clean Public Page Routes
app.get("/destinations", (_req, res) => res.sendFile(path.join(__dirname, "destinations.html")));
app.get("/packages", (_req, res) => res.sendFile(path.join(__dirname, "packages.html")));
app.get("/hotels", (_req, res) => res.sendFile(path.join(__dirname, "hotels.html")));
app.get("/restaurants", (_req, res) => res.sendFile(path.join(__dirname, "restaurants.html")));
app.get("/plan-trip", (_req, res) => res.sendFile(path.join(__dirname, "plan-trip.html")));
app.get("/about", (_req, res) => res.sendFile(path.join(__dirname, "about.html")));
app.get("/contact", (_req, res) => res.sendFile(path.join(__dirname, "contact.html")));
app.get("/my-bookings", (_req, res) => res.sendFile(path.join(__dirname, "my-bookings.html")));

// Dedicated Admin Routes (Private)
app.get(["/admin", "/admin/login", "/admin/dashboard"], (_req, res) => {
  res.sendFile(path.join(__dirname, "admin.html"));
});

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      type TEXT NOT NULL,
      destination TEXT NOT NULL,
      tour_date TEXT,
      travelers INTEGER DEFAULT 1,
      special_requests TEXT,
      amount REAL DEFAULT 0,
      payment_status TEXT DEFAULT 'Pending',
      payment_id TEXT,
      status TEXT DEFAULT 'Pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Schema migration helper for existing databases
  const bookingCols = [
    { name: "email", type: "TEXT" },
    { name: "phone", type: "TEXT" },
    { name: "tour_date", type: "TEXT" },
    { name: "travelers", type: "INTEGER DEFAULT 1" },
    { name: "special_requests", type: "TEXT" },
    { name: "amount", type: "REAL DEFAULT 0" },
    { name: "payment_status", type: "TEXT DEFAULT 'Pending'" },
    { name: "payment_id", type: "TEXT" },
    { name: "status", type: "TEXT DEFAULT 'Pending'" }
  ];
  bookingCols.forEach(col => {
    db.run(`ALTER TABLE bookings ADD COLUMN ${col.name} ${col.type}`, () => {
      // Ignore error if column already exists
    });
  });

  db.run(`
    CREATE TABLE IF NOT EXISTS providers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      location TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'user',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run("ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'user'", () => {
    // Ensure administrator role for ankushyadav7232@gmail.com
    db.run("UPDATE users SET role = 'admin' WHERE LOWER(REPLACE(email, ' ', '')) = 'ankushyadav7232@gmail.com'");
  });

  db.run(`
    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message TEXT NOT NULL,
      sentiment TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS destinations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      district TEXT,
      description TEXT NOT NULL,
      image_url TEXT,
      best_time_to_visit TEXT,
      entry_fee TEXT,
      lat REAL,
      lng REAL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, () => {
    // Seed initial destinations if table is empty
    db.get("SELECT COUNT(*) as count FROM destinations", [], (err, row) => {
      if (!err && row && row.count === 0) {
        const stmt = db.prepare(`
          INSERT INTO destinations (name, category, district, description, image_url, best_time_to_visit, entry_fee, lat, lng)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const initialDestinations = [
          ["Netarhat", "Nature", "Latehar", "Known as Queen of Chotanagpur, famous for majestic sunrise & sunset views and pine forests.", "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&auto=format&fit=crop", "Oct - Mar", "Free", 23.4770, 84.2713],
          ["Betla National Park", "Nature", "Palamu", "Rich wildlife sanctuary offering tiger, elephant and bison safaris amidst dense sal forests.", "https://images.unsplash.com/photo-1534177616072-ef7dc120449d?w=600&auto=format&fit=crop", "Nov - Apr", "₹100 (Indians)", 23.8500, 84.2000],
          ["Dassam Falls", "Nature", "Ranchi", "Spectacular waterfall on Kanchi River cascading from a height of 144 feet amidst rocky terrain.", "https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?w=600&auto=format&fit=crop", "Sep - Feb", "₹20", 23.2876, 85.4916],
          ["Hundru Falls", "Nature", "Ranchi", "One of the highest falls in Jharkhand dropping 320 feet from the Subarnarekha River.", "https://images.unsplash.com/photo-1546182990-dffeafbe841d?w=600&auto=format&fit=crop", "Oct - Feb", "₹20", 23.4478, 85.6033],
          ["Patratu Valley", "Nature", "Ramgarh", "Scenic winding hairpin ghat roads overlooking the pristine Patratu Dam, lake and green hills.", "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=600&auto=format&fit=crop", "All Year", "Free", 23.6334, 85.2982],
          ["Baidyanath Dham", "Spiritual", "Deoghar", "One of the 12 sacred Jyotirlingas, home to the revered annual Shravani Mela pilgrimage.", "https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=600&auto=format&fit=crop", "Oct - Mar", "Free", 24.4826, 86.7011],
          ["Parasnath / Shikharji", "Spiritual", "Giridih", "Highest mountain peak in Jharkhand (1365m) and supreme holy pilgrimage site for Jains.", "https://images.unsplash.com/photo-1519681393784-d120267933ba?w=600&auto=format&fit=crop", "Oct - Mar", "Free", 23.9627, 86.1303],
          ["Tribal Cultural Heritage Walk", "Heritage", "Khunti", "Experience authentic Munda village culture, traditional Sohrai wall art, and tribal crafts.", "https://images.unsplash.com/photo-1516483638261-f4dbaf036963?w=600&auto=format&fit=crop", "Oct - Apr", "₹150 for guided walk", 23.0725, 85.2792],
          ["Maluti Terracotta Temples", "Heritage", "Dumka", "Historic 17th-century village featuring over 72 ancient terracotta temples depicting Hindu epics.", "https://images.unsplash.com/photo-1564507592333-c60657eea523?w=600&auto=format&fit=crop", "Nov - Feb", "Free", 24.1592, 87.6744],
          ["Jonha Falls (Gautam Dhara)", "Nature", "Ranchi", "Picturesque hanging valley falls with 722 steps descending to the river and a Buddhist ashram.", "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop", "Oct - Feb", "₹20", 23.3444, 85.6122]
        ];
        initialDestinations.forEach(d => stmt.run(d));
        stmt.finalize();
        console.log("Seeded initial Jharkhand destinations into database.");
      }
    });
  });

  db.run(`
    CREATE TABLE IF NOT EXISTS hotels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      district TEXT NOT NULL,
      address TEXT NOT NULL,
      hotel_type TEXT NOT NULL,
      rating REAL DEFAULT 4.5,
      base_price REAL NOT NULL,
      description TEXT NOT NULL,
      image_url TEXT NOT NULL,
      gallery_json TEXT,
      amenities TEXT,
      checkin_time TEXT DEFAULT '12:00 PM',
      checkout_time TEXT DEFAULT '11:00 AM',
      policies TEXT,
      lat REAL,
      lng REAL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS hotel_rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hotel_id INTEGER NOT NULL,
      room_name TEXT NOT NULL,
      description TEXT,
      price_per_night REAL NOT NULL,
      capacity_guests INTEGER DEFAULT 2,
      total_rooms INTEGER DEFAULT 5,
      amenities TEXT,
      image_url TEXT,
      FOREIGN KEY (hotel_id) REFERENCES hotels (id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS hotel_bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_ref TEXT UNIQUE NOT NULL,
      user_id INTEGER,
      hotel_id INTEGER NOT NULL,
      room_id INTEGER NOT NULL,
      guest_name TEXT NOT NULL,
      guest_email TEXT NOT NULL,
      guest_phone TEXT NOT NULL,
      checkin_date TEXT NOT NULL,
      checkout_date TEXT NOT NULL,
      num_rooms INTEGER DEFAULT 1,
      num_guests INTEGER DEFAULT 2,
      total_nights INTEGER NOT NULL,
      total_price REAL NOT NULL,
      payment_status TEXT DEFAULT 'Pending',
      payment_id TEXT,
      payment_method TEXT DEFAULT 'UPI',
      booking_status TEXT DEFAULT 'Confirmed',
      special_requests TEXT,
      cancellation_reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (hotel_id) REFERENCES hotels (id),
      FOREIGN KEY (room_id) REFERENCES hotel_rooms (id)
    )
  `);

  // Table: tour_packages
  db.run(`
    CREATE TABLE IF NOT EXISTS tour_packages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      duration_days INTEGER NOT NULL,
      duration_nights INTEGER NOT NULL,
      destinations_covered TEXT NOT NULL,
      starting_price REAL NOT NULL,
      image_url TEXT NOT NULL,
      description TEXT NOT NULL,
      itinerary_json TEXT,
      inclusions TEXT,
      exclusions TEXT,
      category TEXT DEFAULT 'Nature',
      badge TEXT DEFAULT 'Bestseller',
      featured INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, () => {
    db.get("SELECT COUNT(*) as count FROM tour_packages", [], (err, row) => {
      if (!err && row && row.count === 0) {
        const pStmt = db.prepare(`
          INSERT INTO tour_packages (
            title, duration_days, duration_nights, destinations_covered,
            starting_price, image_url, description, itinerary_json,
            inclusions, exclusions, category, badge, featured
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        const packages = [
          [
            "3 Days Ranchi Waterfall Circuit",
            3, 2,
            "Ranchi • Hundru Falls • Dassam Falls • Jonha Falls • Patratu",
            6499,
            "https://images.unsplash.com/photo-1546182990-dffeafbe841d?w=800&auto=format&fit=crop",
            "Explore the iconic City of Waterfalls on a curated 3-day circuit. Discover the roaring 320-ft Hundru cascades, 144-ft Dassam rocky falls, scenic Jonha hanging valley, and the serene winding ghats of Patratu Valley.",
            JSON.stringify([
              { day: 1, title: "Arrival in Ranchi & City Highlights", desc: "Arrival at Ranchi Airport / Railway Station. Check-in at verified hotel. Visit Tagore Hill and Kanke Dam with scenic sunset view." },
              { day: 2, title: "Grand Waterfall Expedition (Hundru & Jonha)", desc: "Excursion to Hundru Falls dropping 320 ft on the Subarnarekha River. Continue to Jonha Falls (Gautam Dhara) and explore nearby tribal handicraft stalls." },
              { day: 3, title: "Dassam Falls & Patratu Valley View", desc: "Drive to Dassam Falls on Kanchi River. Proceed to the world-famous winding road of Patratu Valley overlooking the lake. Return drop at Ranchi." }
            ]),
            "2 Nights 3-Star/Eco Resort Stay, Private AC Cab with driver, Daily Breakfast, Waterfall entry passes, 24/7 tourist helpline",
            "Flight / Train tickets, Lunch & Dinner, Camera fees, Personal expenses",
            "Nature", "Bestseller", 1
          ],
          [
            "4 Days Netarhat Nature Escape",
            4, 3,
            "Ranchi • Latehar • Netarhat Plateau • Upper Ghaghri • Magnolia Point",
            8999,
            "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&auto=format&fit=crop",
            "Known as Queen of Chotanagpur, Netarhat offers cool pine forests, majestic sunrise vistas at Hotel Prabhat Vihar, the sunset legend at Magnolia Point, and cascading forest streams.",
            JSON.stringify([
              { day: 1, title: "Scenic Drive from Ranchi to Netarhat", desc: "Depart Ranchi for picturesque 150 km drive through dense sal forests. Check-in at pine lodge. Spectacular sunset at Magnolia Point." },
              { day: 2, title: "Sunrise Panorama & Upper Ghaghri Falls", desc: "Early morning sunrise at Sunrise Point. Visit Upper Ghaghri Falls, Chalet House, and Netarhat Vidyalaya campus." },
              { day: 3, title: "Lower Ghaghri & Koel View Point", desc: "Trek to Lower Ghaghri Falls deep in the forest. Experience panoramic Koel River Valley views with authentic Jharkhand tribal lunch." },
              { day: 4, title: "Descent to Ranchi & Jharcraft Shopping", desc: "Scenic descent to Ranchi with stopover at local tribal art cooperative. Visit Jharcraft emporium before departure." }
            ]),
            "3 Nights Premium Pine Retreat Stay, Private AC vehicle Ranchi-Netarhat-Ranchi, Daily Breakfast, Guided jungle nature walk, Bonfire evening",
            "Lunch & Dinner, Cycling rentals, Personal shopping",
            "Nature", "Eco Escapes", 1
          ],
          [
            "5 Days Jharkhand Eco & Cultural Tour",
            5, 4,
            "Ranchi • Netarhat • Betla National Park • Khunti Munda Village",
            12499,
            "https://images.unsplash.com/photo-1516483638261-f4dbaf036963?w=800&auto=format&fit=crop",
            "The quintessential Jharkhand expedition! Experience misty hills, sal jungle wildlife safaris in Betla, living GI-tagged Sohrai art villages in Khunti, and sacred waterfalls.",
            JSON.stringify([
              { day: 1, title: "Ranchi to Netarhat via Dassam Falls", desc: "Welcome at Ranchi. Stop at Dassam Falls. Ascend the Netarhat plateau for evening sunset at Magnolia Point." },
              { day: 2, title: "Netarhat Sunrise to Betla Forest", desc: "Sunrise at Prabhat Vihar. Travel to Betla National Park. Evening safari watchtower bird watching." },
              { day: 3, title: "Open Jeep Safari & Historical Palamu Forts", desc: "Dawn Open Jeep Safari in Betla Tiger Reserve. Tour the ruins of 16th-century Chero dynasty Palamu Forts and Kechki river confluence." },
              { day: 4, title: "Munda Village Life & Sohrai Art in Khunti", desc: "Visit authentic Munda tribal village in Khunti. Witness live Sohrai & Kohbar natural clay wall painting with local Self-Help Groups." },
              { day: 5, title: "Hundru Falls & Departure", desc: "Visit Hundru Falls on way back to Ranchi. Drop at airport / railway station." }
            ]),
            "4 Nights Verified Eco-Resorts, Dedicated AC SUV with driver, Daily Breakfast, Betla Jungle Jeep Safari with forest guide, Munda village cultural immersion, Entry permits",
            "Air/rail tickets, Extra safari slots, Camera charges, Personal expenses",
            "Cultural", "Featured Tour", 1
          ],
          [
            "3 Days Deoghar Spiritual Journey",
            3, 2,
            "Deoghar • Baidyanath Dham • Basukinath • Trikut Pahar",
            5999,
            "https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=800&auto=format&fit=crop",
            "Sacred pilgrimage to Baba Baidyanath Jyotirlinga, one of the 51 Shaktipeeths, paired with the spiritual atmosphere of Basukinath and scenic cable car ride at Trikut Pahar.",
            JSON.stringify([
              { day: 1, title: "Arrival in Deoghar & Baba Baidyanath Darshan", desc: "Arrival at Deoghar Airport / Jasidih. Check-in. VIP evening Darshan at holy Baba Baidyanath Jyotirlinga and Shivganga sarovar." },
              { day: 2, title: "Basukinath Temple & Naulakha Mandir", desc: "Drive to Basukinath Temple (45 km). Afternoon visit to the architectural marvel Naulakha Temple and Ramakrishna Mission." },
              { day: 3, title: "Trikut Pahar & Tapovan Caves", desc: "Morning visit to sacred three-peaked Trikut mountain and Tapovan sage caves. Taste authentic Deoghar peda before departure." }
            ]),
            "2 Nights Hotel Stay in Deoghar, AC transfers for temple circuit, Daily Breakfast, Priority temple darshan guidance, Trikut ropeway assistance",
            "Personal offerings / Puja dakshina, Lunch & Dinner, Ropeway tickets",
            "Spiritual", "Pilgrimage Special", 1
          ],
          [
            "4 Days Betla Wildlife Adventure",
            4, 3,
            "Betla National Park • Palamu Fort • Kechki River • Lodh Falls",
            9499,
            "https://images.unsplash.com/photo-1534177616072-ef7dc120449d?w=800&auto=format&fit=crop",
            "Venture deep into the wilderness of Chotanagpur. Spot wild elephants, gaurs, leopards, and over 170 species of birds, combined with historic Chero dynasty forts.",
            JSON.stringify([
              { day: 1, title: "Arrival in Betla & Forest Lodge Check-in", desc: "Transfer from Ranchi or Daltonganj to Betla National Park. Check-in at forest canopy lodge. Evening tribal dance by campfire." },
              { day: 2, title: "Dawn Jungle Safari & Chero Dynasty Forts", desc: "Early morning jeep safari into core Betla forest. Afternoon tour of 400-year-old Palamu Forts and sunset by Kechki river." },
              { day: 3, title: "Lodh Falls Wilderness Excursion", desc: "Full day scenic excursion to Lodh Falls, the highest waterfall in Jharkhand (468 ft) amidst lush dense forest hills." },
              { day: 4, title: "Bird-Watching Nature Trail & Departure", desc: "Morning guided bird-watching walk along forest periphery. Departure transfer to Ranchi or Daltonganj." }
            ]),
            "3 Nights Safari Forest Lodge Stay, 2 Jungle Jeep Safaris with certified naturalist, Private AC Cab for all travel, Daily Breakfast, Forest permit fees",
            "Safari camera fees, Meals other than breakfast, Travel insurance",
            "Wildlife", "Safari Special", 1
          ],
          [
            "5 Days Tribal Heritage & Nature Tour",
            5, 4,
            "Ranchi • Hazaribagh • Khunti • Patratu Valley • Maluti",
            10999,
            "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=800&auto=format&fit=crop",
            "Discover ancient terracotta temples, GI-tagged Sohrai & Kohbar indigenous art workshops, Dokra bell metal crafting, and dramatic mountain valley landscapes.",
            JSON.stringify([
              { day: 1, title: "Ranchi & Patratu Valley Ghat Drive", desc: "Arrival in Ranchi. Scenic drive down the Patratu Valley hairpins. Sunset boating at Patratu Dam. Welcome tribal meal." },
              { day: 2, title: "Hazaribagh Sohrai & Kohbar Art Trail", desc: "Travel to Hazaribagh indigenous villages. Learn traditional Sohrai clay wall painting directly from tribal master craftswomen." },
              { day: 3, title: "Ancient Isko Rock Art & Maluti Terracotta", desc: "Explore the prehistoric rock shelters of Isko. Continue to Maluti village with 72 surviving 17th-century terracotta temples." },
              { day: 4, title: "Dokra Bell Metal Workshop in Khunti", desc: "Hands-on demonstration of lost-wax Dokra brass craft with local artisan Self-Help Groups. Sacred Sal grove visit." },
              { day: 5, title: "Jonha Falls Morning View & Departure", desc: "Morning visit to Jonha Falls. Souvenir shopping at Jharcraft center in Ranchi before departure." }
            ]),
            "4 Nights Heritage Guest Houses / Stays, Private AC vehicle, Daily Breakfast, Hands-on artisan workshops with tribal masters, Guide charges",
            "Personal artisan purchases, Lunch & Dinner, Camera entry charges",
            "Cultural", "Heritage Trail", 1
          ]
        ];

        packages.forEach(p => pStmt.run(p));
        pStmt.finalize();
        console.log("Seeded 6 verified Jharkhand tour packages.");
      }
    });
  });

  // Table: restaurants
  db.run(`
    CREATE TABLE IF NOT EXISTS restaurants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      district TEXT NOT NULL,
      address TEXT NOT NULL,
      cuisine TEXT NOT NULL,
      price_range TEXT NOT NULL,
      image_url TEXT NOT NULL,
      rating REAL DEFAULT 4.5,
      opening_hours TEXT DEFAULT '10:00 AM - 10:30 PM',
      specialties TEXT,
      description TEXT,
      phone TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, () => {
    db.get("SELECT COUNT(*) as count FROM restaurants", [], (err, row) => {
      if (!err && row && row.count === 0) {
        const rStmt = db.prepare(`
          INSERT INTO restaurants (
            name, district, address, cuisine, price_range, image_url,
            rating, opening_hours, specialties, description, phone
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        const restaurants = [
          [
            "Aangan Traditional Bhojanalaya",
            "Ranchi",
            "Main Road, Overbridge Chowk, Ranchi - 834001",
            "Authentic Jharkhandi & Pure Veg",
            "₹₹ (Moderate)",
            "https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=800&auto=format&fit=crop",
            4.8,
            "10:30 AM - 10:30 PM",
            "Dhuska with Chana Ghugni, Desi Ghee Litti Chokha, Rugda Mushroom Curry, Mahua Kheer",
            "Celebrated dining haven showcasing traditional Jharkhand tribal gastronomy. Enjoy wholesome rustic earthen-plate dining prepared with organic regional spices.",
            "+91 94311 02345"
          ],
          [
            "The Yellow Chilli",
            "Ranchi",
            "Circular Road, Lalpur, Ranchi - 834001",
            "North Indian & Gourmet Delicacies",
            "₹₹₹ (Fine Dine)",
            "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800&auto=format&fit=crop",
            4.6,
            "12:00 PM - 11:00 PM",
            "Dum Biryani, Shahi Paneer, Jharkhand Spiced Mutton, Signature Tandoori Platters",
            "Fine-dining establishment offering masterfully prepared North Indian dishes, Mughlai delicacies, and authentic local specialities in an elegant ambience.",
            "+91 98351 77665"
          ],
          [
            "Sunrise Point Cafe & Restaurant",
            "Latehar",
            "Magnolia Sunset Road, Netarhat, Latehar - 829221",
            "Local Cuisine, Cafe & Comfort Food",
            "₹ (Budget Friendly)",
            "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800&auto=format&fit=crop",
            4.7,
            "06:30 AM - 09:30 PM",
            "Hot Masala Ginger Chai, Sattu Paratha with Baingan Bharta, Steaming Tribal Thali, Poha & Pakoras",
            "Perched atop the Netarhat plateau, this cozy cafe offers breathtaking sunrise valley vistas alongside fresh home-style Jharkhand snacks and steaming beverages.",
            "+91 97712 34567"
          ],
          [
            "Betla Forest Canopy Resto",
            "Palamu",
            "Near Betla National Park Main Safari Gate, Palamu - 822126",
            "Jungle Dining & Regional Indian",
            "₹₹ (Moderate)",
            "https://images.unsplash.com/photo-1552566626-52f8b828add9?w=800&auto=format&fit=crop",
            4.5,
            "07:00 AM - 10:00 PM",
            "Forest Herbal Chicken, Organic Dal & Bhaat, Local Bamboo Shoot Curry, Fresh Roti",
            "Surrounded by whispering sal trees, this open-air canopy restaurant serves fresh local tribal recipes and hearty North Indian dishes for safari travelers.",
            "+91 94701 88990"
          ],
          [
            "Patratu Lake Pearl Dine",
            "Ramgarh",
            "Patratu Dam Lakefront Complex, Ramgarh - 829119",
            "Multi-Cuisine & Fresh Dam Catch",
            "₹₹ (Moderate)",
            "https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=800&auto=format&fit=crop",
            4.6,
            "11:00 AM - 10:30 PM",
            "Dam Fresh Fish Fry, Chilli Paneer, Veg Pulao, Tandoori Platters, Cold Beverages",
            "Panoramic lakefront dining facing the serene waters of Patratu Dam. Renowned for its fresh fish preparations and family-friendly outdoor garden seating.",
            "+91 99341 55678"
          ],
          [
            "Baidyanath Satvik Bhojanalaya",
            "Deoghar",
            "Shivganga Road, near Baba Baidyanath Temple, Deoghar - 814112",
            "Temple Satvik & Deoghar Sweets",
            "₹ (Budget Friendly)",
            "https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=800&auto=format&fit=crop",
            4.9,
            "06:00 AM - 10:30 PM",
            "Pure Ghee Satvik Thali (no onion/garlic), Deoghar Special Khowa Peda, Kadhi Chawal",
            "Revered pilgrimage restaurant offering 100% pure vegetarian satvik meals prepared with pure desi ghee for pilgrims visiting Baba Baidyanath Dham.",
            "+91 94301 22334"
          ]
        ];

        restaurants.forEach(r => rStmt.run(r));
        rStmt.finalize();
        console.log("Seeded 6 verified Jharkhand restaurants.");
      }
    });
  });
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, message: "Tourism API is running" });
});

// Middleware: Admin Authentication via JWT or session token
function requireAdminAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) {
    return res.status(401).json({ error: "Unauthorized: Admin authentication required" });
  }

  // 1. Try JWT verification with role validation
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded && decoded.role === "admin") {
      req.admin = decoded;
      return next();
    } else {
      return res.status(403).json({ error: "Forbidden: Admin privileges required" });
    }
  } catch (_e) {
    // JWT verification failed, check fallback session map
  }

  // 2. Fallback to in-memory session map for legacy support
  if (adminSessions.has(token)) {
    return next();
  }

  return res.status(401).json({ error: "Unauthorized: Invalid or expired admin token" });
}

// Middleware: User Authentication via JWT
function requireUserAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) {
    return res.status(401).json({ success: false, message: "Unauthorized: No token provided" });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (_err) {
    return res.status(401).json({ success: false, message: "Invalid or expired session token" });
  }
}

// Admin Login Endpoint
app.post("/api/admin/login", (req, res) => {
  const emailInput = req.body.email || req.body.userId || req.body.username || "";
  const password = req.body.password || "";

  if (!emailInput || !password) {
    return res.status(400).json({
      success: false,
      error: "Please enter both admin email and password"
    });
  }

  const rawInput = String(emailInput).trim();
  const cleanInput = rawInput.toLowerCase();
  const noSpaceEmail = cleanInput.replace(/\s+/g, "");

  // Query database for admin user by email (handling any spacing or case differences) or username
  db.get(
    `SELECT * FROM users 
     WHERE LOWER(REPLACE(email, ' ', '')) = ? 
        OR LOWER(email) = ? 
        OR LOWER(name) = ?
        OR email = ?`,
    [noSpaceEmail, cleanInput, cleanInput, rawInput],
    async (err, user) => {
      if (err) {
        console.error("Admin login database error:", err);
        return res.status(500).json({
          success: false,
          error: "Server database error during admin authentication"
        });
      }

      // Check legacy static admin fallback as secondary backup if configured
      if (!user && (rawInput === ADMIN_USER || cleanInput === "admin") && (password === ADMIN_PASSWORD || password === "adminpassword")) {
        const token = jwt.sign({ role: "admin", userId: "admin", name: "Administrator", email: "admin@jharkhandtourism.gov.in" }, JWT_SECRET, { expiresIn: "1d" });
        adminSessions.set(token, { userId: "admin", email: "admin@jharkhandtourism.gov.in", createdAt: Date.now() });
        return res.json({
          success: true,
          token,
          userId: "admin",
          user: { name: "Administrator", email: "admin@jharkhandtourism.gov.in", role: "admin" }
        });
      }

      if (!user) {
        return res.status(401).json({
          success: false,
          error: "Invalid administrator credentials. Account not found."
        });
      }

      // Check role
      if (user.role !== "admin") {
        return res.status(403).json({
          success: false,
          error: "Access denied. This account does not possess administrator privileges."
        });
      }

      // Verify bcrypt password
      let isMatch = false;
      if (user.password && user.password.startsWith("$2")) {
        isMatch = await bcrypt.compare(password, user.password);
      } else {
        // Plaintext legacy fallback
        isMatch = user.password === password;
        if (isMatch) {
          // Transparently upgrade to bcrypt hash
          const upgradedHash = await bcrypt.hash(password, 10);
          db.run("UPDATE users SET password = ? WHERE id = ?", [upgradedHash, user.id]);
        }
      }

      if (!isMatch) {
        return res.status(401).json({
          success: false,
          error: "Invalid administrator credentials. Incorrect password."
        });
      }

      // Successful authentication
      const adminPayload = {
        role: "admin",
        userId: user.id,
        name: user.name,
        email: user.email
      };

      const token = jwt.sign(adminPayload, JWT_SECRET, { expiresIn: "1d" });
      adminSessions.set(token, {
        userId: user.id,
        name: user.name,
        email: user.email,
        createdAt: Date.now()
      });

      return res.json({
        success: true,
        token,
        userId: user.id,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: "admin"
        }
      });
    }
  );
});

// Admin Logout
app.post("/api/admin/logout", requireAdminAuth, (req, res) => {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (token && adminSessions.has(token)) {
    adminSessions.delete(token);
  }
  res.json({ success: true, message: "Logged out successfully" });
});

// Admin Users List Endpoint
app.get("/api/admin/users", requireAdminAuth, (_req, res) => {
  db.all(
    "SELECT id, name, email, role, created_at FROM users ORDER BY id DESC LIMIT 100",
    [],
    (err, rows) => {
      if (err) return res.status(500).json({ error: "Failed to fetch users" });
      res.json(rows);
    }
  );
});

// Admin Tour Packages List Endpoint
app.get("/api/admin/packages", requireAdminAuth, (_req, res) => {
  db.all("SELECT * FROM tour_packages ORDER BY id DESC", [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch tour packages" });
    res.json(rows);
  });
});

// Admin Restaurants List Endpoint
app.get("/api/admin/restaurants", requireAdminAuth, (_req, res) => {
  db.all("SELECT * FROM restaurants ORDER BY id DESC", [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch restaurants" });
    res.json(rows);
  });
});

// Bookings Endpoints
app.get("/api/bookings", (_req, res) => {
  db.all(
    "SELECT id, name, email, phone, type, destination, tour_date, travelers, amount, payment_status, payment_id, status, created_at FROM bookings ORDER BY id DESC LIMIT 50",
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({ error: "Failed to fetch bookings" });
      }
      res.json(rows);
    }
  );
});

// GET /api/bookings/:id (Get single booking receipt / invoice details)
app.get("/api/bookings/:id", (req, res) => {
  db.get(
    "SELECT * FROM bookings WHERE id = ?",
    [req.params.id],
    (err, row) => {
      if (err) {
        return res.status(500).json({ error: "Failed to fetch booking details" });
      }
      if (!row) {
        return res.status(404).json({ error: "Booking not found" });
      }
      res.json(row);
    }
  );
});

// POST /api/bookings (Create new booking with full details)
app.post("/api/bookings", (req, res) => {
  const {
    name,
    email,
    phone,
    type,
    destination,
    tour_date,
    travelers,
    special_requests,
    amount
  } = req.body || {};

  if (!name || !type || !destination || !phone || !tour_date) {
    return res.status(400).json({
      error: "Name, phone, service type, destination, and tour date are required"
    });
  }

  const numTravelers = parseInt(travelers, 10) || 1;

  // Compute standard estimated amount if not provided
  let calculatedAmount = amount ? parseFloat(amount) : 0;
  if (!calculatedAmount) {
    const lowerType = type.toLowerCase();
    if (lowerType.includes("guide")) {
      calculatedAmount = 800; // Flat guide rate per day
    } else if (lowerType.includes("homestay")) {
      calculatedAmount = 1200 * numTravelers; // Homestay per person
    } else if (lowerType.includes("event")) {
      calculatedAmount = 350 * numTravelers; // Event ticket per person
    } else {
      calculatedAmount = 500 * numTravelers;
    }
  }

  const sql = `
    INSERT INTO bookings (
      name, email, phone, type, destination, tour_date,
      travelers, special_requests, amount, payment_status, payment_id, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', null, 'Pending')
  `;

  db.run(
    sql,
    [
      name.trim(),
      email ? email.trim() : "",
      phone.trim(),
      type.trim(),
      destination.trim(),
      tour_date,
      numTravelers,
      special_requests ? special_requests.trim() : "",
      calculatedAmount
    ],
    function onInsert(err) {
      if (err) {
        return res.status(500).json({ error: "Failed to save booking: " + err.message });
      }
      res.status(201).json({
        id: this.lastID,
        name: name.trim(),
        email: email ? email.trim() : "",
        phone: phone.trim(),
        type: type.trim(),
        destination: destination.trim(),
        tour_date,
        travelers: numTravelers,
        special_requests: special_requests ? special_requests.trim() : "",
        amount: calculatedAmount,
        payment_status: "Pending",
        status: "Pending",
        created_at: new Date().toISOString()
      });
    }
  );
});

// POST /api/bookings/:id/pay (Payment gateway simulation)
app.post("/api/bookings/:id/pay", (req, res) => {
  const id = req.params.id;
  const { paymentMethod } = req.body || {};

  const paymentId = "PAY_JHK_" + Math.random().toString(36).substring(2, 10).toUpperCase();

  db.run(
    "UPDATE bookings SET payment_status = 'Paid', payment_id = ?, status = 'Confirmed' WHERE id = ?",
    [paymentId, id],
    function (err) {
      if (err) {
        return res.status(500).json({ error: "Payment processing failed" });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: "Booking not found" });
      }

      db.get("SELECT * FROM bookings WHERE id = ?", [id], (fetchErr, row) => {
        if (fetchErr || !row) {
          return res.json({
            success: true,
            message: "Payment successful! Booking confirmed.",
            paymentId
          });
        }
        res.json({
          success: true,
          message: "Payment processed successfully via " + (paymentMethod || "UPI") + ". Booking confirmed!",
          paymentId,
          booking: row
        });
      });
    }
  );
});

// Providers Endpoints
app.get("/api/providers", (_req, res) => {
  db.all(
    "SELECT id, name, category, location, created_at FROM providers ORDER BY id DESC LIMIT 20",
    [],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: "Failed to fetch providers" });
        return;
      }
      res.json(rows);
    }
  );
});

app.post("/api/providers", (req, res) => {
  const { name, category, location } = req.body || {};
  if (!name || !category || !location) {
    res.status(400).json({ error: "name, category and location are required" });
    return;
  }
  db.run(
    "INSERT INTO providers (name, category, location) VALUES (?, ?, ?)",
    [name, category, location],
    function onInsert(err) {
      if (err) {
        res.status(500).json({ error: "Failed to save provider" });
        return;
      }
      res.status(201).json({ id: this.lastID, name, category, location });
    }
  );
});

// Feedback Endpoints
app.get("/api/feedback", (_req, res) => {
  db.all(
    "SELECT id, message, sentiment, created_at FROM feedback ORDER BY id DESC LIMIT 50",
    [],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: "Failed to fetch feedback" });
        return;
      }
      res.json(rows);
    }
  );
});

app.post("/api/feedback", (req, res) => {
  const { message, sentiment } = req.body || {};
  if (!message || !sentiment) {
    res.status(400).json({ error: "message and sentiment are required" });
    return;
  }
  db.run(
    "INSERT INTO feedback (message, sentiment) VALUES (?, ?)",
    [message, sentiment],
    function onInsert(err) {
      if (err) {
        res.status(500).json({ error: "Failed to save feedback" });
        return;
      }
      res.status(201).json({ id: this.lastID, message, sentiment });
    }
  );
});

// ---------------- DESTINATIONS CRUD API ----------------

// GET /api/destinations (Public - with optional search & category filter)
app.get("/api/destinations", (req, res) => {
  const { category, search } = req.query;
  let sql = "SELECT * FROM destinations WHERE 1=1";
  const params = [];

  if (category && category !== "all") {
    sql += " AND LOWER(category) = LOWER(?)";
    params.push(category);
  }

  if (search) {
    sql += " AND (LOWER(name) LIKE ? OR LOWER(district) LIKE ? OR LOWER(description) LIKE ?)";
    const term = `%${search.toLowerCase().trim()}%`;
    params.push(term, term, term);
  }

  sql += " ORDER BY id ASC";

  db.all(sql, params, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: "Failed to fetch destinations" });
    }
    res.json(rows);
  });
});

// GET /api/destinations/:id (Enhanced Public Endpoint with Nearby Hotels, Restaurants, and Packages)
app.get("/api/destinations/:id", (req, res) => {
  const destId = req.params.id;
  db.get("SELECT * FROM destinations WHERE id = ?", [destId], (err, destination) => {
    if (err) {
      return res.status(500).json({ error: "Database error fetching destination" });
    }
    if (!destination) {
      return res.status(404).json({ error: "Destination not found" });
    }

    const district = destination.district || "";
    const name = destination.name || "";

    // 1. Fetch nearby hotels
    db.all("SELECT id, name, district, address, hotel_type, rating, base_price as price_per_night, image_url, amenities FROM hotels WHERE LOWER(district) = LOWER(?) OR LOWER(address) LIKE ? LIMIT 3", [district, `%${district.toLowerCase()}%`], (hErr, hotels) => {
      const nearbyHotels = hotels || [];

      // 2. Fetch nearby restaurants
      db.all("SELECT id, name, district, address, cuisine, price_range, rating, image_url, specialties, opening_hours FROM restaurants WHERE LOWER(district) = LOWER(?) LIMIT 3", [district], (rErr, restaurants) => {
        const nearbyRestaurants = restaurants || [];

        // 3. Fetch available tour packages
        db.all("SELECT id, title, duration_days, duration_nights, destinations_covered, starting_price, image_url, badge, category FROM tour_packages WHERE LOWER(destinations_covered) LIKE ? OR LOWER(destinations_covered) LIKE ? LIMIT 3", [`%${name.toLowerCase()}%`, `%${district.toLowerCase()}%`], (pErr, packages) => {
          const availablePackages = packages || [];

          // 4. Fetch related destinations
          db.all("SELECT id, name, district, category, image_url, entry_fee, best_time_to_visit FROM destinations WHERE category = ? AND id != ? LIMIT 3", [destination.category, destId], (relErr, related) => {
            res.json({
              ...destination,
              nearby_hotels: nearbyHotels,
              nearby_restaurants: nearbyRestaurants,
              available_packages: availablePackages,
              related_destinations: related || []
            });
          });
        });
      });
    });
  });
});

// ==========================================
// TOUR PACKAGES API ENDPOINTS
// ==========================================
// GET /api/packages (Public - with optional search, duration, and category filters)
app.get("/api/packages", (req, res) => {
  const { search, category, duration, max_price, sort } = req.query || {};
  let sql = "SELECT * FROM tour_packages WHERE 1=1";
  const params = [];

  if (category && category !== "all") {
    sql += " AND LOWER(category) = LOWER(?)";
    params.push(category);
  }

  if (duration && duration !== "all") {
    const days = parseInt(duration, 10);
    if (!isNaN(days)) {
      sql += " AND duration_days = ?";
      params.push(days);
    }
  }

  if (max_price) {
    sql += " AND starting_price <= ?";
    params.push(Number(max_price));
  }

  if (search) {
    sql += " AND (LOWER(title) LIKE ? OR LOWER(destinations_covered) LIKE ? OR LOWER(description) LIKE ?)";
    const term = `%${search.toLowerCase().trim()}%`;
    params.push(term, term, term);
  }

  if (sort === "price_asc") {
    sql += " ORDER BY starting_price ASC";
  } else if (sort === "price_desc") {
    sql += " ORDER BY starting_price DESC";
  } else if (sort === "duration_desc") {
    sql += " ORDER BY duration_days DESC";
  } else {
    sql += " ORDER BY featured DESC, id ASC";
  }

  db.all(sql, params, (err, rows) => {
    if (err) {
      console.error("Error fetching packages:", err);
      return res.status(500).json({ error: "Failed to fetch tour packages" });
    }
    const formatted = rows.map(p => ({
      ...p,
      itinerary: p.itinerary_json ? JSON.parse(p.itinerary_json) : [],
      inclusions_list: p.inclusions ? p.inclusions.split(",").map(i => i.trim()) : [],
      exclusions_list: p.exclusions ? p.exclusions.split(",").map(e => e.trim()) : []
    }));
    res.json(formatted);
  });
});

// GET /api/packages/:id (Public - single package details with itinerary)
app.get("/api/packages/:id", (req, res) => {
  const pkgId = req.params.id;
  db.get("SELECT * FROM tour_packages WHERE id = ?", [pkgId], (err, pkg) => {
    if (err) {
      return res.status(500).json({ error: "Database error fetching package" });
    }
    if (!pkg) {
      return res.status(404).json({ error: "Tour package not found" });
    }

    // Get related packages
    db.all("SELECT id, title, duration_days, duration_nights, destinations_covered, starting_price, image_url, badge, category FROM tour_packages WHERE id != ? LIMIT 3", [pkgId], (relErr, related) => {
      res.json({
        ...pkg,
        itinerary: pkg.itinerary_json ? JSON.parse(pkg.itinerary_json) : [],
        inclusions_list: pkg.inclusions ? pkg.inclusions.split(",").map(i => i.trim()) : [],
        exclusions_list: pkg.exclusions ? pkg.exclusions.split(",").map(e => e.trim()) : [],
        related_packages: related || []
      });
    });
  });
});

// ==========================================
// RESTAURANTS & LOCAL DINING API ENDPOINTS
// ==========================================
// GET /api/restaurants (Public - with optional search, district, and cuisine filters)
app.get("/api/restaurants", (req, res) => {
  const { search, district, cuisine } = req.query || {};
  let sql = "SELECT * FROM restaurants WHERE 1=1";
  const params = [];

  if (district && district !== "all") {
    sql += " AND LOWER(district) = LOWER(?)";
    params.push(district);
  }

  if (cuisine && cuisine !== "all") {
    sql += " AND LOWER(cuisine) LIKE ?";
    params.push(`%${cuisine.toLowerCase().trim()}%`);
  }

  if (search) {
    sql += " AND (LOWER(name) LIKE ? OR LOWER(district) LIKE ? OR LOWER(specialties) LIKE ? OR LOWER(cuisine) LIKE ?)";
    const term = `%${search.toLowerCase().trim()}%`;
    params.push(term, term, term, term);
  }

  sql += " ORDER BY rating DESC, id ASC";

  db.all(sql, params, (err, rows) => {
    if (err) {
      console.error("Error fetching restaurants:", err);
      return res.status(500).json({ error: "Failed to fetch restaurants" });
    }
    res.json(rows);
  });
});

// GET /api/restaurants/:id (Public)
app.get("/api/restaurants/:id", (req, res) => {
  db.get("SELECT * FROM restaurants WHERE id = ?", [req.params.id], (err, restaurant) => {
    if (err) {
      return res.status(500).json({ error: "Database error fetching restaurant" });
    }
    if (!restaurant) {
      return res.status(404).json({ error: "Restaurant not found" });
    }
    res.json(restaurant);
  });
});

// POST /api/destinations (Admin Protected)
app.post("/api/destinations", requireAdminAuth, (req, res) => {
  const {
    name,
    category,
    district,
    description,
    image_url,
    best_time_to_visit,
    entry_fee,
    lat,
    lng
  } = req.body || {};

  if (!name || !category || !description) {
    return res.status(400).json({ error: "Name, category, and description are required" });
  }

  const sql = `
    INSERT INTO destinations (name, category, district, description, image_url, best_time_to_visit, entry_fee, lat, lng)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  db.run(
    sql,
    [
      name.trim(),
      category.trim(),
      district ? district.trim() : "",
      description.trim(),
      image_url ? image_url.trim() : "",
      best_time_to_visit ? best_time_to_visit.trim() : "",
      entry_fee ? entry_fee.trim() : "",
      lat ? parseFloat(lat) : null,
      lng ? parseFloat(lng) : null
    ],
    function (err) {
      if (err) {
        return res.status(500).json({ error: "Failed to insert destination" });
      }
      res.status(201).json({
        id: this.lastID,
        name: name.trim(),
        category: category.trim(),
        district: district ? district.trim() : "",
        description: description.trim(),
        image_url: image_url ? image_url.trim() : "",
        best_time_to_visit: best_time_to_visit ? best_time_to_visit.trim() : "",
        entry_fee: entry_fee ? entry_fee.trim() : "",
        lat: lat ? parseFloat(lat) : null,
        lng: lng ? parseFloat(lng) : null
      });
    }
  );
});

// PUT /api/destinations/:id (Admin Protected)
app.put("/api/destinations/:id", requireAdminAuth, (req, res) => {
  const id = req.params.id;
  const {
    name,
    category,
    district,
    description,
    image_url,
    best_time_to_visit,
    entry_fee,
    lat,
    lng
  } = req.body || {};

  if (!name || !category || !description) {
    return res.status(400).json({ error: "Name, category, and description are required" });
  }

  const sql = `
    UPDATE destinations
    SET name = ?, category = ?, district = ?, description = ?, image_url = ?,
        best_time_to_visit = ?, entry_fee = ?, lat = ?, lng = ?
    WHERE id = ?
  `;

  db.run(
    sql,
    [
      name.trim(),
      category.trim(),
      district ? district.trim() : "",
      description.trim(),
      image_url ? image_url.trim() : "",
      best_time_to_visit ? best_time_to_visit.trim() : "",
      entry_fee ? entry_fee.trim() : "",
      lat ? parseFloat(lat) : null,
      lng ? parseFloat(lng) : null,
      id
    ],
    function (err) {
      if (err) {
        return res.status(500).json({ error: "Failed to update destination" });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: "Destination not found" });
      }
      res.json({
        success: true,
        message: "Destination updated successfully",
        id: Number(id),
        name: name.trim(),
        category: category.trim(),
        district: district ? district.trim() : "",
        description: description.trim(),
        image_url: image_url ? image_url.trim() : "",
        best_time_to_visit: best_time_to_visit ? best_time_to_visit.trim() : "",
        entry_fee: entry_fee ? entry_fee.trim() : "",
        lat: lat ? parseFloat(lat) : null,
        lng: lng ? parseFloat(lng) : null
      });
    }
  );
});

// DELETE /api/destinations/:id (Admin Protected)
app.delete("/api/destinations/:id", requireAdminAuth, (req, res) => {
  const id = req.params.id;
  db.run("DELETE FROM destinations WHERE id = ?", [id], function (err) {
    if (err) {
      return res.status(500).json({ error: "Failed to delete destination" });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: "Destination not found" });
    }
    res.json({ success: true, message: "Destination deleted successfully", id: Number(id) });
  });
});

// Admin Protected Views
app.get("/api/admin/bookings", requireAdminAuth, (_req, res) => {
  db.all(
    "SELECT id, name, email, phone, type, destination, tour_date, travelers, special_requests, amount, payment_status, payment_id, status, created_at FROM bookings ORDER BY id DESC LIMIT 100",
    [],
    (err, rows) => {
      if (err) {
        return res.status(500).json({ error: "Failed to fetch bookings" });
      }
      res.json(rows);
    }
  );
});

// PUT /api/admin/bookings/:id/status (Approve, Cancel, or Complete a Booking)
app.put("/api/admin/bookings/:id/status", requireAdminAuth, (req, res) => {
  const id = req.params.id;
  const { status } = req.body || {};

  const validStatuses = ["Pending", "Confirmed", "Cancelled", "Completed"];
  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({
      error: "Valid status required: Pending, Confirmed, Cancelled, or Completed"
    });
  }

  db.run(
    "UPDATE bookings SET status = ? WHERE id = ?",
    [status, id],
    function (err) {
      if (err) {
        return res.status(500).json({ error: "Failed to update booking status" });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: "Booking not found" });
      }
      res.json({ success: true, message: 'Booking status changed to ' + status, id: Number(id), status });
    }
  );
});

app.get("/api/admin/providers", requireAdminAuth, (_req, res) => {
  db.all(
    "SELECT id, name, category, location, created_at FROM providers ORDER BY id DESC LIMIT 100",
    [],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: "Failed to fetch providers" });
        return;
      }
      res.json(rows);
    }
  );
});

app.get("/api/admin/feedback", requireAdminAuth, (_req, res) => {
  db.all(
    "SELECT id, message, sentiment, created_at FROM feedback ORDER BY id DESC LIMIT 100",
    [],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: "Failed to fetch feedback" });
        return;
      }
      res.json(rows);
    }
  );
});

// User Registration Endpoint
app.post("/api/register", async (req, res) => {
  const { name, email, password } = req.body || {};

  if (!name || !email || !password) {
    return res.status(400).json({
      success: false,
      message: "Name, email and password are all required"
    });
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();

  // Check if user already exists
  db.get("SELECT id FROM users WHERE LOWER(email) = ?", [cleanEmail], async (err, existingUser) => {
    if (err) {
      return res.status(500).json({
        success: false,
        message: "Database error during registration check"
      });
    }

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "Email is already registered"
      });
    }

    try {
      // Hash password using bcryptjs with 10 salt rounds
      const saltRounds = 10;
      const hashedPassword = await bcrypt.hash(password, saltRounds);

      db.run(
        "INSERT INTO users (name, email, password) VALUES (?, ?, ?)",
        [cleanName, cleanEmail, hashedPassword],
        function (insertErr) {
          if (insertErr) {
            return res.status(500).json({
              success: false,
              message: "Failed to save user account"
            });
          }

          const userPayload = {
            id: this.lastID,
            name: cleanName,
            email: cleanEmail
          };

          const token = jwt.sign(userPayload, JWT_SECRET, { expiresIn: "7d" });

          return res.status(201).json({
            success: true,
            message: "User registered successfully",
            token,
            user: userPayload
          });
        }
      );
    } catch (hashError) {
      return res.status(500).json({
        success: false,
        message: "Error securing password"
      });
    }
  });
});

// User Login Endpoint (Independent Top-Level Route)
app.post("/api/login", (req, res) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({
      success: false,
      message: "Email and password are required"
    });
  }

  const cleanEmail = email.trim().toLowerCase();

  db.get(
    "SELECT * FROM users WHERE LOWER(email) = ?",
    [cleanEmail],
    async (err, user) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: "Server database error"
        });
      }

      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password"
        });
      }

      // Check if password matches via bcrypt
      let isMatch = false;
      const isBcryptHash = user.password && user.password.startsWith("$2");

      if (isBcryptHash) {
        isMatch = await bcrypt.compare(password, user.password);
      } else {
        // Fallback for legacy plain text passwords created earlier
        isMatch = user.password === password;
        if (isMatch) {
          // Transparently upgrade plaintext password to bcrypt hash in DB
          const newHashed = await bcrypt.hash(password, 10);
          db.run("UPDATE users SET password = ? WHERE id = ?", [newHashed, user.id]);
        }
      }

      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password"
        });
      }

      const userPayload = {
        id: user.id,
        name: user.name,
        email: user.email
      };

      const token = jwt.sign(userPayload, JWT_SECRET, { expiresIn: "7d" });

      res.json({
        success: true,
        message: "Login successful",
        token,
        user: userPayload
      });
    }
  );
});

// Current Authenticated User Endpoint
app.get("/api/auth/me", requireUserAuth, (req, res) => {
  res.json({
    success: true,
    user: req.user
  });
});


// ---------------- AI CHATBOT & WEATHER SERVICES ----------------

const JHARKHAND_SYSTEM_PROMPT = `
You are the Official AI Tourist Guide for "Smart Tourism Jharkhand".
You assist tourists with accurate, respectful, and structured travel recommendations for Jharkhand.
Key Knowledge:
- Hill Stations: Netarhat (1071m, Magnolia Sunset, Sunrise, pine forests), Parasnath/Shikharji (1365m, Jain holy peak), Patratu Valley (winding ghat roads, dam, lake resort).
- Waterfalls: Hundru (320ft), Dassam (144ft), Jonha (722 steps, Buddhist ashram), Lodh Falls.
- Wildlife: Betla National Park (safaris, elephants, tigers), Dalma Sanctuary.
- Spiritual: Baba Baidyanath Jyotirlinga (Deoghar, Shravani Mela), Rajrappa Chhinnamasta temple.
- Cuisine: Dhuska, Rugra (forest mushrooms), Marua roti, Arsa.
- Culture: Sohrai & Kohbar GI-tagged art, Dokra metal, Sarhul & Karma festivals.
- Accessibility: For elderly parents, recommend gentle flat places like Patratu Lake Resort and Ranchi Rock Garden; warn about hundreds of steep stone stairs at Hundru and Jonha Falls.
Respond in clear, friendly, and structured format with bullet points. Support Hindi or English according to user query.
`;

function generateSmartLocalReply(query, language) {
  const q = query.toLowerCase();
  const isHi = language === "hi" || /[\u0900-\u097F]/.test(query);

  if (q.includes("elderly") || q.includes("parent") || q.includes("old") || q.includes("senior") || q.includes("बुजुर्ग") || q.includes("माता-पिता")) {
    if (isHi) {
      return "बुजुर्ग माता-पिता के लिए 2-दिवसीय सुगम एवं आरामदायक यात्रा सुझाव (रांची के आसपास):\n\n" +
        "• दिन 1 (रांची - आरामदेह एवं सुगम स्थल):\n" +
        "  - रॉक गार्डन एवं काके डैम: समतल पक्की सड़कें, सुंदर दृश्य, बैठने की पर्याप्त बेंच।\n" +
        "  - भगवान बिरसा जैविक उद्यान: बुजुर्गों के लिए बैटरी चालित गोल्फ कार्ट उपलब्ध हैं।\n" +
        "  - दोपहर का भोजन: प्रामाणिक धुस्का और सात्विक पारंपरिक थाली।\n\n" +
        "• दिन 2 (पतरातू घाटी - सुरम्य एवं कम चलने वाला):\n" +
        "  - पतरातू लेक रिसॉर्ट: कार से सीधे पहुंचा जा सकता है। सीढ़ियों की आवश्यकता नहीं, समतल लेकफ्रंट और बोटिंग का आनंद लें।\n" +
        "  - घाटी का दृश्य: कार की खिड़की से खूबसूरत घुमावदार हरी पहाड़ियों का दृश्य।\n\n" +
        "⚠️ महत्वपूर्ण चेतावनी: हुंडरू और जोन्हा फॉल्स में 300 से 700 खड़ी फिसलन भरी सीढ़ियां हैं, बुजुर्गों के साथ वहां जाने से बचें।";
    }
    return "Recommended 2-Day Accessible Itinerary for Elderly Parents (Near Ranchi):\n\n" +
      "• Day 1 (Ranchi - Gentle & Barrier-Free):\n" +
      "  - Rock Garden & Kanke Dam: Paved ramps, level walking paths, and shaded resting benches overlooking water.\n" +
      "  - Bhagwan Birsa Biological Park (Ormanjhi): Battery-operated golf carts are available for seniors.\n" +
      "  - Lunch: Traditional satvik Thali or fresh Dhuska at city restaurants.\n\n" +
      "• Day 2 (Patratu Valley & Dam - Scenic Drive & Lakefront):\n" +
      "  - Scenic Drive: Smooth 4-lane highway with breathtaking valley hairpin viewpoints right from the car.\n" +
      "  - Patratu Lake Resort: Flat paved lakeside promenade with boating ramps and peaceful water views.\n\n" +
      "⚠️ Travel Safety Warning: Avoid Hundru, Dassam, and Jonha Falls with elderly parents, as they involve 300 to 700 steep, slippery stone steps.";
  }

  if (q.includes("monsoon") || q.includes("waterfall") || q.includes("बारिश") || q.includes("झरने") || q.includes("falls")) {
    if (isHi) {
      return "झारखंड के प्रमुख झरने और मानसून यात्रा सुरक्षा:\n\n" +
        "1. हुंडरू फॉल्स (Hundru Falls - 320 फीट): सुवर्णरेखा नदी का विहंगम दृश्य।\n" +
        "2. दशम फॉल्स (Dassam Falls - 144 फीट): कांची नदी का खूबसूरत प्राकृतिक झरना।\n" +
        "3. जोन्हा / गौतम धारा (Jonha Falls): शांत वातावरण और पास ही बौद्ध आश्रम।\n\n" +
        "🛡️ मानसून सुरक्षा नियम:\n" +
        "- पत्थरों पर काई जमने से भारी फिसलन होती है; सुरक्षा रेलिंग के पार न जाएं।\n" +
        "- तेज बहाव में उतरने का प्रयास न करें।\n" +
        "- प्लास्टिक कचरा न फैलाएं।";
    }
    return "Major Waterfalls & Monsoon Travel Safety in Jharkhand:\n\n" +
      "1. Hundru Falls (320 ft): Jharkhand's iconic waterfall on Subarnarekha River. Dramatic water curtain in post-monsoon.\n" +
      "2. Dassam Falls (144 ft): Roaring multi-stream drop on Kanchi River.\n" +
      "3. Jonha Falls (Gautam Dhara): Surrounded by lush green hanging valleys with an ancient Buddhist shrine.\n\n" +
      "🛡️ Monsoon Safety Tips:\n" +
      "- Wet rocks near plunge pools are extremely slippery; stay strictly behind security barricades.\n" +
      "- Flash floods can occur during heavy rainfall; do not step into deep currents.\n" +
      "- Respect the Zero-Plastic protocol.";
  }

  if (q.includes("netarhat") || q.includes("नेतरहाट")) {
    if (isHi) {
      return "नेतरहाट (छोटानागपुर की रानी) यात्रा मार्गदर्शिका:\n\n" +
        "• सर्वश्रेष्ठ समय: अक्टूबर से मार्च (सर्दियों में सुखद ठंड और साफ क्षितिज)।\n" +
        "• मुख्य आकर्षण:\n" +
        "  - मैग्नोलिया सनसेट पॉइंट: विहंगम सूर्यास्त का दृश्य।\n" +
        "  - सूर्योदय स्थल (Sunrise Point): सुबह 5:30 बजे शांत सूर्योदय।\n" +
        "  - नेतरहाट चीड़ के वन (Pine Forests): घने देवदार के जंगल और इको-ट्रेल।\n" +
        "• कपड़े: सुबह और शाम ठंडी हवाओं के लिए हल्के ऊनी कपड़े साथ रखें।";
    }
    return "Netarhat (Queen of Chotanagpur) Travel Guide:\n\n" +
      "• Altitude: 1,071 meters above sea level.\n" +
      "• Best Season: October to March (crisp mornings, pleasant days).\n" +
      "• Top Highlights:\n" +
      "  - Magnolia Sunset Point: Breathtaking valley sunset view named after a legendary British maiden.\n" +
      "  - Sunrise Point: Majestic sunrise over the forested plateau (arrive by 5:30 AM).\n" +
      "  - Pine Forests & Koel Viewpoint: Alpine atmosphere and sal-pine canopy.\n" +
      "• Clothing: Carry light woolen jackets even in early autumn and spring as dawn can be chilly.";
  }

  if (q.includes("food") || q.includes("dish") || q.includes("eat") || q.includes("खाना") || q.includes("व्यंजन")) {
    if (isHi) {
      return "झारखंड के पारंपरिक और स्वादिष्ट व्यंजन:\n\n" +
        "1. धुस्का (Dhuska) एवं चने की घुघनी: चावल और चना दाल का कुरकुरा नाश्ता, तीखी आलू-चना सब्जी के साथ।\n" +
        "2. रुगड़ा (Rugra): मानसूनी जंगलों में उगने वाला स्वादिष्ट प्राकृतिक मशरूम करी।\n" +
        "3. मड़ुआ की रोटी (Ragi Roti): पौष्टिक रागी बाजरे की रोटी, सहजन भाजी के साथ।\n" +
        "4. अरसा (Arsa) एवं अनरसा: चावल के आटे और गुड़ से बना पारंपरिक मीठा पकवान।";
    }
    return "Must-Try Traditional Cuisine of Jharkhand:\n\n" +
      "1. Dhuska & Chana Ghugni: Golden deep-fried savory rice-lentil pancakes served with spicy chickpea curry.\n" +
      "2. Rugra / Phutka: A rare indigenous subterranean wild mushroom harvested from sal forests during monsoon.\n" +
      "3. Marua Roti & Saag: Nutritious finger-millet flatbread paired with tender drumstick (munga) greens.\n" +
      "4. Arsa & Tilkut: Traditional celebratory sweets prepared with rice flour, jaggery, and sesame.";
  }

  if (isHi) {
    return "स्मार्ट पर्यटन झारखंड एआई सहायक में आपका स्वागत है!\n\n" +
      "झारखंड के प्रमुख पर्यटन क्षेत्र:\n" +
      "• इको एवं हिल स्टेशन: नेतरहाट, पतरातू घाटी, बेतला राष्ट्रीय उद्यान।\n" +
      "• धार्मिक एवं तीर्थ स्थल: बाबा बैद्यनाथ धाम (देवघर), पारसनाथ शिखरजी, रजरप्पा।\n" +
      "• सांस्कृतिक विरासत: सोहराई और कोहबर कला, डोकरा हस्तशिल्प, सरहुल और करमा पर्व।\n\n" +
      "आप मुझसे किसी भी विशिष्ट यात्रा योजना (जैसे बुजुर्गों के लिए, 2-3 दिन का रूट, बजट या मौसम) के बारे में पूछ सकते हैं!";
  }
  return "Welcome to Smart Tourism Jharkhand AI Assistant!\n\n" +
    "Key Travel Circuits across Jharkhand:\n" +
    "• Eco & Hill Stations: Netarhat (Queen of Chotanagpur), Patratu Valley & Dam, Betla National Park.\n" +
    "• Waterfalls: Hundru, Dassam, Jonha, and Lodh Falls.\n" +
    "• Spiritual Pilgrimage: Baba Baidyanath Jyotirlinga (Deoghar), Parasnath (Shikharji), Rajrappa Temple.\n" +
    "• Cultural Highlights: GI-tagged Sohrai & Kohbar tribal murals, Dokra metal craft, Sarhul & Karma festivals.\n\n" +
    "Feel free to ask for customized day-wise itineraries, accessibility for elderly/kids, weather advisories, or local culinary recommendations!";
}

// POST /api/chat (Gemini API Integration + Resilient Fallback)
app.post("/api/chat", async (req, res) => {
  const { message, language = "en" } = req.body || {};
  if (!message || !message.trim()) {
    return res.status(400).json({ error: "Message cannot be empty" });
  }

  const userQuery = message.trim();
  const apiKey = process.env.GEMINI_API_KEY || "";

  if (apiKey) {
    try {
      const geminiUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=" + apiKey;
      const promptText = "System: " + JHARKHAND_SYSTEM_PROMPT + "\n\nLanguage Preference: " + (language === "hi" ? "Hindi" : "English") + "\nUser question: " + userQuery;

      const response = await fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 600
          }
        })
      });

      if (response.ok) {
        const data = await response.json();
        const aiReply = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        if (aiReply) {
          return res.json({
            success: true,
            source: "gemini",
            reply: aiReply.trim()
          });
        }
      }
    } catch (apiErr) {
      console.warn("Gemini API call failed, falling back to local AI engine:", apiErr.message);
    }
  }

  // Resilient Context-Aware AI Engine fallback
  const fallbackReply = generateSmartLocalReply(userQuery, language);
  res.json({
    success: true,
    source: "local-ai",
    reply: fallbackReply
  });
});

// GET /api/weather (Live weather for hill stations & tourist hubs via Open-Meteo)
let weatherCache = { timestamp: 0, data: null };

app.get("/api/weather", async (_req, res) => {
  const now = Date.now();
  if (weatherCache.data && now - weatherCache.timestamp < 15 * 60 * 1000) {
    return res.json(weatherCache.data);
  }

  const spots = [
    { name: "Netarhat", district: "Latehar", alt: "1,071 m", lat: 23.4770, lng: 84.2713, advisory: "Chilly mornings & clear sunrise view. Light jacket advised." },
    { name: "Parasnath", district: "Giridih", alt: "1,365 m", lat: 23.9627, lng: 86.1303, advisory: "Clear summit conditions. Ideal for morning pilgrimage trek." },
    { name: "Patratu Valley", district: "Ramgarh", alt: "450 m", lat: 23.6334, lng: 85.2982, advisory: "Pleasant breeze over lake. Excellent for evening boating." },
    { name: "Ranchi", district: "Capital Hub", alt: "650 m", lat: 23.3441, lng: 85.3096, advisory: "Moderate city climate. Great for waterfall day tours." }
  ];

  try {
    const results = await Promise.all(
      spots.map(async (spot) => {
        try {
          const url = "https://api.open-meteo.com/v1/forecast?latitude=" + spot.lat + "&longitude=" + spot.lng + "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=Asia%2FKolkata";
          const response = await fetch(url);
          if (!response.ok) throw new Error("Weather fetch failed");
          const data = await response.json();
          const cur = data.current || {};

          let condition = "Sunny";
          let icon = "☀️";
          const code = cur.weather_code || 0;
          if (code >= 1 && code <= 3) { condition = "Partly Cloudy"; icon = "⛅"; }
          else if (code >= 45 && code <= 48) { condition = "Misty / Foggy"; icon = "🌫️"; }
          else if (code >= 51 && code <= 67) { condition = "Rain Showers"; icon = "🌧️"; }
          else if (code >= 71) { condition = "Cold / Overcast"; icon = "☁️"; }

          return {
            ...spot,
            temp: cur.temperature_2m != null ? Math.round(cur.temperature_2m) : 21,
            humidity: cur.relative_humidity_2m != null ? cur.relative_humidity_2m : 55,
            wind: cur.wind_speed_10m != null ? Math.round(cur.wind_speed_10m) : 8,
            condition,
            icon
          };
        } catch (_err) {
          // Fallback realistic weather data for location
          return {
            ...spot,
            temp: spot.name === "Netarhat" ? 19 : spot.name === "Parasnath" ? 17 : 24,
            humidity: 50,
            wind: 9,
            condition: "Pleasant",
            icon: "⛅"
          };
        }
      })
    );

    weatherCache = { timestamp: now, data: { success: true, spots: results, updated: new Date().toLocaleTimeString("en-IN") } };
    res.json(weatherCache.data);
  } catch (err) {
    res.status(500).json({ error: "Failed to load weather data" });
  }
});

// ==========================================
// 🏨 HOTEL BOOKING SYSTEM API ENDPOINTS
// ==========================================

// 1. GET /api/hotels (Public - Search & filter hotels)
app.get("/api/hotels", (req, res) => {
  const { search, destination, type, min_price, max_price, rating, amenity, sort } = req.query;
  let sql = `
    SELECT h.*, 
      (SELECT COUNT(*) FROM hotel_rooms WHERE hotel_id = h.id) as room_types_count,
      (SELECT MIN(price_per_night) FROM hotel_rooms WHERE hotel_id = h.id) as lowest_room_price
    FROM hotels h
    WHERE 1=1
  `;
  const params = [];

  if (destination && destination !== "all") {
    sql += " AND LOWER(h.district) LIKE ?";
    params.push(`%${destination.toLowerCase().trim()}%`);
  }

  if (type && type !== "all") {
    sql += " AND LOWER(h.hotel_type) = LOWER(?)";
    params.push(type.trim());
  }

  if (search) {
    sql += " AND (LOWER(h.name) LIKE ? OR LOWER(h.district) LIKE ? OR LOWER(h.description) LIKE ? OR LOWER(h.address) LIKE ?)";
    const term = `%${search.toLowerCase().trim()}%`;
    params.push(term, term, term, term);
  }

  if (min_price) {
    sql += " AND h.base_price >= ?";
    params.push(Number(min_price));
  }

  if (max_price) {
    sql += " AND h.base_price <= ?";
    params.push(Number(max_price));
  }

  if (rating) {
    sql += " AND h.rating >= ?";
    params.push(Number(rating));
  }

  if (amenity) {
    sql += " AND LOWER(h.amenities) LIKE ?";
    params.push(`%${amenity.toLowerCase().trim()}%`);
  }

  if (sort === "price_asc") {
    sql += " ORDER BY h.base_price ASC";
  } else if (sort === "price_desc") {
    sql += " ORDER BY h.base_price DESC";
  } else if (sort === "rating_desc") {
    sql += " ORDER BY h.rating DESC, h.base_price ASC";
  } else {
    sql += " ORDER BY h.rating DESC, h.id ASC";
  }

  db.all(sql, params, (err, rows) => {
    if (err) {
      console.error("Error fetching hotels:", err);
      return res.status(500).json({ error: "Failed to fetch hotels" });
    }
    const formatted = rows.map(r => ({
      ...r,
      price_per_night: r.base_price,
      gallery: r.gallery_json ? JSON.parse(r.gallery_json) : [r.image_url],
      gallery_images: r.gallery_json ? JSON.parse(r.gallery_json) : [r.image_url],
      amenities_list: r.amenities ? r.amenities.split(",").map(a => a.trim()) : []
    }));
    res.json(formatted);
  });
});

// 2. GET /api/hotels/:id (Public - Hotel details with all room types)
app.get("/api/hotels/:id", (req, res) => {
  const hotelId = req.params.id;
  db.get("SELECT * FROM hotels WHERE id = ?", [hotelId], (err, hotel) => {
    if (err) {
      return res.status(500).json({ error: "Failed to fetch hotel details" });
    }
    if (!hotel) {
      return res.status(404).json({ error: "Hotel not found" });
    }

    db.all("SELECT * FROM hotel_rooms WHERE hotel_id = ? ORDER BY price_per_night ASC", [hotelId], (rErr, rooms) => {
      if (rErr) {
        return res.status(500).json({ error: "Failed to fetch hotel rooms" });
      }

      res.json({
        ...hotel,
        price_per_night: hotel.base_price,
        gallery: hotel.gallery_json ? JSON.parse(hotel.gallery_json) : [hotel.image_url],
        gallery_images: hotel.gallery_json ? JSON.parse(hotel.gallery_json) : [hotel.image_url],
        amenities_list: hotel.amenities ? hotel.amenities.split(",").map(a => a.trim()) : [],
        rooms: rooms.map(rm => ({
          ...rm,
          room_type_name: rm.room_name,
          capacity: rm.capacity_guests,
          amenities_list: rm.amenities ? rm.amenities.split(",").map(a => a.trim()) : []
        }))
      });
    });
  });
});

// 3. GET /api/hotels/:id/availability (Check room inventory for dates)
app.get("/api/hotels/:id/availability", (req, res) => {
  const hotelId = req.params.id;
  const { checkin, checkout, room_id, num_rooms } = req.query;

  if (!checkin || !checkout) {
    return res.status(400).json({ error: "Check-in and check-out dates are required." });
  }

  const inDate = new Date(checkin);
  const outDate = new Date(checkout);
  if (isNaN(inDate.getTime()) || isNaN(outDate.getTime()) || outDate <= inDate) {
    return res.status(400).json({ error: "Check-out date must be strictly after check-in date." });
  }

  let roomSql = "SELECT * FROM hotel_rooms WHERE hotel_id = ?";
  const roomParams = [hotelId];
  if (room_id) {
    roomSql += " AND id = ?";
    roomParams.push(room_id);
  }

  db.all(roomSql, roomParams, (err, rooms) => {
    if (err) {
      return res.status(500).json({ error: "Failed to query rooms" });
    }
    if (!rooms.length) {
      return res.status(404).json({ error: "No rooms found for this hotel" });
    }

    const availabilityPromises = rooms.map(room => {
      return new Promise((resolve, reject) => {
        db.get(`
          SELECT COALESCE(SUM(num_rooms), 0) as booked_count
          FROM hotel_bookings
          WHERE room_id = ? 
            AND booking_status != 'Cancelled'
            AND checkin_date < ? 
            AND checkout_date > ?
        `, [room.id, checkout, checkin], (bErr, bRow) => {
          if (bErr) return reject(bErr);
          const booked = bRow ? bRow.booked_count : 0;
          const available = Math.max(0, room.total_rooms - booked);
          const reqRooms = Number(num_rooms) || 1;
          resolve({
            room_id: room.id,
            room_name: room.room_name,
            room_type_name: room.room_name,
            price_per_night: room.price_per_night,
            total_rooms: room.total_rooms,
            booked_rooms: booked,
            available_rooms: available,
            is_available: available >= reqRooms
          });
        });
      });
    });

    Promise.all(availabilityPromises)
      .then(results => {
        res.json({
          hotel_id: Number(hotelId),
          checkin,
          checkout,
          rooms: results,
          room_types: results,
          overall_available: results.some(r => r.is_available)
        });
      })
      .catch(aErr => {
        res.status(500).json({ error: "Availability check failed", details: aErr.message });
      });
  });
});

// 4. POST /api/hotel-bookings (Server-side price calculation & overbooking prevention)
app.post("/api/hotel-bookings", (req, res) => {
  const {
    hotel_id,
    room_id,
    guest_name,
    guest_email,
    guest_phone,
    checkin_date,
    checkout_date,
    num_rooms,
    num_guests,
    special_requests,
    payment_method
  } = req.body || {};

  if (!hotel_id || !room_id || !guest_name || !guest_email || !guest_phone || !checkin_date || !checkout_date) {
    return res.status(400).json({ error: "All required guest and booking details must be provided." });
  }

  const inDate = new Date(checkin_date);
  const outDate = new Date(checkout_date);
  if (isNaN(inDate.getTime()) || isNaN(outDate.getTime()) || outDate <= inDate) {
    return res.status(400).json({ error: "Check-out date must be strictly after check-in date." });
  }

  const requestedRooms = Math.max(1, parseInt(num_rooms, 10) || 1);
  const requestedGuests = Math.max(1, parseInt(num_guests, 10) || 1);

  const diffTime = outDate.getTime() - inDate.getTime();
  const totalNights = Math.round(diffTime / (1000 * 60 * 60 * 24));
  if (totalNights < 1) {
    return res.status(400).json({ error: "Minimum stay duration is 1 night." });
  }

  // Verify room exists and belongs to hotel
  db.get("SELECT * FROM hotel_rooms WHERE id = ? AND hotel_id = ?", [room_id, hotel_id], (rErr, room) => {
    if (rErr || !room) {
      return res.status(404).json({ error: "Selected room type was not found for this hotel." });
    }

    // Check room availability for overlapping dates
    db.get(`
      SELECT COALESCE(SUM(num_rooms), 0) as booked_count
      FROM hotel_bookings
      WHERE room_id = ?
        AND booking_status != 'Cancelled'
        AND checkin_date < ?
        AND checkout_date > ?
    `, [room_id, checkout_date, checkin_date], (bErr, bRow) => {
      if (bErr) {
        return res.status(500).json({ error: "Failed to verify room inventory." });
      }

      const bookedCount = bRow ? bRow.booked_count : 0;
      const availableCount = room.total_rooms - bookedCount;

      if (availableCount < requestedRooms) {
        return res.status(400).json({
          error: `Sorry, only ${availableCount} room(s) available for '${room.room_name}' from ${checkin_date} to ${checkout_date}. Please choose another room type or adjust dates.`
        });
      }

      // Server-side price calculation
      const totalPrice = totalNights * room.price_per_night * requestedRooms;
      const bookingRef = `HB-JHK-${Date.now().toString().slice(-6)}`;

      let userId = null;
      const authHeader = req.headers.authorization || "";
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
      if (token) {
        try {
          const decoded = jwt.verify(token, JWT_SECRET);
          if (decoded && decoded.id) userId = decoded.id;
        } catch (_e) {}
      }

      const stmt = db.prepare(`
        INSERT INTO hotel_bookings (
          booking_ref, user_id, hotel_id, room_id, guest_name, guest_email, guest_phone,
          checkin_date, checkout_date, num_rooms, num_guests, total_nights, total_price,
          payment_status, payment_method, booking_status, special_requests
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, 'Confirmed', ?)
      `);

      stmt.run([
        bookingRef,
        userId,
        hotel_id,
        room_id,
        guest_name.trim(),
        guest_email.trim(),
        guest_phone.trim(),
        checkin_date,
        checkout_date,
        requestedRooms,
        requestedGuests,
        totalNights,
        totalPrice,
        payment_method || "UPI",
        special_requests ? special_requests.trim() : null
      ], function(insErr) {
        if (insErr) {
          console.error("Booking insert error:", insErr);
          return res.status(500).json({ error: "Failed to reserve hotel booking." });
        }

        const newBookingId = this.lastID;

        db.get(`
          SELECT b.*, h.name as hotel_name, h.district as hotel_district, h.address as hotel_address,
                 h.image_url as hotel_image, h.checkin_time, h.checkout_time, h.policies,
                 r.room_name, r.price_per_night
          FROM hotel_bookings b
          JOIN hotels h ON b.hotel_id = h.id
          JOIN hotel_rooms r ON b.room_id = r.id
          WHERE b.id = ?
        `, [newBookingId], (fetchErr, bookingRecord) => {
          if (fetchErr) {
            return res.status(201).json({
              success: true,
              booking_id: newBookingId,
              booking_ref: bookingRef,
              message: "Hotel booking reserved successfully!"
            });
          }
          res.status(201).json({
            success: true,
            booking: {
              ...bookingRecord,
              total_amount: bookingRecord.total_price,
              room_type_name: bookingRecord.room_name
            },
            message: "Hotel booking reserved successfully!"
          });
        });
      });
      stmt.finalize();
    });
  });
});

// 5. POST /api/hotel-bookings/:id/pay (Payment gateway simulation)
app.post("/api/hotel-bookings/:id/pay", (req, res) => {
  const bookingId = req.params.id;
  const { payment_method } = req.body || {};
  const paymentId = `PAY_HB_${Date.now()}`;

  db.run(`
    UPDATE hotel_bookings
    SET payment_status = 'Paid',
        payment_id = ?,
        payment_method = COALESCE(?, payment_method),
        booking_status = 'Confirmed'
    WHERE id = ?
  `, [paymentId, payment_method || 'UPI', bookingId], function(err) {
    if (err) {
      return res.status(500).json({ error: "Payment verification failed" });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: "Booking not found" });
    }

    db.get(`
      SELECT b.*, h.name as hotel_name, h.address as hotel_address, h.district as hotel_district,
             h.image_url as hotel_image, r.room_name, r.price_per_night
      FROM hotel_bookings b
      JOIN hotels h ON b.hotel_id = h.id
      JOIN hotel_rooms r ON b.room_id = r.id
      WHERE b.id = ?
    `, [bookingId], (gErr, updated) => {
      res.json({
        success: true,
        message: "Payment verified successfully!",
        booking: {
          ...updated,
          total_amount: updated.total_price,
          room_type_name: updated.room_name
        }
      });
    });
  });
});

// 6. GET /api/hotel-bookings/:id (Single booking details)
app.get("/api/hotel-bookings/:id", (req, res) => {
  const idOrRef = req.params.id;
  db.get(`
    SELECT b.*, h.name as hotel_name, h.district as hotel_district, h.address as hotel_address,
           h.image_url as hotel_image, h.checkin_time, h.checkout_time, h.policies,
           r.room_name, r.price_per_night, r.amenities as room_amenities
    FROM hotel_bookings b
    JOIN hotels h ON b.hotel_id = h.id
    JOIN hotel_rooms r ON b.room_id = r.id
    WHERE b.id = ? OR b.booking_ref = ?
  `, [idOrRef, idOrRef], (err, booking) => {
    if (err) {
      return res.status(500).json({ error: "Failed to retrieve booking" });
    }
    if (!booking) {
      return res.status(404).json({ error: "Booking not found" });
    }
    res.json(booking);
  });
});

// 7. GET /api/my-hotel-bookings (User's bookings)
app.get("/api/my-hotel-bookings", (req, res) => {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  const emailQuery = req.query.email ? req.query.email.trim().toLowerCase() : "";

  let userId = null;
  let userEmail = null;

  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (decoded) {
        userId = decoded.id;
        userEmail = decoded.email ? decoded.email.toLowerCase() : null;
      }
    } catch (_e) {}
  }

  let sql = `
    SELECT b.*, b.total_price as total_amount, h.name as hotel_name, h.district as district,
           h.district as hotel_district, h.address as hotel_address,
           h.image_url as hotel_image, r.room_name, r.room_name as room_type_name, r.price_per_night
    FROM hotel_bookings b
    JOIN hotels h ON b.hotel_id = h.id
    JOIN hotel_rooms r ON b.room_id = r.id
    WHERE 1=1
  `;
  const params = [];

  if (userId) {
    sql += " AND (b.user_id = ? OR LOWER(b.guest_email) = ?)";
    params.push(userId, userEmail || "");
  } else if (emailQuery) {
    sql += " AND LOWER(b.guest_email) = ?";
    params.push(emailQuery);
  } else {
    return res.json([]);
  }

  sql += " ORDER BY b.id DESC";

  db.all(sql, params, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: "Failed to fetch user bookings" });
    }
    res.json(rows);
  });
});

// 8. POST /api/hotel-bookings/:id/cancel (Cancel booking)
app.post("/api/hotel-bookings/:id/cancel", (req, res) => {
  const bookingId = req.params.id;
  const { reason } = req.body || {};

  db.get("SELECT * FROM hotel_bookings WHERE id = ?", [bookingId], (err, booking) => {
    if (err || !booking) {
      return res.status(404).json({ error: "Booking not found" });
    }
    if (booking.booking_status === "Cancelled") {
      return res.status(400).json({ error: "Booking is already cancelled" });
    }

    db.run(`
      UPDATE hotel_bookings
      SET booking_status = 'Cancelled',
          cancellation_reason = ?
      WHERE id = ?
    `, [reason || "Customer requested cancellation", bookingId], function(upErr) {
      if (upErr) {
        return res.status(500).json({ error: "Failed to cancel booking" });
      }
      res.json({
        success: true,
        booking_ref: booking.booking_ref,
        booking_status: "Cancelled",
        message: "Hotel booking successfully cancelled. Room inventory has been freed up."
      });
    });
  });
});

// 9. Admin Endpoints for Hotels & Rooms
app.get("/api/admin/hotels", requireAdminAuth, (_req, res) => {
  db.all(`
    SELECT h.*, 
      (SELECT COUNT(*) FROM hotel_rooms WHERE hotel_id = h.id) as room_types_count,
      (SELECT COALESCE(SUM(total_rooms), 0) FROM hotel_rooms WHERE hotel_id = h.id) as total_inventory
    FROM hotels h
    ORDER BY h.id DESC
  `, [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch admin hotels" });
    res.json(rows);
  });
});

app.post("/api/admin/hotels", requireAdminAuth, (req, res) => {
  const {
    name, district, address, hotel_type, rating, base_price, price_per_night,
    description, image_url, amenities, checkin_time, checkout_time, policies, lat, lng
  } = req.body || {};

  const effectivePrice = Number(base_price || price_per_night);

  if (!name || !district || !effectivePrice) {
    return res.status(400).json({ error: "Name, district, and base price are required" });
  }

  const galleryJson = JSON.stringify([image_url || "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800"]);

  db.run(`
    INSERT INTO hotels (name, district, address, hotel_type, rating, base_price, description, image_url, gallery_json, amenities, checkin_time, checkout_time, policies, lat, lng)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    name.trim(),
    district.trim(),
    address || `${district}, Jharkhand`,
    hotel_type || "Eco Resort",
    Number(rating) || 4.5,
    effectivePrice,
    description || "Eco-friendly stay in Jharkhand",
    image_url || "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800",
    galleryJson,
    amenities || "Free Wi-Fi, Parking, Restaurant",
    checkin_time || "12:00 PM",
    checkout_time || "11:00 AM",
    policies || "Valid ID required at check-in.",
    lat ? Number(lat) : null,
    lng ? Number(lng) : null
  ], function(err) {
    if (err) return res.status(500).json({ error: "Failed to add hotel" });
    const hotelId = this.lastID;
    
    // Auto-create a default room type
    db.run(`
      INSERT INTO hotel_rooms (hotel_id, room_name, description, price_per_night, capacity_guests, total_rooms, amenities, image_url)
      VALUES (?, 'Standard Room', 'Comfortable standard accommodation', ?, 2, 5, 'AC, Wi-Fi, Hot Water', ?)
    `, [hotelId, effectivePrice, image_url || ""], () => {
      res.status(201).json({ success: true, id: hotelId, message: "Hotel created successfully with default room type" });
    });
  });
});

app.put("/api/admin/hotels/:id", requireAdminAuth, (req, res) => {
  const hotelId = req.params.id;
  const {
    name, district, address, hotel_type, rating, base_price, price_per_night,
    description, image_url, amenities, checkin_time, checkout_time, policies, lat, lng
  } = req.body || {};

  const effectivePrice = base_price || price_per_night;

  db.run(`
    UPDATE hotels
    SET name = COALESCE(?, name),
        district = COALESCE(?, district),
        address = COALESCE(?, address),
        hotel_type = COALESCE(?, hotel_type),
        rating = COALESCE(?, rating),
        base_price = COALESCE(?, base_price),
        description = COALESCE(?, description),
        image_url = COALESCE(?, image_url),
        amenities = COALESCE(?, amenities),
        checkin_time = COALESCE(?, checkin_time),
        checkout_time = COALESCE(?, checkout_time),
        policies = COALESCE(?, policies),
        lat = COALESCE(?, lat),
        lng = COALESCE(?, lng)
    WHERE id = ?
  `, [
    name, district, address, hotel_type, rating, effectivePrice,
    description, image_url, amenities, checkin_time, checkout_time, policies, lat, lng,
    hotelId
  ], function(err) {
    if (err) return res.status(500).json({ error: "Failed to update hotel" });
    res.json({ success: true, message: "Hotel updated successfully" });
  });
});

app.delete("/api/admin/hotels/:id", requireAdminAuth, (req, res) => {
  const hotelId = req.params.id;
  db.run("DELETE FROM hotels WHERE id = ?", [hotelId], function(err) {
    if (err) return res.status(500).json({ error: "Failed to delete hotel" });
    db.run("DELETE FROM hotel_rooms WHERE hotel_id = ?", [hotelId], () => {
      res.json({ success: true, message: "Hotel deleted successfully" });
    });
  });
});

app.post("/api/admin/hotels/:id/rooms", requireAdminAuth, (req, res) => {
  const hotelId = req.params.id;
  const { room_name, room_type_name, description, price_per_night, capacity_guests, capacity, total_rooms, amenities, image_url } = req.body || {};

  const effectiveName = (room_name || room_type_name || "").trim();
  const effectivePrice = Number(price_per_night);

  if (!effectiveName || !effectivePrice) {
    return res.status(400).json({ error: "Room name and price are required" });
  }

  db.run(`
    INSERT INTO hotel_rooms (hotel_id, room_name, description, price_per_night, capacity_guests, total_rooms, amenities, image_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    hotelId,
    effectiveName,
    description || "",
    effectivePrice,
    parseInt(capacity_guests || capacity, 10) || 2,
    parseInt(total_rooms, 10) || 5,
    amenities || "AC, Wi-Fi",
    image_url || ""
  ], function(err) {
    if (err) return res.status(500).json({ error: "Failed to add room type" });
    res.status(201).json({ success: true, id: this.lastID, message: "Room type added successfully" });
  });
});

app.put("/api/admin/rooms/:id", requireAdminAuth, (req, res) => {
  const roomId = req.params.id;
  const { room_name, description, price_per_night, capacity_guests, total_rooms, amenities, image_url } = req.body || {};

  db.run(`
    UPDATE hotel_rooms
    SET room_name = COALESCE(?, room_name),
        description = COALESCE(?, description),
        price_per_night = COALESCE(?, price_per_night),
        capacity_guests = COALESCE(?, capacity_guests),
        total_rooms = COALESCE(?, total_rooms),
        amenities = COALESCE(?, amenities),
        image_url = COALESCE(?, image_url)
    WHERE id = ?
  `, [room_name, description, price_per_night, capacity_guests, total_rooms, amenities, image_url, roomId], function(err) {
    if (err) return res.status(500).json({ error: "Failed to update room type" });
    res.json({ success: true, message: "Room type updated successfully" });
  });
});

app.delete("/api/admin/rooms/:id", requireAdminAuth, (req, res) => {
  const roomId = req.params.id;
  db.run("DELETE FROM hotel_rooms WHERE id = ?", [roomId], function(err) {
    if (err) return res.status(500).json({ error: "Failed to delete room type" });
    res.json({ success: true, message: "Room type deleted successfully" });
  });
});

app.get("/api/admin/hotel-bookings", requireAdminAuth, (_req, res) => {
  db.all(`
    SELECT b.*, b.total_price as total_amount, h.name as hotel_name, h.district as hotel_district, h.district as district, r.room_name, r.room_name as room_type_name
    FROM hotel_bookings b
    JOIN hotels h ON b.hotel_id = h.id
    JOIN hotel_rooms r ON b.room_id = r.id
    ORDER BY b.id DESC
  `, [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch admin hotel bookings" });
    res.json(rows);
  });
});

app.put("/api/admin/hotel-bookings/:id/status", requireAdminAuth, (req, res) => {
  const bookingId = req.params.id;
  const { status, payment_status } = req.body || {};

  db.run(`
    UPDATE hotel_bookings
    SET booking_status = COALESCE(?, booking_status),
        payment_status = COALESCE(?, payment_status)
    WHERE id = ?
  `, [status, payment_status, bookingId], function(err) {
    if (err) return res.status(500).json({ error: "Failed to update booking status" });
    res.json({ success: true, message: "Booking status updated successfully" });
  });
});

app.get("/api/admin/hotel-stats", requireAdminAuth, (_req, res) => {
  db.get(`
    SELECT
      (SELECT COUNT(*) FROM hotels) as total_hotels,
      (SELECT COUNT(*) FROM hotel_bookings) as total_bookings,
      (SELECT COUNT(*) FROM hotel_bookings WHERE booking_status = 'Confirmed') as confirmed_bookings,
      (SELECT COALESCE(SUM(total_price), 0) FROM hotel_bookings WHERE booking_status = 'Confirmed' OR payment_status = 'Paid') as total_revenue
  `, [], (err, row) => {
    if (err) return res.status(500).json({ error: "Failed to calculate hotel stats" });
    res.json(row || { total_hotels: 0, total_bookings: 0, confirmed_bookings: 0, total_revenue: 0 });
  });
});

app.listen(PORT, () => {
  console.log(`Tourism backend running at http://127.0.0.1:${PORT}`);
});
