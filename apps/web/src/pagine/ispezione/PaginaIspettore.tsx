/**
 * F-172: vista senza account per l'organo di controllo, aperta dal QR. Il token è nel frammento
 * dell'URL (`/ispettore#…`): il browser non lo invia al server né lo mette nel Referer; la pagina
 * lo passa all'api in un header. Solo lettura, solo le sezioni scelte dall'azienda.
 */
import { FORMATO_TOKEN_ISPETTORE, type VistaIspettore } from '@haccp/shared';
import { Avviso, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryVistaIspettore, urlIspettore } from '../../api/accesso-ispettore.js';
import { ErroreApi } from '../../api/errori.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { SezionePlanimetrie } from '../planimetrie/VistaPlanimetria.js';
import { data, SezioniIspezione } from './sezioni.js';

const quando = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

const tokenValido = (hash: string) => {
  const t = hash.replace(/^#/, '');
  return FORMATO_TOKEN_ISPETTORE.test(t) ? t : null;
};

/** Scaricamento su richiesta: l'URL firmato si chiede solo al clic (e finisce nell'audit). */
function ScaricaConToken({
  token,
  cosa,
  nome,
  etichetta,
}: {
  token: string;
  cosa: { fileId: string } | 'pacchetto';
  nome: string;
  etichetta?: string;
}) {
  const { t } = useTranslation('accessoIspettore');
  const [stato, setStato] = useState<'pronto' | 'attesa' | 'errore'>('pronto');
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        disabled={stato === 'attesa'}
        aria-label={t('pubblica.scarica', { nome })}
        className="inline-flex min-h-tocco items-center gap-2 text-left font-medium text-accento underline disabled:opacity-50"
        onClick={() => {
          setStato('attesa');
          void urlIspettore(token, cosa).then(
            ({ url }) => {
              setStato('pronto');
              window.location.assign(url);
            },
            () => {
              setStato('errore');
            },
          );
        }}
      >
        <Download aria-hidden="true" className="size-5 shrink-0" />
        {stato === 'attesa' ? t('pubblica.scaricamento') : (etichetta ?? nome)}
      </button>
      {stato === 'errore' ? (
        <span role="alert" className="text-sm text-tono-critico">
          {t('pubblica.erroreScaricamento')}
        </span>
      ) : null}
    </span>
  );
}

function Pacchetto({
  token,
  stato,
  aggiorna,
}: {
  token: string;
  stato: NonNullable<VistaIspettore['pacchetto']>;
  aggiorna: () => void;
}) {
  const { t } = useTranslation('accessoIspettore');
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
      aria-labelledby="ispettore-pacchetto"
    >
      <h2 id="ispettore-pacchetto" className="text-titolo-sezione">
        {t('pubblica.pacchetto')}
      </h2>
      {stato === 'completato' ? (
        <ScaricaConToken
          token={token}
          cosa="pacchetto"
          nome={t('pubblica.pacchetto')}
          etichetta={t('pubblica.scaricaPacchetto')}
        />
      ) : stato === 'in_coda' || stato === 'in_corso' ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-neutro-600">{t('pubblica.pacchettoInPreparazione')}</p>
          <Pulsante type="button" variante="secondario" onClick={aggiorna}>
            {t('pubblica.aggiorna')}
          </Pulsante>
        </div>
      ) : (
        <p className="text-neutro-600">{t('pubblica.pacchettoNonDisponibile')}</p>
      )}
    </section>
  );
}

function Vista({ token }: { token: string }) {
  const { t } = useTranslation('accessoIspettore');
  const vista = useQuery(queryVistaIspettore(token));
  const v = vista.data;
  if (vista.isPending) return <p>{t('pubblica.caricamento')}</p>;
  if (vista.error) {
    return vista.error instanceof ErroreApi && vista.error.stato === 404 ? (
      <Avviso tono="attenzione" role="alert">
        {t('pubblica.nonValido')}
      </Avviso>
    ) : (
      <AvvisoErrore errore={vista.error} />
    );
  }
  if (!v) return null;
  return (
    <>
      <div className="flex flex-col gap-1">
        <p className="text-lg font-semibold">
          {t('pubblica.intestazione', { azienda: v.ragioneSociale, sede: v.sede })}
        </p>
        <p className="text-sm text-neutro-600">
          {t('pubblica.periodo', { dal: data(v.dal), al: data(v.al) })}
        </p>
        <p className="text-sm text-neutro-600">
          {t('pubblica.validoFino', { data: quando(v.scadeIl) })}
        </p>
      </div>
      {v.pacchetto ? (
        <Pacchetto
          token={token}
          stato={v.pacchetto}
          aggiorna={() => {
            void vista.refetch();
          }}
        />
      ) : null}
      <SezioniIspezione
        v={v}
        conManuale={v.sezioni.includes('manuale')}
        scarica={(fileId, nome) => <ScaricaConToken token={token} cosa={{ fileId }} nome={nome} />}
        planimetrie={
          v.planimetrie && v.planimetrie.length > 0 ? (
            // F-226: planimetrie dei locali, incluse con il manuale; immagini con il token.
            <SezionePlanimetrie
              planimetrie={v.planimetrie}
              chiaveUrl={token}
              caricaUrl={(fileId) => urlIspettore(token, { fileId }).then((r) => r.url)}
            />
          ) : null
        }
      />
    </>
  );
}

export function PaginaIspettore() {
  const { t } = useTranslation('accessoIspettore');
  const hash = useRouterState({ select: (s) => s.location.hash });
  const token = tokenValido(hash);
  return (
    <ContenitorePagina>
      <IntestazionePagina titolo={t('pubblica.titolo')} />
      <Avviso tono="info">{t('pubblica.nota')}</Avviso>
      {token ? (
        <Vista token={token} />
      ) : (
        <Avviso tono="attenzione" role="alert">
          {t('pubblica.senzaToken')}
        </Avviso>
      )}
    </ContenitorePagina>
  );
}
