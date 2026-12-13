import {
  schemaContenutoTesto,
  type ContenutoTesto,
  type Documento,
  type TestoDocumento,
} from '@haccp/shared';
import { Avviso, ContenitorePagina, IntestazionePagina, Pulsante, Scheda } from '@haccp/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryDocumento, useNuovaVersione } from '../../api/documenti.js';
import {
  queryTestoDocumento,
  salvaBozzaTesto,
  salvaTestoVersione,
} from '../../api/testi-documento.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AnteprimaTesto } from './AnteprimaTesto.js';
import { fileDocx } from './docx.js';
import { contenutoDaSalvare, EditorTesto } from './EditorTesto.js';
import { stampaAnteprima } from './stampa.js';

const rotta = getRouteApi('/t/$tenantId/documenti/$documentoId/testo');
/** Attesa dopo l'ultima modifica prima del salvataggio automatico della bozza. */
const ATTESA_BOZZA_MS = 2000;
const ora = (iso: string) =>
  new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

/** F-238: scrittura o modifica del testo di un documento dell'archivio, con bozza automatica. */
export function PaginaTestoDocumento() {
  const { t } = useTranslation('testi');
  const { tenantId, documentoId } = rotta.useParams();
  const dettaglio = useQuery(queryDocumento(tenantId, documentoId));
  const testo = useQuery(queryTestoDocumento(tenantId, documentoId));
  const d = dettaglio.data?.documento;
  return (
    <ContenitorePagina>
      <IntestazionePagina
        titolo={t('titoloModifica', { titolo: d?.titolo ?? '' })}
        indietro={
          <Link
            to="/t/$tenantId/documenti/$documentoId"
            params={{ tenantId, documentoId }}
            aria-label={t('torna')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10 print:hidden"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
      {testo.error ? <AvvisoErrore errore={testo.error} /> : null}
      {d && testo.isSuccess ? (
        <ModificaTesto tenantId={tenantId} documento={d} testo={testo.data} />
      ) : (
        <p aria-live="polite">{t('caricamentoTesto')}</p>
      )}
    </ContenitorePagina>
  );
}

function ModificaTesto({
  tenantId,
  documento: d,
  testo,
}: {
  tenantId: string;
  documento: Documento;
  testo: TestoDocumento | null;
}) {
  const { t } = useTranslation('testi');
  const documentoId = d.id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const versione = useNuovaVersione(tenantId, documentoId, d.sedeId);
  // Contenuto iniziale: la bozza non ancora versionata, altrimenti il testo dell'ultima versione.
  const [contenuto, setContenuto] = useState<ContenutoTesto>(
    () => testo?.bozza ?? testo?.contenuto ?? { blocchi: [] },
  );
  const [modificato, setModificato] = useState(false);
  const [bozzaIl, setBozzaIl] = useState<string | null>(testo?.bozzaIl ?? null);
  const [inBozza, setInBozza] = useState(false);
  const [note, setNote] = useState('');
  const [errore, setErrore] = useState<unknown>(null);
  const [salvando, setSalvando] = useState(false);
  const [escluse, setEscluse] = useState(0);
  const [vuoto, setVuoto] = useState(false);
  const ultimo = useRef<string>(JSON.stringify(contenuto));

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
      const v = await versione.mutateAsync({ file, note: note.trim() || null });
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

  return (
    <>
      <p className="text-neutro-600 print:hidden">{t('spiegazione')}</p>
      {testo?.bozza ? (
        <Avviso>
          <p>{t('bozzaRipresa')}</p>
        </Avviso>
      ) : null}
      {!scrive ? (
        <Avviso>
          <p>{t('soloLettura')}</p>
        </Avviso>
      ) : null}
      {scrive ? (
        <div className="print:hidden">
          <EditorTesto
            contenuto={contenuto}
            tenantId={tenantId}
            sedeId={d.sedeId}
            onChange={(c) => {
              setContenuto(c);
              setModificato(true);
            }}
          />
        </div>
      ) : null}
      <p aria-live="polite" className="text-sm text-neutro-600 print:hidden">
        {inBozza ? t('bozzaInCorso') : bozzaIl ? t('bozzaSalvata', { ora: ora(bozzaIl) }) : null}
      </p>
      <section aria-labelledby="anteprima-testo" className="flex flex-col gap-2">
        <h2 id="anteprima-testo" className="font-semibold print:hidden">
          {t('anteprima')}
        </h2>
        <Scheda>
          <div
            id="stampa-testo"
            className="print:visible print:absolute print:inset-x-0 print:top-0"
          >
            <AnteprimaTesto
              titolo={d.titolo}
              contenuto={contenutoDaSalvare(contenuto)}
              tenantId={tenantId}
            />
          </div>
        </Scheda>
      </section>
      {escluse > 0 ? (
        <Avviso tono="attenzione">
          <p>{t('immaginiEscluse')}</p>
        </Avviso>
      ) : null}
      {errore ? <AvvisoErrore errore={errore} /> : null}
      {vuoto ? <p role="alert">{t('vuoto')}</p> : null}
      <div className="flex flex-col gap-3 print:hidden">
        {scrive ? (
          <Campo
            etichetta={t('note')}
            value={note}
            maxLength={500}
            onChange={(e) => {
              setNote(e.target.value);
            }}
          />
        ) : null}
        <div className="flex flex-wrap gap-2">
          {scrive ? (
            <Pulsante disabled={salvando} onClick={() => void salva()}>
              {salvando ? t('salvataggio') : t('salva')}
            </Pulsante>
          ) : null}
          <Pulsante variante="secondario" onClick={stampaAnteprima}>
            {t('stampa')}
          </Pulsante>
        </div>
      </div>
    </>
  );
}
