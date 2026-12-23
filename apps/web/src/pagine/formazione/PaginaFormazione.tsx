import type { Attestato } from '@haccp/shared';
import {
  Badge,
  classiControllo,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Archive, FileText, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryAddetti } from '../../api/addetti.js';
import { queryAttestati, useArchiviaAttestato, useNuovoAttestato } from '../../api/formazione.js';
import { queryContesto } from '../../api/query.js';
import { sorgenteFile } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga, type Azione } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { AttesaElenco, ElencoVuoto, TabellaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazionePersone } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { CampoAllegato } from '../compila/CampoAllegato.js';
import { dataIt, StatoScadenzaDoc } from '../documenti/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { RequisitiRegionali } from '../regionale/comune.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/formazione');

type FiltroScadenza = Attestato['statoScadenza'] | 'tutti';
const FILTRI: readonly FiltroScadenza[] = ['tutti', 'scaduto', 'in_scadenza', 'valido', 'nessuna'];

/** Nuovo attestato nel pannello laterale (F-270). */
function NuovoAttestato({
  tenantId,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('formazione');
  const id = useId();
  const addetti = useQuery(queryAddetti(tenantId, false));
  const crea = useNuovoAttestato(tenantId);
  const [addettoId, setAddettoId] = useState('');
  const [tipo, setTipo] = useState('');
  const [ente, setEnte] = useState('');
  const [rilasciatoIl, setRilasciatoIl] = useState('');
  const [scadeIl, setScadeIl] = useState('');
  const [preavviso, setPreavviso] = useState('');
  const [file, setFile] = useState<string[]>([]);
  const [tentato, setTentato] = useState(false);
  const numeri = useNumeri();
  const preavvisoLetto = numeri.leggi(preavviso, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 365,
  });
  const valido =
    addettoId !== '' && tipo.trim() !== '' && rilasciatoIl !== '' && !preavvisoLetto.errore;
  const obbligatorio = (v: string) => (tentato && !v.trim() ? [t('obbligatorio')] : undefined);

  function invia() {
    setTentato(true);
    if (!valido) return;
    crea.mutate(
      {
        addettoId,
        tipo: tipo.trim(),
        ente,
        rilasciatoIl,
        scadeIl: scadeIl || null,
        preavvisoGiorni: preavvisoLetto.valore,
        fileId: file[0] ?? null,
      },
      { onSuccess: onSalvato },
    );
  }
  return (
    <PannelloModulo
      titolo={t('nuovo')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('aggiungi')}
      azioneInCorso={t('salvataggio')}
      inCorso={crea.isPending}
      avviso={
        tentato && !valido ? (
          <p className="text-sm font-medium text-tono-critico">{t('incompleto')}</p>
        ) : crea.error ? (
          <AvvisoErrore errore={crea.error} />
        ) : null
      }
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="font-medium md:text-sm">
          {t('addetto')}
        </label>
        <select
          id={id}
          data-autofocus=""
          className={classiControllo(tentato && addettoId === '')}
          aria-invalid={tentato && addettoId === '' ? true : undefined}
          value={addettoId}
          onChange={(e) => {
            setAddettoId(e.target.value);
          }}
        >
          <option value="">{t('scegliAddetto')}</option>
          {(addetti.data?.addetti ?? []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.nome} {a.cognome}
            </option>
          ))}
        </select>
      </div>
      <Campo
        etichetta={t('tipo')}
        value={tipo}
        maxLength={120}
        errori={obbligatorio(tipo)}
        onChange={(e) => {
          setTipo(e.target.value);
        }}
      />
      <Campo
        etichetta={t('ente')}
        value={ente}
        maxLength={160}
        onChange={(e) => {
          setEnte(e.target.value);
        }}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          etichetta={t('rilasciatoIl')}
          type="date"
          value={rilasciatoIl}
          errori={obbligatorio(rilasciatoIl)}
          onChange={(e) => {
            setRilasciatoIl(e.target.value);
          }}
        />
        <Campo
          etichetta={t('scadeIl')}
          aiuto={t('aiutoScadenza')}
          type="date"
          value={scadeIl}
          onChange={(e) => {
            setScadeIl(e.target.value);
          }}
        />
      </div>
      <Campo
        etichetta={t('preavviso')}
        inputMode="numeric"
        value={preavviso}
        maxLength={6}
        errori={preavvisoLetto.errore ? [preavvisoLetto.errore] : undefined}
        onChange={(e) => {
          setPreavviso(e.target.value);
        }}
      />
      <CampoAllegato
        tenantId={tenantId}
        sedeId={null}
        etichetta={t('file')}
        valore={file}
        onValore={(v) => {
          setFile(v.slice(-1));
        }}
        funzionalita="formazione"
      />
    </PannelloModulo>
  );
}

/**
 * F-059: attestati di formazione (il Dipendente vede solo i propri). F-270: tabella ordinata per
 * persona con la scadenza in etichetta, ricerca e filtro nella barra, attestato nuovo nel pannello.
 */
export function PaginaFormazione() {
  const { t } = useTranslation('formazione');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const attestati = useQuery(queryAttestati(tenantId));
  const archivia = useArchiviaAttestato(tenantId);
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca } = filtri;
  const scadenza = FILTRI.find((f) => f === filtri.stato) ?? 'tutti';
  const [nuovo, setNuovo] = useState(false);
  const [esito, setEsito] = useState<'salvato' | 'archiviato' | null>(null);
  const livello = contesto.data?.permessi.formazione.livello;
  const scrittura = livello === 'scrittura' || livello === 'gestione';
  const leggeAnagrafica = contesto.data?.permessi.anagrafica.livello !== 'nessuno';
  const crea = scrittura && leggeAnagrafica;

  const tutti = attestati.data?.attestati;
  const voci = tutti
    ?.filter((a) => scadenza === 'tutti' || a.statoScadenza === scadenza)
    .filter((a) => contiene(cerca, [a.addetto, a.tipo, a.ente]))
    .sort((a, b) => a.addetto.localeCompare(b.addetto, 'it') || a.tipo.localeCompare(b.tipo, 'it'));
  const conta = (stato: Attestato['statoScadenza']) =>
    tutti?.filter((a) => a.statoScadenza === stato).length ?? 0;
  const scaduti = conta('scaduto');
  const inScadenza = conta('in_scadenza');
  const etichettaScadenza = (a: Attestato) =>
    a.scadeIl ? (
      <StatoScadenzaDoc stato={a.statoScadenza} scadenza={a.scadeIl} compatto />
    ) : (
      <span className="text-sm text-neutro-600">{t('senzaScadenza')}</span>
    );
  const azioni = (a: Attestato): Azione[] => [
    ...(a.fileId
      ? [
          {
            id: 'file',
            Icona: FileText,
            etichetta: t('apriFile'),
            nome: t('apriFileDi', { tipo: a.tipo, addetto: a.addetto }),
            file: sorgenteFile(tenantId, a.fileId, t('apriFile')),
          },
        ]
      : []),
    ...(scrittura
      ? [
          {
            id: 'archivia',
            Icona: Archive,
            etichetta: t('archivia'),
            nome: t('archiviaDi', { tipo: a.tipo, addetto: a.addetto }),
            disattivata: archivia.isPending,
            onScegli: () => {
              setEsito(null);
              archivia.mutate(a.id, {
                onSuccess: () => {
                  setEsito('archiviato');
                },
              });
            },
          },
        ]
      : []),
  ];

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        accessori={
          <>
            {scaduti > 0 ? (
              <Badge tono="critico">{t('scadutiNumero', { count: scaduti })}</Badge>
            ) : null}
            {inScadenza > 0 ? (
              <Badge tono="attenzione">{t('inScadenzaNumero', { count: inScadenza })}</Badge>
            ) : null}
          </>
        }
        sottotitolo={
          contesto.data && !leggeAnagrafica ? (
            t('soloPropri')
          ) : (
            <span role="status" className="tabular-nums">
              {voci ? t('conteggio', { count: voci.length }) : null}
            </span>
          )
        }
        azioni={
          crea ? (
            <Pulsante
              onClick={() => {
                setEsito(null);
                setNuovo(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovo')}
            </Pulsante>
          ) : null
        }
      />
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: filtri.cerca,
          onCambia: (cerca) => {
            filtri.cambia({ cerca });
          },
        }}
        filtri={
          <FiltroBarra etichetta={t('filtroScadenza')}>
            <Selezione
              value={scadenza}
              onChange={(e) => {
                filtri.cambia({ stato: e.target.value === 'tutti' ? '' : e.target.value });
              }}
            >
              {FILTRI.map((f) => (
                <option key={f} value={f}>
                  {t(`filtri.${f}`)}
                </option>
              ))}
            </Selezione>
          </FiltroBarra>
        }
        filtriAttivi={scadenza === 'tutti' ? 0 : 1}
        onTogliFiltri={() => {
          filtri.cambia({ stato: '' });
        }}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {esito ? <AvvisoOk>{t(esito)}</AvvisoOk> : null}
      {attestati.error ? <AvvisoErrore errore={attestati.error} /> : null}
      {archivia.error ? <AvvisoErrore errore={archivia.error} /> : null}
      {attestati.isPending ? <AttesaElenco /> : null}
      {tutti?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazionePersone className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuno')}
          testo={t('vuoto')}
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunoConFiltri')} testo={t('cambiaFiltri')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(a) => a.id}
          colonne={[
            {
              id: 'persona',
              titolo: t('colonne.persona'),
              className: 'w-52',
              cella: (a) => <CellaNome nome={a.addetto} />,
            },
            {
              id: 'corso',
              titolo: t('colonne.corso'),
              cella: (a) => (
                <>
                  <span className="text-neutro-900">{a.tipo}</span>
                  {a.ente ? <span className="block text-neutro-600">{a.ente}</span> : null}
                </>
              ),
            },
            {
              id: 'rilasciato',
              titolo: t('colonne.rilasciato'),
              className: 'w-32 whitespace-nowrap tabular-nums',
              cella: (a) => dataIt(a.rilasciatoIl),
            },
            {
              id: 'scadenza',
              titolo: t('colonne.scadenza'),
              className: 'w-60',
              cella: etichettaScadenza,
            },
          ]}
          riga={(a) => (
            <ContenutoRiga
              nome={`${a.addetto} · ${a.tipo}`}
              stato={etichettaScadenza(a)}
              dati={[a.ente, t('rilasciato', { data: dataIt(a.rilasciatoIl) })]}
            />
          )}
          azioni={(a) => {
            const elenco = azioni(a);
            return elenco.length > 0 ? (
              <AzioniRiga nome={`${a.addetto} · ${a.tipo}`} principali={elenco} />
            ) : null;
          }}
        />
      ) : null}
      {/* ── corsia B ── F-230: requisiti formativi della Regione */}
      <RequisitiRegionali
        tenantId={tenantId}
        gestisce={contesto.data?.permessi.config_registri.livello === 'gestione'}
      />
      {/* ── fine corsia B ── */}
      {nuovo ? (
        <NuovoAttestato
          tenantId={tenantId}
          onChiudi={() => {
            setNuovo(false);
          }}
          onSalvato={() => {
            setNuovo(false);
            setEsito('salvato');
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
