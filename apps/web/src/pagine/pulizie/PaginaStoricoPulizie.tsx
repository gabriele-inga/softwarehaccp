import {
  ATTIVITA_PULIZIE,
  type EsecuzionePulizia,
  type FiltriStoricoPulizie,
  type StoricoPulizie,
} from '@haccp/shared';
import {
  Badge,
  CampoTesto,
  classiRigaElenco,
  classiTabella,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryStoricoPulizie } from '../../api/pulizie.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { dataOra } from '../registri/PaginaRegistri.js';

const rotta = getRouteApi('/t/$tenantId/pulizie/storico');

type Filtri = Omit<FiltriStoricoPulizie, 'cursore' | 'limite'>;

function Filtro({
  etichetta,
  children,
}: {
  etichetta: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {etichetta}
      </label>
      {children(id)}
    </div>
  );
}

function PannelloFiltri({
  filtri,
  opzioni,
  onFiltri,
}: {
  filtri: Filtri;
  opzioni: Pick<StoricoPulizie, 'addetti' | 'locali'> | undefined;
  onFiltri: (f: Filtri) => void;
}) {
  const { t } = useTranslation('pulizie');
  const imposta = (k: keyof Filtri, v: string) => {
    onFiltri({ ...filtri, [k]: v === '' ? undefined : v });
  };
  return (
    <Scheda>
      <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <legend className="sr-only">{t('filtri')}</legend>
        <Filtro etichetta={t('dal')}>
          {(id) => (
            <CampoTesto
              id={id}
              type="date"
              value={filtri.dal ?? ''}
              max={filtri.al}
              onChange={(e) => {
                imposta('dal', e.target.value);
              }}
            />
          )}
        </Filtro>
        <Filtro etichetta={t('al')}>
          {(id) => (
            <CampoTesto
              id={id}
              type="date"
              value={filtri.al ?? ''}
              min={filtri.dal}
              onChange={(e) => {
                imposta('al', e.target.value);
              }}
            />
          )}
        </Filtro>
        <Filtro etichetta={t('locale')}>
          {(id) => (
            <Selezione
              id={id}
              value={filtri.locale ?? ''}
              onChange={(e) => {
                imposta('locale', e.target.value);
              }}
            >
              <option value="">{t('tutti')}</option>
              {(opzioni?.locali ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nome}
                </option>
              ))}
            </Selezione>
          )}
        </Filtro>
        <Filtro etichetta={t('addetto')}>
          {(id) => (
            <Selezione
              id={id}
              value={filtri.addetto ?? ''}
              onChange={(e) => {
                imposta('addetto', e.target.value);
              }}
            >
              <option value="">{t('tutti')}</option>
              {(opzioni?.addetti ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome}
                </option>
              ))}
            </Selezione>
          )}
        </Filtro>
        <Filtro etichetta={t('attivita')}>
          {(id) => (
            <Selezione
              id={id}
              value={filtri.attivita ?? ''}
              onChange={(e) => {
                imposta('attivita', e.target.value);
              }}
            >
              <option value="">{t('tutteAttivita')}</option>
              {ATTIVITA_PULIZIE.map((a) => (
                <option key={a} value={a}>
                  {t(`attivitaNomi.${a}`)}
                </option>
              ))}
            </Selezione>
          )}
        </Filtro>
      </fieldset>
    </Scheda>
  );
}

/** Attività (pulizia o sanificazione) e segnalazioni: inserimento tardivo, correzione. */
function Segni({ v }: { v: EsecuzionePulizia }) {
  const { t } = useTranslation('pulizie');
  return (
    <span className="flex flex-wrap gap-1">
      <Badge tono={v.attivita === 'sanificazione' ? 'info' : 'neutro'}>
        {t(`attivitaNomi.${v.attivita}`)}
      </Badge>
      {v.tardiva ? (
        <Badge tono="attenzione">
          {v.motivoRitardo ? t('tardivaMotivo', { motivo: v.motivoRitardo }) : t('tardiva')}
        </Badge>
      ) : null}
      {v.versione > 1 ? <Badge tono="neutro">{t('corretta')}</Badge> : null}
    </span>
  );
}

/**
 * F-173: storico delle pulizie e sanificazioni del piano della sede corrente: quando, quale voce
 * e quale addetto l'ha registrata, con gli inserimenti tardivi; filtri per periodo, locale,
 * addetto e attività. Schede su mobile, tabella su desktop; paginazione a cursore.
 */
export function PaginaStoricoPulizie() {
  const { t } = useTranslation('pulizie');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const [filtri, setFiltri] = useState<Filtri>({});
  const storico = useInfiniteQuery({
    ...queryStoricoPulizie(tenantId, sede?.id ?? '', filtri),
    enabled: sede !== undefined,
  });
  const pagine = storico.data?.pages ?? [];
  const voci = pagine.flatMap((p) => p.voci);
  const prima = pagine[0];
  const apri = (v: EsecuzionePulizia, children: ReactNode, className: string) => (
    <Link
      to="/t/$tenantId/registri/$registrazioneId"
      params={{ tenantId, registrazioneId: v.id }}
      aria-label={t('apriRegistrazione', { nome: v.superficie, quando: dataOra(v.eseguitaIl) })}
      className={className}
    >
      {children}
    </Link>
  );

  return (
    <ContenitorePagina larghezza="larga">
      <IntestazionePagina
        titolo={t('titoloStorico')}
        sottotitolo={sede?.nome}
        indietro={
          <Link
            to="/t/$tenantId/pulizie"
            params={{ tenantId }}
            aria-label={t('indietroPulizie')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      <p className="text-neutro-600">{t('spiegazioneStorico')}</p>
      <PannelloFiltri filtri={filtri} opzioni={prima} onFiltri={setFiltri} />
      {storico.error ? <AvvisoErrore errore={storico.error} /> : null}
      {prima ? (
        <p role="status" className="text-sm text-neutro-600">
          {t('totale', { count: prima.totale })}
        </p>
      ) : null}
      {storico.isSuccess && voci.length === 0 ? (
        <Scheda>
          <p className="text-neutro-600">{t('nessunaEsecuzione')}</p>
        </Scheda>
      ) : null}
      {voci.length > 0 ? (
        <>
          {/* Mobile: schede */}
          <Scheda spaziatura="nessuno" className="overflow-hidden md:hidden">
            <ElencoRighe data-testid="storico-pulizie-mobile">
              {voci.map((v) => (
                <li key={v.id}>
                  {apri(
                    v,
                    <>
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="font-medium">{v.superficie}</span>
                        <span className="text-sm text-neutro-600">
                          {[dataOra(v.eseguitaIl), v.locale, v.prodotto]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                        <span className="text-sm">{t('registrataDa', { addetto: v.addetto })}</span>
                        <Segni v={v} />
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        className="size-5 shrink-0 text-neutro-600"
                      />
                    </>,
                    classiRigaElenco,
                  )}
                </li>
              ))}
            </ElencoRighe>
          </Scheda>
          {/* Desktop: tabella */}
          <Scheda spaziatura="nessuno" className="hidden overflow-hidden md:flex">
            <table className={classiTabella.tabella} data-testid="storico-pulizie-tabella">
              <thead className={classiTabella.intestazione}>
                <tr>
                  <th className={classiTabella.cellaIntestazione}>{t('quando')}</th>
                  <th className={classiTabella.cellaIntestazione}>{t('voce')}</th>
                  <th className={classiTabella.cellaIntestazione}>{t('addetto')}</th>
                  <th className={classiTabella.cellaIntestazione}>{t('segnalazioni')}</th>
                </tr>
              </thead>
              <tbody>
                {voci.map((v) => (
                  <tr key={v.id} className={classiTabella.riga}>
                    <td className={`${classiTabella.cella} whitespace-nowrap`}>
                      {apri(v, dataOra(v.eseguitaIl), 'font-medium text-accento underline')}
                    </td>
                    <td className={classiTabella.cella}>
                      <span className="font-medium">{v.superficie}</span>
                      {v.locale ? <span className="block text-neutro-600">{v.locale}</span> : null}
                      {v.prodotto ? (
                        <span className="block text-neutro-600">{v.prodotto}</span>
                      ) : null}
                    </td>
                    <td className={classiTabella.cella}>{v.addetto}</td>
                    <td className={classiTabella.cella}>
                      <Segni v={v} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scheda>
        </>
      ) : null}
      {storico.hasNextPage ? (
        <Pulsante
          variante="secondario"
          disabled={storico.isFetchingNextPage}
          onClick={() => {
            void storico.fetchNextPage();
          }}
        >
          {t('caricaAltre')}
        </Pulsante>
      ) : null}
    </ContenitorePagina>
  );
}
