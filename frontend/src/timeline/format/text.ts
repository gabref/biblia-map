import type { Locale } from '../../i18n';
import type { LangText } from '../contract';

export function txt(text: LangText | null | undefined, locale: Locale): string {
   return text?.[locale] ?? text?.en ?? '';
}
