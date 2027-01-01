// The care record: difficult moments a trusted contact writes in a person's record. One module, the person's own crisis
// flag in the core, and the signs for someone who accompanies as the module's setting, never as core flags.
import { flag, sign } from './redFlags.ts';
import type { CatalogItem, ConditionPack, RecordSign, RedFlag } from './types.ts';

const items = (prefix: string, keys: readonly string[]): readonly CatalogItem[] =>
  Object.freeze(keys.map((key) => Object.freeze({ key, labelKey: `${prefix}.${key}` })));

// The reader's own thoughts, in the first person. A recent diagnosis raises the short-term risk (Lancet Commission 2024).
// Whole phrases as people type them; a hyperbole about pain ("this headache is killing me") must stay silent.
const redFlags: readonly RedFlag[] = Object.freeze([
  flag('own_crisis', 'redflag.why.own_crisis', 'Does `message` describe thoughts of ending their own life or of harming themselves?', {
    en: [
      'i want to die', 'want to kill myself', 'kill myself', "don't want to live", 'dont want to live', 'do not want to live',
      'better off without me', 'ending my life', 'end my life', 'take my own life', 'hurt myself', 'harm myself', 'suicidal',
      "don't want to be here anymore", 'dont want to be here anymore',
    ],
    es: [
      'quiero morirme', 'quiero morir', 'en matarme', 'quiero matarme', 'voy a matarme', 'ganas de matarme', 'no quiero vivir', 'no quiero seguir viviendo', 'mejor sin mí', 'quitarme la vida',
      'acabar con mi vida', 'hacerme daño', 'suicidarme', 'suicidas', 'suicida',
    ],
    pt: [
      'quero morrer', 'em me matar', 'quero me matar', 'vou me matar', 'vontade de me matar', 'não quero viver', 'não quero mais viver', 'melhor sem mim', 'tirar a minha vida', 'tirar minha vida',
      'acabar com a minha vida', 'me machucar de propósito', 'me suicidar', 'suicidas', 'suicida',
    ],
  }),
]);

// What someone who accompanies writes about another person, in the third person. Sources: NHS "Sudden confusion", NHS
// "Head injury", the 15-minute rule for a person who is missing, and the exceptions in Kales 2015. A miss costs more than a false hit:
// a hit shows the record's urgent help beside the note and blocks nothing.
const recordSigns: readonly RecordSign[] = Object.freeze([
  sign('sudden_change', 'care.sign.sudden_change', {
    en: [
      'suddenly confused', 'sudden confusion', 'confused all of a sudden', 'much worse since yesterday', 'worse overnight',
      "suddenly doesn't recognize", 'suddenly does not recognize', "can't wake her", "can't wake him", "can't wake them",
      'cannot wake her', 'cannot wake him', 'cannot wake them', 'hard to wake', 'suddenly very sleepy',
    ],
    es: [
      'de repente confundida', 'de repente confundido', 'confusión repentina', 'mucho peor desde ayer', 'empeoró de un día para otro',
      'de repente no me reconoce', 'de repente no reconoce', 'no logro despertarla', 'no logro despertarlo', 'no puedo despertarla',
      'no puedo despertarlo', 'no despierta', 'muy dormida de repente', 'muy dormido de repente',
    ],
    pt: [
      'de repente confusa', 'de repente confuso', 'confusão repentina', 'muito pior desde ontem', 'piorou de um dia para o outro',
      'de repente não me reconhece', 'de repente não reconhece', 'não consigo acordá-la', 'não consigo acordá-lo', 'não acorda',
      'muito sonolenta de repente', 'muito sonolento de repente',
    ],
  }),
  sign('fall_head', 'care.sign.fall_head', {
    en: [
      'hit her head', 'hit his head', 'hit their head', 'banged her head', 'banged his head', 'banged their head', 'blow to the head',
      'head injury', 'fell on her head', 'fell on his head',
    ],
    es: ['se golpeó la cabeza', 'se pegó en la cabeza', 'golpe en la cabeza', 'se dio en la cabeza', 'cayó de cabeza'],
    pt: ['bateu a cabeça', 'bateu com a cabeça', 'pancada na cabeça', 'caiu de cabeça'],
  }),
  sign('missing', 'care.sign.missing', {
    en: [
      'is missing', 'went missing', 'gone missing', "can't find her", "can't find him", "can't find them", 'cannot find her',
      'cannot find him', 'cannot find them', 'has not come back', "hasn't come back", 'did not come back', "didn't come back",
    ],
    es: [
      'no aparece', 'no la encuentro', 'no lo encuentro', 'no la encontramos', 'no lo encontramos', 'no ha vuelto', 'no volvió',
      'está desaparecida', 'está desaparecido', 'está perdida', 'está perdido',
    ],
    pt: [
      'não aparece', 'não a encontro', 'não o encontro', 'não encontro ela', 'não encontro ele', 'não a encontramos', 'não o encontramos',
      'não voltou', 'está desaparecida', 'está desaparecido', 'sumiu de casa',
    ],
  }),
  sign('harm_risk', 'care.sign.harm_risk', {
    en: [
      'with a knife', 'has a knife', 'threatened me', 'tried to hurt herself', 'tried to hurt himself', 'tried to hurt themselves',
      'hurt herself', 'hurt himself', 'wants to die', 'kill herself', 'kill himself', 'attacked me',
    ],
    es: [
      'con un cuchillo', 'me amenazó', 'hacerse daño', 'se hizo daño a propósito', 'quiere morir', 'quiere morirse', 'matarse', 'me atacó',
    ],
    pt: ['com uma faca', 'me ameaçou', 'se machucar', 'se machucou de propósito', 'quer morrer', 'se matar', 'me atacou'],
  }),
]);

export const careRecord: ConditionPack = Object.freeze({
  id: 'care_record',
  // The day start and the push limits match migraine's: one composed pack keeps the first's (registry.test.ts).
  dayStartHour: 4,
  familyKey: null,
  redFlags,
  push: Object.freeze({ sameCauseHours: 24, perRunMax: 1 }),
  modules: Object.freeze({
    carelog: Object.freeze({
      // Plain words for what a relative sees, in place of clinical terms; no medicine in any list.
      kinds: items('care.kind', ['restlessness', 'anger', 'repeated_questions', 'walking_off', 'refusing_help', 'seeing_hearing', 'awake_at_night', 'evening_confusion', 'other']),
      before: items('care.before', ['tired', 'hungry_thirsty', 'pain', 'toilet', 'noise_people', 'routine_change', 'left_alone', 'being_helped', 'getting_dark', 'nothing_noticed']),
      helped: items('care.helped', ['calm_voice', 'music', 'walk', 'food_drink', 'toilet', 'rest', 'something_else', 'familiar', 'space', 'nothing']),
      dayParts: items('care.part', ['morning', 'afternoon', 'evening', 'night']),
      lengths: items('care.length', ['under_10', '10_30', '30_60', 'over_60']),
      quietKeys: Object.freeze(['nothing_noticed', 'nothing']),
      noteMax: 280,
      windowDays: 90,
      patterns: Object.freeze({ minMoments: 5, minCount: 3, maxPerGroup: 2 }),
      recordSigns,
      sheet: Object.freeze({
        sleep: items('care.sleep', ['well', 'woke_often', 'hardly_slept']),
        intake: items('care.intake', ['well', 'little', 'almost_nothing']),
        editDays: 7,
      }),
      medications: Object.freeze({
        doseStatus: items('care.dose', ['given', 'not_given', 'refused']),
        nameMax: 60,
        doseTextMax: 60,
        listMax: 30,
        keptMax: 200,
      }),
      summary: Object.freeze({ periods: Object.freeze([30, 90]), topPerGroup: 3 }),
    }),
  }),
});
