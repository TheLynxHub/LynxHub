import {LanguageManifest, TranslationDictionary} from '@lynx_common/types/localization';

import {arLanguageManifest, arLanguageTranslations} from './ar';
import {bnLanguageManifest, bnLanguageTranslations} from './bn';
import {csLanguageManifest, csLanguageTranslations} from './cs';
import {daLanguageManifest, daLanguageTranslations} from './da';
import {deLanguageManifest, deLanguageTranslations} from './de';
import {elLanguageManifest, elLanguageTranslations} from './el';
import {enLanguageManifest, enLanguageTranslations} from './en';
import {esLanguageManifest, esLanguageTranslations} from './es';
import {es419LanguageManifest, es419LanguageTranslations} from './es-419';
import {faLanguageManifest, faLanguageTranslations} from './fa';
import {fiLanguageManifest, fiLanguageTranslations} from './fi';
import {filLanguageManifest, filLanguageTranslations} from './fil';
import {frLanguageManifest, frLanguageTranslations} from './fr';
import {frCaLanguageManifest, frCaLanguageTranslations} from './fr-CA';
import {heLanguageManifest, heLanguageTranslations} from './he';
import {hiLanguageManifest, hiLanguageTranslations} from './hi';
import {huLanguageManifest, huLanguageTranslations} from './hu';
import {idLanguageManifest, idLanguageTranslations} from './id';
import {itLanguageManifest, itLanguageTranslations} from './it';
import {jaLanguageManifest, jaLanguageTranslations} from './ja';
import {koLanguageManifest, koLanguageTranslations} from './ko';
import {msLanguageManifest, msLanguageTranslations} from './ms';
import {nbLanguageManifest, nbLanguageTranslations} from './nb';
import {nlLanguageManifest, nlLanguageTranslations} from './nl';
import {plLanguageManifest, plLanguageTranslations} from './pl';
import {ptBrLanguageManifest, ptBrLanguageTranslations} from './pt-BR';
import {ptPtLanguageManifest, ptPtLanguageTranslations} from './pt-PT';
import {roLanguageManifest, roLanguageTranslations} from './ro';
import {ruLanguageManifest, ruLanguageTranslations} from './ru';
import {svLanguageManifest, svLanguageTranslations} from './sv';
import {thLanguageManifest, thLanguageTranslations} from './th';
import {trLanguageManifest, trLanguageTranslations} from './tr';
import {ukLanguageManifest, ukLanguageTranslations} from './uk';
import {urLanguageManifest, urLanguageTranslations} from './ur';
import {viLanguageManifest, viLanguageTranslations} from './vi';
import {zhHansLanguageManifest, zhHansLanguageTranslations} from './zh-Hans';
import {zhHantLanguageManifest, zhHantLanguageTranslations} from './zh-Hant';

export const BUILTIN_LANGUAGES: LanguageManifest[] = [
  enLanguageManifest,
  faLanguageManifest,
  arLanguageManifest,
  bnLanguageManifest,
  csLanguageManifest,
  daLanguageManifest,
  deLanguageManifest,
  elLanguageManifest,
  esLanguageManifest,
  es419LanguageManifest,
  fiLanguageManifest,
  filLanguageManifest,
  frLanguageManifest,
  frCaLanguageManifest,
  heLanguageManifest,
  hiLanguageManifest,
  huLanguageManifest,
  idLanguageManifest,
  itLanguageManifest,
  jaLanguageManifest,
  koLanguageManifest,
  msLanguageManifest,
  nbLanguageManifest,
  nlLanguageManifest,
  plLanguageManifest,
  ptBrLanguageManifest,
  ptPtLanguageManifest,
  roLanguageManifest,
  ruLanguageManifest,
  svLanguageManifest,
  thLanguageManifest,
  trLanguageManifest,
  ukLanguageManifest,
  urLanguageManifest,
  viLanguageManifest,
  zhHansLanguageManifest,
  zhHantLanguageManifest,
];

export const BUILTIN_TRANSLATIONS: Record<string, TranslationDictionary> = {
  en: enLanguageTranslations,
  fa: faLanguageTranslations,
  ar: arLanguageTranslations,
  bn: bnLanguageTranslations,
  cs: csLanguageTranslations,
  da: daLanguageTranslations,
  de: deLanguageTranslations,
  el: elLanguageTranslations,
  es: esLanguageTranslations,
  'es-419': es419LanguageTranslations,
  fi: fiLanguageTranslations,
  fil: filLanguageTranslations,
  fr: frLanguageTranslations,
  'fr-CA': frCaLanguageTranslations,
  he: heLanguageTranslations,
  hi: hiLanguageTranslations,
  hu: huLanguageTranslations,
  id: idLanguageTranslations,
  it: itLanguageTranslations,
  ja: jaLanguageTranslations,
  ko: koLanguageTranslations,
  ms: msLanguageTranslations,
  nb: nbLanguageTranslations,
  nl: nlLanguageTranslations,
  pl: plLanguageTranslations,
  'pt-BR': ptBrLanguageTranslations,
  'pt-PT': ptPtLanguageTranslations,
  ro: roLanguageTranslations,
  ru: ruLanguageTranslations,
  sv: svLanguageTranslations,
  th: thLanguageTranslations,
  tr: trLanguageTranslations,
  uk: ukLanguageTranslations,
  ur: urLanguageTranslations,
  vi: viLanguageTranslations,
  'zh-Hans': zhHansLanguageTranslations,
  'zh-Hant': zhHantLanguageTranslations,
};
