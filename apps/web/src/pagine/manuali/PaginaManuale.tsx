import { MODELLO_MANUALE_HACCP, type ManualeSede, type VersioneDocumento } from '@haccp/shared';
import {
  Avviso,
  Badge,
  classiControllo,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryManuale, useSalvaManuale } from '../../api/manuali.js';
import { queryModelliDocumento } from '../../api/modelli-documento.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';
import { Approvazione } from '../documenti/Approvazione.js';
import { formattaData, Scarica } from '../documenti/comune.js';
import { ProcedureManuale } from '../procedure/ProcedureManuale.js';

const rotta = getRouteApi('/t/$tenantId/documenti/manuale');

/** PDF e Word (F-174): gli stessi tipi che l'api accetta per l'archivio documenti. */
const TIPI_ACCETTATI =
  'application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pdf,.doc,.docx';

/** Il browser non sempre riconosce i file Word: il tipo si ricava dall'estensione. */
function conTipo(file: File): File {
  if (file.type) return file;
  const nome = file.name.toLowerCase();
  const tipo = nome.endsWith('.docx')
    ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    : nome.endsWith('.doc')
      ? 'application/msword'
      : nome.endsWith('.pdf')
        ? 'application/pdf'
        : '';
  return tipo ? new File([file], file.name, { type: tipo }) : file;
}

function DettaglioVersione({ v }: { v: VersioneDocumento }) {
  const { t } = useTranslation('manuale');
  return (
    <span className="text-sm text-neutro-600">
      {v.approvataDa && v.approvataIl && v.stato === 'approvata'
        ? t('approvataIl', {
            nome: v.approvataDa.nome,
            data: formattaData(new Date(v.approvataIl)),
          })
        : t('caricataIl', { nome: v.caricataDa.nome, data: formattaData(new Date(v.caricataIl)) })}
    </span>
  );
}

/** Caricamento del manuale (PDF o Word): crea il manuale se manca, altrimenti nuova versione. */
function CaricaManuale({
  tenantId,
  sedeId,
  nuovo,
  onFatto,
}: {
  tenantId: string;
  sedeId: string;
  nuovo: boolean;
  onFatto: (stato: string) => void;
}) {
  const { t } = useTranslation('manuale');
  const salva = useSalvaManuale(tenantId, sedeId);
  const idFile = useId();
  const [titolo, setTitolo] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [tentato, setTentato] = useState(false);

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!file) return;
    salva.mutate(
      {
        file: conTipo(file),
        note: note.trim() || null,
        ...(nuovo && titolo.trim() ? { titolo: titolo.trim() } : {}),
      },
      {
        onSuccess: (r) => {
          setFile(null);
          setNote('');
          setTentato(false);
          onFatto(r.versione?.stato ?? 'bozza');
        },
      },
    );
  }

  return (
    <Scheda className="flex flex-col gap-3">
      <IntestazioneScheda titolo={nuovo ? t('carica') : t('caricaNuova')} />
      <form noValidate onSubmit={invia} className="flex flex-col gap-4">
        {nuovo ? (
          <Campo
            etichetta={t('titoloManuale')}
            value={titolo}
            maxLength={200}
            placeholder={t('titolo')}
            onChange={(ev) => {
              setTitolo(ev.target.value);
            }}
          />
        ) : null}
        <div className="flex flex-col gap-1">
          <label htmlFor={idFile} className="font-medium">
            {t('file')}
          </label>
          <input
            id={idFile}
            type="file"
            accept={TIPI_ACCETTATI}
            className="min-h-tocco"
            aria-invalid={tentato && !file ? true : undefined}
            onChange={(ev) => {
              setFile(ev.target.files?.[0] ?? null);
            }}
          />
          {tentato && !file ? (
            <p className="text-sm text-tono-critico">{t('fileObbligatorio')}</p>
          ) : null}
        </div>
        <Campo
          etichetta={t('note')}
          value={note}
          maxLength={1000}
          onChange={(ev) => {
            setNote(ev.target.value);
          }}
        />
        {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
        <InviaModulo inCorso={salva.isPending} testo={t('salva')} testoInCorso={t('salvataggio')} />
      </form>
    </Scheda>
  );
}

/** Compilazione da un modello: prepara il manuale e apre la compilazione (F-166/F-167). */
function CompilaManuale({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('manuale');
  const navigate = useNavigate();
  const modelli = useQuery(queryModelliDocumento(tenantId));
  const prepara = useSalvaManuale(tenantId, sedeId);
  const idModello = useId();
  const [modelloId, setModelloId] = useState('');

  function invia(e: FormEvent) {
    e.preventDefault();
    if (!modelloId) return;
    prepara.mutate(
      {},
      {
        onSuccess: (r) => {
          void navigate({
            to: '/t/$tenantId/documenti/modelli/$modelloId/compila',
            params: { tenantId, modelloId },
            search: { documento: r.documentoId },
          });
        },
      },
    );
  }

  return (
    <Scheda className="flex flex-col gap-3">
      <IntestazioneScheda titolo={t('compila')} descrizione={t('compilaSpiegazione')} />
      <form noValidate onSubmit={invia} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor={idModello} className="font-medium">
            {t('modello')}
          </label>
          <select
            id={idModello}
            className={classiControllo()}
            value={modelloId}
            onChange={(ev) => {
              setModelloId(ev.target.value);
            }}
          >
            <option value="">{t('scegli')}</option>
            {modelli.data?.modelli
              .filter((m) => m.attivo)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {`${m.titolo} (${m.origine === 'piattaforma' ? t('piattaforma') : t('azienda')})`}
                </option>
              ))}
          </select>
        </div>
        {modelli.error ? <AvvisoErrore errore={modelli.error} /> : null}
        {prepara.error ? <AvvisoErrore errore={prepara.error} /> : null}
        <InviaModulo
          inCorso={prepara.isPending}
          testo={t('apriCompilazione')}
          testoInCorso={t('preparazione')}
        />
      </form>
    </Scheda>
  );
}

/**
 * F-251: il manuale scritto con l'editor di F-238. Prepara il documento del manuale (se manca) e
 * apre l'editor; un manuale ancora senza testo può partire da un modello di documento.
 */
function ScriviManuale({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('manuale');
  const navigate = useNavigate();
  const modelli = useQuery(queryModelliDocumento(tenantId));
  const prepara = useSalvaManuale(tenantId, sedeId);
  const idModello = useId();
  const attivi = modelli.data?.modelli.filter((m) => m.attivo) ?? [];
  const [scelto, setScelto] = useState<string | null>(null);
  // Proposto il modello del manuale della piattaforma, se c'è; si può scegliere la pagina vuota.
  const modelloId =
    scelto ?? (attivi.some((m) => m.id === MODELLO_MANUALE_HACCP) ? MODELLO_MANUALE_HACCP : '');

  function invia(e: FormEvent) {
    e.preventDefault();
    prepara.mutate(
      {},
      {
        onSuccess: (r) => {
          void navigate({
            to: '/t/$tenantId/documenti/$documentoId/testo',
            params: { tenantId, documentoId: r.documentoId },
            search: modelloId ? { modello: modelloId } : {},
          });
        },
      },
    );
  }

  return (
    <Scheda className="flex flex-col gap-3">
      <IntestazioneScheda titolo={t('scrivi')} descrizione={t('scriviSpiegazione')} />
      <form noValidate onSubmit={invia} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor={idModello} className="font-medium">
            {t('modelloPartenza')}
          </label>
          <select
            id={idModello}
            className={classiControllo()}
            value={modelloId}
            onChange={(ev) => {
              setScelto(ev.target.value);
            }}
          >
            <option value="">{t('nessunModello')}</option>
            {attivi.map((m) => (
              <option key={m.id} value={m.id}>
                {`${m.titolo} (${m.origine === 'piattaforma' ? t('piattaforma') : t('azienda')})`}
              </option>
            ))}
          </select>
        </div>
        {prepara.error ? <AvvisoErrore errore={prepara.error} /> : null}
        <InviaModulo
          inCorso={prepara.isPending}
          testo={t('apriEditor')}
          testoInCorso={t('preparazione')}
        />
      </form>
    </Scheda>
  );
}

/** F-210: il manuale di autocontrollo generato dai dati diventa una versione di questo manuale. */
function LinkAutocontrollo({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('manualeAutocontrollo');
  return (
    <Scheda className="flex flex-col gap-2">
      <IntestazioneScheda titolo={t('titolo')} descrizione={t('apriNota')} />
      <Pulsante asChild variante="secondario" className="self-start">
        <Link to="/t/$tenantId/documenti/manuale/autocontrollo" params={{ tenantId }}>
          {t('apri')}
        </Link>
      </Pulsante>
    </Scheda>
  );
}

function Manuale({ tenantId, m }: { tenantId: string; m: ManualeSede }) {
  const { t } = useTranslation('manuale');
  const [salvato, setSalvato] = useState<string | null>(null);
  const dettaglio = m.dettaglio;
  const d = dettaglio?.documento;
  const attivo = d?.stato === 'attivo' ? d : null;
  const corrente = dettaglio?.versioni.find((v) => v.corrente) ?? null;
  const inBozza = attivo ? (dettaglio?.versioni.some((v) => v.stato === 'bozza') ?? false) : false;

  return (
    <>
      <p className="text-neutro-600">{t('spiegazione')}</p>
      {salvato ? (
        <AvvisoOk>{salvato === 'approvata' ? t('salvato') : t('salvatoBozza')}</AvvisoOk>
      ) : null}
      {d?.stato === 'archiviato' ? (
        <Avviso tono="attenzione">
          <p>{t('archiviato')}</p>
        </Avviso>
      ) : null}
      {!d ? (
        <Avviso>
          <p>{m.puoScrivere ? t('nessuno') : t('nessunoLettura')}</p>
        </Avviso>
      ) : null}
      {attivo ? (
        <Scheda className="flex flex-col gap-2">
          <IntestazioneScheda titolo={attivo.titolo} descrizione={attivo.categoria.nome} />
          <h3 className="font-medium">{t('inVigore')}</h3>
          {corrente ? (
            <div className="flex flex-col gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <Badge tono="successo">{t('versione', { n: corrente.numero })}</Badge>
              </span>
              <Scarica tenantId={tenantId} fileId={corrente.fileId} nome={corrente.nomeFile} />
              <DettaglioVersione v={corrente} />
            </div>
          ) : (
            <p className="text-neutro-600">{t('nessunaInVigore')}</p>
          )}
          <Link
            to="/t/$tenantId/documenti/$documentoId"
            params={{ tenantId, documentoId: attivo.id }}
            className="flex min-h-tocco items-center font-medium text-accento underline"
          >
            {t('apriArchivio')}
          </Link>
        </Scheda>
      ) : null}
      {attivo && dettaglio && dettaglio.versioni.length > 0 ? (
        <Scheda
          spaziatura="nessuno"
          className="overflow-hidden"
          role="region"
          aria-label={t('versioni')}
        >
          <div className="p-4 pb-2">
            <IntestazioneScheda titolo={t('versioni')} />
          </div>
          <ElencoRighe>
            {dettaglio.versioni.map((v) => (
              <li key={v.id} className="flex flex-col gap-1 px-4 py-3">
                <span className="flex flex-wrap items-center gap-2 font-medium">
                  {t('versione', { n: v.numero })}
                  {v.corrente ? <Badge tono="successo">{t('corrente')}</Badge> : null}
                  {v.stato === 'bozza' ? <Badge tono="attenzione">{t('inAttesa')}</Badge> : null}
                  {v.stato === 'rifiutata' ? <Badge tono="critico">{t('rifiutata')}</Badge> : null}
                </span>
                <Scarica tenantId={tenantId} fileId={v.fileId} nome={v.nomeFile} />
                <DettaglioVersione v={v} />
                {v.note ? <span className="text-sm">{v.note}</span> : null}
                {v.notaRifiuto ? (
                  <span className="text-sm">{t('motivo', { nota: v.notaRifiuto })}</span>
                ) : null}
                {v.stato === 'bozza' && dettaglio.approvabile ? (
                  <Approvazione
                    tenantId={tenantId}
                    documentoId={attivo.id}
                    titolo={attivo.titolo}
                    sedeId={attivo.sedeId}
                    versione={v}
                  />
                ) : null}
              </li>
            ))}
          </ElencoRighe>
        </Scheda>
      ) : null}
      {m.puoScrivere ? <LinkAutocontrollo tenantId={tenantId} /> : null}
      {m.puoScrivere && inBozza ? (
        <Avviso tono="attenzione">
          <p>{t('inBozzaNoNuove')}</p>
        </Avviso>
      ) : null}
      {m.puoScrivere && !inBozza ? (
        <>
          <CaricaManuale
            tenantId={tenantId}
            sedeId={m.sedeId}
            nuovo={!attivo}
            onFatto={setSalvato}
          />
          {attivo && m.modelloId ? (
            <Pulsante asChild variante="secondario" className="self-start">
              <Link
                to="/t/$tenantId/documenti/modelli/$modelloId/compila"
                params={{ tenantId, modelloId: m.modelloId }}
                search={{ documento: attivo.id }}
              >
                {t('ricompila')}
              </Link>
            </Pulsante>
          ) : null}
          <ScriviManuale tenantId={tenantId} sedeId={m.sedeId} />
          <CompilaManuale tenantId={tenantId} sedeId={m.sedeId} />
        </>
      ) : null}
    </>
  );
}

/** F-174: manuale HACCP della sede corrente (carica o compila, versioni, approvazione). */
export function PaginaManuale() {
  const { t } = useTranslation('manuale');
  const { tenantId } = rotta.useParams();
  const { sede, caricate } = useSedeCorrente(tenantId);
  const manuale = useQuery({
    ...queryManuale(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={sede?.nome}
        indietro={
          <Link
            to="/t/$tenantId/documenti"
            params={{ tenantId }}
            aria-label={t('torna')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      {caricate && !sede ? (
        <Avviso>
          <p>{t('scegliSede')}</p>
        </Avviso>
      ) : null}
      {manuale.error ? <AvvisoErrore errore={manuale.error} /> : null}
      {manuale.data ? (
        <Manuale key={manuale.data.sedeId} tenantId={tenantId} m={manuale.data} />
      ) : null}
      {/* F-231: procedure operative in vigore richiamate dal manuale. */}
      {sede ? <ProcedureManuale tenantId={tenantId} sedeId={sede.id} /> : null}
    </ContenitorePagina>
  );
}
