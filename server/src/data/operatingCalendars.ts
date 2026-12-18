export interface OperatingCalendarRule {
  placeKeywords: string[];
  weeklyClosingDays: number[]; // 0 = Sunday, 1 = Monday, ..., 5 = Friday, 6 = Saturday
  seasonalClosures?: Array<{ startMonth: number; endMonth: number; reason: string }>;
  requiresAdvanceBooking?: boolean;
  bookingNote?: string;
}

export const OPERATING_CALENDAR_RULES: OperatingCalendarRule[] = [
  {
    placeKeywords: ['taj mahal', 'taj'],
    weeklyClosingDays: [5], // Closed every Friday for prayers
    requiresAdvanceBooking: true,
    bookingNote: 'Taj Mahal entry tickets must be booked online in advance via ASI portal (closed Fridays).'
  },
  {
    placeKeywords: ['red fort', 'lal qila'],
    weeklyClosingDays: [1], // Closed Mondays
    requiresAdvanceBooking: true,
    bookingNote: 'Red Fort is closed on Mondays; online ticketing recommended.'
  },
  {
    placeKeywords: ['national museum', 'prince of wales', 'csmvs', 'indian museum', 'salan jung museum'],
    weeklyClosingDays: [1], // Most major Indian government museums closed Mondays
    bookingNote: 'Museum closed on Mondays and national holidays.'
  },
  {
    placeKeywords: ['corbett', 'dhikala', 'bijrani'],
    weeklyClosingDays: [],
    seasonalClosures: [
      {
        startMonth: 7,
        endMonth: 9,
        reason: 'Corbett core zones (Dhikala/Bijrani) closed during monsoon season (July-September).'
      }
    ],
    requiresAdvanceBooking: true,
    bookingNote: 'Safari permits open 45 days in advance via official Uttarakhand forest portal.'
  },
  {
    placeKeywords: ['ranthambore', 'ranthambhore'],
    weeklyClosingDays: [],
    seasonalClosures: [
      {
        startMonth: 7,
        endMonth: 9,
        reason: 'Ranthambore Core zones 1-5 closed during monsoon (July-September).'
      }
    ],
    requiresAdvanceBooking: true,
    bookingNote: 'Safari vehicles must be booked 90 days in advance.'
  },
  {
    placeKeywords: ['valley of flowers'],
    weeklyClosingDays: [],
    seasonalClosures: [
      {
        startMonth: 10,
        endMonth: 6,
        reason: 'Valley of Flowers National Park strictly closed from October to June due to heavy winter snow.'
      }
    ]
  },
  {
    placeKeywords: ['chadar trek', 'chadar'],
    weeklyClosingDays: [],
    seasonalClosures: [
      {
        startMonth: 3,
        endMonth: 12,
        reason: 'Chadar trek route accessible ONLY January to mid-February when river is frozen.'
      }
    ]
  },
  {
    placeKeywords: ['ahar museum', 'ahar archaeological museum'],
    weeklyClosingDays: [1],
    bookingNote: 'Museum wing typically closes Mondays and state holidays; Ahar Royal Cenotaph courtyard generally remains accessible.'
  },
  {
    placeKeywords: ['bagore ki haveli', 'dharohar'],
    weeklyClosingDays: [],
    bookingNote: 'Daytime museum entry and the 7:00 PM Dharohar Folk Dance Show require separate counter tickets.'
  },
  {
    placeKeywords: ['sajjangarh', 'monsoon palace'],
    weeklyClosingDays: [],
    bookingNote: 'Sanctuary gate entry and uphill shared safari jeep transfer are charged separately; entry closes prior to sunset.'
  },
  {
    placeKeywords: ['bhartiya lok kala mandal'],
    weeklyClosingDays: [],
    bookingNote: 'Verify daily kathputli puppet performance showtimes separately at the museum desk.'
  }
];

/**
 * Checks if a place is open on a given date (0 = Sunday, 1 = Monday, etc.)
 */
export function checkOperatingSchedule(
  placeName: string,
  date: Date
): { isOpen: boolean; reason?: string; bookingNote?: string } {
  const dayOfWeek = date.getDay();
  const month = date.getMonth() + 1; // 1-12
  const lowerName = placeName.toLowerCase();

  for (const rule of OPERATING_CALENDAR_RULES) {
    if (rule.placeKeywords.some(kw => lowerName.includes(kw))) {
      // Check weekly closing day
      if (rule.weeklyClosingDays.includes(dayOfWeek)) {
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        return {
          isOpen: false,
          reason: `${placeName} is closed every ${days[dayOfWeek]}.`,
          bookingNote: rule.bookingNote
        };
      }

      // Check seasonal closures
      if (rule.seasonalClosures) {
        for (const sc of rule.seasonalClosures) {
          if (sc.startMonth <= sc.endMonth) {
            if (month >= sc.startMonth && month <= sc.endMonth) {
              return { isOpen: false, reason: sc.reason, bookingNote: rule.bookingNote };
            }
          } else {
            // Wraps around new year (e.g. October to June)
            if (month >= sc.startMonth || month <= sc.endMonth) {
              return { isOpen: false, reason: sc.reason, bookingNote: rule.bookingNote };
            }
          }
        }
      }

      return { isOpen: true, bookingNote: rule.bookingNote };
    }
  }

  return { isOpen: true };
}
