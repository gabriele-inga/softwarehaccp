import { ATTIVITA_PULIZIE, type EsecuzionePulizia, type FiltriStoricoPulizie } from '@haccp/shared';
import {
  Badge,
  CampoTesto,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Selezione,
} from '@haccp/ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryStoricoPulizie } from '../../api/pulizie.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneScrittura } from '../../componenti/illustrazioni/index.js';
import { dataOra } from '../registri/PaginaRegistri.js';

const rotta = getRouteApi('/t/$tenantId/pulizie/storico');

type Filtri = Omit<FiltriStoricoPulizie, 'cursore' | 'limite'>;

/** Attività (pulizia o sanificazione) e segnalazioni: inserimento tardivo, correzione. */
function Segni({ v }: { v: EsecuzionePulizia }) {
  const { t } = useTranslation('pulizie');
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
      <Badge tono={v.attivita === 'sanificazione' ? 'info' : 'neutro'}>
        {t(`attivitaNomi.${v.attivita}`)}
      </Badge>
      {v.tardiva ? <Badge tono="attenzione">{t('tardiva')}</Badge> : null}
      {v.versione > 1 ? <Badge tono="neutro">{t('corretta')}</Badge> : null}
      {/* Il motivo lo scrive chi registra ed è lungo quanto vuole: fuori dall'etichetta va a capo. */}
      {v.tardiva && v.motivoRitardo ? (
        <span className="text-sm [overflow-wrap:anywhere] text-neutro-600">{v.motivoRitardo}</span>
      ) : null}
    </span>
  );
}

/**
 * F-173: storico delle pulizie e sanificazioni del piano della sede corrente: quando, quale voce
 * e quale addetto l'ha registrata, con gli inserimenti tardivi; filtri per periodo, locale,
 * addetto e attività, paginazione a cursore. F-270: filtri nella barra strumenti, tabella a tutta
 * larghezza; senza freccia, perché la pagina è una voce del menu.
 */
export function PaginaStoricoPulizie() {
  const { t } = useTranslation('pulizie');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const { sede } = useSedeCorrente(tenantId);
  const [filtri, setFiltri] = useState<Filtri>({});
  const imposta = (campo: keyof Filtri, valore: string) => {
    setFiltri(
      (f) =>
        Object.fromEntries(
          Object.entries({ ...f, [campo]: valore }).filter(([, v]) => v),
        ) as Filtri,
    );
  };
  const storico = useInfiniteQuery({
    ...queryStoricoPulizie(tenantId, sede?.id ?? '', filtri),
    enabled: sede !== undefined,
  });
  const pagine = storico.data?.pages ?? [];
  const voci = pagine.flatMap((p) => p.voci);
  const prima = pagine[0];
  const attivi = Object.keys(filtri).length;
  const registrazione = (v: EsecuzionePulizia) => ({
    to: '/t/$tenantId/registri/$registrazioneId' as const,
    params: { tenantId, registrazioneId: v.id },
  });
  const nomeDi = (v: EsecuzionePulizia) =>
    t('apriRegistrazione', { nome: v.superficie, quando: dataOra(v.eseguitaIl) });

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titoloStorico')}
        sottotitolo={
          sede ? (
            <>
              {sede.nome}
              {prima ? <span aria-hidden="true"> · </span> : null}
              <span role="status" className="tabular-nums">
                {prima ? t('totale', { count: prima.totale }) : null}
              </span>
            </>
          ) : undefined
        }
      />
      <BarraStrumenti
        filtri={
          <>
            <FiltroBarra etichetta={t('dal')}>
              <CampoTesto
                type="date"
                className="md:w-36"
                value={filtri.dal ?? ''}
                max={filtri.al}
                onChange={(e) => {
                  imposta('dal', e.target.value);
                }}
              />
            </FiltroBarra>
            <FiltroBarra etichetta={t('al')}>
              <CampoTesto
                type="date"
                className="md:w-36"
                value={filtri.al ?? ''}
                min={filtri.dal}
                onChange={(e) => {
                  imposta('al', e.target.value);
                }}
              />
            </FiltroBarra>
          </>
        }
        altriFiltri={
          <>
            <FiltroBarra etichetta={t('locale')}>
              <Selezione
                value={filtri.locale ?? ''}
                onChange={(e) => {
                  imposta('locale', e.target.value);
                }}
              >
                <option value="">{t('tutti')}</option>
                {(prima?.locali ?? []).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nome}
                  </option>
                ))}
              </Selezione>
            </FiltroBarra>
            <FiltroBarra etichetta={t('addetto')}>
              <Selezione
                value={filtri.addetto ?? ''}
                onChange={(e) => {
                  imposta('addetto', e.target.value);
                }}
              >
                <option value="">{t('tutti')}</option>
                {(prima?.addetti ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nome}
                  </option>
                ))}
              </Selezione>
            </FiltroBarra>
            <FiltroBarra etichetta={t('attivita')}>
              <Selezione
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
            </FiltroBarra>
          </>
        }
        filtriAttivi={attivi}
        onTogliFiltri={() => {
          setFiltri({});
        }}
        aiuto={
          <Aiuto argomento={t('titoloStorico')}>
            <p>{t('spiegazioneStorico')}</p>
          </Aiuto>
        }
      />
      {storico.error ? <AvvisoErrore errore={storico.error} /> : null}
      {sede && storico.isPending ? <AttesaElenco /> : null}
      {storico.isSuccess && voci.length === 0 ? (
        attivi > 0 ? (
          <ElencoVuoto titolo={t('nessunaEsecuzione')} testo={t('cambiaFiltri')} />
        ) : (
          <ElencoVuoto
            illustrazione={<IllustrazioneScrittura className="w-20 shrink-0 md:w-24" />}
            titolo={t('storicoVuoto')}
            testo={t('spiegazioneStorico')}
          />
        )
      ) : null}
      {voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titoloStorico')}
          voci={voci}
          chiave={(v) => v.id}
          colonne={[
            {
              id: 'quando',
              titolo: t('quando'),
              className: 'w-44 whitespace-nowrap tabular-nums',
              cella: (v) => (
                <Link {...registrazione(v)} aria-label={nomeDi(v)} className={classeApriInTabella}>
                  {dataOra(v.eseguitaIl)}
                </Link>
              ),
            },
            {
              id: 'voce',
              titolo: t('voce'),
              cella: (v) => (
                <CellaNome
                  nome={v.superficie}
                  sotto={[v.locale, v.prodotto].filter(Boolean).join(' · ')}
                />
              ),
            },
            { id: 'addetto', titolo: t('addetto'), className: 'w-48', cella: (v) => v.addetto },
            {
              id: 'segnalazioni',
              titolo: t('segnalazioni'),
              className: 'w-80',
              cella: (v) => <Segni v={v} />,
            },
          ]}
          riga={(v) => (
            <ContenutoRiga
              nome={v.superficie}
              stato={<Segni v={v} />}
              dati={[dataOra(v.eseguitaIl), v.locale, v.prodotto]}
            >
              <span className="text-sm">{t('registrataDa', { addetto: v.addetto })}</span>
            </ContenutoRiga>
          )}
          apri={(v, proprieta) => (
            <Link {...registrazione(v)} aria-label={nomeDi(v)} {...proprieta} />
          )}
          onApri={(v) => {
            void navigate(registrazione(v));
          }}
        />
      ) : null}
      {storico.hasNextPage ? (
        <Pulsante
          variante="secondario"
          className="md:self-center"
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
