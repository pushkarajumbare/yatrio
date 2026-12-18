export interface OsmFixtureElement {
  type: 'node' | 'way';
  id: number;
  lat: number;
  lon: number;
  tags: {
    name: string;
    'name:en'?: string;
    tourism?: string;
    historic?: string;
    amenity?: string;
    natural?: string;
    leisure?: string;
    wikidata?: string;
    opening_hours?: string;
    ele?: string;
    description?: string;
  };
}

export const OSM_FIXTURES: OsmFixtureElement[] = [
  // ----------------------------------------------------
  // MUMBAI
  // ----------------------------------------------------
  { type: 'node', id: 1001, lat: 18.9220, lon: 72.8347, tags: { name: 'Gateway of India', tourism: 'attraction', historic: 'monument', wikidata: 'Q223793' } },
  { type: 'node', id: 1002, lat: 18.9400, lon: 72.8353, tags: { name: 'Chhatrapati Shivaji Maharaj Terminus', historic: 'monument', tourism: 'attraction', wikidata: 'Q188812' } },
  { type: 'node', id: 1003, lat: 18.9440, lon: 72.8230, tags: { name: 'Marine Drive & Chowpatty Beach', tourism: 'viewpoint', natural: 'beach', wikidata: 'Q2504620' } },
  { type: 'node', id: 1004, lat: 18.9633, lon: 72.8122, tags: { name: 'Haji Ali Dargah', amenity: 'place_of_worship', tourism: 'attraction', wikidata: 'Q1569931' } },
  { type: 'node', id: 1005, lat: 19.0168, lon: 72.8303, tags: { name: 'Shree Siddhivinayak Temple', amenity: 'place_of_worship', tourism: 'attraction', wikidata: 'Q3634125' } },
  { type: 'node', id: 1006, lat: 18.9634, lon: 72.9315, tags: { name: 'Elephanta Caves', historic: 'archaeological_site', tourism: 'attraction', wikidata: 'Q830172' } },
  { type: 'node', id: 1007, lat: 18.9272, lon: 72.8317, tags: { name: 'Chhatrapati Shivaji Maharaj Vastu Sangrahalaya', tourism: 'museum', wikidata: 'Q1071485' } },

  // ----------------------------------------------------
  // DELHI
  // ----------------------------------------------------
  { type: 'node', id: 2001, lat: 28.6129, lon: 77.2295, tags: { name: 'India Gate', historic: 'monument', tourism: 'attraction', wikidata: 'Q241198' } },
  { type: 'node', id: 2002, lat: 28.6562, lon: 77.2410, tags: { name: 'Red Fort', historic: 'fort', tourism: 'attraction', wikidata: 'Q160533', opening_hours: 'Tu-Su 09:30-16:30' } },
  { type: 'node', id: 2003, lat: 28.5244, lon: 77.1855, tags: { name: 'Qutub Minar', historic: 'monument', tourism: 'attraction', wikidata: 'Q188981' } },
  { type: 'node', id: 2004, lat: 28.5877, lon: 77.2507, tags: { name: 'Humayuns Tomb', historic: 'monument', tourism: 'attraction', wikidata: 'Q188985' } },
  { type: 'node', id: 2005, lat: 28.5535, lon: 77.2588, tags: { name: 'Lotus Temple', amenity: 'place_of_worship', tourism: 'attraction', wikidata: 'Q180746' } },
  { type: 'node', id: 2006, lat: 28.6507, lon: 77.2334, tags: { name: 'Jama Masjid', amenity: 'place_of_worship', tourism: 'attraction', wikidata: 'Q233408' } },
  { type: 'node', id: 2007, lat: 28.6127, lon: 77.2773, tags: { name: 'Swaminarayan Akshardham', amenity: 'place_of_worship', tourism: 'attraction', wikidata: 'Q421678' } },

  // ----------------------------------------------------
  // AGRA
  // ----------------------------------------------------
  { type: 'node', id: 3001, lat: 27.1751, lon: 78.0421, tags: { name: 'Taj Mahal', historic: 'monument', tourism: 'attraction', wikidata: 'Q9141', opening_hours: 'Sa-Th 06:00-18:30' } },
  { type: 'node', id: 3002, lat: 27.1795, lon: 78.0211, tags: { name: 'Agra Fort', historic: 'fort', tourism: 'attraction', wikidata: 'Q166542' } },
  { type: 'node', id: 3003, lat: 27.1899, lon: 78.0419, tags: { name: 'Mehtab Bagh', tourism: 'attraction', natural: 'bay', wikidata: 'Q6809890' } },
  { type: 'node', id: 3004, lat: 27.1929, lon: 78.0310, tags: { name: 'Tomb of Itmad-ud-Daulah', historic: 'monument', tourism: 'attraction', wikidata: 'Q1429815' } },
  { type: 'node', id: 3005, lat: 27.0945, lon: 77.6679, tags: { name: 'Fatehpur Sikri', historic: 'monument', tourism: 'attraction', wikidata: 'Q179046' } },

  // ----------------------------------------------------
  // VARANASI
  // ----------------------------------------------------
  { type: 'node', id: 4001, lat: 25.3109, lon: 83.0107, tags: { name: 'Kashi Vishwanath Temple', amenity: 'place_of_worship', tourism: 'attraction', wikidata: 'Q1056586' } },
  { type: 'node', id: 4002, lat: 25.3076, lon: 83.0107, tags: { name: 'Dashashwamedh Ghat', historic: 'monument', tourism: 'attraction', wikidata: 'Q3016845' } },
  { type: 'node', id: 4003, lat: 25.2895, lon: 83.0075, tags: { name: 'Assi Ghat', tourism: 'viewpoint', historic: 'monument', wikidata: 'Q4809968' } },
  { type: 'node', id: 4004, lat: 25.3114, lon: 83.0142, tags: { name: 'Manikarnika Ghat', historic: 'monument', tourism: 'attraction', wikidata: 'Q3285918' } },
  { type: 'node', id: 4005, lat: 25.3811, lon: 83.0214, tags: { name: 'Dhamek Stupa, Sarnath', historic: 'archaeological_site', tourism: 'attraction', wikidata: 'Q1207567' } },

  // ----------------------------------------------------
  // JAIPUR
  // ----------------------------------------------------
  { type: 'node', id: 5001, lat: 26.9239, lon: 75.8267, tags: { name: 'Hawa Mahal', historic: 'monument', tourism: 'attraction', wikidata: 'Q199581' } },
  { type: 'node', id: 5002, lat: 26.9855, lon: 75.8513, tags: { name: 'Amber Palace (Amer Fort)', historic: 'fort', tourism: 'attraction', wikidata: 'Q462410' } },
  { type: 'node', id: 5003, lat: 26.9258, lon: 75.8237, tags: { name: 'City Palace, Jaipur', historic: 'castle', tourism: 'attraction', wikidata: 'Q2571714' } },
  { type: 'node', id: 5004, lat: 26.9248, lon: 75.8246, tags: { name: 'Jantar Mantar', historic: 'monument', tourism: 'attraction', wikidata: 'Q1135431' } },
  { type: 'node', id: 5005, lat: 26.9534, lon: 75.8462, tags: { name: 'Jal Mahal', historic: 'monument', tourism: 'attraction', wikidata: 'Q2616851' } },

  // ----------------------------------------------------
  // GOA
  // ----------------------------------------------------
  { type: 'node', id: 6001, lat: 15.5009, lon: 73.8315, tags: { name: 'Basilica of Bom Jesus', amenity: 'place_of_worship', tourism: 'attraction', wikidata: 'Q810141' } },
  { type: 'node', id: 6002, lat: 15.4920, lon: 73.7737, tags: { name: 'Fort Aguada', historic: 'fort', tourism: 'attraction', wikidata: 'Q3524672' } },
  { type: 'node', id: 6003, lat: 15.5342, lon: 73.7628, tags: { name: 'Calangute Beach', natural: 'beach', tourism: 'attraction', wikidata: 'Q1026135' } },
  { type: 'node', id: 6004, lat: 15.6053, lon: 73.7389, tags: { name: 'Chapora Fort & Vagator', historic: 'fort', tourism: 'viewpoint', wikidata: 'Q5073428' } },
  { type: 'node', id: 6005, lat: 15.0100, lon: 74.0232, tags: { name: 'Palolem Beach', natural: 'beach', tourism: 'attraction', wikidata: 'Q3361517' } },

  // ----------------------------------------------------
  // ALLEPPEY (ALAPPUZHA)
  // ----------------------------------------------------
  { type: 'node', id: 7001, lat: 9.4981, lon: 76.3264, tags: { name: 'Vembanad Backwaters', natural: 'water', tourism: 'attraction', wikidata: 'Q685122' } },
  { type: 'node', id: 7002, lat: 9.4925, lon: 76.3175, tags: { name: 'Alappuzha Beach & Lighthouse', natural: 'beach', tourism: 'viewpoint', wikidata: 'Q4708779' } },
  { type: 'node', id: 7003, lat: 9.6006, lon: 76.2974, tags: { name: 'Marari Beach', natural: 'beach', tourism: 'attraction', wikidata: 'Q6755490' } },
  { type: 'node', id: 7004, lat: 9.5167, lon: 76.3500, tags: { name: 'Punnamada Lake (Nehru Trophy Boat Race)', natural: 'water', tourism: 'attraction', wikidata: 'Q7260460' } },

  // ----------------------------------------------------
  // ANDAMAN (PORT BLAIR & HAVELOCK)
  // ----------------------------------------------------
  { type: 'node', id: 8001, lat: 11.6739, lon: 92.7478, tags: { name: 'Cellular Jail National Memorial', historic: 'monument', tourism: 'museum', wikidata: 'Q2504664' } },
  { type: 'node', id: 8002, lat: 11.9844, lon: 92.9511, tags: { name: 'Radhanagar Beach (Havelock Island)', natural: 'beach', tourism: 'attraction', wikidata: 'Q31841328' } },
  { type: 'node', id: 8003, lat: 12.0089, lon: 92.9518, tags: { name: 'Elephant Beach', natural: 'beach', tourism: 'attraction', wikidata: 'Q11690987' } },
  { type: 'node', id: 8004, lat: 11.6740, lon: 92.7630, tags: { name: 'Ross Island (Netaji Subhash Chandra Bose)', historic: 'ruins', tourism: 'attraction', wikidata: 'Q3442751' } },

  // ----------------------------------------------------
  // WILDLIFE RESERVES (CORBETT, RANTHAMBORE, KAZIRANGA, PERIYAR, BANDHAVGARH)
  // ----------------------------------------------------
  { type: 'node', id: 9001, lat: 29.5300, lon: 78.7747, tags: { name: 'Jim Corbett National Park (Dhikala Zone)', leisure: 'nature_reserve', tourism: 'attraction', wikidata: 'Q370420' } },
  { type: 'node', id: 9002, lat: 29.5080, lon: 78.8680, tags: { name: 'Garjiya Devi Temple & Kosi River', amenity: 'place_of_worship', tourism: 'viewpoint', wikidata: 'Q5523297' } },
  { type: 'node', id: 9003, lat: 26.0173, lon: 76.5026, tags: { name: 'Ranthambore Fort & National Park', historic: 'fort', leisure: 'nature_reserve', wikidata: 'Q574345' } },
  { type: 'node', id: 9004, lat: 26.0210, lon: 76.5040, tags: { name: 'Padam Talao & Jogi Mahal', natural: 'water', tourism: 'viewpoint', wikidata: 'Q115869389' } },
  { type: 'node', id: 9005, lat: 26.5775, lon: 93.1711, tags: { name: 'Kaziranga National Park (One-Horned Rhino)', leisure: 'nature_reserve', tourism: 'attraction', wikidata: 'Q192661' } },
  { type: 'node', id: 9006, lat: 9.4679, lon: 77.1428, tags: { name: 'Periyar Tiger Reserve & Lake', leisure: 'nature_reserve', natural: 'water', wikidata: 'Q1435272' } },
  { type: 'node', id: 9007, lat: 23.6872, lon: 81.0287, tags: { name: 'Bandhavgarh National Park & Tala Zone', leisure: 'nature_reserve', historic: 'fort', wikidata: 'Q806307' } },

  // ----------------------------------------------------
  // HAMPI & KHAJURAHO
  // ----------------------------------------------------
  { type: 'node', id: 10001, lat: 15.3350, lon: 76.4600, tags: { name: 'Virupaksha Temple', amenity: 'place_of_worship', historic: 'monument', wikidata: 'Q7934898' } },
  { type: 'node', id: 10002, lat: 15.3370, lon: 76.4780, tags: { name: 'Vijaya Vittala Temple & Stone Chariot', historic: 'monument', tourism: 'attraction', wikidata: 'Q2574044' } },
  { type: 'node', id: 10003, lat: 24.8530, lon: 79.9197, tags: { name: 'Kandariya Mahadeva Temple', historic: 'monument', amenity: 'place_of_worship', wikidata: 'Q1723707' } },
  { type: 'node', id: 10004, lat: 24.8519, lon: 79.9217, tags: { name: 'Lakshmana Temple', historic: 'monument', tourism: 'attraction', wikidata: 'Q6479905' } },

  // ----------------------------------------------------
  // GOKARNA & PONDICHERRY
  // ----------------------------------------------------
  { type: 'node', id: 11001, lat: 14.5434, lon: 74.3168, tags: { name: 'Mahabaleshwar Temple, Gokarna', amenity: 'place_of_worship', historic: 'monument', wikidata: 'Q6732958' } },
  { type: 'node', id: 11002, lat: 14.5208, lon: 74.3175, tags: { name: 'Om Beach & Kudle Beach', natural: 'beach', tourism: 'attraction', wikidata: 'Q11797825' } },
  { type: 'node', id: 11003, lat: 11.9338, lon: 79.8359, tags: { name: 'Promenade Beach & French Quarter', tourism: 'viewpoint', natural: 'beach', wikidata: 'Q7249929' } },
  { type: 'node', id: 11004, lat: 12.0070, lon: 79.8107, tags: { name: 'Matrimandir, Auroville', amenity: 'place_of_worship', tourism: 'attraction', wikidata: 'Q1668277' } },

  // ----------------------------------------------------
  // MIXED (MANALI, LEH, RISHIKESH, MUNNAR, DARJEELING)
  // ----------------------------------------------------
  { type: 'node', id: 12001, lat: 32.2478, lon: 77.1818, tags: { name: 'Hadimba Temple', amenity: 'place_of_worship', historic: 'monument', wikidata: 'Q5637682' } },
  { type: 'node', id: 12002, lat: 32.3167, lon: 77.1500, tags: { name: 'Solang Valley & Anjani Mahadev', natural: 'peak', tourism: 'attraction', wikidata: 'Q7557106' } },
  { type: 'node', id: 12003, lat: 34.1642, lon: 77.5848, tags: { name: 'Leh Palace', historic: 'castle', tourism: 'attraction', wikidata: 'Q2603845' } },
  { type: 'node', id: 12004, lat: 34.1711, lon: 77.5756, tags: { name: 'Shanti Stupa, Ladakh', historic: 'monument', tourism: 'viewpoint', wikidata: 'Q7489069' } },
  { type: 'node', id: 12005, lat: 34.0531, lon: 77.6667, tags: { name: 'Thiksey Monastery', historic: 'monument', amenity: 'place_of_worship', wikidata: 'Q1570776' } },
  { type: 'node', id: 12006, lat: 30.1235, lon: 78.3283, tags: { name: 'Laxman Jhula & Ganga Ghats', historic: 'monument', tourism: 'viewpoint', wikidata: 'Q6503254' } },
  { type: 'node', id: 12007, lat: 30.1189, lon: 78.3150, tags: { name: 'Ram Jhula & Parmarth Niketan', historic: 'monument', tourism: 'attraction', wikidata: 'Q7288506' } },
  { type: 'node', id: 12008, lat: 10.0889, lon: 77.0595, tags: { name: 'Eravikulam National Park & Tea Museum', leisure: 'nature_reserve', tourism: 'attraction', wikidata: 'Q1349586' } },
  { type: 'node', id: 12009, lat: 27.0410, lon: 88.2663, tags: { name: 'Tiger Hill Sunrise & Batasia Loop', tourism: 'viewpoint', natural: 'peak', wikidata: 'Q3181822' } },

  // ----------------------------------------------------
  // GLOBAL CITIES (TOKYO, LONDON, SINGAPORE, NEW YORK, KYOTO, PHUKET)
  // ----------------------------------------------------
  { type: 'node', id: 13001, lat: 35.7148, lon: 139.7967, tags: { name: 'Senso-ji Temple', amenity: 'place_of_worship', historic: 'monument', wikidata: 'Q830172' } },
  { type: 'node', id: 13002, lat: 35.7100, lon: 139.8107, tags: { name: 'Tokyo Skytree', tourism: 'attraction', wikidata: 'Q182109' } },
  { type: 'node', id: 13003, lat: 34.9671, lon: 135.7727, tags: { name: 'Fushimi Inari-taisha', amenity: 'place_of_worship', historic: 'monument', wikidata: 'Q715655' } },
  { type: 'node', id: 13004, lat: 35.0394, lon: 135.7292, tags: { name: 'Kinkaku-ji (Golden Pavilion)', amenity: 'place_of_worship', historic: 'monument', wikidata: 'Q208493' } },
  { type: 'node', id: 13005, lat: 51.5007, lon: -0.1246, tags: { name: 'Big Ben & Houses of Parliament', historic: 'monument', tourism: 'attraction', wikidata: 'Q41225' } },
  { type: 'node', id: 13006, lat: 51.5081, lon: -0.0759, tags: { name: 'Tower of London', historic: 'castle', tourism: 'attraction', wikidata: 'Q62378' } },
  { type: 'node', id: 13007, lat: 1.2816, lon: 103.8636, tags: { name: 'Gardens by the Bay', tourism: 'attraction', leisure: 'park', wikidata: 'Q2608442' } },
  { type: 'node', id: 13008, lat: 1.2868, lon: 103.8545, tags: { name: 'Merlion Park & Marina Bay', tourism: 'viewpoint', historic: 'monument', wikidata: 'Q180746' } },
  { type: 'node', id: 13009, lat: 40.7851, lon: -73.9683, tags: { name: 'Central Park', leisure: 'park', tourism: 'attraction', wikidata: 'Q160409' } },
  { type: 'node', id: 13010, lat: 40.6892, lon: -74.0445, tags: { name: 'Statue of Liberty', historic: 'monument', tourism: 'attraction', wikidata: 'Q9202' } },
  { type: 'node', id: 13011, lat: 7.8278, lon: 98.3129, tags: { name: 'Big Buddha of Phuket', amenity: 'place_of_worship', historic: 'monument', wikidata: 'Q3524672' } },
  { type: 'node', id: 13012, lat: 7.7594, lon: 98.3039, tags: { name: 'Promthep Cape Sunset', tourism: 'viewpoint', natural: 'cape', wikidata: 'Q11797825' } }
];
