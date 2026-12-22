/**
 * WCAG 2.5.3, Label in Name: people who work a page by voice say the text they see, so a control's accessible name
 * has to contain its visible text as whole words. Bracketed text does not count, as in axe's check.
 */
const words = (text: string): string =>
   ' ' + text.replace(/\([^()]*\)/g, ' ').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';

/** `name` as it is when it already contains `visible`; otherwise the visible text first, then the name. */
export function leadWithVisible(visible: string, name: string): string {
   return words(name).includes(words(visible)) ? name : `${visible}, ${name}`;
}
