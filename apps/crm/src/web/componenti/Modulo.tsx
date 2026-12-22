/** Pezzi dei moduli del lavoro commerciale (F-351): campi, pannello e conferma. */
import {
  AreaTesto,
  BarraPannello,
  classi,
  CorpoPannello,
  Dialogo,
  PannelloLaterale,
  Pulsante,
  Selezione,
} from '@haccp/ui';
import { useBlocker } from '@tanstack/react-router';
import { useEffect, useId, useState, type ComponentProps, type ReactNode } from 'react';
import { PERCORSO_ACCESSO } from '../accesso.js';
import { it } from '../i18n/it.js';
import { lavoro } from '../i18n/lavoro.js';
import { CLASSE_FINESTRA_STRETTA } from '../sessione/AvvisoScadenza.js';
import { ErroreLavoro } from './ErroreLavoro.js';
import { useFocusAllaChiusura } from './useFocusAllaChiusura.js';

interface Attorno {
  etichetta: string;
  aiuto?: string | undefined;
  errore?: string | undefined;
}

/** Etichetta, aiuto ed errore collegati al controllo, come in `Campo`. */
function Riga({
  id,
  etichetta,
  aiuto,
  errore,
  className,
  children,
}: Attorno & { id: string; className?: string | undefined; children: ReactNode }) {
  return (
    <div className={classi('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="font-medium md:text-sm">
        {etichetta}
      </label>
      {children}
      {aiuto ? (
        <p id={`${id}-aiuto`} className="text-sm text-neutro-600">
          {aiuto}
        </p>
      ) : null}
      {errore ? (
        <p id={`${id}-errore`} className="text-sm font-medium text-tono-critico" role="alert">
          {errore}
        </p>
      ) : null}
    </div>
  );
}

const descritto = (id: string, { aiuto, errore }: Attorno) =>
  [aiuto ? `${id}-aiuto` : null, errore ? `${id}-errore` : null].filter(Boolean).join(' ') ||
  undefined;

export function CampoArea({
  etichetta,
  aiuto,
  errore,
  className,
  ...area
}: Attorno & Omit<ComponentProps<'textarea'>, 'id'>) {
  const id = useId();
  const attorno = { etichetta, aiuto, errore };
  return (
    <Riga id={id} {...attorno} className={className}>
      <AreaTesto
        id={id}
        rows={4}
        errore={Boolean(errore)}
        aria-describedby={descritto(id, attorno)}
        {...area}
      />
    </Riga>
  );
}

export function CampoScelta({
  etichetta,
  aiuto,
  errore,
  className,
  ...scelta
}: Attorno & Omit<ComponentProps<'select'>, 'id'>) {
  const id = useId();
  const attorno = { etichetta, aiuto, errore };
  return (
    <Riga id={id} {...attorno} className={className}>
      <Selezione
        id={id}
        errore={Boolean(errore)}
        aria-describedby={descritto(id, attorno)}
        {...scelta}
      />
    </Riga>
  );
}

export function Casella({
  etichetta,
  ...input
}: { etichetta: ReactNode } & Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <label className="flex min-h-tocco items-center gap-3 md:min-h-8 md:text-sm">
      <input type="checkbox" className="size-5 shrink-0 accent-primario md:size-4" {...input} />
      <span className="min-w-0 [overflow-wrap:anywhere]">{etichetta}</span>
    </label>
  );
}

/** Un modulo nel pannello laterale. Con dati non salvati la chiusura chiede conferma. */
export function PannelloModulo({
  titolo,
  nonSalvato,
  pronto = true,
  inCorso,
  errore,
  avviso,
  salva = lavoro.comune.salva,
  critico = false,
  attesa,
  onInvia,
  onChiudi,
  children,
}: {
  titolo: string;
  nonSalvato: boolean;
  /** Falso finché manca un dato per poter salvare: il pulsante è spento, ma niente è in invio. */
  pronto?: boolean;
  inCorso: boolean;
  errore?: unknown;
  avviso?: ReactNode;
  /** Nome del pulsante che salva; `null` se non c'è più niente da salvare. */
  salva?: string | null;
  /** L'azione toglie qualcosa al cliente: pulsante rosso. */
  critico?: boolean;
  /**
   * Con questi testi il pannello resta aperto finché non arriva l'esito dell'invio: chiudere non
   * annullerebbe niente. Durante l'invio non c'è «Annulla» e non si cambia pagina.
   */
  attesa?: { pulsante: string; avviso: string };
  onInvia: () => void;
  onChiudi: () => void;
  children: ReactNode;
}) {
  const inAttesa = inCorso ? attesa : undefined;
  const modulo = useFocusAllaChiusura<HTMLFormElement>();
  const resta = inAttesa !== undefined;
  useEffect(() => {
    const finestra = modulo.current?.closest('dialog');
    if (!resta || !finestra) return;
    // Alla seconda richiesta di seguito (Esc, «indietro» di Android) il browser può chiudere la
    // finestra senza chiedere niente alla pagina: si riapre.
    const riapri = () => {
      if (!finestra.open && finestra.isConnected) finestra.showModal();
    };
    finestra.addEventListener('close', riapri);
    return () => {
      finestra.removeEventListener('close', riapri);
    };
  }, [resta, modulo]);
  return (
    <PannelloLaterale
      aperto
      titolo={titolo}
      nonSalvato={nonSalvato && !resta}
      testi={lavoro.comune.uscita}
      onChiudi={() => {
        if (!resta) onChiudi();
      }}
    >
      <form
        ref={modulo}
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (pronto && !inCorso && salva !== null) onInvia();
        }}
      >
        <CorpoPannello>{children}</CorpoPannello>
        <BarraPannello
          annulla={resta ? undefined : it.comune.annulla}
          avviso={
            inAttesa ? (
              <p role="status" className="text-sm">
                {inAttesa.avviso}
              </p>
            ) : avviso || errore ? (
              <>
                {avviso}
                {errore ? <ErroreLavoro errore={errore} /> : null}
              </>
            ) : null
          }
        >
          {salva === null ? null : (
            <Pulsante
              type="submit"
              variante={critico ? 'critico' : 'primario'}
              disabled={inCorso || !pronto}
            >
              {inCorso ? (attesa?.pulsante ?? lavoro.comune.salvataggio) : salva}
            </Pulsante>
          )}
        </BarraPannello>
      </form>
      <BloccoUscita sporco={nonSalvato && !inCorso} />
      <BloccoInvio inCorso={resta} />
    </PannelloLaterale>
  );
}

/** Conferma corta prima di eliminare o togliere qualcosa. */
export function Conferma({
  titolo,
  testo,
  avviso,
  azione = lavoro.comune.elimina,
  inCorso,
  errore,
  onConferma,
  onChiudi,
}: {
  titolo: string;
  testo: string;
  /** Al posto del testo, quando intanto è successo qualcosa. */
  avviso?: ReactNode;
  /** `null`: non c'è più niente da confermare, si può solo chiudere. */
  azione?: string | null;
  inCorso: boolean;
  errore: unknown;
  onConferma: () => void;
  onChiudi: () => void;
}) {
  const corpo = useFocusAllaChiusura<HTMLDivElement>();
  return (
    <Dialogo
      aperto
      onChiudi={onChiudi}
      titolo={titolo}
      className={CLASSE_FINESTRA_STRETTA}
      azioni={
        <>
          <Pulsante variante="secondario" data-autofocus="" onClick={onChiudi}>
            {azione === null ? it.comune.chiudi : it.comune.annulla}
          </Pulsante>
          {azione === null ? null : (
            <Pulsante variante="critico" disabled={inCorso} onClick={onConferma}>
              {inCorso ? it.comune.attendere : azione}
            </Pulsante>
          )}
        </>
      }
    >
      <div ref={corpo} className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4">
        {avviso ?? <p className="text-sm">{testo}</p>}
        {errore ? <ErroreLavoro errore={errore} /> : null}
      </div>
    </Dialogo>
  );
}

/**
 * Chiede conferma prima di cambiare pagina con dati non salvati: un collegamento, il tasto
 * «indietro» del telefono, la chiusura della scheda del browser.
 */
export function BloccoUscita({ sporco }: { sporco: boolean }) {
  const uscita = useBlocker({
    // Verso l'accesso si passa sempre: la sessione è finita o si è scelto di uscire.
    shouldBlockFn: ({ next }) => sporco && next.pathname !== PERCORSO_ACCESSO,
    enableBeforeUnload: () => sporco,
    withResolver: true,
  });
  if (uscita.status !== 'blocked') return null;
  const t = lavoro.comune.uscita;
  return (
    <Conferma
      titolo={t.conferma}
      testo={t.spiegazione}
      azione={t.esci}
      inCorso={false}
      errore={null}
      onConferma={uscita.proceed}
      onChiudi={uscita.reset}
    />
  );
}

/** Durante un invio non si cambia pagina: nessuna domanda, si aspetta l'esito. */
function BloccoInvio({ inCorso }: { inCorso: boolean }) {
  useBlocker({
    // Verso l'accesso si passa sempre: la sessione è finita.
    shouldBlockFn: ({ next }) => inCorso && next.pathname !== PERCORSO_ACCESSO,
    enableBeforeUnload: () => inCorso,
  });
  return null;
}

/** L'identificativo di un invio: resta lo stesso se si riprova, cambia dopo ogni salvataggio. */
export function useChiaveInvio(): [chiave: string, cambia: () => void] {
  const [chiave, setChiave] = useState(() => crypto.randomUUID());
  return [
    chiave,
    () => {
      setChiave(crypto.randomUUID());
    },
  ];
}
