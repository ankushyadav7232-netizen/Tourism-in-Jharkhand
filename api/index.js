// api/index.js — Vercel Serverless Entry Point (Tourism in Jharkhand)
// Replaces sqlite3 with @libsql/client (Turso) for cloud-compatible async DB

const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { createClient } = require("@libsql/client");

const app = express();

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ankush@2026";
const JWT_SECRET = process.env.JWT_SECRET || "jharkhand_tourism_jwt_secret_2026_supersecure";

// ─── Turso DB Client ──────────────────────────────────────────────────────────
const db = createClient({
  url: process.env.TURSO_DATABASE_URL || "file:local.db",
  authToken: process.env.TURSO_AUTH_TOKEN,
});

// ─── DB Helpers ───────────────────────────────────────────────────────────────
async function dbAll(sql, args = []) {
  const result = await db.execute({ sql, args });
  return result.rows.map(row => Object.fromEntries(Object.entries(row)));
}

async function dbGet(sql, args = []) {
  const result = await db.execute({ sql, args });
  if (!result.rows[0]) return null;
  return Object.fromEntries(Object.entries(result.rows[0]));
}

async function dbRun(sql, args = []) {
  const result = await db.execute({ sql, args });
  return { lastID: Number(result.lastInsertRowid), changes: result.rowsAffected };
}

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// ─── DB Initialization ────────────────────────────────────────────────────────
let initPromise = null;

async function initDb() {
  // Create tables
  await db.execute(`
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
    )`);

  for (const col of [
    { name: "email", type: "TEXT" }, { name: "phone", type: "TEXT" },
    { name: "tour_date", type: "TEXT" }, { name: "travelers", type: "INTEGER DEFAULT 1" },
    { name: "special_requests", type: "TEXT" }, { name: "amount", type: "REAL DEFAULT 0" },
    { name: "payment_status", type: "TEXT DEFAULT 'Pending'" }, { name: "payment_id", type: "TEXT" },
    { name: "status", type: "TEXT DEFAULT 'Pending'" }
  ]) {
    try { await db.execute(`ALTER TABLE bookings ADD COLUMN ${col.name} ${col.type}`); } catch (_) {}
  }

  await db.execute(`
    CREATE TABLE IF NOT EXISTS providers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, category TEXT NOT NULL, location TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
      role TEXT DEFAULT 'user', created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

  try { await db.execute("ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'user'"); } catch (_) {}
  try { await db.execute("UPDATE users SET role = 'admin' WHERE LOWER(REPLACE(email, ' ', '')) = 'ankushyadav7232@gmail.com'"); } catch (_) {}

  await db.execute(`
    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message TEXT NOT NULL, sentiment TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS destinations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, category TEXT NOT NULL, district TEXT, description TEXT NOT NULL,
      image_url TEXT, best_time_to_visit TEXT, entry_fee TEXT, lat REAL, lng REAL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

  const destCount = await dbGet("SELECT COUNT(*) as count FROM destinations");
  if (destCount && Number(destCount.count) === 0) {
    const dests = [
      ["Netarhat","Nature","Latehar","Known as Queen of Chotanagpur, famous for majestic sunrise & sunset views and pine forests.","https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&auto=format&fit=crop","Oct - Mar","Free",23.4770,84.2713],
      ["Betla National Park","Nature","Palamu","Rich wildlife sanctuary offering tiger, elephant and bison safaris amidst dense sal forests.","https://images.unsplash.com/photo-1534177616072-ef7dc120449d?w=600&auto=format&fit=crop","Nov - Apr","₹100 (Indians)",23.8500,84.2000],
      ["Dassam Falls","Nature","Ranchi","Spectacular waterfall on Kanchi River cascading from a height of 144 feet amidst rocky terrain.","https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?w=600&auto=format&fit=crop","Sep - Feb","₹20",23.2876,85.4916],
      ["Hundru Falls","Nature","Ranchi","One of the highest falls in Jharkhand dropping 320 feet from the Subarnarekha River.","https://images.unsplash.com/photo-1546182990-dffeafbe841d?w=600&auto=format&fit=crop","Oct - Feb","₹20",23.4478,85.6033],
      ["Patratu Valley","Nature","Ramgarh","Scenic winding hairpin ghat roads overlooking the pristine Patratu Dam, lake and green hills.","https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=600&auto=format&fit=crop","All Year","Free",23.6334,85.2982],
      ["Baidyanath Dham","Spiritual","Deoghar","One of the 12 sacred Jyotirlingas, home to the revered annual Shravani Mela pilgrimage.","https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=600&auto=format&fit=crop","Oct - Mar","Free",24.4826,86.7011],
      ["Parasnath / Shikharji","Spiritual","Giridih","Highest mountain peak in Jharkhand (1365m) and supreme holy pilgrimage site for Jains.","https://images.unsplash.com/photo-1519681393784-d120267933ba?w=600&auto=format&fit=crop","Oct - Mar","Free",23.9627,86.1303],
      ["Tribal Cultural Heritage Walk","Heritage","Khunti","Experience authentic Munda village culture, traditional Sohrai wall art, and tribal crafts.","https://images.unsplash.com/photo-1516483638261-f4dbaf036963?w=600&auto=format&fit=crop","Oct - Apr","₹150 for guided walk",23.0725,85.2792],
      ["Maluti Terracotta Temples","Heritage","Dumka","Historic 17th-century village featuring over 72 ancient terracotta temples depicting Hindu epics.","https://images.unsplash.com/photo-1564507592333-c60657eea523?w=600&auto=format&fit=crop","Nov - Feb","Free",24.1592,87.6744],
      ["Jonha Falls (Gautam Dhara)","Nature","Ranchi","Picturesque hanging valley falls with 722 steps descending to the river and a Buddhist ashram.","https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop","Oct - Feb","₹20",23.3444,85.6122],
    ];
    for (const d of dests) {
      await db.execute({ sql: `INSERT INTO destinations (name,category,district,description,image_url,best_time_to_visit,entry_fee,lat,lng) VALUES (?,?,?,?,?,?,?,?,?)`, args: d });
    }
  }

  await db.execute(`
    CREATE TABLE IF NOT EXISTS hotels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, district TEXT NOT NULL, address TEXT NOT NULL,
      hotel_type TEXT NOT NULL, rating REAL DEFAULT 4.5, base_price REAL NOT NULL,
      description TEXT NOT NULL, image_url TEXT NOT NULL, gallery_json TEXT, amenities TEXT,
      checkin_time TEXT DEFAULT '12:00 PM', checkout_time TEXT DEFAULT '11:00 AM',
      policies TEXT, lat REAL, lng REAL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS hotel_rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hotel_id INTEGER NOT NULL, room_name TEXT NOT NULL, description TEXT,
      price_per_night REAL NOT NULL, capacity_guests INTEGER DEFAULT 2,
      total_rooms INTEGER DEFAULT 5, amenities TEXT, image_url TEXT,
      FOREIGN KEY (hotel_id) REFERENCES hotels (id) ON DELETE CASCADE
    )`);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS hotel_bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_ref TEXT UNIQUE NOT NULL, user_id INTEGER,
      hotel_id INTEGER NOT NULL, room_id INTEGER NOT NULL,
      guest_name TEXT NOT NULL, guest_email TEXT NOT NULL, guest_phone TEXT NOT NULL,
      checkin_date TEXT NOT NULL, checkout_date TEXT NOT NULL,
      num_rooms INTEGER DEFAULT 1, num_guests INTEGER DEFAULT 2,
      total_nights INTEGER NOT NULL, total_price REAL NOT NULL,
      payment_status TEXT DEFAULT 'Pending', payment_id TEXT,
      payment_method TEXT DEFAULT 'UPI', booking_status TEXT DEFAULT 'Confirmed',
      special_requests TEXT, cancellation_reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (hotel_id) REFERENCES hotels (id),
      FOREIGN KEY (room_id) REFERENCES hotel_rooms (id)
    )`);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS tour_packages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL, duration_days INTEGER NOT NULL, duration_nights INTEGER NOT NULL,
      destinations_covered TEXT NOT NULL, starting_price REAL NOT NULL,
      image_url TEXT NOT NULL, description TEXT NOT NULL, itinerary_json TEXT,
      inclusions TEXT, exclusions TEXT, category TEXT DEFAULT 'Nature',
      badge TEXT DEFAULT 'Bestseller', featured INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

  const pkgCount = await dbGet("SELECT COUNT(*) as count FROM tour_packages");
  if (pkgCount && Number(pkgCount.count) === 0) {
    const packages = [
      ["3 Days Ranchi Waterfall Circuit",3,2,"Ranchi • Hundru Falls • Dassam Falls • Jonha Falls • Patratu",6499,"https://images.unsplash.com/photo-1546182990-dffeafbe841d?w=800&auto=format&fit=crop","Explore the iconic City of Waterfalls on a curated 3-day circuit.",JSON.stringify([{day:1,title:"Arrival in Ranchi & City Highlights",desc:"Arrival at Ranchi Airport. Check-in at verified hotel. Visit Tagore Hill and Kanke Dam."},{day:2,title:"Grand Waterfall Expedition (Hundru & Jonha)",desc:"Excursion to Hundru Falls dropping 320 ft. Continue to Jonha Falls and tribal handicraft stalls."},{day:3,title:"Dassam Falls & Patratu Valley View",desc:"Drive to Dassam Falls. Proceed to Patratu Valley overlooking the lake. Return drop at Ranchi."}]),"2 Nights 3-Star Stay, Private AC Cab, Daily Breakfast, Entry passes, 24/7 helpline","Flight/Train tickets, Lunch & Dinner, Camera fees, Personal expenses","Nature","Bestseller",1],
      ["4 Days Netarhat Nature Escape",4,3,"Ranchi • Latehar • Netarhat Plateau • Upper Ghaghri • Magnolia Point",8999,"https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&auto=format&fit=crop","Known as Queen of Chotanagpur, Netarhat offers cool pine forests and majestic sunrise vistas.",JSON.stringify([{day:1,title:"Scenic Drive from Ranchi to Netarhat",desc:"Depart Ranchi for picturesque 150 km drive. Check-in at pine lodge. Sunset at Magnolia Point."},{day:2,title:"Sunrise Panorama & Upper Ghaghri Falls",desc:"Early morning sunrise. Visit Upper Ghaghri Falls and Netarhat Vidyalaya."},{day:3,title:"Lower Ghaghri & Koel View Point",desc:"Trek to Lower Ghaghri Falls. Panoramic Koel River Valley views with tribal lunch."},{day:4,title:"Descent to Ranchi & Jharcraft Shopping",desc:"Scenic descent with stopover at tribal art cooperative. Visit Jharcraft emporium."}]),"3 Nights Premium Pine Retreat, Private AC vehicle, Daily Breakfast, Guided jungle walk, Bonfire","Lunch & Dinner, Cycling rentals, Personal shopping","Nature","Eco Escapes",1],
      ["5 Days Jharkhand Eco & Cultural Tour",5,4,"Ranchi • Netarhat • Betla National Park • Khunti Munda Village",12499,"https://images.unsplash.com/photo-1516483638261-f4dbaf036963?w=800&auto=format&fit=crop","The quintessential Jharkhand expedition with wildlife safaris and tribal culture.",JSON.stringify([{day:1,title:"Ranchi to Netarhat via Dassam Falls",desc:"Welcome at Ranchi. Stop at Dassam Falls. Ascend Netarhat for sunset."},{day:2,title:"Netarhat Sunrise to Betla Forest",desc:"Sunrise at Prabhat Vihar. Travel to Betla. Evening safari watchtower."},{day:3,title:"Open Jeep Safari & Palamu Forts",desc:"Dawn Open Jeep Safari. Tour ruins of 16th-century Chero dynasty Palamu Forts."},{day:4,title:"Munda Village & Sohrai Art in Khunti",desc:"Visit authentic Munda tribal village. Witness Sohrai clay wall painting."},{day:5,title:"Hundru Falls & Departure",desc:"Visit Hundru Falls on way back to Ranchi. Drop at airport."}]),"4 Nights Eco-Resorts, Dedicated AC SUV, Daily Breakfast, Betla Jeep Safari, Village immersion","Air/rail tickets, Extra safari slots, Camera charges","Cultural","Featured Tour",1],
      ["3 Days Deoghar Spiritual Journey",3,2,"Deoghar • Baidyanath Dham • Basukinath • Trikut Pahar",5999,"https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=800&auto=format&fit=crop","Sacred pilgrimage to Baba Baidyanath Jyotirlinga and Basukinath.",JSON.stringify([{day:1,title:"Arrival & Baba Baidyanath Darshan",desc:"Arrival at Deoghar. VIP evening Darshan at holy Baidyanath Jyotirlinga."},{day:2,title:"Basukinath Temple & Naulakha Mandir",desc:"Drive to Basukinath Temple. Afternoon visit to Naulakha Temple."},{day:3,title:"Trikut Pahar & Tapovan Caves",desc:"Visit sacred Trikut mountain and Tapovan sage caves. Deoghar peda before departure."}]),"2 Nights Hotel Stay, AC transfers, Daily Breakfast, Priority darshan guidance","Puja dakshina, Lunch & Dinner, Ropeway tickets","Spiritual","Pilgrimage Special",1],
      ["4 Days Betla Wildlife Adventure",4,3,"Betla National Park • Palamu Fort • Kechki River • Lodh Falls",9499,"https://images.unsplash.com/photo-1534177616072-ef7dc120449d?w=800&auto=format&fit=crop","Venture deep into Chotanagpur wilderness for wild elephants, gaurs, and leopards.",JSON.stringify([{day:1,title:"Arrival & Forest Lodge Check-in",desc:"Transfer to Betla. Check-in at forest canopy lodge. Evening tribal dance."},{day:2,title:"Dawn Jungle Safari & Chero Forts",desc:"Early morning jeep safari. Tour 400-year-old Palamu Forts."},{day:3,title:"Lodh Falls Excursion",desc:"Full day excursion to Lodh Falls, the highest waterfall in Jharkhand (468 ft)."},{day:4,title:"Bird-Watching & Departure",desc:"Morning guided bird-watching walk. Departure transfer."}]),"3 Nights Safari Lodge, 2 Jungle Jeep Safaris, Private AC Cab, Daily Breakfast, Permits","Safari camera fees, Meals other than breakfast, Travel insurance","Wildlife","Safari Special",1],
      ["5 Days Tribal Heritage & Nature Tour",5,4,"Ranchi • Hazaribagh • Khunti • Patratu Valley • Maluti",10999,"https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=800&auto=format&fit=crop","Discover ancient terracotta temples, Sohrai art workshops, and Dokra metal crafting.",JSON.stringify([{day:1,title:"Ranchi & Patratu Valley Drive",desc:"Arrival in Ranchi. Scenic drive to Patratu Valley. Sunset boating at Patratu Dam."},{day:2,title:"Hazaribagh Sohrai Art Trail",desc:"Travel to Hazaribagh. Learn traditional Sohrai clay wall painting from tribal craftswomen."},{day:3,title:"Isko Rock Art & Maluti Terracotta",desc:"Explore prehistoric Isko rock shelters. Continue to Maluti village with 72 terracotta temples."},{day:4,title:"Dokra Bell Metal Workshop in Khunti",desc:"Hands-on Dokra brass craft with local artisan groups. Sacred Sal grove visit."},{day:5,title:"Jonha Falls & Departure",desc:"Morning visit to Jonha Falls. Souvenir shopping at Jharcraft center."}]),"4 Nights Heritage Guest Houses, Private AC vehicle, Daily Breakfast, Artisan workshops, Guide","Personal artisan purchases, Lunch & Dinner","Cultural","Heritage Trail",1],
    ];
    for (const p of packages) {
      await db.execute({ sql: `INSERT INTO tour_packages (title,duration_days,duration_nights,destinations_covered,starting_price,image_url,description,itinerary_json,inclusions,exclusions,category,badge,featured) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, args: p });
    }
  }

  await db.execute(`
    CREATE TABLE IF NOT EXISTS restaurants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, district TEXT NOT NULL, address TEXT NOT NULL,
      cuisine TEXT NOT NULL, price_range TEXT NOT NULL, image_url TEXT NOT NULL,
      rating REAL DEFAULT 4.5, opening_hours TEXT DEFAULT '10:00 AM - 10:30 PM',
      specialties TEXT, description TEXT, phone TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

  const restCount = await dbGet("SELECT COUNT(*) as count FROM restaurants");
  if (restCount && Number(restCount.count) === 0) {
    const restaurants = [
      ["Aangan Traditional Bhojanalaya","Ranchi","Main Road, Overbridge Chowk, Ranchi - 834001","Authentic Jharkhandi & Pure Veg","₹₹ (Moderate)","https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=800&auto=format&fit=crop",4.8,"10:30 AM - 10:30 PM","Dhuska with Chana Ghugni, Desi Ghee Litti Chokha, Rugda Mushroom Curry, Mahua Kheer","Celebrated dining haven showcasing traditional Jharkhand tribal gastronomy.","+91 94311 02345"],
      ["The Yellow Chilli","Ranchi","Circular Road, Lalpur, Ranchi - 834001","North Indian & Gourmet Delicacies","₹₹₹ (Fine Dine)","https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800&auto=format&fit=crop",4.6,"12:00 PM - 11:00 PM","Dum Biryani, Shahi Paneer, Jharkhand Spiced Mutton, Tandoori Platters","Fine-dining establishment offering North Indian dishes in an elegant ambience.","+91 98351 77665"],
      ["Sunrise Point Cafe & Restaurant","Latehar","Magnolia Sunset Road, Netarhat, Latehar - 829221","Local Cuisine, Cafe & Comfort Food","₹ (Budget Friendly)","https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800&auto=format&fit=crop",4.7,"06:30 AM - 09:30 PM","Hot Masala Ginger Chai, Sattu Paratha, Steaming Tribal Thali, Poha & Pakoras","Cozy cafe offering breathtaking sunrise vistas alongside fresh Jharkhand snacks.","+91 97712 34567"],
      ["Betla Forest Canopy Resto","Palamu","Near Betla National Park Main Safari Gate, Palamu - 822126","Jungle Dining & Regional Indian","₹₹ (Moderate)","https://images.unsplash.com/photo-1552566626-52f8b828add9?w=800&auto=format&fit=crop",4.5,"07:00 AM - 10:00 PM","Forest Herbal Chicken, Organic Dal & Bhaat, Local Bamboo Shoot Curry","Open-air canopy restaurant serving fresh local tribal recipes for safari travelers.","+91 94701 88990"],
      ["Patratu Lake Pearl Dine","Ramgarh","Patratu Dam Lakefront Complex, Ramgarh - 829119","Multi-Cuisine & Fresh Dam Catch","₹₹ (Moderate)","https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=800&auto=format&fit=crop",4.6,"11:00 AM - 10:30 PM","Dam Fresh Fish Fry, Chilli Paneer, Veg Pulao, Tandoori Platters","Panoramic lakefront dining facing the serene waters of Patratu Dam.","+91 99341 55678"],
      ["Baidyanath Satvik Bhojanalaya","Deoghar","Shivganga Road, near Baba Baidyanath Temple, Deoghar - 814112","Temple Satvik & Deoghar Sweets","₹ (Budget Friendly)","https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=800&auto=format&fit=crop",4.9,"06:00 AM - 10:30 PM","Pure Ghee Satvik Thali, Deoghar Special Khowa Peda, Kadhi Chawal","100% pure vegetarian satvik meals for pilgrims visiting Baba Baidyanath Dham.","+91 94301 22334"],
    ];
    for (const r of restaurants) {
      await db.execute({ sql: `INSERT INTO restaurants (name,district,address,cuisine,price_range,image_url,rating,opening_hours,specialties,description,phone) VALUES (?,?,?,?,?,?,?,?,?,?,?)`, args: r });
    }
  }

  console.log("Database initialized successfully");
}

// Ensure DB is initialized once per function instance
function ensureDb() {
  if (!initPromise) initPromise = initDb().catch(err => { initPromise = null; throw err; });
  return initPromise;
}

app.use(async (_req, _res, next) => {
  try { await ensureDb(); next(); } catch (err) { next(err); }
});

// ─── Health ───────────────────────────────────────────────────────────────────
app.get("/api/health", (_req, res) => res.json({ ok: true, message: "Tourism API running on Vercel + Turso" }));

// ─── Auth Middleware ──────────────────────────────────────────────────────────
function requireAdminAuth(req, res, next) {
  const token = (req.headers.authorization || "").replace("Bearer ", "").trim();
  if (!token) return res.status(401).json({ error: "Unauthorized: Admin authentication required" });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded && decoded.role === "admin") { req.admin = decoded; return next(); }
    return res.status(403).json({ error: "Forbidden: Admin privileges required" });
  } catch (_) {
    return res.status(401).json({ error: "Unauthorized: Invalid or expired admin token" });
  }
}

function requireUserAuth(req, res, next) {
  const token = (req.headers.authorization || "").replace("Bearer ", "").trim();
  if (!token) return res.status(401).json({ success: false, message: "Unauthorized: No token provided" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (_) {
    return res.status(401).json({ success: false, message: "Invalid or expired session token" });
  }
}

// ─── Admin Login ──────────────────────────────────────────────────────────────
app.post("/api/admin/login", async (req, res) => {
  try {
    const emailInput = (req.body.email || req.body.userId || req.body.username || "").toString();
    const password = req.body.password || "";
    if (!emailInput || !password) return res.status(400).json({ success: false, error: "Please enter both admin email and password" });

    const rawInput = emailInput.trim();
    const cleanInput = rawInput.toLowerCase();
    const noSpaceEmail = cleanInput.replace(/\s+/g, "");

    const user = await dbGet(
      `SELECT * FROM users WHERE LOWER(REPLACE(email,' ',''))=? OR LOWER(email)=? OR LOWER(name)=? OR email=?`,
      [noSpaceEmail, cleanInput, cleanInput, rawInput]
    );

    // Legacy static admin fallback
    if (!user && (rawInput === "admin" || cleanInput === "admin") && (password === ADMIN_PASSWORD || password === "adminpassword")) {
      const token = jwt.sign({ role: "admin", userId: "admin", name: "Administrator", email: "admin@jharkhandtourism.gov.in" }, JWT_SECRET, { expiresIn: "1d" });
      return res.json({ success: true, token, userId: "admin", user: { name: "Administrator", email: "admin@jharkhandtourism.gov.in", role: "admin" } });
    }

    if (!user) return res.status(401).json({ success: false, error: "Invalid administrator credentials. Account not found." });
    if (user.role !== "admin") return res.status(403).json({ success: false, error: "Access denied. This account does not possess administrator privileges." });

    let isMatch = false;
    if (user.password && user.password.startsWith("$2")) {
      isMatch = await bcrypt.compare(password, user.password);
    } else {
      isMatch = user.password === password;
      if (isMatch) {
        const hash = await bcrypt.hash(password, 10);
        await dbRun("UPDATE users SET password=? WHERE id=?", [hash, user.id]);
      }
    }

    if (!isMatch) return res.status(401).json({ success: false, error: "Invalid administrator credentials. Incorrect password." });

    const token = jwt.sign({ role: "admin", userId: user.id, name: user.name, email: user.email }, JWT_SECRET, { expiresIn: "1d" });
    res.json({ success: true, token, userId: user.id, user: { id: user.id, name: user.name, email: user.email, role: "admin" } });
  } catch (err) {
    console.error("Admin login error:", err);
    res.status(500).json({ success: false, error: "Server error during authentication" });
  }
});

app.post("/api/admin/logout", requireAdminAuth, (_req, res) => {
  res.json({ success: true, message: "Logged out successfully" });
});

// ─── Admin: Users ─────────────────────────────────────────────────────────────
app.get("/api/admin/users", requireAdminAuth, async (_req, res) => {
  try {
    const rows = await dbAll("SELECT id,name,email,role,created_at FROM users ORDER BY id DESC LIMIT 100");
    res.json(rows);
  } catch (_) { res.status(500).json({ error: "Failed to fetch users" }); }
});

// ─── Admin: Packages ─────────────────────────────────────────────────────────
app.get("/api/admin/packages", requireAdminAuth, async (_req, res) => {
  try { res.json(await dbAll("SELECT * FROM tour_packages ORDER BY id DESC")); }
  catch (_) { res.status(500).json({ error: "Failed to fetch packages" }); }
});

// ─── Admin: Restaurants ───────────────────────────────────────────────────────
app.get("/api/admin/restaurants", requireAdminAuth, async (_req, res) => {
  try { res.json(await dbAll("SELECT * FROM restaurants ORDER BY id DESC")); }
  catch (_) { res.status(500).json({ error: "Failed to fetch restaurants" }); }
});

// ─── Bookings ─────────────────────────────────────────────────────────────────
app.get("/api/bookings", async (_req, res) => {
  try {
    res.json(await dbAll("SELECT id,name,email,phone,type,destination,tour_date,travelers,amount,payment_status,payment_id,status,created_at FROM bookings ORDER BY id DESC LIMIT 50"));
  } catch (_) { res.status(500).json({ error: "Failed to fetch bookings" }); }
});

app.get("/api/bookings/:id", async (req, res) => {
  try {
    const row = await dbGet("SELECT * FROM bookings WHERE id=?", [req.params.id]);
    if (!row) return res.status(404).json({ error: "Booking not found" });
    res.json(row);
  } catch (_) { res.status(500).json({ error: "Failed to fetch booking" }); }
});

app.post("/api/bookings", async (req, res) => {
  try {
    const { name, email, phone, type, destination, tour_date, travelers, special_requests, amount } = req.body || {};
    if (!name || !type || !destination || !phone || !tour_date) {
      return res.status(400).json({ error: "Name, phone, service type, destination, and tour date are required" });
    }
    const numTravelers = parseInt(travelers, 10) || 1;
    let calculatedAmount = amount ? parseFloat(amount) : 0;
    if (!calculatedAmount) {
      const lt = type.toLowerCase();
      if (lt.includes("guide")) calculatedAmount = 800;
      else if (lt.includes("homestay")) calculatedAmount = 1200 * numTravelers;
      else if (lt.includes("event")) calculatedAmount = 350 * numTravelers;
      else calculatedAmount = 500 * numTravelers;
    }
    const { lastID } = await dbRun(
      `INSERT INTO bookings (name,email,phone,type,destination,tour_date,travelers,special_requests,amount,payment_status,payment_id,status) VALUES (?,?,?,?,?,?,?,?,?,'Pending',null,'Pending')`,
      [name.trim(), email ? email.trim() : "", phone.trim(), type.trim(), destination.trim(), tour_date, numTravelers, special_requests ? special_requests.trim() : "", calculatedAmount]
    );
    res.status(201).json({ id: lastID, name: name.trim(), type: type.trim(), destination: destination.trim(), tour_date, travelers: numTravelers, amount: calculatedAmount, payment_status: "Pending", status: "Pending", created_at: new Date().toISOString() });
  } catch (err) { res.status(500).json({ error: "Failed to save booking: " + err.message }); }
});

app.post("/api/bookings/:id/pay", async (req, res) => {
  try {
    const id = req.params.id;
    const { paymentMethod } = req.body || {};
    const paymentId = "PAY_JHK_" + Math.random().toString(36).substring(2, 10).toUpperCase();
    const { changes } = await dbRun("UPDATE bookings SET payment_status='Paid',payment_id=?,status='Confirmed' WHERE id=?", [paymentId, id]);
    if (changes === 0) return res.status(404).json({ error: "Booking not found" });
    const row = await dbGet("SELECT * FROM bookings WHERE id=?", [id]);
    res.json({ success: true, message: "Payment processed successfully via " + (paymentMethod || "UPI") + ". Booking confirmed!", paymentId, booking: row });
  } catch (_) { res.status(500).json({ error: "Payment processing failed" }); }
});

// ─── Providers ────────────────────────────────────────────────────────────────
app.get("/api/providers", async (_req, res) => {
  try { res.json(await dbAll("SELECT id,name,category,location,created_at FROM providers ORDER BY id DESC LIMIT 20")); }
  catch (_) { res.status(500).json({ error: "Failed to fetch providers" }); }
});

app.post("/api/providers", async (req, res) => {
  try {
    const { name, category, location } = req.body || {};
    if (!name || !category || !location) return res.status(400).json({ error: "name, category and location are required" });
    const { lastID } = await dbRun("INSERT INTO providers (name,category,location) VALUES (?,?,?)", [name, category, location]);
    res.status(201).json({ id: lastID, name, category, location });
  } catch (_) { res.status(500).json({ error: "Failed to save provider" }); }
});

// ─── Feedback ─────────────────────────────────────────────────────────────────
app.get("/api/feedback", async (_req, res) => {
  try { res.json(await dbAll("SELECT id,message,sentiment,created_at FROM feedback ORDER BY id DESC LIMIT 50")); }
  catch (_) { res.status(500).json({ error: "Failed to fetch feedback" }); }
});

app.post("/api/feedback", async (req, res) => {
  try {
    const { message, sentiment } = req.body || {};
    if (!message || !sentiment) return res.status(400).json({ error: "message and sentiment are required" });
    const { lastID } = await dbRun("INSERT INTO feedback (message,sentiment) VALUES (?,?)", [message, sentiment]);
    res.status(201).json({ id: lastID, message, sentiment });
  } catch (_) { res.status(500).json({ error: "Failed to save feedback" }); }
});

// ─── Destinations ─────────────────────────────────────────────────────────────
app.get("/api/destinations", async (req, res) => {
  try {
    const { category, search } = req.query;
    let sql = "SELECT * FROM destinations WHERE 1=1";
    const args = [];
    if (category && category !== "all") { sql += " AND LOWER(category)=LOWER(?)"; args.push(category); }
    if (search) {
      sql += " AND (LOWER(name) LIKE ? OR LOWER(district) LIKE ? OR LOWER(description) LIKE ?)";
      const t = `%${search.toLowerCase().trim()}%`;
      args.push(t, t, t);
    }
    sql += " ORDER BY id ASC";
    res.json(await dbAll(sql, args));
  } catch (_) { res.status(500).json({ error: "Failed to fetch destinations" }); }
});

app.get("/api/destinations/:id", async (req, res) => {
  try {
    const dest = await dbGet("SELECT * FROM destinations WHERE id=?", [req.params.id]);
    if (!dest) return res.status(404).json({ error: "Destination not found" });
    const district = dest.district || "";
    const name = dest.name || "";
    const [hotels, restaurants, packages, related] = await Promise.all([
      dbAll("SELECT id,name,district,address,hotel_type,rating,base_price as price_per_night,image_url,amenities FROM hotels WHERE LOWER(district)=LOWER(?) OR LOWER(address) LIKE ? LIMIT 3", [district, `%${district.toLowerCase()}%`]),
      dbAll("SELECT id,name,district,address,cuisine,price_range,rating,image_url,specialties,opening_hours FROM restaurants WHERE LOWER(district)=LOWER(?) LIMIT 3", [district]),
      dbAll("SELECT id,title,duration_days,duration_nights,destinations_covered,starting_price,image_url,badge,category FROM tour_packages WHERE LOWER(destinations_covered) LIKE ? OR LOWER(destinations_covered) LIKE ? LIMIT 3", [`%${name.toLowerCase()}%`, `%${district.toLowerCase()}%`]),
      dbAll("SELECT id,name,district,category,image_url,entry_fee,best_time_to_visit FROM destinations WHERE category=? AND id!=? LIMIT 3", [dest.category, req.params.id]),
    ]);
    res.json({ ...dest, nearby_hotels: hotels, nearby_restaurants: restaurants, available_packages: packages, related_destinations: related });
  } catch (_) { res.status(500).json({ error: "Failed to fetch destination" }); }
});

app.post("/api/destinations", requireAdminAuth, async (req, res) => {
  try {
    const { name, category, district, description, image_url, best_time_to_visit, entry_fee, lat, lng } = req.body || {};
    if (!name || !category || !description) return res.status(400).json({ error: "Name, category, and description are required" });
    const { lastID } = await dbRun(
      "INSERT INTO destinations (name,category,district,description,image_url,best_time_to_visit,entry_fee,lat,lng) VALUES (?,?,?,?,?,?,?,?,?)",
      [name.trim(), category.trim(), district ? district.trim() : "", description.trim(), image_url ? image_url.trim() : "", best_time_to_visit ? best_time_to_visit.trim() : "", entry_fee ? entry_fee.trim() : "", lat ? parseFloat(lat) : null, lng ? parseFloat(lng) : null]
    );
    res.status(201).json({ id: lastID, name: name.trim(), category: category.trim(), district: district ? district.trim() : "" });
  } catch (_) { res.status(500).json({ error: "Failed to insert destination" }); }
});

app.put("/api/destinations/:id", requireAdminAuth, async (req, res) => {
  try {
    const { name, category, district, description, image_url, best_time_to_visit, entry_fee, lat, lng } = req.body || {};
    if (!name || !category || !description) return res.status(400).json({ error: "Name, category, and description are required" });
    const { changes } = await dbRun(
      "UPDATE destinations SET name=?,category=?,district=?,description=?,image_url=?,best_time_to_visit=?,entry_fee=?,lat=?,lng=? WHERE id=?",
      [name.trim(), category.trim(), district ? district.trim() : "", description.trim(), image_url ? image_url.trim() : "", best_time_to_visit ? best_time_to_visit.trim() : "", entry_fee ? entry_fee.trim() : "", lat ? parseFloat(lat) : null, lng ? parseFloat(lng) : null, req.params.id]
    );
    if (changes === 0) return res.status(404).json({ error: "Destination not found" });
    res.json({ success: true, message: "Destination updated successfully", id: Number(req.params.id) });
  } catch (_) { res.status(500).json({ error: "Failed to update destination" }); }
});

app.delete("/api/destinations/:id", requireAdminAuth, async (req, res) => {
  try {
    const { changes } = await dbRun("DELETE FROM destinations WHERE id=?", [req.params.id]);
    if (changes === 0) return res.status(404).json({ error: "Destination not found" });
    res.json({ success: true, message: "Destination deleted successfully", id: Number(req.params.id) });
  } catch (_) { res.status(500).json({ error: "Failed to delete destination" }); }
});

// ─── Packages ─────────────────────────────────────────────────────────────────
app.get("/api/packages", async (req, res) => {
  try {
    const { search, category, duration, max_price, sort } = req.query || {};
    let sql = "SELECT * FROM tour_packages WHERE 1=1";
    const args = [];
    if (category && category !== "all") { sql += " AND LOWER(category)=LOWER(?)"; args.push(category); }
    if (duration && duration !== "all") { const d = parseInt(duration, 10); if (!isNaN(d)) { sql += " AND duration_days=?"; args.push(d); } }
    if (max_price) { sql += " AND starting_price<=?"; args.push(Number(max_price)); }
    if (search) { sql += " AND (LOWER(title) LIKE ? OR LOWER(destinations_covered) LIKE ? OR LOWER(description) LIKE ?)"; const t = `%${search.toLowerCase().trim()}%`; args.push(t, t, t); }
    if (sort === "price_asc") sql += " ORDER BY starting_price ASC";
    else if (sort === "price_desc") sql += " ORDER BY starting_price DESC";
    else if (sort === "duration_desc") sql += " ORDER BY duration_days DESC";
    else sql += " ORDER BY featured DESC, id ASC";
    const rows = await dbAll(sql, args);
    res.json(rows.map(p => ({ ...p, itinerary: p.itinerary_json ? JSON.parse(p.itinerary_json) : [], inclusions_list: p.inclusions ? p.inclusions.split(",").map(i => i.trim()) : [], exclusions_list: p.exclusions ? p.exclusions.split(",").map(e => e.trim()) : [] })));
  } catch (_) { res.status(500).json({ error: "Failed to fetch packages" }); }
});

app.get("/api/packages/:id", async (req, res) => {
  try {
    const pkg = await dbGet("SELECT * FROM tour_packages WHERE id=?", [req.params.id]);
    if (!pkg) return res.status(404).json({ error: "Tour package not found" });
    const related = await dbAll("SELECT id,title,duration_days,duration_nights,destinations_covered,starting_price,image_url,badge,category FROM tour_packages WHERE id!=? LIMIT 3", [req.params.id]);
    res.json({ ...pkg, itinerary: pkg.itinerary_json ? JSON.parse(pkg.itinerary_json) : [], inclusions_list: pkg.inclusions ? pkg.inclusions.split(",").map(i => i.trim()) : [], exclusions_list: pkg.exclusions ? pkg.exclusions.split(",").map(e => e.trim()) : [], related_packages: related });
  } catch (_) { res.status(500).json({ error: "Failed to fetch package" }); }
});

// ─── Restaurants ──────────────────────────────────────────────────────────────
app.get("/api/restaurants", async (req, res) => {
  try {
    const { search, district, cuisine } = req.query || {};
    let sql = "SELECT * FROM restaurants WHERE 1=1";
    const args = [];
    if (district && district !== "all") { sql += " AND LOWER(district)=LOWER(?)"; args.push(district); }
    if (cuisine && cuisine !== "all") { sql += " AND LOWER(cuisine) LIKE ?"; args.push(`%${cuisine.toLowerCase().trim()}%`); }
    if (search) { sql += " AND (LOWER(name) LIKE ? OR LOWER(district) LIKE ? OR LOWER(specialties) LIKE ? OR LOWER(cuisine) LIKE ?)"; const t = `%${search.toLowerCase().trim()}%`; args.push(t, t, t, t); }
    sql += " ORDER BY rating DESC, id ASC";
    res.json(await dbAll(sql, args));
  } catch (_) { res.status(500).json({ error: "Failed to fetch restaurants" }); }
});

app.get("/api/restaurants/:id", async (req, res) => {
  try {
    const r = await dbGet("SELECT * FROM restaurants WHERE id=?", [req.params.id]);
    if (!r) return res.status(404).json({ error: "Restaurant not found" });
    res.json(r);
  } catch (_) { res.status(500).json({ error: "Failed to fetch restaurant" }); }
});

// ─── Admin Bookings ───────────────────────────────────────────────────────────
app.get("/api/admin/bookings", requireAdminAuth, async (_req, res) => {
  try { res.json(await dbAll("SELECT id,name,email,phone,type,destination,tour_date,travelers,special_requests,amount,payment_status,payment_id,status,created_at FROM bookings ORDER BY id DESC LIMIT 100")); }
  catch (_) { res.status(500).json({ error: "Failed to fetch bookings" }); }
});

app.put("/api/admin/bookings/:id/status", requireAdminAuth, async (req, res) => {
  try {
    const { status } = req.body || {};
    if (!["Pending","Confirmed","Cancelled","Completed"].includes(status)) return res.status(400).json({ error: "Valid status required: Pending, Confirmed, Cancelled, or Completed" });
    const { changes } = await dbRun("UPDATE bookings SET status=? WHERE id=?", [status, req.params.id]);
    if (changes === 0) return res.status(404).json({ error: "Booking not found" });
    res.json({ success: true, message: "Booking status changed to " + status, id: Number(req.params.id), status });
  } catch (_) { res.status(500).json({ error: "Failed to update booking status" }); }
});

app.get("/api/admin/providers", requireAdminAuth, async (_req, res) => {
  try { res.json(await dbAll("SELECT id,name,category,location,created_at FROM providers ORDER BY id DESC LIMIT 100")); }
  catch (_) { res.status(500).json({ error: "Failed to fetch providers" }); }
});

app.get("/api/admin/feedback", requireAdminAuth, async (_req, res) => {
  try { res.json(await dbAll("SELECT id,message,sentiment,created_at FROM feedback ORDER BY id DESC LIMIT 100")); }
  catch (_) { res.status(500).json({ error: "Failed to fetch feedback" }); }
});

// ─── User Registration & Login ────────────────────────────────────────────────
app.post("/api/register", async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    if (!name || !email || !password) return res.status(400).json({ success: false, message: "Name, email and password are all required" });
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const existing = await dbGet("SELECT id FROM users WHERE LOWER(email)=?", [cleanEmail]);
    if (existing) return res.status(400).json({ success: false, message: "Email is already registered" });
    const hashedPassword = await bcrypt.hash(password, 10);
    const { lastID } = await dbRun("INSERT INTO users (name,email,password) VALUES (?,?,?)", [cleanName, cleanEmail, hashedPassword]);
    const token = jwt.sign({ id: lastID, name: cleanName, email: cleanEmail }, JWT_SECRET, { expiresIn: "7d" });
    res.status(201).json({ success: true, message: "User registered successfully", token, user: { id: lastID, name: cleanName, email: cleanEmail } });
  } catch (err) { res.status(500).json({ success: false, message: "Registration failed: " + err.message }); }
});

app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ success: false, message: "Email and password are required" });
    const cleanEmail = email.trim().toLowerCase();
    const user = await dbGet("SELECT * FROM users WHERE LOWER(email)=?", [cleanEmail]);
    if (!user) return res.status(401).json({ success: false, message: "Invalid email or password" });
    let isMatch = false;
    if (user.password && user.password.startsWith("$2")) {
      isMatch = await bcrypt.compare(password, user.password);
    } else {
      isMatch = user.password === password;
      if (isMatch) { const h = await bcrypt.hash(password, 10); await dbRun("UPDATE users SET password=? WHERE id=?", [h, user.id]); }
    }
    if (!isMatch) return res.status(401).json({ success: false, message: "Invalid email or password" });
    const userPayload = { id: user.id, name: user.name, email: user.email };
    const token = jwt.sign(userPayload, JWT_SECRET, { expiresIn: "7d" });
    res.json({ success: true, message: "Login successful", token, user: userPayload });
  } catch (err) { res.status(500).json({ success: false, message: "Server error: " + err.message }); }
});

app.get("/api/auth/me", requireUserAuth, (req, res) => {
  res.json({ success: true, user: req.user });
});

// ─── AI Chatbot ───────────────────────────────────────────────────────────────
const JHARKHAND_SYSTEM_PROMPT = `You are the Official AI Tourist Guide for "Smart Tourism Jharkhand". You assist tourists with accurate, respectful, and structured travel recommendations for Jharkhand. Key Knowledge: Hill Stations: Netarhat (1071m), Patratu Valley. Waterfalls: Hundru (320ft), Dassam (144ft), Jonha, Lodh. Wildlife: Betla National Park. Spiritual: Baba Baidyanath Jyotirlinga (Deoghar). Cuisine: Dhuska, Rugra, Marua roti. Culture: Sohrai & Kohbar art, Dokra metal. Respond in clear, friendly format with bullet points. Support Hindi or English.`;

function generateSmartLocalReply(query, language) {
  const q = query.toLowerCase();
  const isHi = language === "hi" || /[\u0900-\u097F]/.test(query);
  if (q.includes("elderly") || q.includes("parent") || q.includes("old") || q.includes("senior") || q.includes("बुजुर्ग")) {
    return isHi ? "बुजुर्ग माता-पिता के लिए 2-दिवसीय सुगम यात्रा:\n• दिन 1: रॉक गार्डन, काके डैम, जैविक उद्यान (बैटरी कार उपलब्ध)\n• दिन 2: पतरातू लेक रिसॉर्ट (सीढ़ी-मुक्त, कार से पहुंचें)\n⚠️ हुंडरू/जोन्हा की 300-700 खड़ी सीढ़ियों से बचें।"
      : "2-Day Accessible Itinerary for Elderly Parents:\n• Day 1: Ranchi Rock Garden, Kanke Dam, Birsa Biological Park (battery golf carts available).\n• Day 2: Patratu Lake Resort — flat paved lakeside, boating ramps.\n⚠️ Avoid Hundru & Jonha Falls (300–700 steep slippery steps).";
  }
  if (q.includes("waterfall") || q.includes("falls") || q.includes("monsoon") || q.includes("झरने")) {
    return isHi ? "झारखंड के प्रमुख झरने:\n1. हुंडरू फॉल्स (320 फीट)\n2. दशम फॉल्स (144 फीट)\n3. जोन्हा / गौतम धारा\n🛡️ मानसून में: सुरक्षा रेलिंग के पार न जाएं।"
      : "Major Waterfalls in Jharkhand:\n1. Hundru Falls (320 ft) — Subarnarekha River\n2. Dassam Falls (144 ft) — Kanchi River\n3. Jonha Falls (Gautam Dhara) — Buddhist shrine nearby\n🛡️ Monsoon Safety: Stay behind barricades, avoid flash flood zones.";
  }
  if (q.includes("netarhat") || q.includes("नेतरहाट")) {
    return isHi ? "नेतरहाट यात्रा:\n• ऊंचाई: 1,071 मीटर\n• सर्वश्रेष्ठ समय: अक्टूबर - मार्च\n• मैग्नोलिया सनसेट पॉइंट, सूर्योदय स्थल, चीड़ के वन।"
      : "Netarhat Travel Guide:\n• Altitude: 1,071 m (Queen of Chotanagpur)\n• Best Season: October–March\n• Highlights: Magnolia Sunset Point, Sunrise Point, Pine Forests & Koel Viewpoint.";
  }
  if (q.includes("food") || q.includes("eat") || q.includes("dish") || q.includes("खाना")) {
    return isHi ? "झारखंड के पारंपरिक व्यंजन:\n1. धुस्का और चने की घुघनी\n2. रुगड़ा (जंगली मशरूम करी)\n3. मड़ुआ की रोटी\n4. अरसा और तिलकुट"
      : "Must-Try Jharkhand Cuisine:\n1. Dhuska & Chana Ghugni (crispy rice-lentil fritters)\n2. Rugra / Phutka (wild forest mushroom curry)\n3. Marua Roti & Saag (millet flatbread)\n4. Arsa & Tilkut (traditional festive sweets)";
  }
  return isHi
    ? "स्मार्ट पर्यटन झारखंड में आपका स्वागत है!\n• इको स्थल: नेतरहाट, पतरातू घाटी, बेतला\n• धार्मिक: बैद्यनाथ धाम, पारसनाथ शिखरजी\n• सांस्कृतिक: सोहराई कला, डोकरा हस्तशिल्प"
    : "Welcome to Smart Tourism Jharkhand AI!\n• Eco & Hills: Netarhat, Patratu Valley, Betla National Park\n• Spiritual: Baba Baidyanath Jyotirlinga, Parasnath (Shikharji)\n• Culture: Sohrai & Kohbar tribal art, Dokra metal craft, Sarhul & Karma festivals\n\nAsk for day-wise itineraries, accessibility tips, weather, or food recommendations!";
}

app.post("/api/chat", async (req, res) => {
  try {
    const { message, language = "en" } = req.body || {};
    if (!message || !message.trim()) return res.status(400).json({ error: "Message cannot be empty" });
    const apiKey = process.env.GEMINI_API_KEY || "";
    if (apiKey) {
      try {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
        const response = await fetch(geminiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: "System: " + JHARKHAND_SYSTEM_PROMPT + "\n\nUser question: " + message.trim() }] }], generationConfig: { temperature: 0.7, maxOutputTokens: 600 } })
        });
        if (response.ok) {
          const data = await response.json();
          const aiReply = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
          if (aiReply) return res.json({ success: true, source: "gemini", reply: aiReply.trim() });
        }
      } catch (_) {}
    }
    res.json({ success: true, source: "local-ai", reply: generateSmartLocalReply(message.trim(), language) });
  } catch (err) { res.status(500).json({ error: "Chat error: " + err.message }); }
});

// ─── Weather ──────────────────────────────────────────────────────────────────
let weatherCache = { timestamp: 0, data: null };

app.get("/api/weather", async (_req, res) => {
  try {
    const now = Date.now();
    if (weatherCache.data && now - weatherCache.timestamp < 15 * 60 * 1000) return res.json(weatherCache.data);
    const spots = [
      { name: "Netarhat", district: "Latehar", alt: "1,071 m", lat: 23.4770, lng: 84.2713, advisory: "Chilly mornings & clear sunrise view. Light jacket advised." },
      { name: "Parasnath", district: "Giridih", alt: "1,365 m", lat: 23.9627, lng: 86.1303, advisory: "Clear summit conditions. Ideal for morning pilgrimage trek." },
      { name: "Patratu Valley", district: "Ramgarh", alt: "450 m", lat: 23.6334, lng: 85.2982, advisory: "Pleasant breeze over lake. Excellent for evening boating." },
      { name: "Ranchi", district: "Capital Hub", alt: "650 m", lat: 23.3441, lng: 85.3096, advisory: "Moderate city climate. Great for waterfall day tours." }
    ];
    const results = await Promise.all(spots.map(async (spot) => {
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${spot.lat}&longitude=${spot.lng}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=Asia%2FKolkata`;
        const r = await fetch(url);
        if (!r.ok) throw new Error("failed");
        const data = await r.json();
        const cur = data.current || {};
        const code = cur.weather_code || 0;
        let condition = "Sunny", icon = "☀️";
        if (code >= 1 && code <= 3) { condition = "Partly Cloudy"; icon = "⛅"; }
        else if (code >= 45 && code <= 48) { condition = "Misty / Foggy"; icon = "🌫️"; }
        else if (code >= 51 && code <= 67) { condition = "Rain Showers"; icon = "🌧️"; }
        else if (code >= 71) { condition = "Cold / Overcast"; icon = "☁️"; }
        return { ...spot, temp: cur.temperature_2m != null ? Math.round(cur.temperature_2m) : 21, humidity: cur.relative_humidity_2m ?? 55, wind: cur.wind_speed_10m != null ? Math.round(cur.wind_speed_10m) : 8, condition, icon };
      } catch (_) {
        return { ...spot, temp: spot.name === "Netarhat" ? 19 : spot.name === "Parasnath" ? 17 : 24, humidity: 50, wind: 9, condition: "Pleasant", icon: "⛅" };
      }
    }));
    weatherCache = { timestamp: now, data: { success: true, spots: results, updated: new Date().toLocaleTimeString("en-IN") } };
    res.json(weatherCache.data);
  } catch (_) { res.status(500).json({ error: "Failed to load weather data" }); }
});

// ─── Hotels ───────────────────────────────────────────────────────────────────
app.get("/api/hotels", async (req, res) => {
  try {
    const { search, destination, type, min_price, max_price, rating, amenity, sort } = req.query;
    let sql = `SELECT h.*, (SELECT COUNT(*) FROM hotel_rooms WHERE hotel_id=h.id) as room_types_count, (SELECT MIN(price_per_night) FROM hotel_rooms WHERE hotel_id=h.id) as lowest_room_price FROM hotels h WHERE 1=1`;
    const args = [];
    if (destination && destination !== "all") { sql += " AND LOWER(h.district) LIKE ?"; args.push(`%${destination.toLowerCase().trim()}%`); }
    if (type && type !== "all") { sql += " AND LOWER(h.hotel_type)=LOWER(?)"; args.push(type.trim()); }
    if (search) { sql += " AND (LOWER(h.name) LIKE ? OR LOWER(h.district) LIKE ? OR LOWER(h.description) LIKE ? OR LOWER(h.address) LIKE ?)"; const t = `%${search.toLowerCase().trim()}%`; args.push(t, t, t, t); }
    if (min_price) { sql += " AND h.base_price>=?"; args.push(Number(min_price)); }
    if (max_price) { sql += " AND h.base_price<=?"; args.push(Number(max_price)); }
    if (rating) { sql += " AND h.rating>=?"; args.push(Number(rating)); }
    if (amenity) { sql += " AND LOWER(h.amenities) LIKE ?"; args.push(`%${amenity.toLowerCase().trim()}%`); }
    if (sort === "price_asc") sql += " ORDER BY h.base_price ASC";
    else if (sort === "price_desc") sql += " ORDER BY h.base_price DESC";
    else if (sort === "rating_desc") sql += " ORDER BY h.rating DESC, h.base_price ASC";
    else sql += " ORDER BY h.rating DESC, h.id ASC";
    const rows = await dbAll(sql, args);
    res.json(rows.map(r => ({ ...r, price_per_night: r.base_price, gallery: r.gallery_json ? JSON.parse(r.gallery_json) : [r.image_url], amenities_list: r.amenities ? r.amenities.split(",").map(a => a.trim()) : [] })));
  } catch (_) { res.status(500).json({ error: "Failed to fetch hotels" }); }
});

app.get("/api/hotels/:id", async (req, res) => {
  try {
    const hotel = await dbGet("SELECT * FROM hotels WHERE id=?", [req.params.id]);
    if (!hotel) return res.status(404).json({ error: "Hotel not found" });
    const rooms = await dbAll("SELECT * FROM hotel_rooms WHERE hotel_id=? ORDER BY price_per_night ASC", [req.params.id]);
    res.json({ ...hotel, price_per_night: hotel.base_price, gallery: hotel.gallery_json ? JSON.parse(hotel.gallery_json) : [hotel.image_url], amenities_list: hotel.amenities ? hotel.amenities.split(",").map(a => a.trim()) : [], rooms: rooms.map(rm => ({ ...rm, room_type_name: rm.room_name, capacity: rm.capacity_guests, amenities_list: rm.amenities ? rm.amenities.split(",").map(a => a.trim()) : [] })) });
  } catch (_) { res.status(500).json({ error: "Failed to fetch hotel" }); }
});

app.get("/api/hotels/:id/availability", async (req, res) => {
  try {
    const { checkin, checkout, room_id, num_rooms } = req.query;
    if (!checkin || !checkout) return res.status(400).json({ error: "Check-in and check-out dates are required." });
    const inDate = new Date(checkin), outDate = new Date(checkout);
    if (isNaN(inDate.getTime()) || isNaN(outDate.getTime()) || outDate <= inDate) return res.status(400).json({ error: "Check-out must be after check-in." });
    let roomSql = "SELECT * FROM hotel_rooms WHERE hotel_id=?";
    const roomArgs = [req.params.id];
    if (room_id) { roomSql += " AND id=?"; roomArgs.push(room_id); }
    const rooms = await dbAll(roomSql, roomArgs);
    if (!rooms.length) return res.status(404).json({ error: "No rooms found for this hotel" });
    const results = await Promise.all(rooms.map(async room => {
      const bRow = await dbGet("SELECT COALESCE(SUM(num_rooms),0) as booked_count FROM hotel_bookings WHERE room_id=? AND booking_status!='Cancelled' AND checkin_date<? AND checkout_date>?", [room.id, checkout, checkin]);
      const booked = bRow ? Number(bRow.booked_count) : 0;
      const available = Math.max(0, room.total_rooms - booked);
      const reqRooms = Number(num_rooms) || 1;
      return { room_id: room.id, room_name: room.room_name, room_type_name: room.room_name, price_per_night: room.price_per_night, total_rooms: room.total_rooms, booked_rooms: booked, available_rooms: available, is_available: available >= reqRooms };
    }));
    res.json({ hotel_id: Number(req.params.id), checkin, checkout, rooms: results, room_types: results, overall_available: results.some(r => r.is_available) });
  } catch (_) { res.status(500).json({ error: "Availability check failed" }); }
});

app.post("/api/hotel-bookings", async (req, res) => {
  try {
    const { hotel_id, room_id, guest_name, guest_email, guest_phone, checkin_date, checkout_date, num_rooms, num_guests, special_requests, payment_method } = req.body || {};
    if (!hotel_id || !room_id || !guest_name || !guest_email || !guest_phone || !checkin_date || !checkout_date) return res.status(400).json({ error: "All required guest and booking details must be provided." });
    const inDate = new Date(checkin_date), outDate = new Date(checkout_date);
    if (isNaN(inDate.getTime()) || isNaN(outDate.getTime()) || outDate <= inDate) return res.status(400).json({ error: "Check-out must be after check-in." });
    const totalNights = Math.round((outDate - inDate) / (1000 * 60 * 60 * 24));
    if (totalNights < 1) return res.status(400).json({ error: "Minimum stay is 1 night." });
    const requestedRooms = Math.max(1, parseInt(num_rooms, 10) || 1);
    const room = await dbGet("SELECT * FROM hotel_rooms WHERE id=? AND hotel_id=?", [room_id, hotel_id]);
    if (!room) return res.status(404).json({ error: "Selected room type not found for this hotel." });
    const bRow = await dbGet("SELECT COALESCE(SUM(num_rooms),0) as booked_count FROM hotel_bookings WHERE room_id=? AND booking_status!='Cancelled' AND checkin_date<? AND checkout_date>?", [room_id, checkout_date, checkin_date]);
    const bookedCount = Number(bRow?.booked_count || 0);
    const availableCount = room.total_rooms - bookedCount;
    if (availableCount < requestedRooms) return res.status(400).json({ error: `Only ${availableCount} room(s) available for '${room.room_name}' on those dates.` });
    const totalPrice = totalNights * room.price_per_night * requestedRooms;
    const bookingRef = `HB-JHK-${Date.now().toString().slice(-6)}`;
    let userId = null;
    const token = (req.headers.authorization || "").replace("Bearer ", "").trim();
    if (token) { try { const d = jwt.verify(token, JWT_SECRET); if (d?.id) userId = d.id; } catch (_) {} }
    const { lastID } = await dbRun(
      `INSERT INTO hotel_bookings (booking_ref,user_id,hotel_id,room_id,guest_name,guest_email,guest_phone,checkin_date,checkout_date,num_rooms,num_guests,total_nights,total_price,payment_status,payment_method,booking_status,special_requests) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'Pending',?,'Confirmed',?)`,
      [bookingRef, userId, hotel_id, room_id, guest_name.trim(), guest_email.trim(), guest_phone.trim(), checkin_date, checkout_date, requestedRooms, Math.max(1, parseInt(num_guests, 10) || 1), totalNights, totalPrice, payment_method || "UPI", special_requests ? special_requests.trim() : null]
    );
    const bookingRecord = await dbGet(`SELECT b.*,h.name as hotel_name,h.district as hotel_district,h.address as hotel_address,h.image_url as hotel_image,h.checkin_time,h.checkout_time,h.policies,r.room_name,r.price_per_night FROM hotel_bookings b JOIN hotels h ON b.hotel_id=h.id JOIN hotel_rooms r ON b.room_id=r.id WHERE b.id=?`, [lastID]);
    res.status(201).json({ success: true, booking: { ...bookingRecord, total_amount: bookingRecord.total_price, room_type_name: bookingRecord.room_name }, message: "Hotel booking reserved successfully!" });
  } catch (err) { res.status(500).json({ error: "Failed to reserve booking: " + err.message }); }
});

app.post("/api/hotel-bookings/:id/pay", async (req, res) => {
  try {
    const { payment_method } = req.body || {};
    const paymentId = `PAY_HB_${Date.now()}`;
    const { changes } = await dbRun("UPDATE hotel_bookings SET payment_status='Paid',payment_id=?,payment_method=COALESCE(?,payment_method),booking_status='Confirmed' WHERE id=?", [paymentId, payment_method || "UPI", req.params.id]);
    if (changes === 0) return res.status(404).json({ error: "Booking not found" });
    const updated = await dbGet(`SELECT b.*,h.name as hotel_name,h.address as hotel_address,h.district as hotel_district,h.image_url as hotel_image,r.room_name,r.price_per_night FROM hotel_bookings b JOIN hotels h ON b.hotel_id=h.id JOIN hotel_rooms r ON b.room_id=r.id WHERE b.id=?`, [req.params.id]);
    res.json({ success: true, message: "Payment verified successfully!", booking: { ...updated, total_amount: updated.total_price, room_type_name: updated.room_name } });
  } catch (_) { res.status(500).json({ error: "Payment verification failed" }); }
});

app.get("/api/hotel-bookings/:id", async (req, res) => {
  try {
    const idOrRef = req.params.id;
    const booking = await dbGet(`SELECT b.*,h.name as hotel_name,h.district as hotel_district,h.address as hotel_address,h.image_url as hotel_image,h.checkin_time,h.checkout_time,h.policies,r.room_name,r.price_per_night,r.amenities as room_amenities FROM hotel_bookings b JOIN hotels h ON b.hotel_id=h.id JOIN hotel_rooms r ON b.room_id=r.id WHERE b.id=? OR b.booking_ref=?`, [idOrRef, idOrRef]);
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    res.json(booking);
  } catch (_) { res.status(500).json({ error: "Failed to retrieve booking" }); }
});

app.get("/api/my-hotel-bookings", async (req, res) => {
  try {
    const token = (req.headers.authorization || "").replace("Bearer ", "").trim();
    const emailQuery = req.query.email ? req.query.email.trim().toLowerCase() : "";
    let userId = null, userEmail = null;
    if (token) { try { const d = jwt.verify(token, JWT_SECRET); userId = d?.id; userEmail = d?.email?.toLowerCase() || null; } catch (_) {} }
    if (!userId && !emailQuery) return res.json([]);
    let sql = `SELECT b.*,b.total_price as total_amount,h.name as hotel_name,h.district as hotel_district,h.address as hotel_address,h.image_url as hotel_image,r.room_name,r.room_name as room_type_name,r.price_per_night FROM hotel_bookings b JOIN hotels h ON b.hotel_id=h.id JOIN hotel_rooms r ON b.room_id=r.id WHERE 1=1`;
    const args = [];
    if (userId) { sql += " AND (b.user_id=? OR LOWER(b.guest_email)=?)"; args.push(userId, userEmail || ""); }
    else { sql += " AND LOWER(b.guest_email)=?"; args.push(emailQuery); }
    sql += " ORDER BY b.id DESC";
    res.json(await dbAll(sql, args));
  } catch (_) { res.status(500).json({ error: "Failed to fetch user bookings" }); }
});

app.post("/api/hotel-bookings/:id/cancel", async (req, res) => {
  try {
    const { reason } = req.body || {};
    const booking = await dbGet("SELECT * FROM hotel_bookings WHERE id=?", [req.params.id]);
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    if (booking.booking_status === "Cancelled") return res.status(400).json({ error: "Booking is already cancelled" });
    await dbRun("UPDATE hotel_bookings SET booking_status='Cancelled',cancellation_reason=? WHERE id=?", [reason || "Customer requested cancellation", req.params.id]);
    res.json({ success: true, booking_ref: booking.booking_ref, booking_status: "Cancelled", message: "Hotel booking successfully cancelled." });
  } catch (_) { res.status(500).json({ error: "Failed to cancel booking" }); }
});

// ─── Admin Hotels ─────────────────────────────────────────────────────────────
app.get("/api/admin/hotels", requireAdminAuth, async (_req, res) => {
  try { res.json(await dbAll("SELECT h.*,(SELECT COUNT(*) FROM hotel_rooms WHERE hotel_id=h.id) as room_types_count,(SELECT COALESCE(SUM(total_rooms),0) FROM hotel_rooms WHERE hotel_id=h.id) as total_inventory FROM hotels h ORDER BY h.id DESC")); }
  catch (_) { res.status(500).json({ error: "Failed to fetch admin hotels" }); }
});

app.post("/api/admin/hotels", requireAdminAuth, async (req, res) => {
  try {
    const { name, district, address, hotel_type, rating, base_price, price_per_night, description, image_url, amenities, checkin_time, checkout_time, policies, lat, lng } = req.body || {};
    const effectivePrice = Number(base_price || price_per_night);
    if (!name || !district || !effectivePrice) return res.status(400).json({ error: "Name, district, and base price are required" });
    const galleryJson = JSON.stringify([image_url || "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800"]);
    const { lastID: hotelId } = await dbRun(
      "INSERT INTO hotels (name,district,address,hotel_type,rating,base_price,description,image_url,gallery_json,amenities,checkin_time,checkout_time,policies,lat,lng) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      [name.trim(), district.trim(), address || `${district}, Jharkhand`, hotel_type || "Eco Resort", Number(rating) || 4.5, effectivePrice, description || "Eco-friendly stay in Jharkhand", image_url || "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800", galleryJson, amenities || "Free Wi-Fi, Parking, Restaurant", checkin_time || "12:00 PM", checkout_time || "11:00 AM", policies || "Valid ID required at check-in.", lat ? Number(lat) : null, lng ? Number(lng) : null]
    );
    await dbRun("INSERT INTO hotel_rooms (hotel_id,room_name,description,price_per_night,capacity_guests,total_rooms,amenities,image_url) VALUES (?,?,?,?,?,?,?,?)", [hotelId, "Standard Room", "Comfortable standard accommodation", effectivePrice, 2, 5, "AC, Wi-Fi, Hot Water", image_url || ""]);
    res.status(201).json({ success: true, id: hotelId, message: "Hotel created successfully with default room type" });
  } catch (err) { res.status(500).json({ error: "Failed to add hotel: " + err.message }); }
});

app.put("/api/admin/hotels/:id", requireAdminAuth, async (req, res) => {
  try {
    const { name, district, address, hotel_type, rating, base_price, price_per_night, description, image_url, amenities, checkin_time, checkout_time, policies, lat, lng } = req.body || {};
    const effectivePrice = base_price || price_per_night;
    await dbRun("UPDATE hotels SET name=COALESCE(?,name),district=COALESCE(?,district),address=COALESCE(?,address),hotel_type=COALESCE(?,hotel_type),rating=COALESCE(?,rating),base_price=COALESCE(?,base_price),description=COALESCE(?,description),image_url=COALESCE(?,image_url),amenities=COALESCE(?,amenities),checkin_time=COALESCE(?,checkin_time),checkout_time=COALESCE(?,checkout_time),policies=COALESCE(?,policies),lat=COALESCE(?,lat),lng=COALESCE(?,lng) WHERE id=?",
      [name, district, address, hotel_type, rating, effectivePrice, description, image_url, amenities, checkin_time, checkout_time, policies, lat, lng, req.params.id]);
    res.json({ success: true, message: "Hotel updated successfully" });
  } catch (_) { res.status(500).json({ error: "Failed to update hotel" }); }
});

app.delete("/api/admin/hotels/:id", requireAdminAuth, async (req, res) => {
  try {
    await dbRun("DELETE FROM hotels WHERE id=?", [req.params.id]);
    await dbRun("DELETE FROM hotel_rooms WHERE hotel_id=?", [req.params.id]);
    res.json({ success: true, message: "Hotel deleted successfully" });
  } catch (_) { res.status(500).json({ error: "Failed to delete hotel" }); }
});

app.post("/api/admin/hotels/:id/rooms", requireAdminAuth, async (req, res) => {
  try {
    const { room_name, room_type_name, description, price_per_night, capacity_guests, capacity, total_rooms, amenities, image_url } = req.body || {};
    const effectiveName = (room_name || room_type_name || "").trim();
    const effectivePrice = Number(price_per_night);
    if (!effectiveName || !effectivePrice) return res.status(400).json({ error: "Room name and price are required" });
    const { lastID } = await dbRun("INSERT INTO hotel_rooms (hotel_id,room_name,description,price_per_night,capacity_guests,total_rooms,amenities,image_url) VALUES (?,?,?,?,?,?,?,?)", [req.params.id, effectiveName, description || "", effectivePrice, parseInt(capacity_guests || capacity, 10) || 2, parseInt(total_rooms, 10) || 5, amenities || "AC, Wi-Fi", image_url || ""]);
    res.status(201).json({ success: true, id: lastID, message: "Room type added successfully" });
  } catch (_) { res.status(500).json({ error: "Failed to add room type" }); }
});

app.put("/api/admin/rooms/:id", requireAdminAuth, async (req, res) => {
  try {
    const { room_name, description, price_per_night, capacity_guests, total_rooms, amenities, image_url } = req.body || {};
    await dbRun("UPDATE hotel_rooms SET room_name=COALESCE(?,room_name),description=COALESCE(?,description),price_per_night=COALESCE(?,price_per_night),capacity_guests=COALESCE(?,capacity_guests),total_rooms=COALESCE(?,total_rooms),amenities=COALESCE(?,amenities),image_url=COALESCE(?,image_url) WHERE id=?", [room_name, description, price_per_night, capacity_guests, total_rooms, amenities, image_url, req.params.id]);
    res.json({ success: true, message: "Room type updated successfully" });
  } catch (_) { res.status(500).json({ error: "Failed to update room type" }); }
});

app.delete("/api/admin/rooms/:id", requireAdminAuth, async (req, res) => {
  try { await dbRun("DELETE FROM hotel_rooms WHERE id=?", [req.params.id]); res.json({ success: true, message: "Room type deleted successfully" }); }
  catch (_) { res.status(500).json({ error: "Failed to delete room type" }); }
});

app.get("/api/admin/hotel-bookings", requireAdminAuth, async (_req, res) => {
  try { res.json(await dbAll("SELECT b.*,b.total_price as total_amount,h.name as hotel_name,h.district as hotel_district,h.district as district,r.room_name,r.room_name as room_type_name FROM hotel_bookings b JOIN hotels h ON b.hotel_id=h.id JOIN hotel_rooms r ON b.room_id=r.id ORDER BY b.id DESC")); }
  catch (_) { res.status(500).json({ error: "Failed to fetch admin hotel bookings" }); }
});

app.put("/api/admin/hotel-bookings/:id/status", requireAdminAuth, async (req, res) => {
  try {
    const { status, payment_status } = req.body || {};
    await dbRun("UPDATE hotel_bookings SET booking_status=COALESCE(?,booking_status),payment_status=COALESCE(?,payment_status) WHERE id=?", [status, payment_status, req.params.id]);
    res.json({ success: true, message: "Booking status updated successfully" });
  } catch (_) { res.status(500).json({ error: "Failed to update booking status" }); }
});

app.get("/api/admin/hotel-stats", requireAdminAuth, async (_req, res) => {
  try {
    const row = await dbGet("SELECT (SELECT COUNT(*) FROM hotels) as total_hotels,(SELECT COUNT(*) FROM hotel_bookings) as total_bookings,(SELECT COUNT(*) FROM hotel_bookings WHERE booking_status='Confirmed') as confirmed_bookings,(SELECT COALESCE(SUM(total_price),0) FROM hotel_bookings WHERE booking_status='Confirmed' OR payment_status='Paid') as total_revenue");
    res.json(row || { total_hotels: 0, total_bookings: 0, confirmed_bookings: 0, total_revenue: 0 });
  } catch (_) { res.status(500).json({ error: "Failed to calculate hotel stats" }); }
});

// ─── Error Handler ────────────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

module.exports = app;
