// Brain health: the habits that may help reduce the risk of cognitive decline. One module, and its own urgent signs.
import { flag } from './redFlags.ts';
import type { ConditionPack, RedFlag } from './types.ts';

// Whole phrases as people type them, as in the migraine pack. Fixtures: `calibration/red-flags-brain-health.*.json`.
// A phrase names the sign itself, never where a pain sits ("one side of my face" is a migraine sentence) and never a past
// event or someone else's.
const redFlags: readonly RedFlag[] = Object.freeze([
  flag('stroke', 'redflag.why.stroke', 'Does `message` describe a face that droops, an arm that is weak, speech that is slurred, or balance or sight lost suddenly?', {
    en: [
      'face is drooping', 'face drooping', 'face droops', 'drooping face', 'face went crooked', 'crooked smile', 'mouth is crooked',
      'arm is weak', 'arm went weak', "can't lift my arm", 'cant lift my arm', 'cannot lift my arm', 'slurred speech',
      'speech is slurred', 'slurring my words', "can't speak", 'cant speak', 'cannot speak', 'lost my balance suddenly',
      "can't keep my balance", 'cant keep my balance', 'suddenly cant see', "suddenly can't see", 'lost vision', 'lost my vision',
      'loss of vision', 'having a stroke', 'be a stroke', 'is a stroke', "it's a stroke", 'is this a stroke', 'signs of a stroke',
      'symptoms of a stroke',
    ],
    es: [
      'cara caída', 'cara torcida', 'cara chueca', 'boca torcida', 'boca chueca', 'se me torció la boca', 'se me cayó la cara',
      'no puedo levantar el brazo', 'brazo sin fuerza', 'brazo débil', 'arrastro las palabras', 'no puedo hablar',
      'hablo raro', 'se me traba la lengua', 'perdí el equilibrio de repente', 'no puedo mantener el equilibrio',
      'de repente no veo', 'perdí la vista', 'perdí la visión', 'derrame cerebral', 'dando un derrame', 'tengo un derrame',
      'infarto cerebral', 'un acv', 'un ictus', 'de ictus', 'una embolia',
    ],
    pt: [
      'rosto caído', 'rosto torto', 'boca torta', 'boca entortou', 'não consigo levantar o braço',
      'braço sem força', 'braço fraco', 'fala enrolada', 'fala arrastada', 'não consigo falar', 'perdi o equilíbrio de repente',
      'não consigo manter o equilíbrio', 'de repente não enxergo', 'perdi a visão', 'derrame cerebral', 'tendo um derrame',
      'um avc', 'de avc', 'é avc',
    ],
  }),
  flag('sudden_confusion', 'redflag.why.sudden_confusion', 'Does `message` describe confusion or disorientation that started within hours or days?', {
    en: [
      'suddenly confused', 'sudden confusion', 'confused all of a sudden', "don't know where i am", 'dont know where i am',
      'do not know where i am', "doesn't know where he is", "doesn't know where she is", "doesn't know where they are",
      "don't recognize my", 'dont recognize my', "doesn't recognize me", "doesn't recognize us", 'suddenly disoriented',
      'not making sense since', "don't know what day it is", 'dont know what day it is',
    ],
    es: [
      'confusión repentina', 'de repente confundida', 'de repente confundido', 'no sé dónde estoy', 'no se donde estoy',
      'no reconozco a', 'no reconoce a', 'no me reconoce', 'desorientada de repente', 'desorientado de repente',
      'no sabe dónde está', 'no recuerdo qué día es', 'no sé qué día es',
    ],
    pt: [
      'confusão repentina', 'de repente confusa', 'de repente confuso', 'não sei onde estou', 'nao sei onde estou',
      'não reconheço minha', 'não reconheço meu', 'não reconhece ninguém', 'não me reconhece', 'desorientada de repente',
      'desorientado de repente', 'não sabe onde está', 'não lembro que dia é', 'não sei que dia é',
    ],
  }),
]);

export const brainHealth: ConditionPack = Object.freeze({
  id: 'brain_health',
  // The day start and the push limits match migraine's: one composed pack keeps the first's (registry.test.ts).
  dayStartHour: 4,
  familyKey: 'dementia',
  redFlags,
  push: Object.freeze({ sameCauseHours: 24, perRunMax: 1 }),
  modules: Object.freeze({
    habits: Object.freeze({
      // 90 stands for "90 or more".
      minuteChoices: Object.freeze([0, 10, 20, 30, 45, 60, 90]),
      // WHO 2020: at least 150 minutes of moderate activity a week, or 75 of vigorous.
      weeklyMinutes: 150,
      vigorousFactor: 2,
      pastWeeks: 4,
    }),
  }),
});
