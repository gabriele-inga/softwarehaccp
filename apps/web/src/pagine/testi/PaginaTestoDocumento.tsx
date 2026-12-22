import {
  contenutoDaModello,
  schemaContenutoTesto,
  type ContenutoTesto,
  type Documento,
  type ModelloDocumento,
  type TestoDocumento,
} from '@haccp/shared';
import { Avviso, ContenitorePagina, IntestazionePagina, Pulsante, Scheda } from '@haccp/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryDocumento, useNuovaVersione } from '../../api/documenti.js';
import { useInvioUnico } from '../../api/invio-unico.js';
import { queryModelloDocumento } from '../../api/modelli-documento.js';
import {
  queryTestoDocumento,
  salvaBozzaTesto,
  salvaTestoVersione,
} from '../../api/testi-documento.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { BarraSalva } from '../../componenti/dettaglio/BarraSalva.js';
import {
  AttesaDettaglio,
  Dato,
  DueColonne,
  Riepilogo,
} from '../../componenti/dettaglio/Dettaglio.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { CellaVuota } from '../../componenti/elenco/TabellaElenco.js';
import { AiutoScrittura } from './AiutoScrittura.js';
import { fileDocx } from './docx.js';
import { contenutoDaSalvare, EditorTesto } from './EditorTesto.js';
import { ImpaginazioneTesto, RiquadroAnteprima } from './ImpaginazioneTesto.js';

const rotta = getRouteApi('/t/$tenantId/documenti/$documentoId/testo');
/** Attesa dopo l'ultima modifica prima del salvataggio automatico della bozza. */
const ATTESA_BOZZA_MS = 2000;
const ora = (iso: string) =>
  new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

/**
 * F-238: scrittura o modifica del testo di un documento dell'archivio, con bozza automatica.
 * F-251: con `?modello=` un documento ancora senza testo parte dalle sezioni del modello (per
 * esempio il manuale HACCP); un testo o una bozza esistenti non si sovrascrivono mai.
 */
export function PaginaTestoDocumento() {
  const { t } = useTranslation('testi');
  const { tenantId, documentoId } = rotta.useParams();
  const { modello: modelloId } = rotta.useSearch();
  const dettaglio = useQuery(queryDocumento(tenantId, documentoId));
  const testo = useQuery(queryTestoDocumento(tenantId, documentoId));
  const vuoto = testo.isSuccess && !testo.data?.bozza && !testo.data?.contenuto.blocchi.length;
  const modello = useQuery({
    ...queryModelloDocumento(tenantId, modelloId ?? ''),
    enabled: modelloId !== undefined && vuoto,
  });
  const attesaModello = modelloId !== undefined && vuoto && !modello.data && !modello.error;
  const d = dettaglio.data?.documento;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titoloModifica', { titolo: d?.titolo ?? '' })}
        indietro={
          <Indietro
            nome={t('torna')}
            collegamento={
              <Link to="/t/$tenantId/documenti/$documentoId" params={{ tenantId, documentoId }} />
            }
          />
        }
        azioni={
          d?.modificabile && d.stato === 'attivo' ? (
            <AzioniPagina aiuto={<AiutoScrittura />} />
          ) : undefined
        }
      />
      {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
      {testo.error ? <AvvisoErrore errore={testo.error} /> : null}
      {modello.error ? <AvvisoErrore errore={modello.error} /> : null}
      {d && testo.isSuccess && !attesaModello ? (
        <ModificaTesto
          tenantId={tenantId}
          documento={d}
          ultimaVersioneId={dettaglio.data?.versioni[0]?.id ?? null}
          testo={testo.data}
          modello={vuoto ? (modello.data ?? null) : null}
          modelloNonApplicato={modelloId !== undefined && !vuoto}
        />
      ) : dettaglio.error || testo.error ? null : (
        <>
          <p aria-live="polite" className="sr-only">
            {t('caricamentoTesto')}
          </p>
          <AttesaDettaglio />
        </>
      )}
    </ContenitorePagina>
  );
}

function ModificaTesto({
  tenantId,
  documento: d,
  ultimaVersioneId,
  testo,
  modello,
  modelloNonApplicato,
}: {
  tenantId: string;
  documento: Documento;
  /** F-401: ultima versione del documento quando si è iniziato a scrivere. */
  ultimaVersioneId: string | null;
  testo: TestoDocumento | null;
  modello: ModelloDocumento | null;
  modelloNonApplicato: boolean;
}) {
  const { t } = useTranslation('testi');
  const documentoId = d.id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const versione = useNuovaVersione(tenantId, documentoId, d.sedeId);
  // F-401: un solo salvataggio per tocco ripetuto; la versione ha un id deciso qui (nessun
  // doppione nei nuovi tentativi) e dice da quale versione si è partiti: se un'altra scheda ne ha
  // salvata una nel frattempo, l'api rifiuta invece di scartare in silenzio il lavoro dell'altra.
  const invio = useInvioUnico();
  const [idVersione] = useState(() => crypto.randomUUID());
  const [dopoVersioneId] = useState(ultimaVersioneId);
  // Contenuto iniziale: la bozza non ancora versionata, altrimenti il testo dell'ultima versione.
  // F-251: senza testo né bozza, il punto di partenza può essere un modello di documento.
  const [contenuto, setContenuto] = useState<ContenutoTesto>(
    () =>
      testo?.bozza ??
      (testo?.contenuto.blocchi.length ? testo.contenuto : null) ??
      (modello && d.modificabile && d.stato === 'attivo'
        ? contenutoDaModello(modello.sezioni)
        : { blocchi: [] }),
  );
  // Il testo del modello si salva subito come bozza (diventa lavoro dell'utente).
  const [modificato, setModificato] = useState(
    modello !== null && d.modificabile && d.stato === 'attivo',
  );
  const [bozzaIl, setBozzaIl] = useState<string | null>(testo?.bozzaIl ?? null);
  const [inBozza, setInBozza] = useState(false);
  const [note, setNote] = useState('');
  const [errore, setErrore] = useState<unknown>(null);
  const [salvando, setSalvando] = useState(false);
  const [escluse, setEscluse] = useState(0);
  const [vuoto, setVuoto] = useState(false);
  // Ultimo contenuto salvato sul server: il testo del modello non lo è ancora.
  const ultimo = useRef<string>(modificato ? '' : JSON.stringify(contenuto));

  const scrive = d.modificabile && d.stato === 'attivo';
  // Bozza automatica sul server, dopo una pausa nella scrittura.
  useEffect(() => {
    if (!scrive || !modificato) return;
    const daSalvare = contenutoDaSalvare(contenuto);
    const json = JSON.stringify(daSalvare);
    if (json === ultimo.current || !schemaContenutoTesto.safeParse(daSalvare).success) return;
    const timer = setTimeout(() => {
      setInBozza(true);
      salvaBozzaTesto(tenantId, documentoId, daSalvare)
        .then((r) => {
          ultimo.current = json;
          setBozzaIl(r.bozzaIl);
        })
        .catch((e: unknown) => {
          setErrore(e);
        })
        .finally(() => {
          setInBozza(false);
        });
    }, ATTESA_BOZZA_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [contenuto, modificato, scrive, tenantId, documentoId]);

  async function salva() {
    const finale = contenutoDaSalvare(contenuto);
    setVuoto(finale.blocchi.length === 0);
    if (finale.blocchi.length === 0) return;
    setSalvando(true);
    setErrore(null);
    try {
      const { file, escluse: n } = await fileDocx(tenantId, d.titolo, finale);
      setEscluse(n);
      const v = await versione.mutateAsync({
        id: idVersione,
        dopoVersioneId,
        file,
        note: note.trim() || null,
      });
      await salvaTestoVersione(tenantId, documentoId, finale, v.id);
      await queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'documenti'] });
      void navigate({
        to: '/t/$tenantId/documenti/$documentoId',
        params: { tenantId, documentoId },
      });
    } catch (e) {
      setErrore(e);
    } finally {
      setSalvando(false);
    }
  }

  const dati = (
    <Riepilogo>
      <Dato etichetta={t('categoria')}>{d.categoria.nome}</Dato>
      <Dato etichetta={t('versioneAttuale')}>
        {d.versioneCorrente ? (
          t('numeroVersione', { n: d.versioneCorrente.numero })
        ) : (
          <CellaVuota />
        )}
      </Dato>
    </Riepilogo>
  );
  const anteprima = (
    <RiquadroAnteprima
      titolo={d.titolo}
      contenuto={contenutoDaSalvare(contenuto)}
      tenantId={tenantId}
    />
  );
  return (
    <>
      {testo?.bozza ? (
        <Avviso>
          <p>{t('bozzaRipresa')}</p>
        </Avviso>
      ) : null}
      {modello && scrive ? (
        <Avviso>
          <p>{t('daModello', { titolo: modello.titolo })}</p>
        </Avviso>
      ) : null}
      {modelloNonApplicato ? (
        <Avviso tono="attenzione">
          <p>{t('modelloNonApplicato')}</p>
        </Avviso>
      ) : null}
      {scrive ? (
        <ImpaginazioneTesto dati={dati} anteprima={anteprima}>
          <EditorTesto
            contenuto={contenuto}
            tenantId={tenantId}
            sedeId={d.sedeId}
            onChange={(c) => {
              setContenuto(c);
              setModificato(true);
            }}
          />
          <Scheda>
            <Campo
              etichetta={t('note')}
              value={note}
              maxLength={500}
              onChange={(e) => {
                setNote(e.target.value);
              }}
            />
          </Scheda>
          {escluse > 0 ? (
            <Avviso tono="attenzione">
              <p>{t('immaginiEscluse')}</p>
            </Avviso>
          ) : null}
          {errore ? <AvvisoErrore errore={errore} /> : null}
          {vuoto ? (
            <p role="alert" className="text-sm font-medium text-tono-critico">
              {t('vuoto')}
            </p>
          ) : null}
          <BarraSalva
            stato={
              inBozza
                ? t('bozzaInCorso')
                : bozzaIl
                  ? t('bozzaSalvata', { ora: ora(bozzaIl) })
                  : null
            }
          >
            <Pulsante disabled={salvando} aria-busy={salvando} onClick={() => void invio(salva)}>
              {salvando ? t('salvataggio') : t('salva')}
            </Pulsante>
          </BarraSalva>
        </ImpaginazioneTesto>
      ) : (
        <>
          <Avviso>
            <p>{t('soloLettura')}</p>
          </Avviso>
          <DueColonne lato={dati}>{anteprima}</DueColonne>
        </>
      )}
    </>
  );
}
