/**
 * Modelli delle email transazionali in italiano (F-009). Corpo essenziale: titolo, poche righe e
 * un link all'app, nessun dato sensibile (docs/09). Nessuna dicitura di certificazione o di
 * conformità garantita (CLAUDE.md).
 */
import { CODICE_EMAIL, VALIDITA_LINK_ORE, type ModelloEmail } from '@haccp/shared';
import { z } from 'zod';

export const NOME_PRODOTTO = 'veloCCP';

export interface EmailComposta {
  oggetto: string;
  testo: string;
  html: string;
}

interface Contenuto {
  oggetto: string;
  titolo: string;
  paragrafi: string[];
  azione?: { etichetta: string; percorso: string };
  /** F-071: percorso della disiscrizione (digest), mostrato nel piè di pagina. */
  disiscrizione?: string;
}

interface Modello<P> {
  parametri: z.ZodType<P>;
  componi(parametri: P): Contenuto;
}

const TIPI_ALLARME: Record<string, string> = {
  catena_rotta: 'anello della catena non valido',
  ancora_discordante: "la catena non corrisponde più all'ultima testa salvata fuori dal database",
};

/** Token dei link monouso: solo caratteri sicuri in un URL. */
const TOKEN = z.string().regex(/^[A-Za-z0-9._-]{16,2048}$/);

const conToken = (percorso: string, token: string | undefined) =>
  `${percorso}?token=${encodeURIComponent(token ?? '')}`;

/** "1 ora", "24 ore". */
const ore = (n: number): string => `${String(n)} ${n === 1 ? 'ora' : 'ore'}`;

const MODELLI: Record<ModelloEmail, Modello<Record<string, string>>> = {
  prova: {
    parametri: z.object({}).strict(),
    componi: () => ({
      oggetto: `Email di prova da ${NOME_PRODOTTO}`,
      titolo: 'Configurazione email funzionante',
      paragrafi: [
        `Questa è un'email di prova: se la stai leggendo, l'invio delle email di ${NOME_PRODOTTO} funziona.`,
      ],
      azione: { etichetta: "Apri l'app", percorso: '/' },
    }),
  },
  // F-010: link monouso per confermare l'indirizzo email.
  verifica_email: {
    parametri: z.object({ token: TOKEN }).strict(),
    componi: (p) => ({
      oggetto: `Conferma il tuo indirizzo email su ${NOME_PRODOTTO}`,
      titolo: 'Conferma il tuo indirizzo email',
      paragrafi: [
        `Hai creato un account su ${NOME_PRODOTTO}. Per confermare che questo indirizzo è tuo, apri il collegamento qui sotto.`,
        `Il collegamento vale ${ore(VALIDITA_LINK_ORE.verificaEmail)}. Se non hai creato tu l’account, ignora questa email.`,
      ],
      azione: { etichetta: 'Conferma email', percorso: conToken('/verifica-email', p.token) },
    }),
  },
  // F-010: link monouso per reimpostare la password.
  reset_password: {
    parametri: z.object({ token: TOKEN }).strict(),
    componi: (p) => ({
      oggetto: `Reimposta la password di ${NOME_PRODOTTO}`,
      titolo: 'Reimposta la password',
      paragrafi: [
        'Abbiamo ricevuto una richiesta di reimpostare la password del tuo account.',
        `Il collegamento vale ${ore(VALIDITA_LINK_ORE.resetPassword)} e si può usare una sola volta. Se non hai fatto tu la richiesta, ignora questa email: la password attuale resta valida.`,
      ],
      azione: {
        etichetta: 'Scegli una nuova password',
        percorso: conToken('/nuova-password', p.token),
      },
    }),
  },
  // F-402 (B-13): registrazione tentata con l'indirizzo di un account esistente. La pagina di
  // registrazione risponde allo stesso modo con o senza account; il titolare lo sa da qui.
  account_esistente: {
    parametri: z.object({}).strict(),
    componi: () => ({
      oggetto: `Hai già un account su ${NOME_PRODOTTO}`,
      titolo: 'Hai già un account',
      paragrafi: [
        `Qualcuno ha provato a creare un account su ${NOME_PRODOTTO} con questo indirizzo email, che ha già un account. Non abbiamo creato niente.`,
        'Se eri tu, accedi con la tua password; se non la ricordi, dalla pagina di accesso scegli «Password dimenticata?». Se non eri tu, puoi ignorare questa email: il tuo account non è cambiato.',
      ],
      azione: { etichetta: 'Accedi', percorso: '/accedi' },
    }),
  },
  // F-236: codice monouso della verifica in due passaggi. Niente link (il codice si digita nella
  // pagina di accesso già aperta) e niente codice nell'oggetto (visibile nelle anteprime).
  codice_accesso: {
    parametri: z
      .object({ codice: z.string().regex(new RegExp(`^\\d{${String(CODICE_EMAIL.cifre)}}$`)) })
      .strict(),
    componi: (p) => ({
      oggetto: `Codice di accesso a ${NOME_PRODOTTO}`,
      titolo: 'Il tuo codice di accesso',
      paragrafi: [
        `Codice: ${p.codice ?? ''}`,
        `Inseriscilo nella pagina di accesso per completare l’accesso. Vale ${String(CODICE_EMAIL.validitaMinuti)} minuti e si può usare una sola volta.`,
        'Se non stai provando ad accedere tu, qualcuno conosce la tua password: non comunicare il codice a nessuno e cambia subito la password.',
      ],
    }),
  },
  // F-020: invito in un'azienda (link monouso a scadenza).
  invito: {
    parametri: z
      .object({
        token: TOKEN,
        azienda: z.string().min(1).max(200),
        ruolo: z.string().min(1).max(60),
      })
      .strict(),
    componi: (p) => ({
      oggetto: `Invito a ${p.azienda ?? ''} su ${NOME_PRODOTTO}`,
      titolo: `Invito in ${p.azienda ?? ''}`,
      paragrafi: [
        `Hai ricevuto un invito a collaborare ai registri HACCP di ${p.azienda ?? ''} con il ruolo «${p.ruolo ?? ''}».`,
        `Il collegamento vale ${ore(VALIDITA_LINK_ORE.invito)} e si può usare una sola volta. Se non ti aspettavi questo invito, ignora questa email.`,
      ],
      azione: { etichetta: 'Apri l’invito', percorso: conToken('/invito', p.token) },
    }),
  },
  // F-071: notifica immediata. Solo il titolo e il link all'app: il dettaglio resta nell'app.
  notifica: {
    parametri: z
      .object({
        titolo: z.string().min(1).max(300),
        percorso: z.string().regex(/^\/t\/[0-9a-f-]{36}(\/[A-Za-z0-9/_-]*)?$/),
      })
      .strict(),
    componi: (p) => ({
      oggetto: `${p.titolo ?? ''} — ${NOME_PRODOTTO}`,
      titolo: p.titolo ?? '',
      paragrafi: ['Apri l’app per i dettagli.'],
      azione: { etichetta: 'Apri nell’app', percorso: p.percorso ?? '/' },
    }),
  },
  // F-128: all'operatore piattaforma. Solo catena, progressivo e tipo: nessun dato personale.
  allarme_audit: {
    parametri: z
      .object({
        tipo: z.enum(['catena_rotta', 'ancora_discordante']),
        catena: z.string().regex(/^(accessi|tenant-[0-9a-f-]{36})$/),
        progressivo: z.string().regex(/^[1-9][0-9]{0,18}$/),
      })
      .strict(),
    componi: (p) => ({
      oggetto: `[${NOME_PRODOTTO}] Allarme integrità audit: ${p.catena ?? ''}`,
      titolo: 'Allarme di integrità del registro di audit',
      paragrafi: [
        `La verifica periodica ha trovato un problema nella catena "${p.catena ?? ''}": ${TIPI_ALLARME[p.tipo ?? ''] ?? ''} (progressivo ${p.progressivo ?? ''}).`,
        'Controlla i log del worker ("ALLARME integrità audit") e l\'archivio delle ancore. L\'avviso si ripete a ogni verifica finché il problema resta.',
      ],
    }),
  },
  // F-091: all'operatore piattaforma. Solo il motivo e l'ora dell'ultimo esito.
  allarme_backup: {
    parametri: z
      .object({
        motivo: z.enum(['fallito', 'assente', 'ripristino_fallito']),
        il: z.string().regex(/^(mai|\d{4}-\d{2}-\d{2}T[\d:.]+Z)$/),
      })
      .strict(),
    componi: (p) => ({
      oggetto: `[${NOME_PRODOTTO}] Allarme backup: ${MOTIVI_BACKUP[p.motivo ?? ''] ?? ''}`,
      titolo: 'Allarme backup',
      paragrafi: [
        `${MOTIVI_BACKUP[p.motivo ?? ''] ?? ''} (ultimo esito: ${p.il ?? ''}).`,
        "Controlla i log del backup (journalctl -u haccp-backup -u haccp-prova-ripristino) e la destinazione off-site; la procedura di ripristino è in infra/README.md. L'avviso si ripete ogni giorno finché il problema resta.",
      ],
    }),
  },
  // F-092: all'operatore piattaforma. Solo la cartella controllata e la percentuale occupata.
  allarme_disco: {
    parametri: z
      .object({
        cartella: z.string().regex(/^\/[\w./-]{0,200}$/),
        occupato: z.string().regex(/^\d{1,3}$/),
        soglia: z.string().regex(/^\d{1,2}$/),
      })
      .strict(),
    componi: (p) => ({
      oggetto: `[${NOME_PRODOTTO}] Allarme spazio su disco: ${p.cartella ?? ''} al ${p.occupato ?? ''}%`,
      titolo: 'Allarme spazio su disco',
      paragrafi: [
        `Il disco che contiene ${p.cartella ?? ''} è occupato al ${p.occupato ?? ''}% (soglia ${p.soglia ?? ''}%).`,
        "Libera spazio o ingrandisci il disco del VPS prima che si riempia: senza spazio si fermano database, caricamenti e backup (infra/README.md, «Monitoraggio»). L'avviso si ripete ogni giorno finché il problema resta.",
      ],
    }),
  },
};

const MOTIVI_BACKUP: Record<string, string> = {
  fallito: 'L’ultimo backup è fallito',
  assente: 'Nessun backup riuscito nelle ultime ore previste',
  ripristino_fallito: 'La prova di ripristino è fallita',
};

export const PIE_DI_PAGINA = `Email automatica di ${NOME_PRODOTTO}: non rispondere a questo messaggio.`;

const PIE_DIGEST = 'Ricevi questo riepilogo perché il digest giornaliero è attivo nel tuo profilo.';

const PERCORSO_INTERNO = /^\/(?!\/)[^\s\\]*$/;

/** Link assoluto verso un percorso interno dell'app (mai verso altri siti). */
export function collegamento(urlBase: string, percorso: string): string {
  if (!PERCORSO_INTERNO.test(percorso)) throw new Error(`Percorso non interno: "${percorso}"`);
  const base = new URL(urlBase);
  const url = new URL(percorso, base);
  if (url.origin !== base.origin) throw new Error(`Percorso non interno: "${percorso}"`);
  return url.toString();
}

function escapa(testo: string): string {
  return testo
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Layout comune: HTML semplice e leggibile anche da smartphone, più la versione solo testo. */
function impagina(c: Contenuto, urlBase: string): EmailComposta {
  const link = c.azione ? collegamento(urlBase, c.azione.percorso) : null;
  const disiscrizione = c.disiscrizione ? collegamento(urlBase, c.disiscrizione) : null;
  const testo = [
    c.titolo,
    '',
    ...c.paragrafi.flatMap((p) => [p, '']),
    ...(link && c.azione ? [`${c.azione.etichetta}: ${link}`, ''] : []),
    '—',
    PIE_DI_PAGINA,
    ...(disiscrizione ? [`${PIE_DIGEST} Per non riceverlo più: ${disiscrizione}`] : []),
  ].join('\n');
  const html = `<!doctype html>
<html lang="it">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapa(c.oggetto)}</title></head>
<body style="margin:0;padding:0;background:#f5f3ef;font-family:Arial,Helvetica,sans-serif;color:#1f1d1a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:8px">
<tr><td style="padding:24px">
<p style="margin:0 0 16px;font-size:14px;color:#5c574f">${escapa(NOME_PRODOTTO)}</p>
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3">${escapa(c.titolo)}</h1>
${c.paragrafi.map((p) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.5">${escapa(p)}</p>`).join('\n')}
${
  link && c.azione
    ? `<p style="margin:24px 0"><a href="${escapa(link)}" style="display:inline-block;padding:12px 20px;background:#1f5f8b;color:#ffffff;text-decoration:none;border-radius:6px;font-size:16px">${escapa(c.azione.etichetta)}</a></p>
<p style="margin:0 0 16px;font-size:13px;color:#5c574f">Se il pulsante non funziona, copia questo indirizzo nel browser: ${escapa(link)}</p>`
    : ''
}
</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #e6e1d8;font-size:12px;color:#5c574f">${escapa(PIE_DI_PAGINA)}${
    disiscrizione
      ? `<br>${escapa(PIE_DIGEST)} <a href="${escapa(disiscrizione)}" style="color:#1f5f8b">Non ricevere più il riepilogo</a>`
      : ''
  }</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
  return { oggetto: c.oggetto, testo, html };
}

/** Compone l'email del modello con i parametri validati. */
export function componiEmail(
  modello: ModelloEmail,
  parametri: Record<string, string>,
  urlBase: string,
): EmailComposta {
  const m = MODELLI[modello];
  return impagina(m.componi(m.parametri.parse(parametri)), urlBase);
}

/** Voci del digest per azienda mostrate al massimo (le altre si contano). */
export const VOCI_DIGEST_MAX = 20;

/**
 * F-071: riepilogo giornaliero di un utente (uno solo per tutte le aziende). Solo i titoli delle
 * notifiche, raggruppati per azienda, e il link all'app; link di disiscrizione nel piè di pagina.
 */
export function componiDigest(
  voci: readonly { azienda: string; titolo: string }[],
  token: string,
  urlBase: string,
): EmailComposta {
  const perAzienda = new Map<string, string[]>();
  for (const v of voci) perAzienda.set(v.azienda, [...(perAzienda.get(v.azienda) ?? []), v.titolo]);
  const paragrafi = [...perAzienda].flatMap(([azienda, titoli]) => {
    const mostrati = titoli.slice(0, VOCI_DIGEST_MAX).map((t) => `• ${t}`);
    const altre = titoli.length - mostrati.length;
    return [
      `${azienda}: ${String(titoli.length)} ${titoli.length === 1 ? 'notifica non letta' : 'notifiche non lette'}`,
      ...mostrati,
      ...(altre > 0 ? [`… e altre ${String(altre)}`] : []),
    ];
  });
  return impagina(
    {
      oggetto: `Riepilogo delle notifiche — ${NOME_PRODOTTO}`,
      titolo: 'Riepilogo delle notifiche',
      paragrafi,
      azione: { etichetta: 'Apri l’app', percorso: '/' },
      disiscrizione: `/disiscrizione-digest?token=${encodeURIComponent(TOKEN.parse(token))}`,
    },
    urlBase,
  );
}
