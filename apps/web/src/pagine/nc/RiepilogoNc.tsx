import type { NonConformita, StatoNc } from '@haccp/shared';
import { classi, Pulsante, Scheda } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { Check, ChevronRight, ClipboardList, UserCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useInvioUnico } from '../../api/invio-unico.js';
import { useModificaNc, useTransizioneNc } from '../../api/nc.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Firma } from '../../componenti/Firma.js';
import { AreaTesto } from './campi.js';
import { classeSchedaNc, dataOraNc, giornoNc, StatoNcIndicatore } from './comune.js';
import { IndicatoreGravita } from './PaginaGravita.js';

/** Il percorso di una non conformità, negli stati della macchina a stati (docs/05). */
const PASSI = ['aperta', 'in_trattamento', 'in_verifica', 'chiusa'] as const;

/**
 * F-266: a che punto è la non conformità. I passi fatti hanno la spunta, quello attuale il punto
 * pieno e il nome in evidenza, quelli che mancano il cerchio vuoto: mai il solo colore. Una non
 * conformità annullata non ha un percorso da mostrare.
 */
function Passi({ stato }: { stato: StatoNc }) {
  const { t } = useTranslation('nc');
  const attuale = PASSI.findIndex((p) => p === stato);
  if (attuale < 0) return null;
  const chiusa = stato === 'chiusa';
  return (
    <ol aria-label={t('passi.titolo')} className="grid grid-cols-4">
      {PASSI.map((passo, i) => {
        const fatto = i < attuale || chiusa;
        const qui = i === attuale && !chiusa;
        return (
          <li
            key={passo}
            aria-current={i === attuale ? 'step' : undefined}
            className="relative flex min-w-0 flex-col items-center gap-1.5 text-center"
          >
            {i > 0 ? (
              <span
                aria-hidden="true"
                className={classi(
                  'absolute top-[0.6875rem] right-1/2 -left-1/2 h-0.5',
                  i <= attuale ? 'bg-primario' : 'bg-primario/20',
                )}
              />
            ) : null}
            <span
              aria-hidden="true"
              className={classi(
                'relative z-10 flex size-6 items-center justify-center rounded-full border-2',
                fatto
                  ? 'border-primario bg-primario text-primario-testo'
                  : qui
                    ? 'border-primario bg-superficie'
                    : 'border-bordo-controllo bg-superficie',
              )}
            >
              {fatto ? (
                <Check className="size-3.5" strokeWidth={3} />
              ) : qui ? (
                <span className="size-2 rounded-full bg-primario" />
              ) : null}
            </span>
            <span
              className={classi(
                'px-0.5 text-xs leading-tight',
                i === attuale
                  ? 'font-semibold text-neutro-900'
                  : fatto
                    ? 'font-medium text-neutro-700'
                    : 'text-neutro-600',
              )}
            >
              {t(`stati.${passo}`)}{' '}
              {/*
                Dentro la stessa etichetta, non accanto: così nessun elemento dell'indicatore ha per
                testo il solo nome di uno stato. Il nome da solo («Chiusa») resta dell'etichetta di
                stato, ed è quello che gli E2E aspettano per sapere che la chiusura è avvenuta.
              */}
              <span className="sr-only">
                {t(fatto ? 'passi.fatto' : qui ? 'passi.attuale' : 'passi.daFare')}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Una voce del riepilogo: etichetta piccola sopra, valore sotto. */
function Dato({ etichetta, children }: { etichetta: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-xs font-medium text-neutro-600">{etichetta}</dt>
      <dd className="[overflow-wrap:anywhere] font-medium text-neutro-900">{children}</dd>
    </div>
  );
}

/**
 * F-266: riepilogo della non conformità: stato e gravità, a che punto è, quando e da chi è stata
 * rilevata, responsabile e date, con «Assegna a me» per chi la gestisce.
 */
export function RiepilogoNc({
  tenantId,
  nc,
  gestione,
  io,
}: {
  tenantId: string;
  nc: NonConformita;
  gestione: boolean;
  io: string;
}) {
  const { t } = useTranslation('nc');
  const modifica = useModificaNc(tenantId, nc.id);
  const invio = useInvioUnico();
  const puoAssegnare = nc.permessi.modifica && gestione && nc.responsabile?.id !== io;
  return (
    <Scheda className="gap-4 md:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatoNcIndicatore stato={nc.stato} />
        {nc.gravita ? <IndicatoreGravita gravita={nc.gravita} /> : null}
      </div>
      <Passi stato={nc.stato} />
      <p className="text-sm text-neutro-600">
        {t('rilevata', {
          quando: dataOraNc(nc.rilevataIl),
          nome: nc.rilevataDa.nome,
          origine: t(`origini.${nc.origine}`),
        })}
        {nc.punto ? ` · ${nc.punto.nome}` : ''}
      </p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-primario/10 pt-4 text-sm">
        <Dato etichetta={t('campi.responsabile')}>
          {nc.responsabile?.nome ?? t('nessunResponsabile')}
        </Dato>
        {nc.scadenzaAzione ? (
          <Dato etichetta={t('campi.scadenzaAzione')}>
            <span className="tabular-nums">{giornoNc(nc.scadenzaAzione)}</span>
          </Dato>
        ) : null}
        {nc.chiusaIl ? (
          <Dato etichetta={t('chiusaIl')}>
            <span className="tabular-nums">{dataOraNc(nc.chiusaIl)}</span>
          </Dato>
        ) : null}
      </dl>
      {puoAssegnare ? (
        <Pulsante
          variante="secondario"
          className="w-full"
          disabled={modifica.isPending}
          onClick={() => {
            void invio(() => modifica.mutateAsync({ responsabileId: io }));
          }}
        >
          <UserCheck aria-hidden="true" className="size-4" />
          {t('assegnaAMe')}
        </Pulsante>
      ) : null}
      {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
      {nc.registrazioneId ? (
        <Link
          to="/t/$tenantId/registri/$registrazioneId"
          params={{ tenantId, registrazioneId: nc.registrazioneId }}
          className="-mx-2 flex min-h-tocco items-center gap-2 rounded-md px-2 text-sm font-semibold text-accento hover:bg-primario/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-controllo"
        >
          <ClipboardList aria-hidden="true" className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">{t('vediRegistrazione')}</span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
        </Link>
      ) : null}
    </Scheda>
  );
}

/** Etichetta del pulsante per passare allo stato `a`. */
function useEtichettaAzione() {
  const { t } = useTranslation('nc');
  return (da: StatoNc, a: StatoNc): string => {
    switch (a) {
      case 'in_trattamento':
        return da === 'in_verifica' ? t('azioni.riprendi') : t('azioni.tratta');
      case 'in_verifica':
        return t('azioni.in_verifica');
      case 'chiusa':
        return t('azioni.chiusa');
      default:
        return t('azioni.annullata');
    }
  };
}

/**
 * Le azioni disponibili nello stato attuale (F-051), con la nota facoltativa; la chiusura passa
 * dalla firma (F-053). F-266: i pulsanti stanno in colonna nel riepilogo, il primo in evidenza.
 */
export function Transizioni({ tenantId, nc }: { tenantId: string; nc: NonConformita }) {
  const { t } = useTranslation('nc');
  const passa = useTransizioneNc(tenantId, nc.id);
  // F-401: un tocco ripetuto prima del nuovo disegno non manda un secondo passaggio di stato.
  const invio = useInvioUnico();
  const etichetta = useEtichettaAzione();
  const [nota, setNota] = useState('');
  const [firmando, setFirmando] = useState(false);
  if (nc.permessi.transizioni.length === 0) return null;
  // F-053: la chiusura si offre solo dopo una verifica efficace.
  const transizioni = nc.permessi.transizioni.filter(
    (a) => a !== 'chiusa' || nc.esitoVerifica === 'efficace',
  );
  // Un solo pulsante in evidenza: il primo passo che porta avanti (non l'annullamento).
  const principale = transizioni.find((a) => a !== 'annullata');
  return (
    <section className={classeSchedaNc} aria-label={t('cambiaStato')}>
      <h2 className="text-titolo-sezione">{t('cambiaStato')}</h2>
      <AreaTesto etichetta={t('nota')} valore={nota} onValore={setNota} />
      <div className="flex flex-col gap-2">
        {transizioni.map((a) => (
          <Pulsante
            key={a}
            variante={a === principale ? 'primario' : 'secondario'}
            className="w-full py-1.5"
            disabled={passa.isPending}
            onClick={() => {
              if (a === 'chiusa') {
                setFirmando(true);
                return;
              }
              void invio(async () => {
                await passa.mutateAsync({ a, nota: nota.trim() || null });
                setNota('');
              });
            }}
          >
            {etichetta(nc.stato, a)}
          </Pulsante>
        ))}
      </div>
      {firmando ? (
        <div className="animate-comparsa motion-reduce:animate-dissolvenza">
          <Firma
            tenantId={tenantId}
            sedeId={nc.sedeId}
            entitaTipo="non_conformita"
            entitaId={nc.id}
            azione="chiude"
            riepilogo={t('riepilogoChiusura', {
              codice: nc.codice,
              titolo: nc.titolo,
              azione: nc.azioneCorrettiva ?? '—',
            })}
            occupato={passa.isPending}
            onFirmata={(f) => {
              passa.mutate(
                { a: 'chiusa', nota: nota.trim() || null, firmaId: f.id },
                {
                  onSuccess: () => {
                    setFirmando(false);
                  },
                },
              );
            }}
          />
        </div>
      ) : null}
      {passa.error ? <AvvisoErrore errore={passa.error} /> : null}
    </section>
  );
}
