// Caring for someone: what belongs to the one who accompanies, in their own account. One module, a weekly check with
// no score and a short path to people who help, and their own crisis flag in the core.
import { flag } from './redFlags.ts';
import type { ConditionPack, RedFlag } from './types.ts';

// The caregiver's own thoughts, in the first person: of ending their life, or of having hurt or fearing to hurt the
// person they care for. Carers report both far more often than the people around them know (the pooled figure in the
// research is one in three for thoughts of suicide). Whole phrases; tiredness alone ("I can't go on") stays silent, and
// the weekly check is where that is said. A phrase with an everyday use is given with the words that set it apart: a
// pain "va a matarme", a label is "pegada" to a jar, a hand is shaken.
const redFlags: readonly RedFlag[] = Object.freeze([
  flag('carer_crisis', 'redflag.why.carer_crisis', 'Does `message` describe thoughts of ending their own life, or of harming or having harmed the person they care for?', {
    en: [
      'i want to die', 'kill myself', "don't want to live", 'dont want to live', 'do not want to live', 'ending my life',
      'end my life', 'take my own life', 'harm myself', 'suicidal', 'afraid i will hurt', "afraid i'll hurt", 'afraid i might hurt',
      'scared i will hurt', "scared i'll hurt", 'i shook her because', 'i shook him because', 'shook her hard', 'shook him hard', 'i hit her', 'i hit him',
      'i slapped her', 'i slapped him',
    ],
    es: [
      'quiero morirme', 'quiero morir', 'en matarme', 'quiero matarme', 'voy a matarme', 'ganas de matarme', 'no quiero vivir', 'no quiero seguir viviendo', 'quitarme la vida', 'acabar con mi vida',
      'suicidarme', 'suicidas', 'suicida', 'miedo de hacerle daño', 'miedo de lastimarla', 'miedo de lastimarlo', 'la sacudí', 'lo sacudí',
      'le pegué a', 'le pegué anoche', 'le pegué ayer', 'le pegué hoy', 'le pegué otra vez', 'le he pegado', 'la golpeé', 'lo golpeé',
      'le di una cachetada',
    ],
    pt: [
      'quero morrer', 'em me matar', 'quero me matar', 'vou me matar', 'vontade de me matar', 'não quero viver', 'não quero mais viver', 'tirar a minha vida', 'tirar minha vida', 'acabar com a minha vida',
      'me suicidar', 'suicidas', 'suicida', 'medo de machucá-la', 'medo de machucá-lo', 'medo de machucar ela', 'medo de machucar ele',
      'sacudi ela', 'sacudi ele', 'bati nela', 'bati nele',
    ],
  }),
]);

export const caregiving: ConditionPack = Object.freeze({
  id: 'caregiving',
  // The day start and the push limits match migraine's: one composed pack keeps the first's (registry.test.ts).
  dayStartHour: 4,
  familyKey: null,
  redFlags,
  push: Object.freeze({ sameCauseHours: 24, perRunMax: 1 }),
  modules: Object.freeze({
    strain: Object.freeze({
      // Plain questions about the caregiver's own week; not a licensed scale, and no score or band comes of them.
      questions: Object.freeze(['sleep', 'own_time', 'overwhelmed', 'health']),
      answers: Object.freeze(['no', 'sometimes', 'often']),
      directoryUrl: 'https://www.alzint.org/our-members/member-associations/',
      // Read on each service's own page, with national coverage: 988 (US), CVV 188 (BR), Línea de la Vida (MX).
      crisisLines: Object.freeze({ US: '988', BR: '188', MX: '800 911 2000' }),
    }),
  }),
});
