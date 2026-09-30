/** Centro notifiche in-app (F-066, docs/09). */
import { z } from 'zod';

export const schemaNotifica = z
  .object({
    id: z.uuid(),
    evento: z.string(),
    titolo: z.string(),
    corpo: z.string().nullable(),
    /** Percorso interno dell'app (link profondo alla risorsa). */
    link: z.string(),
    sedeId: z.uuid().nullable(),
    letta: z.boolean(),
    creataIl: z.iso.datetime({ offset: true }),
  })
  .meta({ id: 'Notifica' });
export type Notifica = z.infer<typeof schemaNotifica>;

export const schemaElencoNotifiche = z.object({
  notifiche: z.array(schemaNotifica),
  nonLette: z.number().int(),
});

export const schemaFiltriNotifiche = z.object({ nonLette: z.stringbool().optional() });
export const schemaContatoreNotifiche = z.object({ nonLette: z.number().int() });
