/**
 * Yatrio Multilingual Localization Engine (Server)
 * Supports: English ('en'), Hindi ('hi'), Marathi ('mr'), Spanish ('es'), French ('fr'), German ('de'), Japanese ('ja'), Arabic ('ar')
 */

export type SupportedLanguage = 'en' | 'hi' | 'mr' | 'es' | 'fr' | 'de' | 'ja' | 'ar';

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = ['en', 'hi', 'mr', 'es', 'fr', 'de', 'ja', 'ar'];

export const LANGUAGE_NAMES: Record<SupportedLanguage, string> = {
  en: 'English',
  hi: 'Hindi',
  mr: 'Marathi',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  ja: 'Japanese',
  ar: 'Arabic'
};

export const LANGUAGE_NATIVE_NAMES: Record<SupportedLanguage, string> = {
  en: 'English',
  hi: 'हिंदी',
  mr: 'मराठी',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  ja: '日本語',
  ar: 'العربية'
};

/**
 * Normalizes any language input (name, 2-letter code, alias) to a valid SupportedLanguage code.
 */
export function normalizeLanguageCode(lang?: string): SupportedLanguage {
  if (!lang) return 'en';
  const clean = lang.trim().toLowerCase();

  if (clean === 'en' || clean.startsWith('en-') || clean === 'english') return 'en';
  if (clean === 'hi' || clean.startsWith('hi-') || clean === 'hindi' || clean === 'hinglish') return 'hi';
  if (clean === 'mr' || clean.startsWith('mr-') || clean === 'marathi') return 'mr';
  if (clean === 'es' || clean.startsWith('es-') || clean === 'spanish' || clean === 'español') return 'es';
  if (clean === 'fr' || clean.startsWith('fr-') || clean === 'french' || clean === 'français') return 'fr';
  if (clean === 'de' || clean.startsWith('de-') || clean === 'german' || clean === 'deutsch') return 'de';
  if (clean === 'ja' || clean.startsWith('ja-') || clean === 'japanese' || clean === '日本語') return 'ja';
  if (clean === 'ar' || clean.startsWith('ar-') || clean === 'arabic' || clean === 'العربية') return 'ar';

  return 'en';
}

/**
 * Returns full English name for a language (for prompts and logs).
 */
export function getLanguageName(lang?: string): string {
  const code = normalizeLanguageCode(lang);
  return LANGUAGE_NAMES[code];
}

/**
 * Detects the predominant language of instruction or search query text.
 */
export function detectLanguage(text: string): SupportedLanguage {
  if (!text) return 'en';

  // 1. Japanese (Hiragana, Katakana, Kanji)
  if (/[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(text)) {
    return 'ja';
  }

  // 2. Arabic
  if (/[\u0600-\u06FF]/.test(text)) {
    return 'ar';
  }

  // 3. Devanagari: Marathi vs Hindi
  if (/[\u0900-\u097F]/.test(text)) {
    if (/दुसऱ्या|दिवशी|दिवस|किल्ला|आहे|नाही|करा|टाका|जोडा|सकाळी|दुपारी|संध्याकाळी|जेवण|भेट/.test(text)) {
      return 'mr';
    }
    return 'hi';
  }

  // 4. Spanish
  if (/[¿¡]/.test(text) || /\b(?:añadir|agregar|eliminar|quitar|días?|viaje|mañana|tarde|noche|por\s+favor|para|con|visitar)\b/i.test(text)) {
    return 'es';
  }

  // 5. French
  if (/\b(?:ajouter|supprimer|jours?|voyage|matin|après-midi|soir|s'il\s+vous\s+plaît|pour|avec|visiter)\b/i.test(text)) {
    return 'fr';
  }

  // 6. German
  if (/\b(?:hinzufügen|entfernen|tage?|reise|morgen|nachmittag|abend|bitte|für|mit|besuchen)\b/i.test(text)) {
    return 'de';
  }

  return 'en';
}

/**
 * Localized system status messages and badges.
 */
export const LOCALIZED_MESSAGES = {
  AI_UNAVAILABLE_BASIC: {
    en: 'AI unavailable: basic verified plan',
    hi: 'एआई अनुपलब्ध: बुनियादी सत्यापित योजना',
    mr: 'एआय अनुपलब्ध: मूलभूत पडताळलेली योजना',
    es: 'IA no disponible: plan básico verificado',
    fr: 'IA indisponible : plan de base vérifié',
    de: 'KI nicht verfügbar: grundlegender verifizierter Plan',
    ja: 'AIは利用できません: 基本的な検証済みプラン',
    ar: 'الذكاء الاصطناعي غير متوفر: خطة موثقة أساسية'
  },
  CHECK_LOCALLY: {
    en: 'Check locally',
    hi: 'स्थानीय रूप से जांचें',
    mr: 'स्थानिक पातळीवर तपासा',
    es: 'Consultar localmente',
    fr: 'Vérifier sur place',
    de: 'Vor Ort prüfen',
    ja: '現地で確認',
    ar: 'تحقق محلياً'
  },
  VERIFIED_BADGE: {
    en: 'verified',
    hi: 'सत्यापित',
    mr: 'पडताळलेले',
    es: 'verificado',
    fr: 'vérifié',
    de: 'verifiziert',
    ja: '検証済み',
    ar: 'موثق'
  }
} as const;

export function getLocalizedMessage(
  key: keyof typeof LOCALIZED_MESSAGES,
  lang?: string
): string {
  const code = normalizeLanguageCode(lang);
  return LOCALIZED_MESSAGES[key][code] || LOCALIZED_MESSAGES[key].en;
}

export function getLocalizedSparseNotice(destination: string, count: number, lang?: string): string {
  const code = normalizeLanguageCode(lang);
  switch (code) {
    case 'hi':
      return `${destination} में ${count} सत्यापित दर्शनीय स्थल मिले; बाकी दिन आरामदायक गति / नजदीकी दर्शनीय भ्रमण से भरे गए हैं।`;
    case 'mr':
      return `${destination} मध्ये ${count} पडताळलेली प्रेक्षणीय स्थळे आढळली; उर्वरित दिवस निवांत फेरफटका / नजीकच्या सहलीने भरले आहेत.`;
    case 'es':
      return `Se encontraron ${count} lugares verificados en ${destination}; el resto se completó con un ritmo relajado / excursión cercana.`;
    case 'fr':
      return `${count} sites vérifiés trouvés à ${destination} ; le reste complété avec un rythme détendu / excursion à proximité.`;
    case 'de':
      return `${count} verifizierte Sehenswürdigkeiten in ${destination} gefunden; der Rest wurde mit entspanntem Tempo / Ausflug ergänzt.`;
    case 'ja':
      return `${destination}で${count}件の検証済みスポットが見つかりました。残りはゆったりとしたペース／近郊ツアーで構成されています。`;
    case 'ar':
      return `تم العثور على ${count} من المعالم الموثقة في ${destination}؛ وتم ملء الباقي بوتيرة مريحة / رحلة قصيرة قريبة.`;
    case 'en':
    default:
      return `Found ${count} verified sights in ${destination}; filled the rest with a relaxing pace / nearby scenic excursion.`;
  }
}

export function getLocalizedPackingList(lang?: string): string[] {
  const code = normalizeLanguageCode(lang);
  switch (code) {
    case 'hi':
      return [
        'सरकारी फोटो पहचान पत्र और यात्रा दस्तावेज',
        'आरामदायक चलने/ट्रेकिंग के जूते',
        'मौसम के अनुकूल कपड़े',
        'व्यक्तिगत दवाइयां और पानी की बोतल'
      ];
    case 'mr':
      return [
        'शासकीय फोटो ओळखपत्र आणि प्रवास कागदपत्रे',
        'चालण्यासाठी/ट्रेकिंगसाठी आरामदायक पादत्राणे',
        'हवामानानुसार ऋतूमान कपडे',
        'वैयक्तिक औषधे आणि पाण्याची बाटली'
      ];
    case 'es':
      return [
        'Documento de identidad oficial con foto y documentos de viaje',
        'Calzado cómodo para caminar o hacer senderismo',
        'Ropa adecuada para la temporada y el clima',
        'Medicamentos personales y botella de agua'
      ];
    case 'fr':
      return [
        'Pièce d\'identité officielle avec photo et documents de voyage',
        'Chaussures confortables pour la marche ou la randonnée',
        'Vêtements adaptés à la saison et à la météo',
        'Médicaments personnels et bouteille d\'eau'
      ];
    case 'de':
      return [
        'Amtlicher Lichtbildausweis und Reisedokumente',
        'Bequeme Geh- und Wanderschuhe',
        'Wettergerechte Kleidung',
        'Persönliche Medikamente und Trinkflasche'
      ];
    case 'ja':
      return [
        '写真付き身分証明書および旅行書類',
        '歩きやすいウォーキング・ハイキングシューズ',
        '季節や天候に適した服装',
        '常備薬および水分補給ボトル'
      ];
    case 'ar':
      return [
        'بطاقة هوية رسمية ووثائق السفر',
        'أحذية مريحة للمشي أو التنزه',
        'ملابس مناسبة للطقس والموسم',
        'أدوية شخصية وزجاجة ماء'
      ];
    case 'en':
    default:
      return [
        'Government Photo ID & Travel Documents',
        'Comfortable walking/hiking footwear',
        'Weather-appropriate seasonal clothing',
        'Personal medications and hydration pack'
      ];
  }
}

export function getLocalizedPlanTitles(destination: string, totalDays: number, lang?: string): {
  recommended: string;
  budgetSmart: string;
  comfortExperience: string;
} {
  const code = normalizeLanguageCode(lang);
  switch (code) {
    case 'hi':
      return {
        recommended: `${destination} की चयनित अनुभव यात्रा (${totalDays} दिन)`,
        budgetSmart: `स्मार्ट बचत ${destination} अभियान (${totalDays} दिन)`,
        comfortExperience: `आरामदायक और विरासत ${destination} यात्रा (${totalDays} दिन)`
      };
    case 'mr':
      return {
        recommended: `${destination} चा विशेष अनुभव प्रवास (${totalDays} दिवस)`,
        budgetSmart: `स्मार्ट सेव्हर ${destination} मोहीम (${totalDays} दिवस)`,
        comfortExperience: `आरामदायी आणि वारसा ${destination} प्रवास (${totalDays} दिवस)`
      };
    case 'es':
      return {
        recommended: `Experiencia Clásica en ${destination} (${totalDays} Días)`,
        budgetSmart: `Explorador Económico Inteligente en ${destination} (${totalDays} Días)`,
        comfortExperience: `Viaje de Confort y Patrimonio en ${destination} (${totalDays} Días)`
      };
    case 'fr':
      return {
        recommended: `Expérience Classique à ${destination} (${totalDays} Jours)`,
        budgetSmart: `Explorateur Économique Intelligent à ${destination} (${totalDays} Jours)`,
        comfortExperience: `Voyage Confort et Patrimoine à ${destination} (${totalDays} Jours)`
      };
    case 'de':
      return {
        recommended: `Klassisches ${destination} Erlebnis (${totalDays} Tage)`,
        budgetSmart: `Smarter Sparfuchs ${destination} Tour (${totalDays} Tage)`,
        comfortExperience: `Komfort & Kultur ${destination} Reise (${totalDays} Tage)`
      };
    case 'ja':
      return {
        recommended: `${destination} クラシック厳選体験 (${totalDays}日間)`,
        budgetSmart: `${destination} スマート節約プラン (${totalDays}日間)`,
        comfortExperience: `${destination} 快適＆ヘリテージの旅 (${totalDays}日間)`
      };
    case 'ar':
      return {
        recommended: `تجربة ${destination} الكلاسيكية المختارة (${totalDays} أيام)`,
        budgetSmart: `مستكشف التوفير الذكي في ${destination} (${totalDays} أيام)`,
        comfortExperience: `رحلة الراحة والتراث في ${destination} (${totalDays} أيام)`
      };
    case 'en':
    default:
      return {
        recommended: `Curated ${destination} Experience (${totalDays} Days)`,
        budgetSmart: `Smart Saver ${destination} Expedition (${totalDays} Days)`,
        comfortExperience: `Comfort & Heritage ${destination} Journey (${totalDays} Days)`
      };
  }
}

export function getLocalizedDefaultMeals(diet: string = 'any', lang?: string): {
  breakfast: string;
  lunch: string;
  dinner: string;
} {
  const code = normalizeLanguageCode(lang);
  const isVeg = ['vegetarian', 'vegan', 'jain'].includes(diet.toLowerCase());

  switch (code) {
    case 'hi':
      return {
        breakfast: isVeg ? 'पारंपरिक शाकाहारी प्रातःकालीन नाश्ता' : 'प्रामाणिक क्षेत्रीय प्रातःकालीन नाश्ता',
        lunch: isVeg ? 'प्रामाणिक शाकाहारी क्षेत्रीय थाली' : 'पारंपरिक दोपहर का क्षेत्रीय भोजन',
        dinner: isVeg ? 'क्षेत्रीय शाकाहारी शाम का भोजन' : 'स्वादिष्ट क्षेत्रीय रात्रिभोज'
      };
    case 'mr':
      return {
        breakfast: isVeg ? 'पारंपरिक शाकाहारी सकाळचा नाश्ता' : 'अस्सल प्रादेशिक सकाळचा नाश्ता',
        lunch: isVeg ? 'अस्सल शाकाहारी प्रादेशिक थाळी' : 'पारंपरिक दुपारचे प्रादेशिक जेवण',
        dinner: isVeg ? 'प्रादेशिक शाकाहारी रात्रीचे जेवण' : 'निवांत प्रादेशिक संध्याकाळचे जेवण'
      };
    case 'es':
      return {
        breakfast: isVeg ? 'Desayuno vegetariano tradicional' : 'Desayuno regional auténtico',
        lunch: isVeg ? 'Almuerzo vegetariano regional' : 'Especialidades tradicionales de almuerzo',
        dinner: isVeg ? 'Cena vegetariana regional' : 'Cena regional relajada'
      };
    case 'fr':
      return {
        breakfast: isVeg ? 'Petit-déjeuner végétarien traditionnel' : 'Petit-déjeuner régional authentique',
        lunch: isVeg ? 'Déjeuner végétarien régional' : 'Spécialités traditionnelles du midi',
        dinner: isVeg ? 'Dîner végétarien régional' : 'Dîner régional détendu'
      };
    case 'de':
      return {
        breakfast: isVeg ? 'Traditionelles vegetarisches Frühstück' : 'Authentisches regionales Frühstück',
        lunch: isVeg ? 'Regionales vegetarisches Mittagessen' : 'Traditionelle Mittagsspezialitäten',
        dinner: isVeg ? 'Regionales vegetarisches Abendessen' : 'Gemütliches regionales Abendessen'
      };
    case 'ja':
      return {
        breakfast: isVeg ? '伝統的なベジタリアン朝食' : '本格的なご当地朝食',
        lunch: isVeg ? '本格的なご当地ベジタリアンランチ' : '伝統的なご当地ランチ名物',
        dinner: isVeg ? 'ご当地ベジタリアンディナー' : 'ゆったりと楽しむご当地ディナー'
      };
    case 'ar':
      return {
        breakfast: isVeg ? 'إفطار نباتي تقليدي' : 'إفطار إقليمي أصيل',
        lunch: isVeg ? 'غداء نباتي إقليمي' : 'أطباق الغداء الإقليمية التقليدية',
        dinner: isVeg ? 'عشاء نباتي إقليمي' : 'عشاء مسائي إقليمي مريح'
      };
    case 'en':
    default:
      return {
        breakfast: isVeg ? 'Traditional vegetarian morning breakfast' : 'Authentic regional morning breakfast',
        lunch: isVeg ? 'Authentic vegetarian regional thali' : 'Traditional lunch specialties',
        dinner: isVeg ? 'Regional vegetarian dinner delicacies' : 'Relaxed regional evening dinner'
      };
  }
}
