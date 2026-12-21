import { Pulsante, Scheda } from '@haccp/ui';
import { useMutation } from '@tanstack/react-query';
import { Mail, Phone, RefreshCw } from 'lucide-react';
import { chiamate } from '../../api/chiamate.js';
import { eErroreApi } from '../../api/errori.js';
import type { Referente, SchedaAzienda } from '../../api/schemi.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { quandoCalcolato } from '../../componenti/calcolo.js';
import { oraTra } from '../../componenti/ora.js';
import { IndicatoreUtilizzo } from '../../componenti/StatoAzienda.js';
import { PulsanteTesto } from '../../componenti/PulsanteTesto.js';
import { Voce } from '../../componenti/Voce.js';
import { it } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';
import { motivoIndicatore, ultimoAccesso } from '../clienti/testi-riga.js';
import { collegamentoEmail, collegamentoTelefono } from './contatti.js';

const t = it.scheda.prima;

function ComeSta({ scheda }: { scheda: SchedaAzienda }) {
  const { riepilogo: r, azienda, oggi } = scheda;
  if (r === null) return <p className="text-sm text-neutro-600">{t.senzaNumeri}</p>;
  const motivo = motivoIndicatore({ ...r, stato: azienda.stato });
  return (
    <>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base font-semibold">
        <IndicatoreUtilizzo livello={r.indicatore} />
        {motivo}
      </p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Voce nome={t.ultimoAccesso}>{ultimoAccesso(r.ultimoAccesso, oggi)}</Voce>
        <Voce nome={t.ultimaOperazione}>{ultimoAccesso(r.ultimaOperazione, oggi)}</Voce>
        <Voce className="col-span-2" nome={t.utentiAttivi}>
          {t.utenti(r.utentiAttivi7, r.utentiAttivi30, r.utentiTotali)}
        </Voce>
      </dl>
    </>
  );
}

/** Nome, telefono ed email. I collegamenti ci sono solo se il contatto ha una forma sicura. */
export function Contatto({
  referente: r,
  secondario = false,
}: {
  referente: Referente;
  /** Non è la persona da chiamare per prima: «Chiama» non è l'azione principale. */
  secondario?: boolean;
}) {
  const tel = collegamentoTelefono(r.telefono);
  const mail = collegamentoEmail(r.email);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="min-w-0 [overflow-wrap:anywhere]">
        <span className="text-base font-semibold">{r.nome}</span>
        {r.ruolo ? <span className="block text-sm text-neutro-600">{r.ruolo}</span> : null}
      </p>
      <dl className="flex flex-col gap-3">
        <Voce nome={t.telefono}>{r.telefono ?? t.senzaTelefono}</Voce>
        {r.email === null ? null : <Voce nome={t.email}>{r.email}</Voce>}
      </dl>
      {tel || mail ? (
        <div className="flex flex-wrap gap-2">
          {tel ? (
            <Pulsante
              asChild
              variante={secondario ? 'secondario' : 'primario'}
              className="max-md:flex-1"
            >
              <a href={tel}>
                <Phone aria-hidden="true" className="size-5 md:size-4" />
                {t.chiama}
              </a>
            </Pulsante>
          ) : null}
          {mail ? (
            <Pulsante asChild variante="secondario" className="max-md:flex-1">
              <a href={mail}>
                <Mail aria-hidden="true" className="size-5 md:size-4" />
                {t.scrivi}
              </a>
            </Pulsante>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Ricalcolo({ onChiesto }: { onChiesto: () => void }) {
  const ricalcolo = useMutation({ mutationFn: chiamate.ricalcola, onSuccess: onChiesto });
  const errore = ricalcolo.error;
  const giaChiesto = eErroreApi(errore) && errore.stato === 429;
  return (
    <>
      <Pulsante
        variante="secondario"
        disabled={ricalcolo.isPending || ricalcolo.isSuccess}
        onClick={() => {
          ricalcolo.mutate();
        }}
      >
        <RefreshCw aria-hidden="true" className="size-5 md:size-4" />
        {t.ricalcola}
      </Pulsante>
      <div role="status" className="w-full empty:hidden">
        {ricalcolo.isSuccess ? <p className="text-sm">{t.ricalcoloChiesto}</p> : null}
        {giaChiesto ? (
          <p className="text-sm">
            {t.ricalcoloGiaChiesto(
              errore.riprovaTraSecondi === undefined ? null : oraTra(errore.riprovaTraSecondi),
            )}
          </p>
        ) : null}
      </div>
      {errore && !giaChiesto ? <AvvisoErrore errore={errore} /> : null}
    </>
  );
}

/** Ciò che serve nei secondi prima di una telefonata: come sta l'azienda e chi chiamare. */
export function PrimaDiChiamare({
  scheda,
  onRicalcoloChiesto,
  onModifica,
}: {
  scheda: SchedaAzienda;
  onRicalcoloChiesto: () => void;
  /** Porta al riquadro dove si cambiano rapporto e referenti: qui si leggono soltanto. */
  onModifica: () => void;
}) {
  const { commerciale: c, referenti, calcolatoIl, oggi } = scheda;
  const principale = referenti[0];
  return (
    <Scheda className="gap-5">
      <h2 className="text-titolo-sezione">{t.titolo}</h2>
      <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
        <section aria-label={t.comeSta} className="flex min-w-0 flex-col gap-4">
          <h3 className="text-titolo-scheda">{t.comeSta}</h3>
          <ComeSta scheda={scheda} />
        </section>
        <section aria-label={t.chiChiamare} className="flex min-w-0 flex-col gap-4">
          <h3 className="text-titolo-scheda">{t.chiChiamare}</h3>
          {principale ? (
            <Contatto referente={principale} />
          ) : (
            <p className="text-sm text-neutro-600">{t.senzaReferente}</p>
          )}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Voce nome={t.rapporto}>{it.azienda.statiCommerciali[c.statoCommerciale]}</Voce>
            <Voce nome={t.assegnatario}>
              {c.assegnatario === null
                ? t.nessuno
                : !c.assegnatario.attivo
                  ? t.nonAttivo(c.assegnatario.nome)
                  : c.assegnatario.nome}
            </Voce>
          </dl>
          <PulsanteTesto className="self-start" onClick={onModifica}>
            {lavoro.commerciale.vaiAModificare}
          </PulsanteTesto>
        </section>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-bordo pt-4">
        <p className="text-sm text-neutro-600 tabular-nums">
          {calcolatoIl === null ? null : quandoCalcolato(calcolatoIl, oggi)}
        </p>
        <Ricalcolo onChiesto={onRicalcoloChiesto} />
      </div>
    </Scheda>
  );
}
