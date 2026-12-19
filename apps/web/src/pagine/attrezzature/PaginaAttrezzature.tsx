import { COLONNE_CSV_ATTREZZATURE, modelloCsv, type Attrezzatura } from '@haccp/shared';
import { Badge, classiControllo, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryAttrezzature,
  urlCsvAttrezzature,
  useNuovaAttrezzatura,
} from '../../api/attrezzature.js';
import { queryContesto, queryLocali } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { useImportaEsporta } from '../../componenti/csv/ImportaEsporta.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneTermometro } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/attrezzature');
const classeCampo = classiControllo();

/** Nuova attrezzatura nel pannello laterale (F-270). */
function NuovaAttrezzatura({
  tenantId,
  sedeId,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  sedeId: string;
  onChiudi: () => void;
  onSalvata: () => void;
}) {
  const { t } = useTranslation('attrezzature');
  const idLocale = useId();
  const locali = useQuery(queryLocali(tenantId, sedeId));
  const crea = useNuovaAttrezzatura(tenantId, sedeId);
  const [nome, setNome] = useState('');
  const [localeId, setLocaleId] = useState('');
  const [tipo, setTipo] = useState('');
  const [tentato, setTentato] = useState(false);

  function invia() {
    setTentato(true);
    if (!nome.trim()) return;
    crea.mutate({ nome: nome.trim(), localeId: localeId || null, tipo }, { onSuccess: onSalvata });
  }
  return (
    <PannelloModulo
      titolo={t('nuova')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('aggiungi')}
      azioneInCorso={t('salvataggio')}
      inCorso={crea.isPending}
      avviso={crea.error ? <AvvisoErrore errore={crea.error} /> : null}
    >
      <Campo
        etichetta={t('nome')}
        value={nome}
        maxLength={120}
        errori={tentato && !nome.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <Campo
        etichetta={t('tipo')}
        value={tipo}
        maxLength={80}
        onChange={(e) => {
          setTipo(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idLocale} className="font-medium md:text-sm">
          {t('locale')}
        </label>
        <select
          id={idLocale}
          className={classeCampo}
          value={localeId}
          onChange={(e) => {
            setLocaleId(e.target.value);
          }}
        >
          <option value="">{t('nessunLocale')}</option>
          {(locali.data?.locali ?? []).map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </select>
      </div>
    </PannelloModulo>
  );
}

/**
 * F-047: attrezzature della sede corrente, ognuna con la sua scheda e il suo QR. F-270: tabella
 * con la barra strumenti; «Nuova attrezzatura» apre il pannello laterale.
 */
export function PaginaAttrezzature() {
  const { t } = useTranslation('attrezzature');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { sede, caricate } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery({
    ...queryAttrezzature(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';
  const [nuova, setNuova] = useState(false);
  const [salvata, setSalvata] = useState(false);
  // F-281: «Importa» (solo chi può creare attrezzature) ed «Esporta», affiancati nella barra.
  const csv = useImportaEsporta({
    tenantId,
    esporta: sede
      ? {
          nome: t('nomeCsv'),
          url: urlCsvAttrezzature(tenantId, sede.id),
          spiegazione: t('spiegazioneCsv'),
        }
      : null,
    importa:
      gestione && sede
        ? {
            percorso: `/sedi/${encodeURIComponent(sede.id)}/attrezzature/importa`,
            titolo: t('importa.titolo'),
            colonne: t('importa.colonne'),
            modello: modelloCsv(COLONNE_CSV_ATTREZZATURE),
            fileModello: t('importa.fileModello'),
          }
        : null,
  });

  const tutte = elenco.data?.attrezzature;
  const voci = tutte?.filter((a) =>
    contiene(filtri.cerca, [a.nome, a.tipo, a.marcaModello, a.matricola]),
  );
  const scheda = (a: Attrezzatura) => ({
    to: '/t/$tenantId/attrezzature/$sedeId/$attrezzaturaId' as const,
    params: { tenantId, sedeId: a.sedeId, attrezzaturaId: a.id },
  });
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          sede ? (
            <>
              {sede.nome}
              {voci ? <span aria-hidden="true"> · </span> : null}
              <span role="status" className="tabular-nums">
                {voci ? t('conteggio', { count: voci.length }) : null}
              </span>
            </>
          ) : undefined
        }
        azioni={
          gestione && sede ? (
            <Pulsante
              onClick={() => {
                setSalvata(false);
                setNuova(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuova')}
            </Pulsante>
          ) : null
        }
      />
      {caricate && !sede ? <p className="text-neutro-600">{t('nessunaSede')}</p> : null}
      {/* Con l'elenco vuoto la barra resta per chi può importare. */}
      {tutte && (tutte.length > 0 || gestione) ? (
        <BarraStrumenti
          azioni={[csv.azioni]}
          ricerca={{
            etichetta: t('cerca'),
            valore: filtri.cerca,
            onCambia: (cerca) => {
              filtri.cambia({ cerca });
            },
          }}
        />
      ) : null}
      {salvata ? <AvvisoOk>{t('aggiunta')}</AvvisoOk> : null}
      {csv.esito}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {sede && elenco.isPending ? <AttesaElenco /> : null}
      {tutte?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneTermometro className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuna')}
          testo={t('vuoto')}
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunaConRicerca')} testo={t('senzaRisultati')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(a) => a.id}
          colonne={[
            {
              id: 'nome',
              titolo: t('nome'),
              cella: (a) => (
                <Link {...scheda(a)} className={classeApriInTabella}>
                  {a.nome}
                </Link>
              ),
            },
            {
              id: 'tipo',
              titolo: t('colonne.tipo'),
              className: 'w-52',
              cella: (a) => a.tipo ?? <CellaVuota />,
            },
            {
              id: 'marca',
              titolo: t('marcaModello'),
              className: 'w-52',
              cella: (a) => a.marcaModello ?? <CellaVuota />,
            },
            {
              id: 'matricola',
              titolo: t('matricola'),
              className: 'w-44',
              cella: (a) => a.matricola ?? <CellaVuota />,
            },
            {
              id: 'stato',
              titolo: t('stato'),
              className: 'w-36',
              cella: (a) =>
                a.attiva ? (
                  <Badge tono="successo">{t('attiva')}</Badge>
                ) : (
                  <Badge>{t('disattivata')}</Badge>
                ),
            },
          ]}
          riga={(a) => (
            <ContenutoRiga
              nome={a.nome}
              stato={a.attiva ? null : <Badge>{t('disattivata')}</Badge>}
              dati={[a.tipo, a.marcaModello]}
            />
          )}
          apri={(a, proprieta) => <Link {...scheda(a)} {...proprieta} />}
          onApri={(a) => {
            void navigate(scheda(a));
          }}
        />
      ) : null}
      {nuova && sede ? (
        <NuovaAttrezzatura
          tenantId={tenantId}
          sedeId={sede.id}
          onChiudi={() => {
            setNuova(false);
          }}
          onSalvata={() => {
            setNuova(false);
            setSalvata(true);
          }}
        />
      ) : null}
      {csv.pannello}
    </ContenitorePagina>
  );
}
