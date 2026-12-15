import type { EtichettaLotto as DatiEtichetta, SchedaLotto } from '@haccp/shared';
import { MAX_COPIE_ETICHETTA_LOTTO } from '@haccp/shared';
import { BarraPannello, CorpoPannello, Pulsante } from '@haccp/ui';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useStampaEtichettaLotto } from '../../api/lotti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import {
  FoglioStampa,
  SceltaFormato,
  useFormatiAttivi,
  useFormatoScelto,
} from '../etichette-interne/formati.js';
import { AvvisoOk } from '../accesso/comune.js';

/**
 * F-242: etichetta di identificazione del lotto di materia prima. Contenuto fisso (lotto interno,
 * materia prima, fornitore, scadenza o TMC, QR della scheda); impaginazione e stampa con il motore
 * delle etichette interne della corsia B (`FoglioStampa`, formati aziendali F-145) usato così com'è.
 */

/** In stampa si vede solo il foglio delle etichette (come le etichette interne). */
const CLASSE_BODY_STAMPA = 'print:invisible';
const dataBreve = (d: string) => d.split('-').reverse().join('/');

type DatiLotto = Pick<
  SchedaLotto,
  'codice' | 'codiceInterno' | 'materia' | 'fornitore' | 'scadenza' | 'tipoScadenza' | 'qr'
>;

/**
 * Codice con cui si riconosce il lotto: l'interno (F-240) se c'è, altrimenti quello del
 * fornitore. Il lotto del fornitore non va mai presentato come interno (issue #186).
 */
export const codiceLotto = (s: Pick<SchedaLotto, 'codice' | 'codiceInterno'>) =>
  s.codiceInterno ?? s.codice;

export function EtichettaLotto({ s, compatta = false }: { s: DatiLotto; compatta?: boolean }) {
  const { t } = useTranslation('lotti');
  const vuoto = t('etichetta.vuoto');
  const scadenza = s.scadenza ? dataBreve(s.scadenza) : vuoto;
  return (
    <div
      className={
        compatta
          ? 'flex h-full items-stretch gap-[1mm] bg-superficie tema-chiaro p-[1.5mm] leading-tight text-neutro-900'
          : 'flex break-inside-avoid items-center gap-2 rounded-md border border-neutro-900 bg-superficie tema-chiaro p-2 text-sm text-neutro-900'
      }
    >
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
        <p className={compatta ? 'text-[1.15em] font-bold' : 'text-base font-bold'}>{s.materia}</p>
        {s.codiceInterno ? (
          <>
            <p className="font-semibold">
              {t('etichetta.lottoInterno', { codice: s.codiceInterno })}
            </p>
            <p>{t('etichetta.lottoFornitore', { codice: s.codice })}</p>
          </>
        ) : (
          <p className="font-semibold">{t('etichetta.lotto', { codice: s.codice })}</p>
        )}
        <p>{t('etichetta.fornitore', { nome: s.fornitore ?? vuoto })}</p>
        <p className="font-semibold">
          {s.tipoScadenza === 'tmc'
            ? t('etichetta.tmc', { data: scadenza })
            : t('etichetta.scadenza', { data: scadenza })}
        </p>
      </div>
      <img
        src={s.qr}
        alt={t('etichetta.qr', { codice: codiceLotto(s) })}
        className={compatta ? 'aspect-square h-full max-w-[45%] shrink-0' : 'size-24 shrink-0'}
      />
    </div>
  );
}

/** Stampa registrata da mandare alla stampante, con i posti da saltare sul primo foglio. */
export interface StampaLotto {
  e: DatiEtichetta;
  salta: number;
}

/** Modulo di stampa: copie, formato aziendale e posti già usati; registra e poi stampa. */
export function ModuloEtichettaLotto({
  tenantId,
  sedeId,
  s,
  onStampata,
  onAnnulla,
  nelPannello = false,
}: {
  tenantId: string;
  sedeId: string;
  s: DatiLotto & { id: string };
  onStampata: (x: StampaLotto) => void;
  onAnnulla?: () => void;
  /** F-270: nel pannello laterale i campi scorrono e i pulsanti restano fermi in fondo. */
  nelPannello?: boolean;
}) {
  const { t } = useTranslation('lotti');
  const tf = useTranslation('formatiStampa').t;
  const stampa = useStampaEtichettaLotto(tenantId, sedeId);
  const { formati, errore: erroreFormati } = useFormatiAttivi(tenantId);
  const [formatoId, setFormatoId] = useFormatoScelto(tenantId);
  const formato = formati.find((f) => f.id === formatoId) ?? null;
  const [copie, setCopie] = useState('1');
  const [salta, setSalta] = useState('0');
  const [inviato, setInviato] = useState(false);
  const postiFoglio = formato?.tipo === 'foglio' ? formato.colonne * formato.righe : 0;
  const numero = Number(copie);
  const copieValide =
    Number.isInteger(numero) && numero >= 1 && numero <= MAX_COPIE_ETICHETTA_LOTTO;
  const saltaNumero = Number(salta);
  const saltaValido =
    postiFoglio === 0 ||
    (Number.isInteger(saltaNumero) && saltaNumero >= 0 && saltaNumero < postiFoglio);
  function invia(ev: FormEvent) {
    ev.preventDefault();
    setInviato(true);
    if (!copieValide || !saltaValido) return;
    stampa.mutate(
      { lottoId: s.id, copie: numero, formatoId: formato?.id ?? null },
      {
        onSuccess: (e) => {
          onStampata({ e, salta: postiFoglio > 0 ? saltaNumero : 0 });
        },
      },
    );
  }
  const campi = (
    <>
      <p className="text-sm text-neutro-600">{t('etichetta.spiegazione')}</p>
      <Campo
        etichetta={t('etichetta.copie')}
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_COPIE_ETICHETTA_LOTTO}
        value={copie}
        errori={inviato && !copieValide ? [t('etichetta.copieNonValide')] : undefined}
        onChange={(e) => {
          setCopie(e.target.value);
        }}
      />
      {erroreFormati ? <AvvisoErrore errore={erroreFormati} /> : null}
      <SceltaFormato formati={formati} valore={formatoId} onCambia={setFormatoId} />
      {postiFoglio > 0 ? (
        <Campo
          etichetta={tf('saltaPosti')}
          type="number"
          inputMode="numeric"
          min={0}
          max={postiFoglio - 1}
          value={salta}
          aiuto={tf('aiutoSaltaPosti')}
          onChange={(e) => {
            setSalta(e.target.value);
          }}
        />
      ) : null}
      <section aria-label={t('etichetta.anteprima')} className="max-w-sm">
        <EtichettaLotto s={s} />
      </section>
    </>
  );
  const errore = stampa.error ? <AvvisoErrore errore={stampa.error} /> : null;
  const conferma = (
    <Pulsante type="submit" disabled={stampa.isPending} aria-busy={stampa.isPending}>
      {stampa.isPending ? t('etichetta.inCorso') : t('etichetta.conferma')}
    </Pulsante>
  );
  if (nelPannello)
    return (
      <form
        noValidate
        onSubmit={invia}
        aria-label={t('etichetta.titolo')}
        className="flex min-h-0 flex-1 flex-col"
      >
        <CorpoPannello>{campi}</CorpoPannello>
        <BarraPannello annulla={t('etichetta.annulla')} avviso={errore}>
          {conferma}
        </BarraPannello>
      </form>
    );
  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={t('etichetta.titolo')}
      className="flex flex-col gap-3"
    >
      {campi}
      {errore}
      <div className="flex flex-wrap gap-2">
        {conferma}
        {onAnnulla ? (
          <Pulsante type="button" variante="secondario" onClick={onAnnulla}>
            {t('etichetta.annulla')}
          </Pulsante>
        ) : null}
      </div>
    </form>
  );
}

/**
 * Foglio da stampare: apre la finestra di stampa una volta; a schermo l'esito e il pulsante per
 * stampare di nuovo, che registra una ristampa (ogni stampa lascia traccia nell'audit).
 */
export function FoglioEtichettaLotto({
  tenantId,
  e,
  salta,
  puoStampare,
  onStampata,
}: StampaLotto & {
  tenantId: string;
  puoStampare: boolean;
  onStampata: (x: StampaLotto) => void;
}) {
  const { t } = useTranslation('lotti');
  const ristampa = useStampaEtichettaLotto(tenantId, e.scheda.sedeId);
  // Una sola finestra di stampa anche con il doppio montaggio di StrictMode in sviluppo.
  const stampato = useRef(false);
  useEffect(() => {
    document.body.classList.add(CLASSE_BODY_STAMPA);
    if (!stampato.current) {
      stampato.current = true;
      window.print();
    }
    return () => {
      document.body.classList.remove(CLASSE_BODY_STAMPA);
    };
  }, []);
  return (
    <section className="flex flex-col gap-2">
      <AvvisoOk>
        {e.ristampa
          ? t('etichetta.ristampaRegistrata', { count: e.copie })
          : t('etichetta.registrata', { count: e.copie })}
      </AvvisoOk>
      {ristampa.error ? <AvvisoErrore errore={ristampa.error} /> : null}
      {puoStampare ? (
        <Pulsante
          type="button"
          variante="secondario"
          className="self-start"
          disabled={ristampa.isPending}
          onClick={() => {
            ristampa.mutate(
              { lottoId: e.scheda.id, copie: e.copie, formatoId: e.formato?.id ?? null },
              {
                onSuccess: (nuova) => {
                  onStampata({ e: nuova, salta });
                },
              },
            );
          }}
        >
          {t('etichetta.stampaDiNuovo')}
        </Pulsante>
      ) : null}
      <FoglioStampa
        formato={e.formato}
        copie={e.copie}
        salta={salta}
        etichetta={(compatta) => <EtichettaLotto s={e.scheda} compatta={compatta} />}
      />
    </section>
  );
}
