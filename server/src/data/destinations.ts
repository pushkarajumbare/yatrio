import { Destination } from '../types/index.js';

export const DESTINATIONS: Destination[] = [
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
    estimatedCostPerDay: {
      budget: 1200,
      moderate: 3000,
      luxury: 7500
    },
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
    estimatedCostPerDay: {
      budget: 1800,
      moderate: 4500,
      luxury: 11000
    },
    tags: ['Beach', 'Nightlife', 'Portuguese Heritage', 'Water Sports', 'Food'],
    aiSummary: 'Goa divides into buzzing North Goa (calangute, anjuna, chapora, markets) and relaxed, pristine South Goa (palolem, colva, cabo de rama). Renting a scooter is the most flexible way to navigate.',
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
        description: '17th-century Portuguese fort standing on Sinquerim Beach overlooking the Arabian Sea, originally built to defend against Dutch and Marathas.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '9:00 AM - 11:30 AM or Sunset',
        image: 'https://images.unsplash.com/photo-1587922546307-776227941871?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 15.4924, lng: 73.7737 },
        tips: ['Visit upper fort for sweeping sea views; carry drinking water and sun protection.']
      },
      {
        id: 'basilica-of-bom-jesus',
        name: 'Basilica of Bom Jesus (Old Goa)',
        category: 'heritage',
        description: 'UNESCO World Heritage Roman Catholic basilica holding the mortal remains of St. Francis Xavier, an architectural marvel of baroque style.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '10:00 AM - 2:00 PM',
        image: 'https://images.unsplash.com/photo-1590393282054-9721ee8b19bd?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 15.5009, lng: 73.9116 },
        tips: ['Maintain church silence and respectful dress codes.']
      },
      {
        id: 'palolem-beach',
        name: 'Palolem Beach & Butterfly Island',
        category: 'nature',
        description: 'Crescent-shaped white sand beach in Canacona with calm turquoise waters, colourful beach huts, and dolphin spotting boat trips.',
        estimatedDuration: '3 - 4 hours',
        bestTimeToVisit: 'Afternoon till Sunset',
        image: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 15.0100, lng: 74.0232 },
        tips: ['Kayak to Butterfly Island during low tide or enjoy sunset dining on the sand.']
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
    heroImage: 'https://images.unsplash.com/photo-1579619564365-03554da8239e?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1579619564365-03554da8239e?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1605649487212-47bdab064df7?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 32.2432, lng: 77.1892 },
    bestSeason: 'October to June (Snow in Jan-Feb, pleasant summer in April-June)',
    idealDurationDays: '3 - 4 Days',
    budgetTier: 'budget',
    estimatedCostPerDay: {
      budget: 1500,
      moderate: 3500,
      luxury: 8000
    },
    tags: ['Mountains', 'Adventure', 'Snow', 'Trekking', 'Cozy Cafes'],
    aiSummary: 'Manali combines peaceful mountain villages like Old Manali and Vashisht with adrenaline sports in Solang Valley and dramatic high-altitude passes like Rohtang.',
    practicalTips: [
      'Obtain Rohtang pass permits in advance online during peak seasons.',
      'Carry thermal layers even during early summer evenings.',
      'Stay in Old Manali for rustic wooden cottages and vibrant cafe scenes.'
    ],
    attractions: [
      {
        id: 'solang-valley',
        name: 'Solang Valley Adventure Grounds',
        category: 'adventure',
        description: 'Vibrant valley offering paragliding, zorbing, quad biking, and skiing in winter, framed by snow-covered Himalayan glaciers.',
        estimatedDuration: '4 hours',
        bestTimeToVisit: '9:00 AM - 2:00 PM',
        image: 'https://images.unsplash.com/photo-1605649487212-47bdab064df7?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 32.3166, lng: 77.1575 },
        tips: ['Confirm certified operators for tandem paragliding before booking.']
      },
      {
        id: 'hadimba-temple',
        name: 'Hadimba Wooden Temple & Dhungri Forest',
        category: 'heritage',
        description: 'Historic 1553 pagoda-style wooden temple dedicated to Hidimbi Devi, set amidst towering centuries-old deodar cedar forests.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '8:30 AM - 11:00 AM',
        image: 'https://images.unsplash.com/photo-1579619564365-03554da8239e?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 32.2483, lng: 77.1805 },
        tips: ['Visit early in the morning for serene forest walks without crowds.']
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
      'https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 26.9124, lng: 75.7873 },
    bestSeason: 'October to March (Comfortable sunny days)',
    idealDurationDays: '2 - 3 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: {
      budget: 1400,
      moderate: 3800,
      luxury: 9500
    },
    tags: ['Heritage', 'Royal Palaces', 'Shopping', 'Architecture', 'Culture'],
    aiSummary: 'Jaipur is a UNESCO World Heritage city. Combining Amber Fort, City Palace, Hawa Mahal, and local markets like Johari and Bapu Bazaars provides the definitive Rajasthani experience.',
    practicalTips: [
      'Buy a composite entry ticket covering Amber Fort, Jantar Mantar, and Hawa Mahal to skip lines.',
      'Visit Nahargarh Fort at sunset for panoramic views over the lit-up city.',
      'Savor authentic Dal Baati Churma and Ghewar at traditional eateries.'
    ],
    attractions: [
      {
        id: 'amber-fort',
        name: 'Amer (Amber) Fort & Maota Lake',
        category: 'heritage',
        description: 'Imposing hilltop fort-palace built from yellow and pink sandstone, celebrated for the intricate Sheesh Mahal (Mirror Palace) and courtyards.',
        estimatedDuration: '3 hours',
        bestTimeToVisit: '8:30 AM - 12:00 PM',
        image: 'https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 26.9855, lng: 75.8513 },
        tips: ['Take golf carts or walk up rather than riding elephants for animal welfare.']
      },
      {
        id: 'hawa-mahal',
        name: 'Hawa Mahal (Palace of Winds)',
        category: 'heritage',
        description: 'Iconic five-story honeycomb structure with 953 finely carved windows (jharokhas) engineered to funnel breeze into royal chambers.',
        estimatedDuration: '1 hour',
        bestTimeToVisit: '9:00 AM - 10:30 AM or Night',
        image: 'https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 26.9239, lng: 75.8267 },
        tips: ['Cross the street to Tattoo Cafe rooftop for postcard-perfect photography angles.']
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
      'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1593693397690-362cb9666fc2?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 10.0889, lng: 77.0595 },
    bestSeason: 'September to March (Crisp hill climate and calm waters)',
    idealDurationDays: '4 - 6 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: {
      budget: 1700,
      moderate: 4200,
      luxury: 10500
    },
    tags: ['Nature', 'Tea Gardens', 'Backwaters', 'Wellness', 'Romantic'],
    aiSummary: 'Ideal 4-day itinerary connects Munnar (tea hills and wildlife) with Alleppey / Kumarakom for overnight traditional kettuvallam houseboat cruises.',
    practicalTips: [
      'Book government-approved DTPC houseboats or government shikaras in Alleppey.',
      'Carry motion sickness tablets for scenic winding mountain roads to Munnar.',
      'Taste traditional Kerala Sadhya on plantain leaf and fresh karimeen fish.'
    ],
    attractions: [
      {
        id: 'eravikulam-national-park',
        name: 'Eravikulam National Park & Rajamalai',
        category: 'nature',
        description: 'Sanctuary protecting the endangered Nilgiri Tahr mountain goat, featuring rolling grasslands and high views of Anamudi peak.',
        estimatedDuration: '3 hours',
        bestTimeToVisit: '8:00 AM - 11:00 AM',
        image: 'https://images.unsplash.com/photo-1593693397690-362cb9666fc2?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 10.1500, lng: 77.0667 },
        tips: ['Advance ticket booking online is strongly recommended during peak weekends.']
      },
      {
        id: 'alleppey-backwaters',
        name: 'Vembanad Lake & Alleppey Backwaters',
        category: 'leisure',
        description: 'Network of tranquil canals, lagoons, and paddy fields navigated by thatched wooden houseboats and narrow village canoes.',
        estimatedDuration: 'Half Day to Overnight',
        bestTimeToVisit: '12:00 PM - Sunset',
        image: 'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 9.4981, lng: 76.3388 },
        tips: ['Budget travellers can take the state water transport ferry for under ₹50!']
      }
    ]
  },
  {
    id: 'udaipur',
    name: 'Udaipur',
    state: 'Rajasthan',
    region: 'North',
    tagline: 'The City of Lakes & Royal Romance',
    description: 'Set around a series of shimmering artificial lakes, Udaipur is celebrated for exquisite marble palaces, ornate temples, heritage Havelis, and sunset boat cruises.',
    heroImage: 'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1615836245337-f5b9b2303f10?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 24.5764, lng: 73.6835 },
    bestSeason: 'October to March',
    idealDurationDays: '2 - 3 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: {
      budget: 1500,
      moderate: 4000,
      luxury: 12000
    },
    tags: ['Romantic', 'Lakes', 'Palaces', 'Heritage', 'Culture'],
    aiSummary: 'Udaipur is built around Lake Pichola. Highlights include the vast City Palace museum, Jag Mandir island, evening folk dance at Bagore Ki Haveli, and sunset at Ambrai Ghat.',
    practicalTips: [
      'Book evening cultural dance show tickets at Bagore Ki Haveli early in the morning.',
      'Take an evening boat ride on Lake Pichola for views of the Lake Palace.',
      'Dine at lakeside rooftop restaurants overlooking illuminated ghats.'
    ],
    attractions: [
      {
        id: 'city-palace-udaipur',
        name: 'Udaipur City Palace Complex',
        category: 'heritage',
        description: 'Vast lakeside royal palace complex combining Mewar and Mughal styles, featuring Zenana Mahal galleries, mirror-inlaid Mor Chowk, courtyards, and the City Palace Museum.',
        estimatedDuration: '3 hours',
        bestTimeToVisit: '9:30 AM - 1:00 PM',
        image: 'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 24.5764, lng: 73.6835 },
        tips: ['Museum entry, Crystal Gallery, and boat boarding from Bansi Ghat carry separate tickets; arrive near 9:30 AM opening before midday crowds.']
      },
      {
        id: 'jagdish-temple-udaipur',
        name: 'Jagdish Temple',
        category: 'spiritual',
        description: '17th-century Indo-Aryan marble temple built by Maharana Jagat Singh I in 1651, famed for carved mandapa pillars, stone elephants, and brass Garuda shrine steps from City Palace.',
        estimatedDuration: '1 hour',
        bestTimeToVisit: '7:00 AM - 9:30 AM or 5:30 PM - 7:30 PM',
        coordinates: { lat: 24.5795, lng: 73.6838 },
        tips: ['Footwear must be left at the base of the marble staircase; dawn and evening aarti offer devotional chants and local atmosphere.']
      },
      {
        id: 'lake-pichola-udaipur',
        name: 'Lake Pichola',
        category: 'nature',
        description: 'Historic 14th-century artificial freshwater lake framed by Aravalli ridges, marble ghats, and palace facades, famous for golden-hour boat rides.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '4:30 PM - 6:30 PM',
        coordinates: { lat: 24.5721, lng: 73.6790 },
        tips: ['Board shared boats from Bansi Ghat inside City Palace grounds; sunset and Jag Mandir stopover boat rides require separate higher-tier tickets.']
      },
      {
        id: 'jag-mandir-udaipur',
        name: 'Jag Mandir',
        category: 'heritage',
        description: '17th-century island palace on southern Lake Pichola known as Lake Garden Palace, featuring marble elephant statues, Gul Mahal dome, and lakeside colonnades.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '4:00 PM - 6:00 PM',
        coordinates: { lat: 24.5675, lng: 73.6778 },
        tips: ['Reachable only by ferry boat across Lake Pichola (last ferries typically run before sunset); verify return ferry timing at Bansi Ghat counter.']
      },
      {
        id: 'bagore-ki-haveli-udaipur',
        name: 'Bagore Ki Haveli',
        category: 'culture',
        description: 'Restored 18th-century waterfront mansion at Gangaur Ghat displaying Mewar costumes, antique glasswork, royal chambers, and the nightly Dharohar traditional folk dance show.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '5:30 PM - 8:00 PM',
        coordinates: { lat: 24.5798, lng: 73.6819 },
        tips: ['Daytime museum walkthrough and 7:00 PM Dharohar Folk Dance Show require separate tickets; queue at the ticket counter around 6:00 PM for seats.']
      },
      {
        id: 'saheliyon-ki-bari-udaipur',
        name: 'Saheliyon-ki-Bari',
        category: 'nature',
        description: 'Early 18th-century royal courtyard garden designed for royal ladies, celebrated for gravity-fed marble elephant fountains, lotus pools, and shaded sandstone pavilions.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '8:30 AM - 11:00 AM',
        coordinates: { lat: 24.6029, lng: 73.6852 },
        tips: ['Visit in morning light when gravity fountains run actively and lotus pools offer peaceful shade away from Old City traffic.']
      },
      {
        id: 'sajjangarh-monsoon-palace-udaipur',
        name: 'Sajjangarh Monsoon Palace',
        category: 'nature',
        description: '19th-century hilltop marble palace atop Bansdara peak originally built to watch monsoon clouds, offering panoramic 360-degree Aravalli and lake sunset views.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '4:00 PM - 6:30 PM',
        coordinates: { lat: 24.5936, lng: 73.6388 },
        tips: ['Separate sanctuary toll and shared hill-ascent jeep charges may apply at the foothill gate; sunset winds on the terrace can feel brisk.']
      },
      {
        id: 'fateh-sagar-lake-udaipur',
        name: 'Fateh Sagar Lake',
        category: 'nature',
        description: 'Northern pear-shaped artificial lake bordered by forested Aravalli slopes, lakeside Paal promenade, solar observatory island, and Nehru Park reachable by ferry boat.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '5:00 PM - 7:30 PM',
        coordinates: { lat: 24.6003, lng: 73.6731 },
        tips: ['Great for an unhurried evening promenade walk or short ferry ride to Nehru Garden; easy to pair with nearby Moti Magri and Saheliyon-ki-Bari.']
      },
      {
        id: 'shilpgram-udaipur',
        name: 'Shilpgram',
        category: 'culture',
        description: 'Rural arts and crafts living museum village 3 km west of Fateh Sagar featuring recreated mud huts, live Rajasthani and western Indian artisans, pottery, and open theatre.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '11:30 AM - 2:30 PM or 4:00 PM - 6:00 PM',
        coordinates: { lat: 24.6052, lng: 73.6552 },
        tips: ['Browse weaver and terracotta demonstrations directly inside artisan huts; closes before dusk outside December festival week.']
      },
      {
        id: 'bhartiya-lok-kala-mandal-udaipur',
        name: 'Bhartiya Lok Kala Mandal',
        category: 'culture',
        description: 'Dedicated folk-art museum and cultural venue showcasing traditional Rajasthani puppets, masks, folk instruments, village dresses, and scheduled kathputli puppet shows.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '10:30 AM - 1:00 PM',
        coordinates: { lat: 24.5955, lng: 73.6933 },
        tips: ['Confirm morning or midday kathputli puppet performance showtimes at the ticket desk; camera usage inside galleries can carry a surcharge.']
      },
      {
        id: 'moti-magri-udaipur',
        name: 'Moti Magri',
        category: 'heritage',
        description: 'Hilltop Maharana Pratap Memorial Park above Fateh Sagar Lake centered on a bronze equestrian statue of Maharana Pratap, Mewar battlefield models, and landscaped rock gardens.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '9:00 AM - 11:30 AM or 5:00 PM - 6:30 PM',
        coordinates: { lat: 24.5936, lng: 73.6746 },
        tips: ['Enjoy elevated views across Fateh Sagar Lake from the memorial terrace; entry fee is collected at the hill base gate.']
      },
      {
        id: 'ahar-cenotaphs-museum-udaipur',
        name: 'Ahar Cenotaphs and Ahar Museum',
        category: 'heritage',
        description: 'Sacred royal burial ground of more than 250 white-marble Mewar Maharana chhatris paired with the adjacent Ahar Archaeological Museum displaying Chalcolithic pottery and 10th-century sculptures.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '9:30 AM - 12:30 PM',
        coordinates: { lat: 24.5881, lng: 73.7192 },
        tips: ['Ahar Archaeological Museum often observes Monday or state holiday closures while the cenotaph courtyard stays calmest in morning sunlight.']
      },
      {
        id: 'gulab-bagh-udaipur',
        name: 'Gulab Bagh',
        category: 'nature',
        description: 'Sprawling 19th-century landscaped garden laid out by Maharana Sajjan Singh beside Old City featuring heritage rose lawns, Kamal Talai pond, and the Saraswati Bhawan Victoria Hall pavilion.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '7:30 AM - 10:30 AM',
        coordinates: { lat: 24.5735, lng: 73.6915 },
        tips: ['Pleasant shaded walking break 1 km east of City Palace; best explored in cool morning hours before midday heat.']
      },
      {
        id: 'badi-lake-bahubali-udaipur',
        name: 'Badi Lake',
        category: 'nature',
        description: 'Quiet 17th-century freshwater lake built north of Udaipur near Bahubali Hills, framed by stone embankments and a short ridge hike to panoramic Aravalli sunrise/sunset views.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '6:30 AM - 9:00 AM or 4:30 PM - 6:15 PM',
        coordinates: { lat: 24.6143, lng: 73.6274 },
        tips: ['Pre-book a round-trip auto or cab since ride-hailing pickups are limited at the lake; wear sturdy shoes for the short Bahubali Hill ridge scramble.']
      },
      {
        id: 'eklingji-temple-udaipur',
        name: 'Eklingji Temple',
        category: 'spiritual',
        description: 'Centuries-old white-marble Shiva shrine complex at Kailashpuri 22 km north of Udaipur featuring a four-faced black-marble chaturmukhi Shiva lingam and 108 courtyard shrines.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '8:30 AM - 11:30 AM or 4:00 PM - 6:00 PM',
        coordinates: { lat: 24.7445, lng: 73.7206 },
        tips: ['Strict phone, camera, and leather restrictions require locker deposit outside the main gate; verify midday darshan closing intervals before driving north.']
      },
      {
        id: 'nagda-sahastra-bahu-udaipur',
        name: 'Nagda Sahastra Bahu Temples',
        category: 'heritage',
        description: '10th-century twin intricately carved Vishnu temples perched beside Baghela Lake just beyond Kailashpuri, prized for delicately sculpted torana gateways and quiet archaeological grounds.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '9:30 AM - 12:30 PM',
        coordinates: { lat: 24.7568, lng: 73.7219 },
        tips: ['Combine effortlessly with Eklingji Temple (2.5 km away) for a rich half-day Northern Mewar heritage excursion.']
      }
    ]
  },
  {
    id: 'rishikesh',
    name: 'Rishikesh',
    state: 'Uttarakhand',
    region: 'North',
    tagline: 'Yoga Capital of the World & Himalayan Gateway',
    description: 'Nestled in the Himalayan foothills where the emerald Ganga rushes down, Rishikesh attracts spiritual seekers, yoga practitioners, and white-water rafting enthusiasts.',
    heroImage: 'https://images.unsplash.com/photo-1600100397608-f010f4439066?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1600100397608-f010f4439066?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 30.0869, lng: 78.2676 },
    bestSeason: 'September to November & March to May',
    idealDurationDays: '2 - 4 Days',
    budgetTier: 'budget',
    estimatedCostPerDay: {
      budget: 1100,
      moderate: 2800,
      luxury: 7000
    },
    tags: ['Spiritual', 'Yoga', 'Adventure', 'River Rafting', 'Vegetarian Delights'],
    aiSummary: 'Rishikesh offers peaceful ashrams in Swargashram and Tapovan alongside Grade III-IV river rafting stretches from Shivpuri to NIM Beach.',
    practicalTips: [
      'Rishikesh is strictly vegetarian and alcohol-free in municipal zones.',
      'Cross the pedestrian suspension bridges on foot to avoid monkey encounters with food.',
      'Attend the evening Maha Aarti at Triveni Ghat or Parmarth Niketan.'
    ],
    attractions: [
      {
        id: 'beatles-ashram',
        name: 'The Beatles Ashram (Chaurasi Kutia)',
        category: 'culture',
        description: 'Former Maharishi Mahesh Yogi ashram where the Beatles stayed in 1968, adorned with graffiti art and meditation domes in Rajaji National Park.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '10:00 AM - 3:00 PM',
        image: 'https://images.unsplash.com/photo-1600100397608-f010f4439066?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 30.1147, lng: 78.3129 },
        tips: ['Carry your camera for magnificent mural artwork and meditative forest atmosphere.']
      }
    ]
  },
  {
    id: 'hampi',
    name: 'Hampi',
    state: 'Karnataka',
    region: 'South',
    tagline: 'The Forgotten Empire of Golden Boulders & Ruins',
    description: 'UNESCO World Heritage open-air museum set in a dramatic landscape of giant granite boulders, banana plantations, and majestic 14th-century Vijayanagara ruins.',
    heroImage: 'https://images.unsplash.com/photo-1600100397937-cabb35678077?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1600100397937-cabb35678077?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 15.3350, lng: 76.4600 },
    bestSeason: 'October to February (Cooler winter exploring)',
    idealDurationDays: '2 - 3 Days',
    budgetTier: 'budget',
    estimatedCostPerDay: {
      budget: 1100,
      moderate: 2900,
      luxury: 6500
    },
    tags: ['UNESCO Heritage', 'Ancient Ruins', 'Bouldering', 'Bicycle Tours', 'Culture'],
    aiSummary: 'Rent a bicycle or moped to explore the Sacred Centre (Virupaksha Temple) and Royal Centre (Lotus Mahal, Vittala Temple stone chariot).',
    practicalTips: [
      'Climb Matanga Hill early for breathtaking 360-degree sunrise over the boulder landscape.',
      'Rent a bicycle or auto-rickshaw to navigate between monuments across 25 square kilometers.',
      'Wear comfortable walking shoes with traction for granite trails.'
    ],
    attractions: [
      {
        id: 'vittala-temple',
        name: 'Vijaya Vittala Temple & Stone Chariot',
        category: 'heritage',
        description: 'Masterpiece of Vijayanagara architecture featuring musical pillars and the world-famous carved stone chariot shrine.',
        estimatedDuration: '2.5 hours',
        bestTimeToVisit: '8:30 AM - 11:00 AM or 3:30 PM - 5:30 PM',
        image: 'https://images.unsplash.com/photo-1600100397937-cabb35678077?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 15.3400, lng: 76.4700 },
        tips: ['Use the battery-operated buggies from the parking if traveling with elders.']
      }
    ]
  },
  {
    id: 'pune',
    name: 'Pune',
    state: 'Maharashtra',
    region: 'West',
    tagline: 'Cultural Capital of Maharashtra & Oxford of the East',
    description: 'A historic Maratha metropolis blending Maratha heritage, bustling IT hubs, vibrant youth cafes, lush hill forts, and rich culinary traditions.',
    heroImage: 'https://images.unsplash.com/photo-1572970221376-787f90372074?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1572970221376-787f90372074?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1588083949404-c4f1ed1323b3?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 18.5204, lng: 73.8567 },
    bestSeason: 'July to February (Lush green monsoon and cool winters)',
    idealDurationDays: '2 - 3 Days',
    budgetTier: 'budget',
    estimatedCostPerDay: {
      budget: 1400,
      moderate: 3500,
      luxury: 9000
    },
    tags: ['Heritage', 'Forts', 'Culture', 'Street Food', 'Hills'],
    aiSummary: 'Pune offers historic bastions like Shaniwar Wada and Sinhagad Fort, alongside lush retreats and iconic eateries in FC Road and Koregaon Park.',
    practicalTips: [
      'Climb Sinhagad Fort early morning for famous hot pitla bhakri and kanda bhaji.',
      'FC Road and JM Road are epicenters for budget street eats and student cafes.',
      'Pune Metro connects major central transit hubs conveniently.'
    ],
    attractions: [
      {
        id: 'shaniwar-wada',
        name: 'Shaniwar Wada Fort Palace',
        category: 'heritage',
        description: '18th-century seat of the Peshwa rulers of the Maratha Empire, known for monumental Delhi Darwaza gates and manicured gardens.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '9:00 AM - 11:30 AM or Evening Light Show',
        image: 'https://images.unsplash.com/photo-1572970221376-787f90372074?auto=format&fit=crop&w=800&q=80',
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
        image: 'https://images.unsplash.com/photo-1572970221376-787f90372074?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.3664, lng: 73.7558 },
        tips: ['Savor hot pitla bhakri, thecha, and fresh matka dahi at the summit stalls.']
      },
      {
        id: 'pataleshwar-caves',
        name: 'Pataleshwar Caves',
        category: 'spiritual',
        description: 'Eighth-century rock-cut cave temple complex in Pune, also known as Panchaleshvara.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: 'Daytime; confirm current access locally',
        image: 'https://images.unsplash.com/photo-1572970221376-787f90372074?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.5270, lng: 73.8499 },
        tips: ['Check current opening and access conditions before visiting.']
      }
    ]
  },
  {
    id: 'mumbai',
    name: 'Mumbai',
    state: 'Maharashtra',
    region: 'West',
    tagline: 'City of Dreams, Colonial Majesty & Arabian Sea Coast',
    description: 'India’s bustling financial and cinematic capital, famous for Victorian Gothic architecture, Marine Drive promenades, Bollywood, and iconic coastal street food.',
    heroImage: 'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1566552881560-0be862a7c445?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 19.0760, lng: 72.8777 },
    bestSeason: 'November to February (Mild weather and cool sea breeze)',
    idealDurationDays: '3 - 4 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: {
      budget: 2000,
      moderate: 5000,
      luxury: 14000
    },
    tags: ['Architecture', 'Sea Coast', 'Nightlife', 'Food', 'Culture'],
    aiSummary: 'South Mumbai packs Victorian UNESCO monuments, art districts in Kala Ghoda, and sea views at Marine Drive, with Bandra offering hip cafes and sea promenades.',
    practicalTips: [
      'Mumbai local trains and coastal ferries offer the fastest cross-city transit during rush hours.',
      'Stroll Marine Drive Queen’s Necklace at twilight.',
      'Must-try dishes: Vada Pav, Pav Bhaji at Sardar, and Parsi delicacies at Britannia & Co.'
    ],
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
    description: 'India’s historic and political capital where ancient Mughal fortresses and Sufi shrines coexist with grand colonial avenues and pulsating bazaars.',
    heroImage: 'https://images.unsplash.com/photo-1587474260584-136574528ed5?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1587474260584-136574528ed5?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1592635196078-9fe3d54f2377?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 28.6139, lng: 77.2090 },
    bestSeason: 'October to March (Crisp winters perfect for walking)',
    idealDurationDays: '3 - 4 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: {
      budget: 1600,
      moderate: 4000,
      luxury: 10000
    },
    tags: ['Mughal Heritage', 'Monuments', 'Street Food', 'Markets', 'Culture'],
    aiSummary: 'Explore the dichotomy between Old Delhi (Red Fort, Chandni Chowk, Jama Masjid) and Lutyens’ New Delhi (India Gate, Humayun’s Tomb, Qutub Minar).',
    practicalTips: [
      'Delhi Metro is the quickest, cleanest way to skip vehicular jams.',
      'Take an early morning rickshaw food walk inside Chandni Chowk for Paranthe Wali Gali.',
      'ASI monuments accept QR tickets for faster gate entry.'
    ],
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
    description: 'Japan’s hyper-modern metropolis harmonizing neon-lit skyscrapers, bustling anime corridors, and bullet trains with ancient Shinto shrines and tranquil tea gardens.',
    heroImage: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1536098561742-ca998e48cbcc?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 35.6762, lng: 139.6503 },
    bestSeason: 'March to May (Cherry blossoms) & September to November (Autumn leaves)',
    idealDurationDays: '4 - 6 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: {
      budget: 6000,
      moderate: 18000,
      luxury: 45000
    },
    tags: ['Megacity', 'Japanese Culture', 'Gastronomy', 'Temples', 'Anime & Tech'],
    aiSummary: 'Tokyo is effortlessly connected by JR Yamanote line and Tokyo Metro. Blend historic Asakusa and Meiji Shrine with futuristic Shibuya, Shinjuku, and Akihabara.',
    practicalTips: [
      'Get a digital Suica or Pasmo IC transit card on your phone for seamless trains and convenience store purchases.',
      'Convenience stores (7-Eleven, Lawson, FamilyMart) offer extraordinary high-quality meals under ¥600.',
      'Tokyo is exceptionally safe, pedestrian-friendly, and spotless.'
    ],
    attractions: [
      {
        id: 'senso-ji',
        name: 'Senso-ji Temple & Nakamise-dori',
        category: 'spiritual',
        description: 'Tokyo’s oldest Buddhist temple founded in 645 AD in Asakusa, preceded by the grand Kaminarimon Thunder Gate and traditional snack stalls.',
        estimatedDuration: '2.5 hours',
        bestTimeToVisit: '8:00 AM - 10:30 AM',
        image: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 35.7148, lng: 139.7967 },
        tips: ['Visit early before tour groups; sample freshly made melonpan and ningyo-yaki.']
      },
      {
        id: 'shibuya-crossing',
        name: 'Shibuya Scramble Crossing & Hachiko',
        category: 'leisure',
        description: 'The world’s busiest pedestrian crossing where thousands surge through neon-framed avenues at every light change, honoring the loyal dog Hachiko.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '5:00 PM - 8:30 PM',
        image: 'https://images.unsplash.com/photo-1536098561742-ca998e48cbcc?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 35.6595, lng: 139.7005 },
        tips: ['Visit Shibuya Sky open-air observation deck for breathtaking 360-degree city views.']
      }
    ]
  },
  {
    id: 'london',
    name: 'London',
    state: 'Greater London',
    region: 'West',
    tagline: 'Royal Landmarks, World-Class Museums & Thames River Heritage',
    description: 'The historic British capital on the River Thames, celebrated for royal palaces, free national museums, West End theatre, lush royal parks, and iconic red double-deckers.',
    heroImage: 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1533929736458-ca588d08c8be?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 51.5074, lng: -0.1278 },
    bestSeason: 'May to September (Warm summer days and long daylight hours)',
    idealDurationDays: '3 - 5 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: {
      budget: 45,
      moderate: 120,
      luxury: 300
    },
    tags: ['Royal Heritage', 'Museums', 'Theatre', 'Thames Walks', 'Historic Pubs'],
    aiSummary: 'London offers world-leading free museums (British Museum, Natural History, Tate Modern) and iconic sights easily navigated via the London Underground Tube.',
    practicalTips: [
      'Tap your contactless credit card or phone directly at Tube/bus fare gates with automatic daily capping.',
      'Major national museums (British Museum, V&A, National Gallery) have 100% free permanent entry.',
      'Walk along the South Bank from the London Eye to Tower Bridge for stunning Thames vistas.'
    ],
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
        tips: ['Join a Yeoman Warder (Beefeater) tour for fascinating royal history.']
      },
      {
        id: 'british-museum',
        name: 'The British Museum',
        category: 'culture',
        description: 'Vast museum dedicated to human history, art, and culture, housing the Rosetta Stone and Parthenon sculptures under the Great Court glass dome.',
        estimatedDuration: '3 hours',
        bestTimeToVisit: '10:00 AM - 1:30 PM',
        image: 'https://images.unsplash.com/photo-1533929736458-ca588d08c8be?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 51.5194, lng: -0.1270 },
        tips: ['Admission is completely free; book a timed entry slot online to skip entry queues.']
      }
    ]
  },
  {
    id: 'paris',
    name: 'Paris',
    state: 'Île-de-France',
    region: 'West',
    tagline: 'The City of Light: Haute Cuisine, Art & Haussmannian Elegance',
    description: 'France’s enchanting capital famous for romantic Seine boulevards, monumental landmarks, world-renowned museums, sidewalk bistro terraces, and pastry patisseries.',
    heroImage: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 48.8566, lng: 2.3522 },
    bestSeason: 'April to June & September to November (Pleasant climate and lively cafes)',
    idealDurationDays: '3 - 5 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: {
      budget: 50,
      moderate: 130,
      luxury: 320
    },
    tags: ['Art & Museums', 'Architecture', 'French Cuisine', 'Romantic', 'Walking City'],
    aiSummary: 'Paris is a compact walking city divided into distinct arrondissements. Combine the Louvre and Eiffel Tower with strolls through Montmartre and Le Marais.',
    practicalTips: [
      'Paris Metro is dense and fast; buy a digital Navigo Easy carnet on your phone.',
      'Pre-book Louvre and Eiffel Tower summit tickets weeks in advance to avoid disappointment.',
      'Savor warm baguettes and croissants from neighborhood boulangeries for an affordable Parisian breakfast.'
    ],
    attractions: [
      {
        id: 'eiffel-tower',
        name: 'Eiffel Tower & Champ de Mars',
        category: 'heritage',
        description: 'Gustave Eiffel’s 330-metre wrought-iron lattice masterpiece, offering sweeping views over Paris and dazzling evening illuminations on the hour.',
        estimatedDuration: '2.5 hours',
        bestTimeToVisit: '5:00 PM - Sunset',
        image: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 48.8584, lng: 2.2945 },
        tips: ['Picnic on the Champ de Mars lawn with fresh cheese, bread, and fruits.']
      },
      {
        id: 'louvre-museum',
        name: 'Musée du Louvre',
        category: 'culture',
        description: 'The world’s largest art museum housed in the historic royal palace, home to the Mona Lisa, Venus de Milo, and Winged Victory of Samothrace.',
        estimatedDuration: '3.5 hours',
        bestTimeToVisit: '9:00 AM - 1:00 PM or Wednesday / Friday late openings',
        image: 'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 48.8606, lng: 2.3376 },
        tips: ['Enter via the Carrousel du Louvre underground entrance to bypass pyramid queues.']
      }
    ]
  },
  {
    id: 'matheran',
    name: 'Matheran',
    state: 'Maharashtra',
    region: 'West',
    tagline: 'Asia’s Only Automobile-Free Hill Station',
    description: 'Perched at 800m elevation in the Western Ghats of Maharashtra, Matheran is an eco-sensitive haven renowned for red mud trails, dramatic cliff viewpoints, British-colonial bungalows, and the historic narrow-gauge toy train.',
    heroImage: 'https://images.unsplash.com/photo-1589308078059-be1415eab4c3?auto=format&fit=crop&w=1600&q=80',
    imageAttribution: 'Wikimedia Commons / Unsplash Photography Archive',
    gallery: [
      'https://images.unsplash.com/photo-1589308078059-be1415eab4c3?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1627894483216-2138af692e32?auto=format&fit=crop&w=800&q=80'
    ],
    coordinates: { lat: 18.9902, lng: 73.2700 },
    bestSeason: 'October to May (Pleasant breezes & post-monsoon lush waterfalls)',
    idealDurationDays: '2 - 3 Days',
    budgetTier: 'moderate',
    estimatedCostPerDay: {
      budget: 1500,
      moderate: 3500,
      luxury: 8000
    },
    tags: ['Hill Station', 'Nature', 'Heritage', 'Trekking', 'Eco-Friendly'],
    aiSummary: 'Matheran is completely vehicle-free; all exploration is on foot or horseback. North points like Panorama Point offer 360-degree sunrise vistas, while south points like Louisa and Porcupine capture epic sunsets and canyon waterfalls.',
    practicalTips: [
      'Motorized vehicles are prohibited beyond Dasturi Naka; walk or take a horse/hand-pulled rickshaw into town.',
      'Wear sturdy trekking shoes as the trails are made of fine unpaved red laterite soil.',
      'Watch your food items near monkeys around viewpoints and Charlotte Lake.'
    ],
    attractions: [
      {
        id: 'charlotte-lake',
        name: 'Charlotte Lake',
        category: 'nature',
        description: 'The prime freshwater lake and reservoir of Matheran, nestled within forested hills with the ancient Pisarnath Temple on its left bank.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: '8:00 AM - 11:00 AM',
        image: 'https://images.unsplash.com/photo-1589308078059-be1415eab4c3?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.9830, lng: 73.2685 },
        tips: ['Visit in the early morning for peaceful reflections and birdsong. Swimming is prohibited.']
      },
      {
        id: 'louisa-point',
        name: 'Louisa Point',
        category: 'nature',
        description: 'Dramatic clifftop vantage point delivering unmatched panoramic views of the ruined Prabalmachi plateau, Kalavantin Durg pinnacle, and sweeping valley plains.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '4:00 PM - 6:00 PM',
        image: 'https://images.unsplash.com/photo-1627894483216-2138af692e32?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.9808, lng: 73.2562 },
        tips: ['Offers clear sightlines of Kalavantin Durg and Vishalgad on clear winter evenings.']
      },
      {
        id: 'echo-point',
        name: 'Echo Point',
        category: 'nature',
        description: 'Renowned acoustic viewpoint where shouts resonate cleanly across the curved canyon amphitheatre; popular for waterfalls during monsoon.',
        estimatedDuration: '1 hour',
        bestTimeToVisit: '10:00 AM - 4:00 PM',
        image: 'https://images.unsplash.com/photo-1589308078059-be1415eab4c3?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.9835, lng: 73.2715 },
        tips: ['Call out your name across the ravine to experience the natural multi-stage echo.']
      },
      {
        id: 'panorama-point',
        name: 'Panorama Point',
        category: 'nature',
        description: 'The northernmost cliff of Matheran hill, celebrated as the "Sunrise Point" providing a 360-degree panorama of the Sahyadri range and Ulhas river valley.',
        estimatedDuration: '2.5 hours',
        bestTimeToVisit: '5:45 AM - 8:00 AM (Sunrise)',
        image: 'https://images.unsplash.com/photo-1627894483216-2138af692e32?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 19.0150, lng: 73.2760 },
        tips: ['Approximately 5 km north of Matheran bazaar; start walking before dawn with a flashlight or hire a horse.']
      },
      {
        id: 'porcupine-point',
        name: 'Porcupine Point (Sunset Point)',
        category: 'nature',
        description: 'Shaped like the quills of a porcupine, this promontory is Matheran’s premier sunset overlook, gazing west towards Prabalgad fort.',
        estimatedDuration: '1.5 hours',
        bestTimeToVisit: '5:15 PM - 6:30 PM (Sunset)',
        image: 'https://images.unsplash.com/photo-1589308078059-be1415eab4c3?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.9930, lng: 73.2570 },
        tips: ['Arrive 45 minutes before sunset to secure a rock ledge seat facing west.']
      },
      {
        id: 'pisarnath-mandir',
        name: 'Pisharnath Mahadev Mandir',
        category: 'spiritual',
        description: 'Historic Shiva temple located beside Charlotte Lake, revered as the ancestral guardian deity (Gramdevata) of the Matheran plateau.',
        estimatedDuration: '45 mins',
        bestTimeToVisit: 'Morning hours',
        image: 'https://images.unsplash.com/photo-1571536802807-30451e3955d8?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.9820, lng: 73.2690 },
        tips: ['Remove footwear before entering the stone courtyard; traditional bell rings beside the lake.']
      },
      {
        id: 'one-tree-hill',
        name: 'One Tree Hill Point',
        category: 'nature',
        description: 'Southern tip of Matheran plateau distinguished by a solitary Jambhul tree standing atop an isolated pinnacle crest.',
        estimatedDuration: '2 hours',
        bestTimeToVisit: 'Morning or late afternoon',
        image: 'https://images.unsplash.com/photo-1627894483216-2138af692e32?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.9710, lng: 73.2680 },
        tips: ['Connects to Shivaji Ladder trail descending towards Ambewadi village.']
      },
      {
        id: 'matheran-railway-station',
        name: 'Matheran Heritage Railway Station',
        category: 'heritage',
        description: 'Charming 1907 heritage terminus station of the UNESCO-tentative Matheran Hill Railway narrow-gauge toy train.',
        estimatedDuration: '1 hour',
        bestTimeToVisit: 'Anytime during operational hours',
        image: 'https://images.unsplash.com/photo-1589308078059-be1415eab4c3?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.9880, lng: 73.2695 },
        tips: ['Purchase shuttle toy train tickets between Aman Lodge and Matheran station at the heritage counter.']
      },
      {
        id: 'monkey-point',
        name: 'Monkey Point',
        category: 'nature',
        description: 'Scenic northern viewpoint named after the abundant local bonnet macaque troops, overlooking sheer rock amphitheaters.',
        estimatedDuration: '1 hour',
        bestTimeToVisit: 'Morning to midday',
        image: 'https://images.unsplash.com/photo-1627894483216-2138af692e32?auto=format&fit=crop&w=800&q=80',
        coordinates: { lat: 18.9950, lng: 73.2740 },
        tips: ['Keep snacks, caps, and water bottles inside your backpack.']
      }
    ]
  }
];

