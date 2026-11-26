const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.join(__dirname, 'tourism.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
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

  db.get("SELECT COUNT(*) AS count FROM hotels", [], (err, row) => {
    if (err) {
      console.error("Error checking hotels:", err);
      db.close();
      return;
    }
    if (row && row.count > 0) {
      console.log("Hotels already seeded. Count:", row.count);
      db.close();
      return;
    }

    const hotelsData = [
      {
        name: "Netarhat Pine Forest Eco Resort",
        district: "Latehar",
        address: "Near Magnolia Sunset Point, Upper Plateau, Netarhat, Latehar - 829210",
        hotel_type: "Eco Resort",
        rating: 4.8,
        base_price: 2400,
        description: "Perched on the scenic Chotanagpur plateau surrounded by fragrant pine woods and misty valleys. Offers panoramic sunrise views, organic local meals, and silent bonfire evenings.",
        image_url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&auto=format&fit=crop",
        gallery_json: JSON.stringify([
          "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=800&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=800&auto=format&fit=crop"
        ]),
        amenities: "Free Wi-Fi, Forest View, Veg Dining, Bonfire, Nature Walk, Parking",
        checkin_time: "12:00 PM",
        checkout_time: "11:00 AM",
        policies: "Free cancellation up to 48 hours before check-in. Valid Government Photo ID required at check-in. Strict eco-friendly zero-plastic zone.",
        lat: 23.4810,
        lng: 84.2690,
        rooms: [
          {
            room_name: "Standard Pine Cottage",
            description: "Comfortable wooden cottage with forest views, twin beds, and hot water shower.",
            price_per_night: 2400,
            capacity_guests: 2,
            total_rooms: 6,
            amenities: "Twin Beds, Hot Shower, Forest Balcony, Tea Maker",
            image_url: "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=600&auto=format&fit=crop"
          },
          {
            room_name: "Deluxe Sunset Suite",
            description: "Spacious wooden suite with private viewing balcony facing Magnolia Point sunset.",
            price_per_night: 3600,
            capacity_guests: 3,
            total_rooms: 4,
            amenities: "King Bed, Sunset Balcony, Room Heater, LED TV, Free Wi-Fi",
            image_url: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=600&auto=format&fit=crop"
          },
          {
            room_name: "Premium Chotanagpur Villa",
            description: "Luxury eco villa with living room, fireplace, and personal naturalist guide for treks.",
            price_per_night: 5200,
            capacity_guests: 4,
            total_rooms: 2,
            amenities: "2 King Bedrooms, Fireplace, Living Room, Private Lawn, Breakfast Included",
            image_url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=600&auto=format&fit=crop"
          }
        ]
      },
      {
        name: "Betla Sal Jungle Lodge & Safari Camp",
        district: "Palamu",
        address: "Adjacent to Betla National Park Gate, Palamu Tiger Reserve, Palamu - 822126",
        hotel_type: "Nature Camp",
        rating: 4.7,
        base_price: 2800,
        description: "Authentic wildlife eco-lodge nestled beneath dense Sal canopies on the edge of Palamu Tiger Reserve. Experience morning elephant safaris, birdwatching trails, and tribal cuisine.",
        image_url: "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=800&auto=format&fit=crop",
        gallery_json: JSON.stringify([
          "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=800&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1618773928121-c32242e63f39?w=800&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?w=800&auto=format&fit=crop"
        ]),
        amenities: "Free Wi-Fi, Forest Safari, Restaurant, AC, Wildlife Guide, Parking",
        checkin_time: "12:00 PM",
        checkout_time: "11:00 AM",
        policies: "Check-in: 12:00 PM. Safari permits can be arranged at reception desk. Observe jungle quiet hours after 9 PM. Free cancellation up to 48h prior.",
        lat: 23.8550,
        lng: 84.2050,
        rooms: [
          {
            room_name: "Standard Jungle Room",
            description: "Earth-toned room with jungle view and eco-friendly bamboo furnishings.",
            price_per_night: 2800,
            capacity_guests: 2,
            total_rooms: 8,
            amenities: "Queen Bed, AC, Jungle View, Eco Toiletries",
            image_url: "https://images.unsplash.com/photo-1618773928121-c32242e63f39?w=600&auto=format&fit=crop"
          },
          {
            room_name: "Treehouse Safari Suite",
            description: "Elevated treehouse overlooking animal watering hole with binoculars provided.",
            price_per_night: 4400,
            capacity_guests: 2,
            total_rooms: 3,
            amenities: "Canopy Bed, Panoramic Deck, Binoculars, Mini Fridge",
            image_url: "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=600&auto=format&fit=crop"
          },
          {
            room_name: "Luxury Sal Canopy Tent",
            description: "Glamping tent with en-suite modern bath, AC, and private patio under ancient Sal trees.",
            price_per_night: 5800,
            capacity_guests: 4,
            total_rooms: 3,
            amenities: "2 Double Beds, Air Conditioning, En-suite Bath, Campfire Access",
            image_url: "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?w=600&auto=format&fit=crop"
          }
        ]
      },
      {
        name: "Patratu Lake Valley Luxury Resort",
        district: "Ramgarh",
        address: "Patratu Dam Reservoir Road, Patratu Ghats, Ramgarh - 829118",
        hotel_type: "Luxury Hotel",
        rating: 4.9,
        base_price: 3500,
        description: "Overlooking the tranquil turquoise waters of Patratu Dam and the winding curves of the picturesque hairpin ghat valley. Features infinity-view waters, sunset decks, and multi-cuisine dining.",
        image_url: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800&auto=format&fit=crop",
        gallery_json: JSON.stringify([
          "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=800&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1571003123894-1f0594d2b5d9?w=800&auto=format&fit=crop"
        ]),
        amenities: "Free Wi-Fi, Swimming Pool, Lake View, AC, Restaurant, Water Sports, Parking",
        checkin_time: "02:00 PM",
        checkout_time: "11:00 AM",
        policies: "Check-in: 02:00 PM. 100% refund for cancellations made 72 hours prior to arrival date.",
        lat: 23.6380,
        lng: 85.3020,
        rooms: [
          {
            room_name: "Valley View Standard Room",
            description: "Modern room with private balcony overlooking the lush winding valley and ghat roads.",
            price_per_night: 3500,
            capacity_guests: 2,
            total_rooms: 10,
            amenities: "King Bed, AC, Ghat View Balcony, Work Desk, Smart TV",
            image_url: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=600&auto=format&fit=crop"
          },
          {
            room_name: "Lakefront Deluxe Suite",
            description: "Direct view of Patratu lake, plush king-size bed, rain shower, and sofa seating.",
            price_per_night: 4800,
            capacity_guests: 3,
            total_rooms: 6,
            amenities: "Lake View, Rain Shower, Bathtub, Sofa, Breakfast Included",
            image_url: "https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=600&auto=format&fit=crop"
          },
          {
            room_name: "Presidential Lake Villa",
            description: "Two-bedroom luxury villa with private Jacuzzi and sun terrace overlooking the reservoir.",
            price_per_night: 7800,
            capacity_guests: 4,
            total_rooms: 2,
            amenities: "2 Bedrooms, Jacuzzi, Private Sun Deck, Butler Service, Kitchenette",
            image_url: "https://images.unsplash.com/photo-1571003123894-1f0594d2b5d9?w=600&auto=format&fit=crop"
          }
        ]
      },
      {
        name: "Baidyanath Dham Heritage Haveli",
        district: "Deoghar",
        address: "Near Clock Tower, Temple Road, Deoghar - 814112",
        hotel_type: "Heritage Stay",
        rating: 4.6,
        base_price: 1800,
        description: "Historic 100-year-old heritage mansion restored with sacred courtyards, marble corridors, and pure vegetarian Sattvic dining. Only 500 meters from the holy Baba Baidyanath Jyotirlinga temple.",
        image_url: "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=800&auto=format&fit=crop",
        gallery_json: JSON.stringify([
          "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=800&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?w=800&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=800&auto=format&fit=crop"
        ]),
        amenities: "Free Wi-Fi, Pure Veg Dining, AC, Temple Darshan Guide, Elevator, Parking",
        checkin_time: "11:00 AM",
        checkout_time: "10:00 AM",
        policies: "Check-in: 11:00 AM. Pure vegetarian property. VIP temple darshan assistance available upon request.",
        lat: 24.4850,
        lng: 86.6980,
        rooms: [
          {
            room_name: "Classic Pilgrim Room",
            description: "Clean, air-conditioned room with 24/7 hot water, comfortable twin beds, and prayer space.",
            price_per_night: 1800,
            capacity_guests: 2,
            total_rooms: 12,
            amenities: "AC, Hot Water 24/7, Mineral Water, Prayer Mat",
            image_url: "https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?w=600&auto=format&fit=crop"
          },
          {
            room_name: "Heritage Courtyard Suite",
            description: "Spacious room with traditional brass decor, carved archways, and peaceful courtyard view.",
            price_per_night: 2900,
            capacity_guests: 3,
            total_rooms: 5,
            amenities: "King Bed, Courtyard Balcony, Wooden Wardrobe, Tea Kettle",
            image_url: "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=600&auto=format&fit=crop"
          },
          {
            room_name: "Family Darshan Suite",
            description: "Two connecting bedrooms ideal for families visiting Shravani Mela with modern amenities.",
            price_per_night: 4000,
            capacity_guests: 5,
            total_rooms: 4,
            amenities: "2 Bedrooms, 2 Bathrooms, AC, Living Area, Breakfast Included",
            image_url: "https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=600&auto=format&fit=crop"
          }
        ]
      },
      {
        name: "Ranchi Green Plateau Retreat & Spa",
        district: "Ranchi",
        address: "Morabadi Hill Road, Near Tagore Hill, Ranchi - 834008",
        hotel_type: "Eco Resort",
        rating: 4.7,
        base_price: 2200,
        description: "Lush urban retreat nestled amid landscaped gardens near Rabindranath Tagore's historic hill ashram. Seamless connectivity to Dassam, Hundru, and Jonha waterfalls.",
        image_url: "https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800&auto=format&fit=crop",
        gallery_json: JSON.stringify([
          "https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1566665797739-1674de7a421a?w=800&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1507652313519-d4e9174996dd?w=800&auto=format&fit=crop"
        ]),
        amenities: "Free Wi-Fi, AC, Garden, Restaurant, Conference Hall, Airport Shuttle, Parking",
        checkin_time: "12:00 PM",
        checkout_time: "11:00 AM",
        policies: "Check-in: 12:00 PM. Free cancellation up to 24 hours before arrival. Airport pickup available upon request.",
        lat: 23.3950,
        lng: 85.3350,
        rooms: [
          {
            room_name: "Standard Comfort Room",
            description: "Contemporary room with garden view, ergonomic work desk, and high-speed Wi-Fi.",
            price_per_night: 2200,
            capacity_guests: 2,
            total_rooms: 10,
            amenities: "Queen Bed, AC, High-speed Wi-Fi, Work Desk, Garden View",
            image_url: "https://images.unsplash.com/photo-1566665797739-1674de7a421a?w=600&auto=format&fit=crop"
          },
          {
            room_name: "Executive Garden Suite",
            description: "Plush suite with separate lounge area, garden patio, and complimentary buffet breakfast.",
            price_per_night: 3500,
            capacity_guests: 3,
            total_rooms: 6,
            amenities: "King Bed, Garden Patio, Lounge Area, Buffet Breakfast, Mini Bar",
            image_url: "https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=600&auto=format&fit=crop"
          }
        ]
      },
      {
        name: "Parasnath Foothills Eco Ashram & Stay",
        district: "Giridih",
        address: "Madhuban Base Camp, Parasnath Hills, Giridih - 825324",
        hotel_type: "Budget Lodge",
        rating: 4.5,
        base_price: 1400,
        description: "Peaceful retreat situated right at the base of Shikharji mountain (1365m). Offers calm meditation spaces, pure Jain vegetarian meals, and guided trekking equipment for pilgrims.",
        image_url: "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=800&auto=format&fit=crop",
        gallery_json: JSON.stringify([
          "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=800&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=800&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=800&auto=format&fit=crop"
        ]),
        amenities: "Free Wi-Fi, Pure Veg / Jain Food, Trekking Gear, Hot Water, Quiet Zone",
        checkin_time: "10:00 AM",
        checkout_time: "09:00 AM",
        policies: "Check-in: 10:00 AM. Strictly vegetarian / Jain cuisine only. Trekking walking sticks and route guides provided gratis.",
        lat: 23.9580,
        lng: 86.1380,
        rooms: [
          {
            room_name: "Standard Pilgrim Room",
            description: "Clean and comfortable room with hot water and serene views of the sacred mountain.",
            price_per_night: 1400,
            capacity_guests: 2,
            total_rooms: 14,
            amenities: "Twin Beds, Hot Shower, Mountain View, Water Dispenser",
            image_url: "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=600&auto=format&fit=crop"
          },
          {
            room_name: "Deluxe Foothill Suite",
            description: "Larger room with mountain view, AC, and orthopedic mattresses designed for restful recovery after summit treks.",
            price_per_night: 2200,
            capacity_guests: 3,
            total_rooms: 6,
            amenities: "King Bed, AC, Orthopedic Mattress, Balcony, Tea Station",
            image_url: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=600&auto=format&fit=crop"
          }
        ]
      }
    ];

    const hotelStmt = db.prepare(`
      INSERT INTO hotels (name, district, address, hotel_type, rating, base_price, description, image_url, gallery_json, amenities, checkin_time, checkout_time, policies, lat, lng)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const roomStmt = db.prepare(`
      INSERT INTO hotel_rooms (hotel_id, room_name, description, price_per_night, capacity_guests, total_rooms, amenities, image_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    let completed = 0;
    hotelsData.forEach(h => {
      hotelStmt.run([
        h.name,
        h.district,
        h.address,
        h.hotel_type,
        h.rating,
        h.base_price,
        h.description,
        h.image_url,
        h.gallery_json,
        h.amenities,
        h.checkin_time,
        h.checkout_time,
        h.policies,
        h.lat,
        h.lng
      ], function(err) {
        if (err) {
          console.error("Error inserting hotel:", h.name, err);
          return;
        }
        const hotelId = this.lastID;
        console.log(`Seeded hotel #${hotelId}: ${h.name}`);
        h.rooms.forEach(r => {
          roomStmt.run([
            hotelId,
            r.room_name,
            r.description,
            r.price_per_night,
            r.capacity_guests,
            r.total_rooms,
            r.amenities,
            r.image_url
          ]);
        });
        completed++;
        if (completed === hotelsData.length) {
          hotelStmt.finalize();
          roomStmt.finalize(() => {
            console.log("All hotels and rooms seeded successfully!");
            db.close();
          });
        }
      });
    });
  });
});
