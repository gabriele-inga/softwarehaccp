import type { StatoScadenza } from '@haccp/shared';
import { formattaData } from '@haccp/shared';
import { IndicatoreStato } from '@haccp/ui';
import { FileText } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { fileAmmesso, tipiFileAmmessi } from '../../api/file.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteFile } from '../../componenti/anteprima/sorgenti.js';

/** Data `YYYY-MM-DD` in formato italiano senza passare dal fuso orario. */
export const dataIt = (d: string) => d.split('-').reverse().join('/');

/** Stato della scadenza con colore, simbolo e testo; `compatto` nelle colonne degli elenchi. */
export function StatoScadenzaDoc({
  stato,
  scadenza,
  compatto = false,
}: {
  stato: StatoScadenza;
  scadenza: string | null;
  compatto?: boolean;
}) {
  const { t } = useTranslation('documenti');
  if (stato === 'nessuna' || !scadenza) return null;
  const testo = t(`scadenze.${stato}`, { data: dataIt(scadenza) });
  const tono = stato === 'scaduto' ? 'critico' : stato === 'in_scadenza' ? 'attenzione' : 'ok';
  return (
    <IndicatoreStato stato={tono} {...(compatto ? { className: 'px-2 text-xs' } : {})}>
      {testo}
    </IndicatoreStato>
  );
}

/**
 * Apertura di un file nel visualizzatore (F-237): l'URL firmato si chiede solo all'apertura
 * (`anteprima` nell'audit) o al clic su "Scarica" (`scarica`).
 */
export function Scarica({
  tenantId,
  fileId,
  nome,
}: {
  tenantId: string;
  fileId: string;
  nome: string;
}) {
  const { t } = useTranslation('anteprima');
  return (
    <ApriFile
      sorgente={sorgenteFile(tenantId, fileId, nome)}
      aria-label={t('apri', { nome })}
      className="inline-flex min-h-tocco items-center gap-2 text-left font-medium text-accento underline"
    >
      <FileText aria-hidden="true" className="size-5 shrink-0" />
      {nome}
    </ApriFile>
  );
}

export { formattaData };

/** Il file scelto per un documento c'è ed è di un tipo accettato dall'api (collaudo M-11). */
export const fileDocumentoValido = (file: File | null): file is File =>
  file !== null && fileAmmesso(file, 'documenti');

/**
 * File di un documento o di una nuova versione (F-055, F-056). Collaudo M-11: il tipo si
 * controlla appena scelto, con gli stessi tipi ammessi dall'api, e il messaggio sta sul campo.
 */
export function CampoFileDocumento({
  file,
  tentato,
  onFile,
}: {
  file: File | null;
  /** Dopo il primo invio: il campo vuoto diventa un errore. */
  tentato: boolean;
  onFile: (file: File | null) => void;
}) {
  const { t } = useTranslation('documenti');
  const id = useId();
  const errore =
    file && !fileAmmesso(file, 'documenti')
      ? t('tipoNonAmmesso')
      : tentato && !file
        ? t('obbligatorio')
        : null;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">
        {t('file')}
      </label>
      <input
        id={id}
        type="file"
        accept={tipiFileAmmessi('documenti').join(',')}
        className="min-h-tocco"
        aria-invalid={errore ? true : undefined}
        aria-describedby={errore ? `${id}-errore` : undefined}
        onChange={(e) => {
          onFile(e.target.files?.[0] ?? null);
        }}
      />
      {errore ? (
        <p id={`${id}-errore`} className="text-sm text-tono-critico">
          {errore}
        </p>
      ) : null}
    </div>
  );
}
