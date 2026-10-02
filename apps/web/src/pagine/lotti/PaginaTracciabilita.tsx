import type { LottoCollegato, PreparazioneCollegata } from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  percorsoTracciabilita,
  queryCercaLotti,
  queryCercaPreparazioni,
  queryTracciabilita,
  type OrigineTracciabilita,
} from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';

const rotta = getRouteApi('/t/$tenantId/tracciabilita');
const classeVoce = 'flex min-h-tocco flex-col justify-center rounded-lg bg-white p-4 underline';
const data = (giorno: string | null) => (giorno ? giorno.split('-').reverse().join('/') : '—');
const giornoDi = (iso: string) =>
  new Date(iso).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' });

function Ricerca({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('lotti');
  const [testo, setTesto] = useState('');
  const [cercato, setCercato] = useState('');
  const lotti = useQuery({
    ...queryCercaLotti(tenantId, sedeId, cercato),
    enabled: cercato !== '',
  });
  const preparazioni = useQuery({
    ...queryCercaPreparazioni(tenantId, sedeId, cercato),
    enabled: cercato !== '',
  });
  function invia(e: FormEvent) {
    e.preventDefault();
    setCercato(testo.trim().slice(0, 80));
  }
  const vuoto = lotti.data?.lotti.length === 0 && preparazioni.data?.preparazioni.length === 0;
  return (
    <>
      <form noValidate onSubmit={invia} role="search" className="flex flex-col gap-3">
        <Campo
          etichetta={t('tracciabilita.cerca')}
          value={testo}
          onChange={(e) => {
            setTesto(e.target.value);
          }}
        />
        <Pulsante type="submit" className="self-start">
          {t('tracciabilita.bottoneCerca')}
        </Pulsante>
      </form>
      {lotti.error ? <AvvisoErrore errore={lotti.error} /> : null}
      {preparazioni.error ? <AvvisoErrore errore={preparazioni.error} /> : null}
      {vuoto ? <p>{t('tracciabilita.nessunRisultato')}</p> : null}
      {lotti.data && lotti.data.lotti.length > 0 ? (
        <section className="flex flex-col gap-2" aria-labelledby="trovati-lotti">
          <h2 id="trovati-lotti" className="text-lg font-semibold">
            {t('tracciabilita.lottiTrovati')}
          </h2>
          {lotti.data.lotti.map((l) => (
            <Link
              key={l.id}
              to="/t/$tenantId/tracciabilita"
              params={{ tenantId }}
              search={{ lotto: l.id }}
              className={classeVoce}
            >
              {t('tracciabilita.lotto', { materia: l.materia, codice: l.codice })}
            </Link>
          ))}
        </section>
      ) : null}
      {preparazioni.data && preparazioni.data.preparazioni.length > 0 ? (
        <section className="flex flex-col gap-2" aria-labelledby="trovate-preparazioni">
          <h2 id="trovate-preparazioni" className="text-lg font-semibold">
            {t('tracciabilita.preparazioniTrovate')}
          </h2>
          {preparazioni.data.preparazioni.map((p) => (
            <Link
              key={p.id}
              to="/t/$tenantId/tracciabilita"
              params={{ tenantId }}
              search={{ preparazione: p.id }}
              className={classeVoce}
            >
              {t('opzionePreparazione', { nome: p.nome, lotto: p.lottoInterno })}
            </Link>
          ))}
        </section>
      ) : null}
    </>
  );
}

function ElencoPreparazioni({
  tenantId,
  id,
  titolo,
  voci,
  vuoto,
}: {
  tenantId: string;
  id: string;
  titolo: string;
  voci: readonly PreparazioneCollegata[];
  vuoto?: string;
}) {
  const { t } = useTranslation('lotti');
  if (voci.length === 0 && !vuoto) return null;
  return (
    <section className="flex flex-col gap-2" aria-labelledby={id}>
      <h2 id={id} className="text-lg font-semibold">
        {titolo}
      </h2>
      {voci.length === 0 ? <p>{vuoto}</p> : null}
      <ul className="flex flex-col gap-2">
        {voci.map((p) => (
          <li key={p.id}>
            <Link
              to="/t/$tenantId/tracciabilita"
              params={{ tenantId }}
              search={{ preparazione: p.id }}
              className={classeVoce}
            >
              <span>
                {t('tracciabilita.preparazioneCollegata', {
                  nome: p.nome,
                  lotto: p.lottoInterno,
                  data: giornoDi(p.preparataIl),
                })}
              </span>
              <span className="text-sm text-neutro-700 no-underline">
                {t('tracciabilita.livello', { n: p.livello })}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ElencoLotti({ tenantId, voci }: { tenantId: string; voci: readonly LottoCollegato[] }) {
  const { t } = useTranslation('lotti');
  if (voci.length === 0) return null;
  return (
    <section className="flex flex-col gap-2" aria-labelledby="monte-lotti">
      <h2 id="monte-lotti" className="text-lg font-semibold">
        {t('tracciabilita.aMonteLotti')}
      </h2>
      <ul className="flex flex-col gap-2">
        {voci.map((l) => (
          <li key={l.id}>
            <Link
              to="/t/$tenantId/tracciabilita"
              params={{ tenantId }}
              search={{ lotto: l.id }}
              className={classeVoce}
            >
              <span>
                {t('tracciabilita.lottoCollegato', {
                  materia: l.materia,
                  codice: l.codice,
                  scadenza: data(l.scadenza),
                  fornitore: l.fornitore ?? '—',
                })}
              </span>
              <span className="text-sm text-neutro-700 no-underline">
                {t('tracciabilita.livello', { n: l.livello })}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Catena({
  tenantId,
  sedeId,
  origine,
  id,
}: {
  tenantId: string;
  sedeId: string;
  origine: OrigineTracciabilita;
  id: string;
}) {
  const { t } = useTranslation('lotti');
  const contesto = useQuery(queryContesto(tenantId));
  const catena = useQuery(queryTracciabilita(tenantId, sedeId, origine, id));
  const puoAprireNc = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.nc.livello ?? 'nessuno',
  );
  const c = catena.data;
  const nomeOrigine = c?.lotto
    ? t('tracciabilita.lotto', { materia: c.lotto.materia, codice: c.lotto.codice })
    : c?.preparazione
      ? t('opzionePreparazione', { nome: c.preparazione.nome, lotto: c.preparazione.lottoInterno })
      : '';
  return (
    <>
      <Link
        to="/t/$tenantId/tracciabilita"
        params={{ tenantId }}
        className="flex min-h-tocco items-center self-start underline"
      >
        {t('tracciabilita.altraRicerca')}
      </Link>
      {catena.error ? <AvvisoErrore errore={catena.error} /> : null}
      {c ? (
        <>
          <section className="flex flex-col gap-1 rounded-lg bg-white p-4">
            <h2 className="text-lg font-semibold">{nomeOrigine}</h2>
            <p className="text-sm text-neutro-700">
              {c.lotto
                ? t('tracciabilita.dettaglioLotto', {
                    scadenza: data(c.lotto.scadenza),
                    fornitore: c.lotto.fornitore ?? '—',
                    ricevuto: giornoDi(c.lotto.ricevutoIl),
                  })
                : c.preparazione
                  ? t('tracciabilita.dettaglioPreparazione', {
                      data: giornoDi(c.preparazione.preparataIl),
                      operatore: c.preparazione.operatore,
                    })
                  : null}
            </p>
          </section>
          <div className="flex flex-wrap gap-3">
            <Pulsante asChild variante="secondario">
              <a
                href={`/api/v1${percorsoTracciabilita(tenantId, sedeId, origine, id)}.csv`}
                download
              >
                {t('tracciabilita.scarica')}
              </a>
            </Pulsante>
            {puoAprireNc ? (
              <Pulsante asChild variante="secondario">
                <Link
                  to="/t/$tenantId/nc/nuova"
                  params={{ tenantId }}
                  search={{
                    titolo: t('tracciabilita.titoloNc', {
                      lotto: c.lotto?.codice ?? c.preparazione?.lottoInterno ?? '',
                    }),
                    descrizione: t('tracciabilita.descrizioneNc', {
                      origine: nomeOrigine,
                      valle:
                        c.aValle
                          .map((p) =>
                            t('opzionePreparazione', { nome: p.nome, lotto: p.lottoInterno }),
                          )
                          .join('; ') || t('tracciabilita.nessuna'),
                    }),
                  }}
                >
                  {t('tracciabilita.apriNc')}
                </Link>
              </Pulsante>
            ) : null}
          </div>
          <ElencoLotti tenantId={tenantId} voci={c.aMonte.lotti} />
          <ElencoPreparazioni
            tenantId={tenantId}
            id="monte-preparazioni"
            titolo={t('tracciabilita.aMontePreparazioni')}
            voci={c.aMonte.preparazioni}
          />
          <ElencoPreparazioni
            tenantId={tenantId}
            id="valle"
            titolo={t('tracciabilita.aValle')}
            voci={c.aValle}
            vuoto={t('tracciabilita.nessunaAValle')}
          />
        </>
      ) : null}
    </>
  );
}

/** F-143: ricerca di un lotto o di una preparazione e catena a monte e a valle. */
export function PaginaTracciabilita() {
  const { t } = useTranslation('lotti');
  const { tenantId } = rotta.useParams();
  const search = rotta.useSearch();
  const { sede } = useSedeCorrente(tenantId);
  const origine: [OrigineTracciabilita, string] | null = search.lotto
    ? ['lotti', search.lotto]
    : search.preparazione
      ? ['preparazioni', search.preparazione]
      : null;
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{t('tracciabilita.titolo')}</h1>
        {sede ? <p className="text-neutro-700">{sede.nome}</p> : null}
      </header>
      {origine ? null : <p className="text-neutro-700">{t('tracciabilita.spiegazione')}</p>}
      {sede && origine ? (
        <Catena tenantId={tenantId} sedeId={sede.id} origine={origine[0]} id={origine[1]} />
      ) : null}
      {sede && !origine ? <Ricerca tenantId={tenantId} sedeId={sede.id} /> : null}
    </div>
  );
}
