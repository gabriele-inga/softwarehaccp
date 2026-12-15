import type { PianoHaccp } from '@haccp/shared';
import {
  Badge,
  classiControllo,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  type Tono,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPiani, useNuovoPiano } from '../../api/piano.js';
import { queryContesto, querySedi } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazionePiano } from '../../componenti/illustrazioni/index.js';

const rotta = getRouteApi('/t/$tenantId/piano');
const classeCampo = classiControllo();

type StatoVersione = NonNullable<PianoHaccp['versione']>['stato'];
const TONO: Record<StatoVersione, Tono> = {
  bozza: 'neutro',
  in_approvazione: 'attenzione',
  approvata: 'successo',
  superata: 'neutro',
  rifiutata: 'critico',
};

/** Nuovo piano nel pannello laterale: creato, si apre subito il piano da compilare. */
function NuovoPiano({ tenantId, onChiudi }: { tenantId: string; onChiudi: () => void }) {
  const { t } = useTranslation('piano');
  const id = useId();
  const navigate = useNavigate();
  const sedi = useQuery(querySedi(tenantId));
  const crea = useNuovoPiano(tenantId);
  const [titolo, setTitolo] = useState('');
  const [sedeId, setSedeId] = useState('');
  const [tentato, setTentato] = useState(false);

  function invia() {
    setTentato(true);
    if (!titolo.trim()) return;
    crea.mutate(
      { titolo: titolo.trim(), sedeId: sedeId || null },
      {
        onSuccess: (p) => {
          void navigate({
            to: '/t/$tenantId/piano/$pianoId',
            params: { tenantId, pianoId: p.id },
          });
        },
      },
    );
  }
  return (
    <PannelloModulo
      titolo={t('nuovo')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('crea')}
      azioneInCorso={t('salvataggio')}
      inCorso={crea.isPending}
      avviso={crea.error ? <AvvisoErrore errore={crea.error} /> : null}
    >
      <Campo
        etichetta={t('titoloPiano')}
        value={titolo}
        maxLength={160}
        errori={tentato && !titolo.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setTitolo(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="font-medium md:text-sm">
          {t('ambito')}
        </label>
        <select
          id={id}
          className={classeCampo}
          value={sedeId}
          onChange={(e) => {
            setSedeId(e.target.value);
          }}
        >
          <option value="">{t('aziendale')}</option>
          {(sedi.data?.sedi ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome}
            </option>
          ))}
        </select>
      </div>
      <p className="text-sm text-neutro-600">{t('spiegazioneNuovo')}</p>
    </PannelloModulo>
  );
}

/**
 * F-060: piani HACCP visibili (aziendali e delle proprie sedi). F-270: tabella a tutta larghezza;
 * «Nuovo piano» apre il modulo nel pannello laterale.
 */
export function PaginaPiani() {
  const { t } = useTranslation('piano');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const contesto = useQuery(queryContesto(tenantId));
  const piani = useQuery(queryPiani(tenantId));
  const sedi = useQuery(querySedi(tenantId));
  const livello = contesto.data?.permessi.piano.livello;
  const scrittura = livello === 'scrittura' || livello === 'gestione';
  const [nuovo, setNuovo] = useState(false);
  const voci = piani.data?.piani;
  const ambito = (p: PianoHaccp) =>
    p.sedeId ? (sedi.data?.sedi.find((s) => s.id === p.sedeId)?.nome ?? '') : t('aziendale');
  const piano = (p: PianoHaccp) => ({
    to: '/t/$tenantId/piano/$pianoId' as const,
    params: { tenantId, pianoId: p.id },
  });
  const versione = (p: PianoHaccp) =>
    p.versione ? (
      <Badge tono={TONO[p.versione.stato]}>
        {t('versione', { n: p.versione.numero, stato: t(`stati.${p.versione.stato}`) })}
      </Badge>
    ) : null;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={t('avviso')}
        azioni={
          scrittura ? (
            <Pulsante
              onClick={() => {
                setNuovo(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovo')}
            </Pulsante>
          ) : null
        }
      />
      {piani.error ? <AvvisoErrore errore={piani.error} /> : null}
      {piani.isPending ? <AttesaElenco /> : null}
      {voci?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazionePiano className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuno')}
          testo={scrittura ? t('spiegazioneNuovo') : t('vuoto')}
        />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(p) => p.id}
          colonne={[
            {
              id: 'titolo',
              titolo: t('colonne.titolo'),
              cella: (p) => (
                <Link {...piano(p)} className={classeApriInTabella}>
                  {p.titolo}
                </Link>
              ),
            },
            { id: 'ambito', titolo: t('ambito'), className: 'w-72', cella: ambito },
            {
              id: 'versione',
              titolo: t('colonne.versione'),
              className: 'w-64',
              cella: (p) => versione(p) ?? <CellaVuota />,
            },
          ]}
          riga={(p) => <ContenutoRiga nome={p.titolo} stato={versione(p)} dati={[ambito(p)]} />}
          apri={(p, proprieta) => <Link {...piano(p)} {...proprieta} />}
          onApri={(p) => {
            void navigate(piano(p));
          }}
        />
      ) : null}
      {nuovo ? (
        <NuovoPiano
          tenantId={tenantId}
          onChiudi={() => {
            setNuovo(false);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
