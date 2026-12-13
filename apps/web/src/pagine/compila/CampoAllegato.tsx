import type { Funzionalita } from '@haccp/shared';
import { FileText, Paperclip, X } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { caricaFile } from '../../api/file.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteFile } from '../../componenti/anteprima/sorgenti.js';
import { MAX_FOTO } from './modulo-compila.js';

/** F-046: allegato aperto nel visualizzatore (F-237), scaricabile solo su richiesta. */
export function LinkAllegato({
  tenantId,
  fileId,
  testo,
}: {
  tenantId: string;
  fileId: string;
  testo: string;
}) {
  return (
    <ApriFile
      sorgente={sorgenteFile(tenantId, fileId, testo)}
      className="flex min-h-tocco items-center gap-2 text-left underline"
    >
      <FileText aria-hidden="true" className="size-5 shrink-0" />
      {testo}
    </ApriFile>
  );
}

/** F-046: allegati (PDF o immagini, es. il referto) caricati subito, senza compressione. */
export function CampoAllegato({
  tenantId,
  sedeId,
  etichetta,
  valore,
  onValore,
  funzionalita = 'registri',
}: {
  tenantId: string;
  /** `null` per i file aziendali (es. attestati, F-059). */
  sedeId: string | null;
  etichetta: string;
  valore: string[];
  onValore: (v: string[]) => void;
  /** F-048: anche per gli allegati delle manutenzioni. */
  funzionalita?: Funzionalita;
}) {
  const { t } = useTranslation('compila');
  const id = useId();
  const [nomi, setNomi] = useState<Record<string, string>>({});
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState<unknown>(null);
  const pieno = valore.length >= MAX_FOTO;

  async function aggiungi(elenco: FileList | null) {
    const file = [...(elenco ?? [])].slice(0, MAX_FOTO - valore.length);
    if (file.length === 0) return;
    setErrore(null);
    setInCorso(true);
    const caricati: string[] = [];
    for (const f of file) {
      try {
        const esito = await caricaFile(tenantId, f, { funzionalita, sedeId });
        caricati.push(esito.id);
        setNomi((n) => ({ ...n, [esito.id]: f.name }));
      } catch (e) {
        setErrore(e);
      }
    }
    setInCorso(false);
    if (caricati.length > 0) onValore([...valore, ...caricati]);
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-medium">{etichetta}</legend>
      {valore.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {valore.map((fileId, i) => {
            const nome = nomi[fileId] ?? t('allegato', { n: i + 1 });
            return (
              <li key={fileId} className="flex items-center justify-between gap-2">
                <LinkAllegato tenantId={tenantId} fileId={fileId} testo={nome} />
                <button
                  type="button"
                  aria-label={t('rimuoviAllegato', { nome })}
                  onClick={() => {
                    onValore(valore.filter((x) => x !== fileId));
                  }}
                  className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-100"
                >
                  <X aria-hidden="true" className="size-5" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {inCorso ? <p role="status">{t('caricamentoAllegato')}</p> : null}
      <label
        htmlFor={id}
        className="flex min-h-tocco cursor-pointer items-center gap-2 self-start rounded-lg bg-superficie px-4 font-semibold shadow-pulsante hover:bg-superficie-tenue md:min-h-controllo md:text-sm"
      >
        <Paperclip aria-hidden="true" className="size-5" />
        {t('aggiungiAllegato')}
      </label>
      <input
        id={id}
        type="file"
        accept="application/pdf,image/*"
        multiple
        className="sr-only"
        disabled={pieno || inCorso}
        onChange={(e) => {
          void aggiungi(e.target.files);
          e.target.value = '';
        }}
      />
      {errore ? <AvvisoErrore errore={errore} /> : null}
    </fieldset>
  );
}
