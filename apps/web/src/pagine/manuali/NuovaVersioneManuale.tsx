import { MODELLO_MANUALE_HACCP } from '@haccp/shared';
import { classiControllo } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSalvaManuale } from '../../api/manuali.js';
import { queryModelliDocumento } from '../../api/modelli-documento.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';

/*
 * F-270: i tre modi di preparare una versione del manuale (caricare un file, scriverla, compilare
 * un modello), ognuno nel pannello laterale aperto dalla pagina del manuale.
 */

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

interface ProprietaModulo {
  tenantId: string;
  sedeId: string;
  onChiudi: () => void;
}

/** Caricamento del manuale (PDF o Word): crea il manuale se manca, altrimenti nuova versione. */
export function CaricaManuale({
  tenantId,
  sedeId,
  nuovo,
  onChiudi,
  onFatto,
}: ProprietaModulo & { nuovo: boolean; onFatto: (stato: string) => void }) {
  const { t } = useTranslation('manuale');
  const salva = useSalvaManuale(tenantId, sedeId);
  const idFile = useId();
  const [titolo, setTitolo] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [tentato, setTentato] = useState(false);
  const manca = tentato && !file;

  function invia() {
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
          onFatto(r.versione?.stato ?? 'bozza');
        },
      },
    );
  }

  return (
    <PannelloModulo
      titolo={nuovo ? t('carica') : t('caricaNuova')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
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
        <label htmlFor={idFile} className="font-medium md:text-sm">
          {t('file')}
        </label>
        <input
          id={idFile}
          type="file"
          accept={TIPI_ACCETTATI}
          className="min-h-tocco"
          aria-invalid={manca ? true : undefined}
          aria-describedby={manca ? `${idFile}-errore` : undefined}
          onChange={(ev) => {
            setFile(ev.target.files?.[0] ?? null);
          }}
        />
        {manca ? (
          <p id={`${idFile}-errore`} className="text-sm font-medium text-tono-critico">
            {t('fileObbligatorio')}
          </p>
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
      <p className="text-sm text-neutro-600">{t('approvazioneDopo')}</p>
    </PannelloModulo>
  );
}

/** Compilazione da un modello: prepara il manuale e apre la compilazione (F-166/F-167). */
export function CompilaManuale({ tenantId, sedeId, onChiudi }: ProprietaModulo) {
  const { t } = useTranslation('manuale');
  const navigate = useNavigate();
  const modelli = useQuery(queryModelliDocumento(tenantId));
  const prepara = useSalvaManuale(tenantId, sedeId);
  const idModello = useId();
  const [modelloId, setModelloId] = useState('');
  const [tentato, setTentato] = useState(false);
  const manca = tentato && !modelloId;

  function invia() {
    setTentato(true);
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
    <PannelloModulo
      titolo={t('compila')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('apriCompilazione')}
      azioneInCorso={t('preparazione')}
      inCorso={prepara.isPending}
      avviso={
        modelli.error || prepara.error ? (
          <AvvisoErrore errore={prepara.error ?? modelli.error} />
        ) : null
      }
    >
      <p className="text-sm text-neutro-600">{t('compilaSpiegazione')}</p>
      <div className="flex flex-col gap-1">
        <label htmlFor={idModello} className="font-medium md:text-sm">
          {t('modello')}
        </label>
        <select
          id={idModello}
          data-autofocus=""
          className={classiControllo(manca)}
          value={modelloId}
          aria-invalid={manca ? true : undefined}
          aria-describedby={manca ? `${idModello}-errore` : undefined}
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
        {manca ? (
          <p id={`${idModello}-errore`} className="text-sm font-medium text-tono-critico">
            {t('modelloObbligatorio')}
          </p>
        ) : null}
      </div>
    </PannelloModulo>
  );
}

/**
 * F-251: il manuale scritto con l'editor di F-238. Prepara il documento del manuale (se manca) e
 * apre l'editor; un manuale ancora senza testo può partire da un modello di documento.
 */
export function ScriviManuale({ tenantId, sedeId, onChiudi }: ProprietaModulo) {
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

  function invia() {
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
    <PannelloModulo
      titolo={t('scrivi')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('apriEditor')}
      azioneInCorso={t('preparazione')}
      inCorso={prepara.isPending}
      avviso={prepara.error ? <AvvisoErrore errore={prepara.error} /> : null}
    >
      <p className="text-sm text-neutro-600">{t('scriviSpiegazione')}</p>
      <div className="flex flex-col gap-1">
        <label htmlFor={idModello} className="font-medium md:text-sm">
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
    </PannelloModulo>
  );
}
