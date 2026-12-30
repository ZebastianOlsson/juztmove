/* Regler för serverfunktionen "feedback". Rena funktioner utan Deno- eller nätverksberoenden: node tests/feedback-server.test.mjs */
export type Feedback = { typ: 'fel' | 'ide'; text: string; version: string; enhet: string; bilder: string[]; svar: string };
export type Kontakt = { text: string; svar: string; version: string; enhet: string };
export const BILD_TECKEN = 700000, BILD_ANTAL = 3, TEXT_TECKEN = 2000, SVAR_TECKEN = 200;
export const MAX_RAW = BILD_TECKEN * BILD_ANTAL + 12000;
export const MAX_RAW_KONTAKT = 16000;
const NYCKLAR = ['typ', 'text', 'version', 'enhet', 'bilder'];
const str = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;

export function valideraFeedback(x: unknown): Feedback | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  /* svar (hur man når den som skrev) är frivilligt och saknas från äldre versioner av appen. */
  const harSvar = Object.prototype.hasOwnProperty.call(o, 'svar');
  if (Object.keys(o).length !== NYCKLAR.length + (harSvar ? 1 : 0) || !NYCKLAR.every(k => Object.prototype.hasOwnProperty.call(o, k))) return null;
  if (harSvar && !str(o.svar, SVAR_TECKEN)) return null;
  if (o.typ !== 'fel' && o.typ !== 'ide') return null;
  if (!str(o.text, TEXT_TECKEN) || !(o.text as string).trim() || !str(o.version, 40) || !str(o.enhet, 40)) return null;
  /* "/9j/" är början på en JPEG i base64. */
  if (!Array.isArray(o.bilder) || o.bilder.length > BILD_ANTAL ||
    !o.bilder.every(b => str(b, BILD_TECKEN) && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(b as string))) return null;
  return { typ: o.typ, text: (o.text as string).trim(), version: o.version as string, enhet: o.enhet as string, bilder: o.bilder as string[], svar: harSvar ? (o.svar as string).trim() : '' };
}

/* Kontakt från någon som inte är inloggad: bara text och en kontaktuppgift, inga bilder. */
export function valideraKontakt(x: unknown): Kontakt | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>, N = ['text', 'svar', 'version', 'enhet'];
  if (Object.keys(o).length !== N.length || !N.every(k => Object.prototype.hasOwnProperty.call(o, k))) return null;
  if (!str(o.text, TEXT_TECKEN) || !(o.text as string).trim() || !str(o.svar, SVAR_TECKEN) || (o.svar as string).trim().length < 5 || !str(o.version, 40) || !str(o.enhet, 40)) return null;
  return { text: (o.text as string).trim(), svar: (o.svar as string).trim(), version: o.version as string, enhet: o.enhet as string };
}

/* CORS: bara appens adress på GitHub Pages och localhost. */
export const tillatOrigin = (origin: string | null) => origin === 'https://zebastianolsson.github.io' || /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(origin || '');

/* Mejlet säger bara vilken sorts feedback det är. Texten och bilderna kan innehålla hälsouppgifter och läses i appen. */
export const LANK = 'https://zebastianolsson.github.io/juztmove/#feedback';
export function mejl(typ: Feedback['typ'] | 'kontakt', till: string) {
  if (typ === 'kontakt') return { from: 'JuztMove <onboarding@resend.dev>', to: [till], subject: 'Kontakt: någon behöver hjälp',
    text: `Någon som inte är inloggad har skrivit via Kontakt i JuztMove.\n\nLäs meddelandet i appen:\n${LANK}\n` };
  const vad = typ === 'fel' ? 'något som är fel' : 'en idé';
  return { from: 'JuztMove <onboarding@resend.dev>', to: [till], subject: typ === 'fel' ? 'Feedback: något är fel' : 'Feedback: en idé',
    text: `Någon har skickat ${vad} via Kontakt i JuztMove.\n\nLäs den i appen:\n${LANK}\n` };
}
