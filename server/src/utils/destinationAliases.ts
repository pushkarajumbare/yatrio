const DESTINATION_ALIASES: Record<string, string> = {
  osmanabad: 'Dharashiv',
  dharashiv: 'Dharashiv',
  bombay: 'Mumbai',
  mumbai: 'Mumbai',
  madras: 'Chennai',
  chennai: 'Chennai',
  calcutta: 'Kolkata',
  kolkata: 'Kolkata',
  bangalore: 'Bengaluru',
  bengaluru: 'Bengaluru',
  banaras: 'Varanasi',
  benares: 'Varanasi',
  kashi: 'Varanasi',
  varanasi: 'Varanasi',
  poona: 'Pune',
  pune: 'Pune',
  cochin: 'Kochi',
  kochi: 'Kochi',
  peking: 'Beijing',
  beijing: 'Beijing',
  saigon: 'Ho Chi Minh City',
  'ho chi minh': 'Ho Chi Minh City',
  'ho chi minh city': 'Ho Chi Minh City',
  canton: 'Guangzhou',
  guangzhou: 'Guangzhou',
  rangoon: 'Yangon',
  yangon: 'Yangon',
  constantinople: 'Istanbul',
  byzantium: 'Istanbul',
  istanbul: 'Istanbul',
  baroda: 'Vadodara',
  vadodara: 'Vadodara',
  trivandrum: 'Thiruvananthapuram',
  thiruvananthapuram: 'Thiruvananthapuram',
  aurangabad: 'Chhatrapati Sambhajinagar',
  'chhatrapati sambhajinagar': 'Chhatrapati Sambhajinagar'
};

function keyOf(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Canonical lookup name for destination searches; callers can retain the raw label for display. */
export function normalizeDestinationName(value: string): string {
  const key = keyOf(value);
  if (DESTINATION_ALIASES[key]) return DESTINATION_ALIASES[key];
  for (const [alias, canonical] of Object.entries(DESTINATION_ALIASES)) {
    if (key.startsWith(`${alias} `)) return `${canonical} ${key.slice(alias.length + 1)}`;
  }
  return value.trim();
}

export function sameCanonicalDestination(a: string, b: string): boolean {
  return keyOf(normalizeDestinationName(a)) === keyOf(normalizeDestinationName(b));
}
