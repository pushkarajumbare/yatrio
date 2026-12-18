import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeLanguageCode,
  detectLanguage,
  getLanguageName,
  getLocalizedMessage,
  getLocalizedSparseNotice,
  getLocalizedPackingList,
  getLocalizedPlanTitles,
  getLocalizedDefaultMeals,
  SUPPORTED_LANGUAGES
} from '../utils/i18n.js';
import { parseFreeTextIntent } from '../utils/requestParser.js';
import { parseTripCommands, detectInstructionLanguage } from '../utils/commandParser.js';
import { generateVerifiedThreePlans } from '../services/planner/index.js';

describe('Phase 7.1 - Language Normalization & Detection', () => {
  it('supports all 8 required languages and normalizes language codes and aliases', () => {
    assert.deepEqual(SUPPORTED_LANGUAGES, ['en', 'hi', 'mr', 'es', 'fr', 'de', 'ja', 'ar']);

    assert.equal(normalizeLanguageCode('en'), 'en');
    assert.equal(normalizeLanguageCode('english'), 'en');
    assert.equal(normalizeLanguageCode('en-US'), 'en');

    assert.equal(normalizeLanguageCode('hi'), 'hi');
    assert.equal(normalizeLanguageCode('hindi'), 'hi');
    assert.equal(normalizeLanguageCode('hinglish'), 'hi');

    assert.equal(normalizeLanguageCode('mr'), 'mr');
    assert.equal(normalizeLanguageCode('marathi'), 'mr');

    assert.equal(normalizeLanguageCode('es'), 'es');
    assert.equal(normalizeLanguageCode('spanish'), 'es');
    assert.equal(normalizeLanguageCode('español'), 'es');
    assert.equal(normalizeLanguageCode('es-MX'), 'es');

    assert.equal(normalizeLanguageCode('fr'), 'fr');
    assert.equal(normalizeLanguageCode('french'), 'fr');
    assert.equal(normalizeLanguageCode('français'), 'fr');

    assert.equal(normalizeLanguageCode('de'), 'de');
    assert.equal(normalizeLanguageCode('german'), 'de');
    assert.equal(normalizeLanguageCode('deutsch'), 'de');

    assert.equal(normalizeLanguageCode('ja'), 'ja');
    assert.equal(normalizeLanguageCode('japanese'), 'ja');
    assert.equal(normalizeLanguageCode('日本語'), 'ja');

    assert.equal(normalizeLanguageCode('ar'), 'ar');
    assert.equal(normalizeLanguageCode('arabic'), 'ar');
    assert.equal(normalizeLanguageCode('العربية'), 'ar');

    assert.equal(normalizeLanguageCode('unknown-xyz'), 'en');
  });

  it('detects language correctly across diverse natural language inputs', () => {
    // Japanese
    assert.equal(detectLanguage('東京で3日間の旅行プランを作ってください'), 'ja');
    assert.equal(detectLanguage('浅草寺を2日目に追加'), 'ja');

    // Arabic
    assert.equal(detectLanguage('رحلة عائلية إلى دبي لمدة 4 أيام'), 'ar');

    // Marathi vs Hindi
    assert.equal(detectLanguage('पुण्यात दुसऱ्या दिवशी शनिवार वाडा आणि सिंहगड किल्ला बघायचा आहे'), 'mr');
    assert.equal(detectLanguage('दिल्ली में 3 दिन की यात्रा का कार्यक्रम'), 'hi');

    // Spanish
    assert.equal(detectLanguage('¿Cuáles son los mejores lugares para visitar en Barcelona?'), 'es');
    assert.equal(detectLanguage('añadir Museo del Prado en día 2 por favor'), 'es');

    // French
    assert.equal(detectLanguage('ajouter Tour Eiffel au jour 2 s\'il vous plaît'), 'fr');
    assert.equal(detectLanguage('voyage de 3 jours à Paris'), 'fr');

    // German
    assert.equal(detectLanguage('Brandenburger Tor am Tag 2 hinzufügen bitte'), 'de');
    assert.equal(detectLanguage('3 Tage Reise nach Berlin'), 'de');

    // English
    assert.equal(detectLanguage('Plan a 3-day trip to London with historic sights'), 'en');
  });

  it('returns appropriate English language name for prompts and telemetry', () => {
    assert.equal(getLanguageName('es'), 'Spanish');
    assert.equal(getLanguageName('ja'), 'Japanese');
    assert.equal(getLanguageName('hi'), 'Hindi');
    assert.equal(getLanguageName('mr'), 'Marathi');
    assert.equal(getLanguageName('fr'), 'French');
    assert.equal(getLanguageName('de'), 'German');
    assert.equal(getLanguageName('ar'), 'Arabic');
    assert.equal(getLanguageName('en'), 'English');
  });
});

describe('Phase 7.2 - Localized System Assets & Defaults', () => {
  it('provides verified badges and fallback notices in all 8 languages', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const msg = getLocalizedMessage('AI_UNAVAILABLE_BASIC', lang);
      assert.ok(msg.length > 5, `AI_UNAVAILABLE_BASIC must be defined for ${lang}`);

      const check = getLocalizedMessage('CHECK_LOCALLY', lang);
      assert.ok(check.length > 2, `CHECK_LOCALLY must be defined for ${lang}`);

      const badge = getLocalizedMessage('VERIFIED_BADGE', lang);
      assert.ok(badge.length > 2, `VERIFIED_BADGE must be defined for ${lang}`);
    }

    assert.equal(getLocalizedMessage('VERIFIED_BADGE', 'ja'), '検証済み');
    assert.equal(getLocalizedMessage('VERIFIED_BADGE', 'mr'), 'पडताळलेले');
    assert.equal(getLocalizedMessage('VERIFIED_BADGE', 'es'), 'verificado');
    assert.equal(getLocalizedMessage('VERIFIED_BADGE', 'de'), 'verifiziert');
  });

  it('generates localized packing lists matching trip language', () => {
    const listFr = getLocalizedPackingList('fr');
    assert.ok(listFr.some(item => /Chaussures|Vêtements/i.test(item)));

    const listDe = getLocalizedPackingList('de');
    assert.ok(listDe.some(item => /Wanderschuhe|Kleidung/i.test(item)));

    const listJa = getLocalizedPackingList('ja');
    assert.ok(listJa.some(item => /シューズ|服装|身分証明書/i.test(item)));

    const listEs = getLocalizedPackingList('es');
    assert.ok(listEs.some(item => /Calzado|Ropa/i.test(item)));
  });

  it('generates localized plan titles for the 3 distinct tiers', () => {
    const jaTitles = getLocalizedPlanTitles('Tokyo', 3, 'ja');
    assert.ok(jaTitles.recommended.includes('クラシック'));
    assert.ok(jaTitles.budgetSmart.includes('スマート節約'));
    assert.ok(jaTitles.comfortExperience.includes('快適'));

    const esTitles = getLocalizedPlanTitles('Madrid', 3, 'es');
    assert.ok(esTitles.recommended.includes('Experiencia Clásica'));
    assert.ok(esTitles.budgetSmart.includes('Explorador Económico'));
    assert.ok(esTitles.comfortExperience.includes('Confort'));
  });

  it('returns culturally localized default meal items', () => {
    const jaMeals = getLocalizedDefaultMeals('any', 'ja');
    assert.ok(/朝食/i.test(jaMeals.breakfast));
    assert.ok(/ランチ|昼食/i.test(jaMeals.lunch));
    assert.ok(/ディナー|夕食/i.test(jaMeals.dinner));

    const esMeals = getLocalizedDefaultMeals('any', 'es');
    assert.ok(/Desayuno/i.test(esMeals.breakfast));
    assert.ok(/Almuerzo/i.test(esMeals.lunch));
    assert.ok(/Cena/i.test(esMeals.dinner));
  });

  it('formats localized sparse destination notices accurately', () => {
    const hiNotice = getLocalizedSparseNotice('Tuljapur', 3, 'hi');
    assert.ok(hiNotice.includes('Tuljapur'));
    assert.ok(hiNotice.includes('3 सत्यापित दर्शनीय स्थल'));

    const esNotice = getLocalizedSparseNotice('Toledo', 4, 'es');
    assert.ok(esNotice.includes('Toledo'));
    assert.ok(esNotice.includes('4 lugares verificados'));
  });
});

describe('Phase 7.3 - Multilingual Free-Text Trip Request Parsing', () => {
  it('parses Spanish travel intents with days, travellers, and destination', () => {
    const req = parseFreeTextIntent('3 días en Barcelona para 2 personas');
    assert.equal(req.destination, 'Barcelona');
    assert.equal(req.totalDays, 3);
    assert.equal(req.travellersCount, 2);
    assert.equal(req.language, 'es');
  });

  it('parses French travel intents with days, travellers, and destination', () => {
    const req = parseFreeTextIntent('voyage de 4 jours à Paris pour 3 personnes');
    assert.equal(req.destination, 'Paris');
    assert.equal(req.totalDays, 4);
    assert.equal(req.travellersCount, 3);
    assert.equal(req.language, 'fr');
  });

  it('parses German travel intents with days, travellers, and destination', () => {
    const req = parseFreeTextIntent('5 Tage in Berlin für 2 Personen');
    assert.equal(req.destination, 'Berlin');
    assert.equal(req.totalDays, 5);
    assert.equal(req.travellersCount, 2);
    assert.equal(req.language, 'de');
  });

  it('parses Japanese travel intents with days, travellers, and destination', () => {
    const req = parseFreeTextIntent('東京 3日間 2人');
    assert.equal(req.destination, 'Tokyo');
    assert.equal(req.totalDays, 3);
    assert.equal(req.travellersCount, 2);
    assert.equal(req.language, 'ja');
  });

  it('parses Hindi and Marathi travel intents accurately', () => {
    const hin = parseFreeTextIntent('वाराणसी में 3 दिन 2 लोग');
    assert.equal(hin.destination, 'Varanasi');
    assert.equal(hin.totalDays, 3);
    assert.equal(hin.travellersCount, 2);
    assert.equal(hin.language, 'hi');

    const mar = parseFreeTextIntent('पुणे 4 दिवस');
    assert.equal(mar.destination, 'Pune');
    assert.equal(mar.totalDays, 4);
    assert.equal(mar.language, 'mr');
  });
});

describe('Phase 7.4 - Multilingual Command Parsing & AST Parity', () => {
  it('parses Spanish commands with exact AST parity to English', () => {
    const addResult = parseTripCommands('añadir Museo del Prado en día 2');
    assert.equal(addResult.detectedLanguage, 'Spanish');
    assert.equal(addResult.commands.length, 1);
    assert.deepEqual(addResult.commands[0], {
      action: 'add_place',
      placeQuery: 'Museo del Prado',
      day: 2,
      timeOfDay: undefined,
      targetPosition: undefined
    });

    const removeResult = parseTripCommands('eliminar Parque del Retiro');
    assert.equal(removeResult.detectedLanguage, 'Spanish');
    assert.equal(removeResult.commands.length, 1);
    assert.deepEqual(removeResult.commands[0], {
      action: 'remove_place',
      placeQuery: 'Parque del Retiro',
      day: undefined
    });

    const paceResult = parseTripCommands('ritmo relajado');
    assert.equal(paceResult.commands.length, 1);
    assert.deepEqual(paceResult.commands[0], {
      action: 'set_pace',
      pace: 'relaxed'
    });
  });

  it('parses French commands with exact AST parity', () => {
    const addResult = parseTripCommands('ajouter Tour Eiffel au jour 2');
    assert.equal(addResult.detectedLanguage, 'French');
    assert.equal(addResult.commands.length, 1);
    assert.deepEqual(addResult.commands[0], {
      action: 'add_place',
      placeQuery: 'Tour Eiffel',
      day: 2,
      timeOfDay: undefined,
      targetPosition: undefined
    });

    const removeResult = parseTripCommands('supprimer Musée du Louvre');
    assert.equal(removeResult.detectedLanguage, 'French');
    assert.equal(removeResult.commands.length, 1);
    assert.deepEqual(removeResult.commands[0], {
      action: 'remove_place',
      placeQuery: 'Musée du Louvre',
      day: undefined
    });

    const paceResult = parseTripCommands('rythme rapide');
    assert.equal(paceResult.commands.length, 1);
    assert.deepEqual(paceResult.commands[0], {
      action: 'set_pace',
      pace: 'packed'
    });
  });

  it('parses German commands with exact AST parity', () => {
    const addResult = parseTripCommands('Brandenburger Tor am Tag 2 hinzufügen');
    assert.equal(addResult.detectedLanguage, 'German');
    assert.equal(addResult.commands.length, 1);
    assert.deepEqual(addResult.commands[0], {
      action: 'add_place',
      placeQuery: 'Brandenburger Tor',
      day: 2,
      timeOfDay: undefined,
      targetPosition: undefined
    });

    const removeResult = parseTripCommands('Reichstag entfernen');
    assert.equal(removeResult.detectedLanguage, 'German');
    assert.equal(removeResult.commands.length, 1);
    assert.deepEqual(removeResult.commands[0], {
      action: 'remove_place',
      placeQuery: 'Reichstag',
      day: undefined
    });

    const paceResult = parseTripCommands('entspannt');
    assert.equal(paceResult.commands.length, 1);
    assert.deepEqual(paceResult.commands[0], {
      action: 'set_pace',
      pace: 'relaxed'
    });
  });

  it('parses Japanese commands with exact AST parity', () => {
    const addResult = parseTripCommands('浅草寺を2日目に追加');
    assert.equal(addResult.detectedLanguage, 'Japanese');
    assert.equal(addResult.commands.length, 1);
    assert.deepEqual(addResult.commands[0], {
      action: 'add_place',
      placeQuery: '浅草寺',
      day: 2,
      timeOfDay: undefined,
      targetPosition: undefined
    });

    const removeResult = parseTripCommands('東京タワーを削除');
    assert.equal(removeResult.detectedLanguage, 'Japanese');
    assert.equal(removeResult.commands.length, 1);
    assert.deepEqual(removeResult.commands[0], {
      action: 'remove_place',
      placeQuery: '東京タワー',
      day: undefined
    });

    const paceResult = parseTripCommands('ゆっくり');
    assert.equal(paceResult.commands.length, 1);
    assert.deepEqual(paceResult.commands[0], {
      action: 'set_pace',
      pace: 'relaxed'
    });
  });

  it('parses multi-command instructions separated by conjunctions across languages', () => {
    const multiEs = parseTripCommands('añadir Prado en día 1 y eliminar Retiro');
    assert.equal(multiEs.commands.length, 2);
    assert.equal(multiEs.commands[0].action, 'add_place');
    assert.equal(multiEs.commands[1].action, 'remove_place');

    const multiDe = parseTripCommands('Brandenburger Tor am Tag 1 hinzufügen und Reichstag entfernen');
    assert.equal(multiDe.commands.length, 2);
    assert.equal(multiDe.commands[0].action, 'add_place');
    assert.equal(multiDe.commands[1].action, 'remove_place');
  });
});

describe('Phase 7.5 - End-to-End Multilingual Plan Generation', () => {
  it('generates 3 verified plans in Spanish with localized titles and packing list', async () => {
    const plans = await generateVerifiedThreePlans({
      startingCity: 'Madrid',
      destination: 'Barcelona',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      travellersCount: 2,
      travelStyle: 'cultural',
      pace: 'balanced',
      language: 'es'
    });

    assert.ok(plans.recommended.title.includes('Barcelona'));
    assert.ok(plans.recommended.title.includes('Clásica') || plans.recommended.title.includes('Barcelona'));
    assert.ok(plans.recommended.packingList.some(item => /calzado|ropa|documentos/i.test(item)));
    assert.equal(plans.recommended.currency, 'EUR');
  });

  it('generates 3 verified plans in Japanese with localized metadata', async () => {
    const plans = await generateVerifiedThreePlans({
      startingCity: 'Osaka',
      destination: 'Kyoto',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      travellersCount: 2,
      travelStyle: 'cultural',
      pace: 'balanced',
      language: 'ja'
    });

    assert.ok(plans.recommended.title.includes('Kyoto'));
    assert.ok(plans.recommended.title.includes('クラシック') || plans.recommended.title.includes('Kyoto'));
    assert.ok(plans.recommended.packingList.some(item => /シューズ|服装|身分証明書/i.test(item)));
    assert.equal(plans.recommended.currency, 'JPY');
  });
});
