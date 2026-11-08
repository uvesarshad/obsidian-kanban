// Only the locales referenced by `../../datePickerLocale.ts` are bundled.
// To support another date picker locale, import it here and add it to the map.
import { CustomLocale } from '../types/locale';
import { Arabic as ar } from './ar';
import { Czech as cs } from './cs';
import { Danish as da } from './da';
import { German as de } from './de';
import { english as en } from './default';
import { Spanish as es } from './es';
import { French as fr } from './fr';
import { Hindi as hi } from './hi';
import { Indonesian as id } from './id';
import { Italian as it } from './it';
import { Japanese as ja } from './ja';
import { Korean as ko } from './ko';
import { Dutch as nl } from './nl';
import { Norwegian as no } from './no';
import { Polish as pl } from './pl';
import { Portuguese as pt } from './pt';
import { Romanian as ro } from './ro';
import { Russian as ru } from './ru';
import { Turkish as tr } from './tr';
import { Mandarin as zh } from './zh';
import { MandarinTraditional as zh_tw } from './zh-tw';

const l10n = {
  ar,
  cs,
  da,
  de,
  default: { ...en },
  en,
  es,
  fr,
  hi,
  id,
  it,
  ja,
  ko,
  nl,
  no,
  pl,
  pt,
  ro,
  ru,
  tr,
  zh,
  zh_tw,
} satisfies Record<string, CustomLocale>;

export default l10n;
