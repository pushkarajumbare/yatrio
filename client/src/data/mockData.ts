import { Destination, TravellerExperience, Itinerary } from '../types/index.js';

export const INITIAL_DESTINATIONS: Destination[] = [
  {
    id: 'varanasi',
    name: 'Varanasi',
    state: 'Uttar Pradesh',
    region: 'North',
    tagline: 'The Spiritual Heartbeat of Ancient India',
    description: 'One of the world’s oldest continually inhabited cities, Varanasi unfolds along the sacred banks of the Ganges. Renowned for its atmospheric ghats, evening Ganga Aarti ceremonies, vibrant silk weaving, and maze-like ancient alleyways.',
    heroImage: 'https://images.unsplash.com/photo-1571536802807-30451e3955d8?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1571536802807-30451e3955d8?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1571536802807-30451e3955d8?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1627894483216-2138af692e32?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 25.3176, lng: 82.9739 },
    bestSeason: 'October to March (Pleasant winters)',
    idealDurationDays: '2 - 3 Days',
    budgetTier: 'budget',
    estimatedCostPerDay: { budget: 1200, moderate: 3000, luxury: 7500 },
    tags: ['Spiritual', 'Heritage', 'Culture', 'Budget-Friendly', 'Riverside'],
    aiSummary: 'Varanasi is best explored on foot and by early morning wooden boat. Key areas like Dashashwamedh and Assi Ghat form the spiritual nucleus, with Sarnath offering peaceful Buddhist stupas 10 km north.',
    practicalTips: [
      'Pre-negotiate morning boat rides at Assi or Dashashwamedh Ghat for sunrise.',
      'Dress modestly when visiting Kashi Vishwanath and temple corridors.',
      'Watch out for narrow scooter-heavy lanes inside the old city chowk.'
    ],
    attractions: [
      {
        id: 'dashashwamedh-ghat',
        name: 'Dashashwamedh Ghat & Evening Aarti',
        category: 'spiritual',
        description: 'The main and liveliest ghat in Varanasi where the spectacular Ganga Aarti ceremony takes place every evening with synchronized brass lamps and chant resonance.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '5:30 PM - 7:30 PM',
        image: 'https://images.unsplash.com/photo-1571536802807-30451e3955d8?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 25.3076, lng: 83.0107 },
        tips: ['Arrive by 5:15 PM for good viewing spots or hire an anchored boat on the river.']
      },
      {
        id: 'assi-ghat',
        name: 'Assi Ghat Sunrise & Subah-e-Banaras',
        category: 'spiritual',
        description: 'Located at the southern end where River Assi meets the Ganges, famed for morning classical music, yoga recitals, and student gatherings.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '5:30 AM - 7:30 AM',
        image: 'https://images.unsplash.com/photo-1571536802807-30451e3955d8?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 25.2894, lng: 83.0069 },
        tips: ['Try hot lemon chai and Banarasi jalebis at adjacent roadside stalls.']
      },
      {
        id: 'sarnath',
        name: 'Sarnath Deer Park & Dhamek Stupa',
        category: 'heritage',
        description: 'Historic deer park where Gautama Buddha gave his first sermon after enlightenment. Home to ancient Ashokan pillars and monasteries.',
        estimatedDuration: '3 hours',
        bestTimeToVisit: '9:00 AM - 1:00 PM',
        image: 'https://images.unsplash.com/photo-1627894483216-2138af692e32?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 25.3811, lng: 83.0214 },
        tips: ['Visit the ASI Archaeological Museum next to the site for the original Lion Capital.']
      }
    ]
  },
  {
    id: 'goa',
    name: 'Goa',
    state: 'Goa',
    region: 'West',
    tagline: 'Sun-Drenched Coastlines & Portuguese Heritage',
    description: 'India’s premier coastal paradise blending tropical beaches, 16th-century Portuguese architecture, spice plantations, seafood culinary traditions, and energetic nightlife.',
    heroImage: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1587922546307-776227941871?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1590393282054-9721ee8b19bd?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 15.2993, lng: 74.1240 },
    bestSeason: 'November to February (Pleasant coastal breezes)',
    idealDurationDays: '3 - 5 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: { budget: 1800, moderate: 4500, luxury: 11000 },
    tags: ['Beach', 'Nightlife', 'Portuguese Heritage', 'Water Sports', 'Food'],
    aiSummary: 'Goa divides into buzzing North Goa (calangute, anjuna, chapora) and relaxed South Goa (palolem, colva). Renting a scooter is the most flexible way to navigate.',
    practicalTips: [
      'Rent a two-wheeler with a valid driving licence and helmet.',
      'North Goa is ideal for social energy, while South Goa is ideal for tranquility and nature.',
      'Carry cash or UPI as beach shacks may face intermittent mobile reception.'
    ],
    attractions: [
      {
        id: 'fort-aguada',
        name: 'Fort Aguada & Lighthouse',
        category: 'heritage',
        description: '17th-century Portuguese fort standing on Sinquerim Beach overlooking the Arabian Sea.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '9:00 AM - 11:30 AM or Sunset',
        image: 'https://images.unsplash.com/photo-1587922546307-776227941871?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 15.4924, lng: 73.7737 },
        tips: ['Visit upper fort for sweeping sea views.']
      },
      {
        id: 'palolem-beach',
        name: 'Palolem Beach & Butterfly Island',
        category: 'nature',
        description: 'Crescent-shaped white sand beach in Canacona with calm turquoise waters and colourful beach huts.',
        estimatedDuration: '3 - 4 hours',
        bestTimeToVisit: 'Afternoon till Sunset',
        image: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 15.0100, lng: 74.0232 },
        tips: ['Kayak to Butterfly Island during low tide.']
      }
    ]
  },
  {
    id: 'manali',
    name: 'Manali',
    state: 'Himachal Pradesh',
    region: 'North',
    tagline: 'Snow-Capped Peaks & Alpine Adventures',
    description: 'A magnetic Himalayan retreat situated along the Beas River valley. Surrounded by towering pine forests, snow-clad peaks, apple orchards, and gateways to high-altitude passes.',
    heroImage: 'https://images.unsplash.com/photo-1605649487212-47bdab064df7?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1605649487212-47bdab064df7?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1605649487212-47bdab064df7?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 32.2432, lng: 77.1892 },
    bestSeason: 'October to June',
    idealDurationDays: '3 - 4 Days',
    budgetTier: 'budget',
    estimatedCostPerDay: { budget: 1500, moderate: 3500, luxury: 8000 },
    tags: ['Mountains', 'Adventure', 'Snow', 'Trekking', 'Cozy Cafes'],
    aiSummary: 'Manali balances peaceful mountain villages like Old Manali and Vashisht with adrenaline sports in Solang Valley.',
    practicalTips: [
      'Obtain Rohtang pass permits online in advance during peak season.',
      'Carry thermal layers even during early summer evenings.',
      'Stay in Old Manali for rustic wooden cottages.'
    ],
    attractions: [
      {
        id: 'solang-valley',
        name: 'Solang Valley Adventure Grounds',
        category: 'adventure',
        description: 'Vibrant valley offering paragliding, zorbing, quad biking, and skiing in winter.',
        estimatedDuration: '4 hours',
        bestTimeToVisit: '9:00 AM - 2:00 PM',
        image: 'https://images.unsplash.com/photo-1605649487212-47bdab064df7?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 32.3166, lng: 77.1575 },
        tips: ['Confirm certified operators for tandem paragliding before booking.']
      }
    ]
  },
  {
    id: 'jaipur',
    name: 'Jaipur',
    state: 'Rajasthan',
    region: 'North',
    tagline: 'The Pink City of Forts, Palaces & Craftsmanship',
    description: 'Capital of Rajasthan founded in 1727 by Maharaja Sawai Jai Singh II. Famous for terracota-pink facades, majestic hilltop forts, vibrant bazaars, and opulent royal residences.',
    heroImage: 'https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 26.9124, lng: 75.7873 },
    bestSeason: 'October to March',
    idealDurationDays: '2 - 3 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: { budget: 1400, moderate: 3800, luxury: 9500 },
    tags: ['Heritage', 'Royal Palaces', 'Shopping', 'Architecture', 'Culture'],
    aiSummary: 'UNESCO World Heritage city known for Amber Fort, City Palace, Hawa Mahal, and local markets like Johari and Bapu Bazaars.',
    practicalTips: [
      'Buy a composite entry ticket covering multiple monuments.',
      'Visit Nahargarh Fort at sunset for panoramic views.',
      'Savor authentic Dal Baati Churma.'
    ],
    attractions: [
      {
        id: 'amber-fort',
        name: 'Amer (Amber) Fort & Maota Lake',
        category: 'heritage',
        description: 'Imposing hilltop fort-palace built from yellow and pink sandstone with Sheesh Mahal.',
        estimatedDuration: '3 hours',
        bestTimeToVisit: '8:30 AM - 12:00 PM',
        image: 'https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 26.9855, lng: 75.8513 },
        tips: ['Take golf carts or walk up rather than riding elephants.']
      }
    ]
  },
  {
    id: 'kerala',
    name: 'Kerala (Munnar & Backwaters)',
    state: 'Kerala',
    region: 'South',
    tagline: 'God’s Own Country: Emerald Hills & Serene Backwaters',
    description: 'A tropical paradise celebrated for rolling tea plantations in Munnar, tranquil palm-fringed lagoons in Alleppey, Ayurvedic wellness, and fragrant spice farms.',
    heroImage: 'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 10.0889, lng: 77.0595 },
    bestSeason: 'September to March',
    idealDurationDays: '4 - 6 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: { budget: 1700, moderate: 4200, luxury: 10500 },
    tags: ['Nature', 'Tea Gardens', 'Backwaters', 'Wellness', 'Romantic'],
    practicalTips: [
      'Book government-approved DTPC houseboats in Alleppey.',
      'Carry motion sickness tablets for winding hill roads to Munnar.'
    ],
    attractions: []
  },
  {
    id: 'udaipur',
    name: 'Udaipur',
    state: 'Rajasthan',
    region: 'North',
    tagline: 'The City of Lakes & Royal Romance',
    description: 'Set around a series of shimmering artificial lakes, Udaipur is celebrated for exquisite marble palaces, ornate temples, heritage Havelis, and sunset boat cruises.',
    heroImage: 'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?auto=format&fit=crop&w=1600&q=80',
    gallery: ['https://images.unsplash.com/photo-1582510003544-4d00b7f74220?auto=format&fit=crop&w=800&q=80'],
    coordinates: { lat: 24.5854, lng: 73.7125 },
    bestSeason: 'October to March',
    idealDurationDays: '2 - 3 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: { budget: 1500, moderate: 4000, luxury: 12000 },
    tags: ['Romantic', 'Lakes', 'Palaces', 'Heritage'],
    practicalTips: ['Book Bagore Ki Haveli evening folk dance show tickets early.'],
    attractions: []
  },
  {
    id: 'rishikesh',
    name: 'Rishikesh',
    state: 'Uttarakhand',
    region: 'North',
    tagline: 'Yoga Capital of the World & Himalayan Gateway',
    description: 'Nestled in the Himalayan foothills where the emerald Ganga rushes down, Rishikesh attracts spiritual seekers, yoga practitioners, and white-water rafting enthusiasts.',
    heroImage: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1600&q=80',
    gallery: ['https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80'],
    coordinates: { lat: 30.0869, lng: 78.2676 },
    bestSeason: 'September to November & March to May',
    idealDurationDays: '2 - 4 Days',
    budgetTier: 'budget',
    estimatedCostPerDay: { budget: 1100, moderate: 2800, luxury: 7000 },
    tags: ['Spiritual', 'Yoga', 'Adventure', 'River Rafting'],
    practicalTips: ['Rishikesh is strictly vegetarian and alcohol-free in town zones.'],
    attractions: []
  },
  {
    id: 'hampi',
    name: 'Hampi',
    state: 'Karnataka',
    region: 'South',
    tagline: 'The Forgotten Empire of Golden Boulders & Ruins',
    description: 'UNESCO World Heritage open-air museum set in a dramatic landscape of giant granite boulders, banana plantations, and majestic 14th-century Vijayanagara ruins.',
    heroImage: 'https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=1600&q=80',
    gallery: ['https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=800&q=80'],
    coordinates: { lat: 15.3350, lng: 76.4600 },
    bestSeason: 'October to February',
    idealDurationDays: '2 - 3 Days',
    budgetTier: 'budget',
    estimatedCostPerDay: { budget: 1100, moderate: 2900, luxury: 6500 },
    tags: ['UNESCO Heritage', 'Ancient Ruins', 'Bouldering', 'Bicycle Tours'],
    practicalTips: ['Climb Matanga Hill early for breathtaking 360-degree sunrise.'],
    attractions: []
  },
  {
    id: 'pune',
    name: 'Pune',
    state: 'Maharashtra',
    region: 'West',
    tagline: 'Cultural Capital of Maharashtra & Oxford of the East',
    description: 'A historic Maratha metropolis blending Maratha heritage, bustling IT hubs, vibrant youth cafes, lush hill forts, and rich culinary traditions.',
    heroImage: 'https://images.unsplash.com/photo-1588083949404-c4f1ed1323b3?auto=format&fit=crop&w=1600&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1588083949404-c4f1ed1323b3?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1588083949404-c4f1ed1323b3?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 18.5204, lng: 73.8567 },
    bestSeason: 'July to February',
    idealDurationDays: '2 - 3 Days',
    budgetTier: 'budget',
    estimatedCostPerDay: { budget: 1400, moderate: 3500, luxury: 9000 },
    tags: ['Heritage', 'Forts', 'Culture', 'Street Food'],
    practicalTips: ['Climb Sinhagad Fort early morning for famous hot pitla bhakri.'],
    attractions: [
      {
        id: 'shaniwar-wada',
        name: 'Shaniwar Wada Fort Palace',
        category: 'heritage',
        description: '18th-century seat of the Peshwa rulers of the Maratha Empire, known for monumental Delhi Darwaza gates and manicured gardens.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '9:00 AM - 11:30 AM or Evening Light Show',
        image: 'https://images.unsplash.com/photo-1588083949404-c4f1ed1323b3?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.5196, lng: 73.8553 },
        tips: ['Visit early before afternoon sun; read up on Peshwa Bajirao history.']
      },
      {
        id: 'aga-khan-palace',
        name: 'Aga Khan Palace & Gandhi Memorial',
        category: 'heritage',
        description: 'Historic Italian-arch palace built in 1892, where Mahatma Gandhi and Kasturba Gandhi were interned during the Quit India movement.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '10:00 AM - 1:00 PM',
        image: 'https://images.unsplash.com/photo-1588083949404-c4f1ed1323b3?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.5528, lng: 73.9015 },
        tips: ['Peaceful landscaped gardens ideal for contemplative walks.']
      },
      {
        id: 'sinhagad-fort',
        name: 'Sinhagad Fort',
        category: 'adventure',
        description: 'Majestic Sahyadri mountain fortress renowned for the legendary battle led by Tanaji Malusare, with sweeping valley panoramas.',
        estimatedDuration: '3.5 hours',
        bestTimeToVisit: '6:30 AM - 10:30 AM',
        image: 'https://images.unsplash.com/photo-1588083949404-c4f1ed1323b3?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.3664, lng: 73.7558 },
        tips: ['Savor hot pitla bhakri, thecha, and fresh matka dahi at the summit stalls.']
      }
    ]
  },
  {
    id: 'mumbai',
    name: 'Mumbai',
    state: 'Maharashtra',
    region: 'West',
    tagline: 'City of Dreams, Colonial Majesty & Arabian Sea Coast',
    description: 'India’s bustling financial and cinematic capital, famous for Victorian Gothic architecture, Marine Drive promenades, and coastal street food.',
    heroImage: 'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?auto=format&fit=crop&w=1600&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1566552881560-0be862a7c445?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 19.0760, lng: 72.8777 },
    bestSeason: 'November to February',
    idealDurationDays: '3 - 4 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: { budget: 2000, moderate: 5000, luxury: 14000 },
    tags: ['Architecture', 'Sea Coast', 'Nightlife', 'Food'],
    practicalTips: ['Stroll Marine Drive Queen’s Necklace at twilight.'],
    attractions: [
      {
        id: 'gateway-of-india',
        name: 'Gateway of India & Colaba',
        category: 'heritage',
        description: 'Triumphal basalt arch monument erected to commemorate the 1911 visit of King George V, overlooking the bustling Mumbai harbour.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '7:00 AM - 9:30 AM or Sunset',
        image: 'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.9220, lng: 72.8347 },
        tips: ['Take the harbour ferry from here to Elephanta Caves UNESCO site.']
      },
      {
        id: 'marine-drive',
        name: 'Marine Drive & Chowpatty Beach',
        category: 'leisure',
        description: 'Iconic 3.6-kilometre arc of boulevard curving along Netaji Subhash Chandra Bose Road, famously known as the Queen’s Necklace when lit at night.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '5:30 PM - 8:30 PM',
        image: 'https://images.unsplash.com/photo-1566552881560-0be862a7c445?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.9432, lng: 72.8230 },
        tips: ['Enjoy Mumbai bhelpuri and kulfi at Girgaon Chowpatty at dusk.']
      }
    ]
  },
  {
    id: 'delhi',
    name: 'Delhi',
    state: 'Delhi (NCR)',
    region: 'North',
    tagline: 'Seven Cities in One: Mughal Splendor & Modern Capital',
    description: 'India’s historic capital where ancient Mughal fortresses and Sufi shrines coexist with grand colonial avenues and pulsating bazaars.',
    heroImage: 'https://images.unsplash.com/photo-1587474260584-136574528ed5?auto=format&fit=crop&w=1600&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1587474260584-136574528ed5?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1592635196078-9fe3d54f2377?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 28.6139, lng: 77.2090 },
    bestSeason: 'October to March',
    idealDurationDays: '3 - 4 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: { budget: 1600, moderate: 4000, luxury: 10000 },
    tags: ['Mughal Heritage', 'Monuments', 'Street Food', 'Markets'],
    practicalTips: ['Delhi Metro is the quickest, cleanest way to skip vehicular jams.'],
    attractions: [
      {
        id: 'humayuns-tomb',
        name: 'Humayun’s Tomb (UNESCO)',
        category: 'heritage',
        description: 'Sublime 16th-century Mughal garden tomb that served as the architectural inspiration for the Taj Mahal, set within Persian Charbagh gardens.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '8:30 AM - 11:00 AM',
        image: 'https://images.unsplash.com/photo-1592635196078-9fe3d54f2377?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 28.5933, lng: 77.2507 },
        tips: ['Visit adjacent Sunder Nursery for serene heritage water pavilions.']
      },
      {
        id: 'qutub-minar',
        name: 'Qutub Minar Complex',
        category: 'heritage',
        description: 'Soaring 73-metre minaret of red sandstone and marble built starting in 1192, featuring the famed corrosion-resistant Iron Pillar.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '2:30 PM - 5:30 PM',
        image: 'https://images.unsplash.com/photo-1587474260584-136574528ed5?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 28.5245, lng: 77.1855 },
        tips: ['The complex is beautifully illuminated in the evening.']
      }
    ]
  },
  {
    id: 'tokyo',
    name: 'Tokyo',
    state: 'Kanto',
    region: 'East',
    tagline: 'Futuristic Megacity & Timeless Japanese Traditions',
    description: 'Japan’s hyper-modern metropolis harmonizing neon-lit skyscrapers with ancient Shinto shrines and tranquil tea gardens.',
    heroImage: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1600&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1536098561742-ca998e48cbcc?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 35.6762, lng: 139.6503 },
    bestSeason: 'March to May & September to November',
    idealDurationDays: '4 - 6 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: { budget: 6000, moderate: 18000, luxury: 45000 },
    tags: ['Megacity', 'Japanese Culture', 'Gastronomy', 'Temples'],
    practicalTips: ['Get a digital Suica or Pasmo IC transit card on your phone.'],
    attractions: [
      {
        id: 'senso-ji',
        name: 'Senso-ji Temple & Nakamise-dori',
        category: 'spiritual',
        description: 'Tokyo’s oldest Buddhist temple founded in 645 AD in Asakusa, preceded by the grand Kaminarimon Thunder Gate.',
        estimatedDuration: '2.5 hours',
        bestTimeToVisit: '8:00 AM - 10:30 AM',
        image: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 35.7148, lng: 139.7967 },
        tips: ['Visit early before tour groups; sample freshly made melonpan.']
      },
      {
        id: 'shibuya-crossing',
        name: 'Shibuya Scramble Crossing & Hachiko',
        category: 'leisure',
        description: 'The world’s busiest pedestrian crossing where thousands surge through neon-framed avenues at every light change.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '5:00 PM - 8:30 PM',
        image: 'https://images.unsplash.com/photo-1536098561742-ca998e48cbcc?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 35.6595, lng: 139.7005 },
        tips: ['Visit Shibuya Sky open-air observation deck for city views.']
      }
    ]
  },
  {
    id: 'london',
    name: 'London',
    state: 'Greater London',
    region: 'West',
    tagline: 'Royal Landmarks, World-Class Museums & Thames River Heritage',
    description: 'The historic British capital on the River Thames, celebrated for royal palaces, free national museums, and lush royal parks.',
    heroImage: 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=1600&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1533929736458-ca588d08c8be?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 51.5074, lng: -0.1278 },
    bestSeason: 'May to September',
    idealDurationDays: '3 - 5 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: { budget: 45, moderate: 120, luxury: 300 },
    tags: ['Royal Heritage', 'Museums', 'Thames Walks', 'Historic Pubs'],
    practicalTips: ['Major national museums have 100% free permanent entry.'],
    attractions: [
      {
        id: 'tower-bridge-london',
        name: 'Tower Bridge & Tower of London',
        category: 'heritage',
        description: 'Victorian Gothic suspension bridge paired with the historic 11th-century castle holding the British Crown Jewels.',
        estimatedDuration: '3 hours',
        bestTimeToVisit: '9:30 AM - 1:00 PM',
        image: 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 51.5055, lng: -0.0754 },
        tips: ['Join a Yeoman Warder (Beefeater) tour for royal history.']
      },
      {
        id: 'british-museum',
        name: 'The British Museum',
        category: 'culture',
        description: 'Vast museum dedicated to human history, art, and culture, housing the Rosetta Stone under the Great Court glass dome.',
        estimatedDuration: '3 hours',
        bestTimeToVisit: '10:00 AM - 1:30 PM',
        image: 'https://images.unsplash.com/photo-1533929736458-ca588d08c8be?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 51.5194, lng: -0.1270 },
        tips: ['Admission is completely free; book timed entry slot online.']
      }
    ]
  },
  {
    id: 'paris',
    name: 'Paris',
    state: 'Île-de-France',
    region: 'West',
    tagline: 'The City of Light: Haute Cuisine, Art & Haussmannian Elegance',
    description: 'France’s enchanting capital famous for romantic Seine boulevards, monumental landmarks, world-renowned museums, and sidewalk cafes.',
    heroImage: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1600&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 48.8566, lng: 2.3522 },
    bestSeason: 'April to June & September to November',
    idealDurationDays: '3 - 5 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: { budget: 50, moderate: 130, luxury: 320 },
    tags: ['Art & Museums', 'Architecture', 'French Cuisine', 'Romantic'],
    practicalTips: ['Pre-book Louvre and Eiffel Tower tickets in advance.'],
    attractions: [
      {
        id: 'eiffel-tower',
        name: 'Eiffel Tower & Champ de Mars',
        category: 'heritage',
        description: 'Gustave Eiffel’s 330-metre wrought-iron lattice masterpiece, offering sweeping views over Paris and dazzling illuminations.',
        estimatedDuration: '2.5 hours',
        bestTimeToVisit: '5:00 PM - Sunset',
        image: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 48.8584, lng: 2.2945 },
        tips: ['Picnic on the Champ de Mars lawn with fresh cheese and bread.']
      },
      {
        id: 'louvre-museum',
        name: 'Musée du Louvre',
        category: 'culture',
        description: 'The world’s largest art museum housed in the historic royal palace, home to the Mona Lisa and Venus de Milo.',
        estimatedDuration: '3.5 hours',
        bestTimeToVisit: '9:00 AM - 1:00 PM',
        image: 'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 48.8606, lng: 2.3376 },
        tips: ['Enter via Carrousel du Louvre underground entrance to bypass pyramid queues.']
      }
    ]
  },
  {
    id: 'matheran',
    name: 'Matheran',
    state: 'Maharashtra',
    region: 'West',
    tagline: 'Asia’s Peaceful Car-Free Red-Earth Hill Station',
    description: 'Perched high in the Sahyadri range, Matheran bans automobiles and welcomes walkers to misty red-laterite forest trails, heritage toy trains, and sweeping valley overlooks.',
    heroImage: 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1600&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 18.9902, lng: 73.2700 },
    bestSeason: 'October to May (Cool mist & pleasant walks)',
    idealDurationDays: '2 - 3 Days',
    budgetTier: 'budget',
    estimatedCostPerDay: { budget: 1400, moderate: 3200, luxury: 7500 },
    tags: ['Maharashtra', 'Hill Station', 'Nature', 'Adventure', 'Budget-Friendly'],
    practicalTips: ['Vehicles stop at Dasturi Naka; explore on foot, horseback, or heritage toy train.'],
    attractions: [
      {
        id: 'panorama-point',
        name: 'Panorama Point (Sunrise Point)',
        category: 'nature',
        description: '360-degree sunrise ridge overlooking the Sahyadri foothills and Prabal Fort.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '6:00 AM - 8:30 AM',
        image: 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 19.0151, lng: 73.2762 },
        tips: ['Carry water and wear sturdy walking shoes for red-soil forest paths.']
      },
      {
        id: 'charlotte-lake',
        name: 'Charlotte Lake & Pisarnath Temple',
        category: 'nature',
        description: 'Tranquil forested reservoir feeding Matheran town, framed by ancient stone steps and monsoon cascades.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: 'Morning or Late Afternoon',
        image: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.9830, lng: 73.2720 },
        tips: ['Ideal spot for a quiet picnic near Louisa Point.']
      }
    ]
  },
  {
    id: 'lonavala',
    name: 'Lonavala',
    state: 'Maharashtra',
    region: 'West',
    tagline: 'Emerald Ghats, Ancient Rock-Cut Caves & Misty Passes',
    description: 'Twin hill getaway between Pune and Mumbai known for dramatic valley cliffs, Sahyadri forts, historic Buddhist rock caves, and famous peanut chikki.',
    heroImage: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1600&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 18.7557, lng: 73.4091 },
    bestSeason: 'July to February (Monsoon cascades & crisp winters)',
    idealDurationDays: '2 - 3 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: { budget: 1600, moderate: 4000, luxury: 9500 },
    tags: ['Maharashtra', 'Hill Station', 'Nature', 'Adventure', 'Heritage'],
    practicalTips: ['Visit Bhaja and Karla Caves early morning to beat weekend expressway traffic.'],
    attractions: [
      {
        id: 'karla-caves',
        name: 'Karla & Bhaja Buddhist Caves',
        category: 'heritage',
        description: 'Ancient 2nd-century BC rock-cut chaitya halls carved straight into Sahyadri basalt cliffs.',
        estimatedDuration: '2.5 hours',
        bestTimeToVisit: '8:30 AM - 12:00 PM',
        image: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.7834, lng: 73.4705 },
        tips: ['Combine both cave complexes along the Malavli foothill route.']
      }
    ]
  },
  {
    id: 'mahabaleshwar',
    name: 'Mahabaleshwar',
    state: 'Maharashtra',
    region: 'West',
    tagline: 'Strawberry Valleys, Pratapgad Fort & Krishna River Origins',
    description: 'Lush plateau retreat in the Western Ghats famed for misty lookouts, dense evergreen forests, historical Maratha forts, and fresh berry farms.',
    heroImage: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1600&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 17.9307, lng: 73.6477 },
    bestSeason: 'October to June',
    idealDurationDays: '2 - 4 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: { budget: 1800, moderate: 4200, luxury: 10500 },
    tags: ['Maharashtra', 'Hill Station', 'Nature', 'Spiritual', 'Adventure'],
    practicalTips: ['Pair Venna Lake boating with sunset viewpoints at Wilson or Bombay Point.'],
    attractions: [
      {
        id: 'pratapgad-fort',
        name: 'Pratapgad Hill Fort',
        category: 'heritage',
        description: 'Commanding 17th-century Maratha mountain fortress perched on a forested ridge.',
        estimatedDuration: '2.5 hours',
        bestTimeToVisit: '8:00 AM - 11:30 AM',
        image: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 17.9347, lng: 73.5784 },
        tips: ['Visit early for clear valley panoramas and cool mountain breeze.']
      }
    ]
  },
  {
    id: 'kathmandu',
    name: 'Kathmandu',
    state: 'Nepal (International)',
    region: 'North',
    tagline: 'Himalayan Crossroads of Stupas, Courtyards & Trek Gateways',
    description: 'Nestled in a lush Himalayan valley, Kathmandu blends medieval Newari brick squares, prayer-flag-draped stupas, and warm mountain hospitality.',
    heroImage: 'https://images.unsplash.com/photo-1544735716-392fe2489ffa?auto=format&fit=crop&w=1600&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1544735716-392fe2489ffa?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 27.7172, lng: 85.3240 },
    bestSeason: 'October to April',
    idealDurationDays: '3 - 5 Days',
    budgetTier: 'budget',
    estimatedCostPerDay: { budget: 1800, moderate: 4000, luxury: 9500 },
    tags: ['International', 'Spiritual', 'Heritage', 'Adventure', 'Culture'],
    practicalTips: ['Explore Boudhanath Stupa at dusk when butter lamps glow around the mandala.'],
    attractions: [
      {
        id: 'swayambhunath',
        name: 'Swayambhunath & Boudhanath Stupas',
        category: 'spiritual',
        description: 'Iconic UNESCO whitewashed stupas crowned with gilded spires overlooking Kathmandu Valley.',
        estimatedDuration: '3 hours',
        bestTimeToVisit: 'Sunrise or Dusk',
        image: 'https://images.unsplash.com/photo-1544735716-392fe2489ffa?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 27.7149, lng: 85.2903 },
        tips: ['Walk clockwise around prayer wheels and stop at a rooftop tea house.']
      }
    ]
  },
  {
    id: 'bangkok',
    name: 'Bangkok',
    state: 'Thailand (International)',
    region: 'East',
    tagline: 'Gilded River Temples, Floating Markets & Vibrant Street Life',
    description: 'Southeast Asia’s dazzling river capital blending serene Chao Phraya shrines, royal palaces, rooftop views, and iconic night markets.',
    heroImage: 'https://images.unsplash.com/photo-1508009603885-50cf7c579365?auto=format&fit=crop&w=1600&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1508009603885-50cf7c579365?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 13.7563, lng: 100.5018 },
    bestSeason: 'November to March',
    idealDurationDays: '3 - 5 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: { budget: 2800, moderate: 6200, luxury: 16000 },
    tags: ['International', 'Spiritual', 'Culture', 'Food', 'Sea Coast'],
    practicalTips: ['Use BTS Skytrain and Chao Phraya express boats to glide past traffic effortlessly.'],
    attractions: [
      {
        id: 'wat-arun',
        name: 'Wat Arun & Grand Palace Riverfront',
        category: 'spiritual',
        description: 'Porcelain-encrusted Temple of Dawn rising dramatically above the Chao Phraya River.',
        estimatedDuration: '2.5 hours',
        bestTimeToVisit: '8:30 AM - 11:30 AM or Sunset',
        image: 'https://images.unsplash.com/photo-1508009603885-50cf7c579365?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 13.7437, lng: 100.4889 },
        tips: ['Dress respectfully covering shoulders and knees for royal temple courtyards.']
      }
    ]
  }
];

export const INITIAL_EXPERIENCES: TravellerExperience[] = [
  {
    id: 'exp-1',
    userId: 'user-priya',
    userName: 'Priya Sharma',
    userAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80',
    destination: 'Varanasi',
    attractionVisited: 'Assi Ghat & Kashi Corridor',
    tripMonth: 'February',
    tripYear: 2026,
    spendingInINR: 3400,
    transportMode: 'Walking & E-Rickshaws',
    crowdingLevel: 'Moderate',
    originalText: 'We spent 3 days exploring Varanasi on a student budget. Waking up at 5:15 AM for the Subah-e-Banaras music at Assi Ghat was magical. The sunrise boat ride cost us ₹300 per person after bargaining with local boatmen. Avoid large motorboats and pick the traditional wooden rowboats for quiet photo opportunities.',
    whatWentWell: 'The morning sunrise boat ride and hot malaiyyo sweet near Chowk.',
    whatToDoDifferently: 'Would book train tickets earlier to avoid waitlist stress.',
    personalTips: 'Carry small denomination cash or UPI; e-rickshaws charging ₹20-30 are the fastest way across town.',
    createdAt: '2026-03-10T10:00:00Z',
    isAiStructured: true,
    aiStructured: {
      summary: 'Authentic 3-day budget travel experience highlighting sunrise wooden boat rides and local morning concerts.',
      keyTakeaways: [
        'Sunrise rowboat negotiated at ₹300/person offers best photography without motor noise.',
        'Subah-e-Banaras at Assi Ghat begins at 5:15 AM with classical instruments and yoga.',
        'E-rickshaws provide fast transit for ₹20-30.'
      ],
      expenseCategory: 'Budget',
      tags: ['Budget Student Trip', 'Sunrise Boat', 'Assi Ghat', 'E-Rickshaw'],
      suggestedAudience: 'Students & Solo Explorers'
    },
    helpfulCount: 24
  },
  {
    id: 'exp-2',
    userId: 'user-arjun',
    userName: 'Arjun Mehta',
    userAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
    destination: 'Goa',
    attractionVisited: 'South Goa Beaches & Cabo de Rama',
    tripMonth: 'January',
    tripYear: 2026,
    spendingInINR: 9200,
    transportMode: 'Rented Scooter',
    crowdingLevel: 'Low',
    originalText: 'Skipped Calangute and headed straight to Palolem and Agonda. Rented an Activa for ₹350 per day. Cabo de Rama fort has an incredible cliffside view of the ocean that feels totally unhurried. Food at local Goan fish thali places cost around ₹180.',
    whatWentWell: 'Empty beaches, crystal clear sunset at Cola Beach freshwater lagoon.',
    whatToDoDifferently: 'Check scooter tire air pressure and headlight before taking the keys.',
    personalTips: 'Fill fuel at official petrol pumps instead of roadside bottles for better engine performance.',
    createdAt: '2026-02-14T14:30:00Z',
    isAiStructured: true,
    aiStructured: {
      summary: 'Relaxed South Goa coastal trip focusing on pristine beaches, cliffside fort views, and affordable scooter travel.',
      keyTakeaways: [
        'South Goa (Palolem, Agonda, Cola) offers tranquil beaches with low crowd density.',
        'Scooter rental approx ₹350/day is the most economical way to reach secluded cliffs.',
        'Cola Beach has a unique freshwater lagoon touching the sea.'
      ],
      expenseCategory: 'Moderate',
      tags: ['Coastal', 'Scooter Tour', 'Sunset Viewpoints', 'South Goa'],
      suggestedAudience: 'Couples & Solo Travellers'
    },
    helpfulCount: 38
  }
];
