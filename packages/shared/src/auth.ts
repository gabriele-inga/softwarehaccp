import { z } from 'zod';

/** Lunghezza minima della password (docs/10). La massima limita il costo di argon2id. */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Email non valida' }));

const nome = z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(100);

export const schemaRegistrazione = z.object({
  email,
  password: z
    .string()
    .min(PASSWORD_MIN, { error: `La password deve avere almeno ${String(PASSWORD_MIN)} caratteri` })
    .max(PASSWORD_MAX, {
      error: `La password può avere al massimo ${String(PASSWORD_MAX)} caratteri`,
    }),
  nome,
  cognome: nome.optional(),
});
export type DatiRegistrazione = z.infer<typeof schemaRegistrazione>;

/** Al login non si ripetono le regole della password: l'errore resta generico. */
export const schemaLogin = z.object({
  email,
  password: z.string().min(1, { error: 'Campo obbligatorio' }).max(PASSWORD_MAX),
});
export type DatiLogin = z.infer<typeof schemaLogin>;
