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

/**
 * F-069: coda del job di smistamento per un tenant; l'api la usa per smistare subito dopo il
 * commit di un evento urgente (oltre al giro di ogni minuto del worker).
 */
export const CODA_SMISTA_NOTIFICHE = 'notifiche-smista-tenant';

export const schemaFiltriNotifiche = z.object({ nonLette: z.stringbool().optional() });
export const schemaContatoreNotifiche = z.object({ nonLette: z.number().int() });

/**
 * F-067: eventi che generano notifiche, con i destinatari predefiniti (ESEMPIO – da adattare
 * con il consulente HACCP o il cliente) e se l'anticipo ha senso.
 */
export const EVENTI_NOTIFICA = [
  { evento: 'valore.fuori_limite', predefiniti: ['responsabile_haccp', 'admin'], anticipo: false },
  { evento: 'nc.aperta', predefiniti: ['responsabile_haccp'], anticipo: false },
  { evento: 'nc.assegnata', predefiniti: [], anticipo: false },
  { evento: 'controllo.mancato', predefiniti: ['responsabile_haccp'], anticipo: false },
  // F-161: spento finché una regola attiva non indica l'anticipo.
  {
    evento: 'controllo.in_scadenza',
    predefiniti: ['dipendente'],
    anticipo: true,
    /** Anticipo in minuti (gli altri eventi in giorni). */
    anticipoInMinuti: true,
    soloConRegola: true,
  },
  { evento: 'manutenzione.scaduta', predefiniti: ['responsabile_haccp', 'admin'], anticipo: true },
  // F-070: l'anticipo della regola vale quando categoria o attestato non hanno un preavviso.
  { evento: 'documento.in_scadenza', predefiniti: ['responsabile_haccp', 'admin'], anticipo: true },
  { evento: 'documento.scaduto', predefiniti: ['responsabile_haccp', 'admin'], anticipo: false },
  {
    evento: 'formazione.in_scadenza',
    predefiniti: ['responsabile_haccp', 'admin'],
    anticipo: true,
  },
  { evento: 'formazione.scaduta', predefiniti: ['responsabile_haccp', 'admin'], anticipo: false },
  // F-221: verifica di uno strumento di misura in scadenza o scaduta.
  {
    evento: 'strumento.verifica_scaduta',
    predefiniti: ['responsabile_haccp', 'admin'],
    anticipo: true,
  },
  // F-228: riesame periodico del piano in scadenza o scaduto.
  {
    evento: 'piano.riesame_scaduto',
    predefiniti: ['responsabile_haccp', 'admin'],
    anticipo: true,
  },
  // F-222: prossimo campionamento del piano delle analisi in scadenza o scaduto.
  {
    evento: 'analisi.campionamento_scaduto',
    predefiniti: ['responsabile_haccp', 'admin'],
    anticipo: true,
  },
  // F-232: prossima rivalutazione di un fornitore (data facoltativa decisa dall'azienda).
  {
    evento: 'fornitore.rivalutazione_scaduta',
    predefiniti: ['responsabile_haccp', 'admin'],
    anticipo: true,
  },
  // F-233: segnalazione del personale e comunicazione (solo se chi la pubblica chiede la notifica;
  // i destinatari sono quelli della comunicazione).
  { evento: 'cultura.segnalazione', predefiniti: ['responsabile_haccp'], anticipo: false },
  { evento: 'cultura.comunicazione', predefiniti: [], anticipo: false },
  // F-100: file bloccato dall'antivirus.
  { evento: 'file.infetto', predefiniti: ['admin'], anticipo: false },
  // F-146 (corsia B): giacenze etichettate; l'anticipo è quello delle impostazioni delle giacenze.
  {
    evento: 'giacenza.in_scadenza',
    predefiniti: ['responsabile_haccp', 'admin'],
    anticipo: false,
  },
  { evento: 'giacenza.scaduta', predefiniti: ['responsabile_haccp', 'admin'], anticipo: false },
  // F-209 (corsia A): emergenza attivata in una sede (i ruoli del tipo di emergenza; email e push
  // con una regola di notifica).
  {
    evento: 'emergenza.attivata',
    predefiniti: ['responsabile_haccp', 'admin', 'consulente'],
    anticipo: false,
  },
  // F-220 (corsia B): un addetto non è disponibile alla manipolazione. Il testo non contiene né il
  // nome né il motivo (dato relativo alla salute): si apre l'app per vederlo.
  {
    evento: 'personale.non_disponibile',
    predefiniti: ['responsabile_haccp', 'admin'],
    anticipo: false,
  },
] as const;
export type EventoNotifica = (typeof EVENTI_NOTIFICA)[number]['evento'];
/** F-094: `push` (Web Push, funzione Pro `notifiche_push`). */
export const CANALI_NOTIFICA = ['in_app', 'email', 'push'] as const;
const RUOLI = ['admin', 'responsabile_haccp', 'dipendente', 'consulente', 'auditor'] as const;

export const schemaDatiRegola = z.object({
  sedeId: z.uuid().nullable(),
  evento: z.enum(EVENTI_NOTIFICA.map((e) => e.evento) as [EventoNotifica, ...EventoNotifica[]]),
  ruoli: z.array(z.enum(RUOLI)).max(5),
  utenti: z.array(z.uuid()).max(50),
  canali: z.array(z.enum(CANALI_NOTIFICA)).min(1).max(3),
  /** Solo per gli eventi con scadenza: minuti di anticipo (vuoto = alla scadenza). */
  anticipoMinuti: z.number().int().min(0).max(525_600).nullable(),
  attiva: z.boolean(),
});
export type DatiRegola = z.input<typeof schemaDatiRegola>;
export const schemaRegola = schemaDatiRegola
  .extend({ id: z.uuid() })
  .meta({ id: 'RegolaNotifica' });
export type Regola = z.infer<typeof schemaRegola>;
export const schemaElencoRegole = z.object({ regole: z.array(schemaRegola) });

/** F-071: ora locale predefinita del digest giornaliero. */
export const ORA_DIGEST_PREDEFINITA = 18; // ESEMPIO – da adattare con il cliente

/** Canali che l'utente può spegnere per evento (l'in-app resta sempre nel centro notifiche). */
export const CANALI_PREFERENZA = ['email', 'digest', 'push'] as const;

export const schemaPreferenzeNotifiche = z
  .object({
    digest: z.object({
      attivo: z.boolean(),
      ora: z.number().int().min(0).max(23),
    }),
    /** Solo le eccezioni: un evento/canale assente è attivo. */
    spente: z
      .array(
        z.object({
          evento: z.enum(
            EVENTI_NOTIFICA.map((e) => e.evento) as [EventoNotifica, ...EventoNotifica[]],
          ),
          canale: z.enum(CANALI_PREFERENZA),
        }),
      )
      .max(100),
  })
  .meta({ id: 'PreferenzeNotifiche' });
export type PreferenzeNotifiche = z.infer<typeof schemaPreferenzeNotifiche>;

export const schemaDisiscrizione = z.object({ token: z.string().regex(/^[0-9a-f]{64}$/) });
