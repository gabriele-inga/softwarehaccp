import { classi } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Camera, ImagePlus, X } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { caricaFile, queryUrlFile } from '../../api/file.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteFile } from '../../componenti/anteprima/sorgenti.js';
import { dimensioniRidotte, MAX_FOTO } from './modulo-compila.js';

/**
 * Compressione lato client (F-034): JPEG entro `LATO_MAX_FOTO`. Se il browser non sa decodificare
 * l'immagine si carica l'originale.
 */
async function comprimi(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const { larghezza, altezza } = dimensioniRidotte(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = larghezza;
    canvas.height = altezza;
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, larghezza, altezza);
    bitmap.close();
    const blob = await new Promise<Blob | null>((ok) => {
      canvas.toBlob(ok, 'image/jpeg', 0.85);
    });
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

/** Miniatura di una foto caricata (URL firmato a scadenza breve); si apre nel visualizzatore. */
export function Miniatura({
  tenantId,
  fileId,
  etichetta,
}: {
  tenantId: string;
  fileId: string;
  etichetta: string;
}) {
  const url = useQuery(queryUrlFile(tenantId, fileId));
  return url.data ? (
    <ApriFile sorgente={sorgenteFile(tenantId, fileId, etichetta)} className="block">
      <img
        src={url.data.url}
        alt={etichetta}
        className="size-20 rounded-md border border-bordo object-cover"
      />
    </ApriFile>
  ) : (
    <span role="img" aria-label={etichetta} className="block size-20 rounded-md bg-neutro-100" />
  );
}

/** F-034: foto da fotocamera o galleria, compresse e caricate subito; rimovibili prima di confermare. */
export function CampoFoto({
  tenantId,
  sedeId,
  etichetta,
  valore,
  onValore,
}: {
  tenantId: string;
  sedeId: string;
  etichetta: string;
  valore: string[];
  onValore: (v: string[]) => void;
}) {
  const { t } = useTranslation('compila');
  const idScatta = useId();
  const idGalleria = useId();
  const [inCorso, setInCorso] = useState(0);
  const [errore, setErrore] = useState<unknown>(null);
  const pieno = valore.length + inCorso >= MAX_FOTO;

  async function aggiungi(elenco: FileList | null) {
    const file = [...(elenco ?? [])].slice(0, MAX_FOTO - valore.length);
    if (file.length === 0) return;
    setErrore(null);
    setInCorso((n) => n + file.length);
    const caricati: string[] = [];
    for (const f of file) {
      try {
        const esito = await caricaFile(tenantId, await comprimi(f), {
          funzionalita: 'registri',
          sedeId,
        });
        caricati.push(esito.id);
      } catch (e) {
        setErrore(e);
      } finally {
        setInCorso((n) => n - 1);
      }
    }
    if (caricati.length > 0) onValore([...valore, ...caricati]);
  }

  const bottone =
    'flex min-h-tocco cursor-pointer items-center gap-2 rounded-lg bg-superficie px-4 font-semibold shadow-pulsante hover:bg-superficie-tenue md:min-h-controllo md:text-sm';
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-medium">{etichetta}</legend>
      <p className="text-sm text-neutro-600">{t('fotoPersone')}</p>
      {valore.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {valore.map((id, i) => (
            <li key={id} className="relative">
              <Miniatura tenantId={tenantId} fileId={id} etichetta={t('foto', { n: i + 1 })} />
              <button
                type="button"
                aria-label={t('rimuoviFoto', { n: i + 1 })}
                onClick={() => {
                  onValore(valore.filter((x) => x !== id));
                }}
                className="absolute -top-2 -right-2 flex size-8 items-center justify-center rounded-full bg-primario text-primario-testo"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {inCorso > 0 ? <p role="status">{t('caricamentoFoto')}</p> : null}
      <div className={classi('flex flex-wrap gap-2', pieno && 'opacity-50')}>
        <label htmlFor={idScatta} className={bottone}>
          <Camera aria-hidden="true" className="size-5" />
          {t('scattaFoto')}
        </label>
        <input
          id={idScatta}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          disabled={pieno}
          onChange={(e) => {
            void aggiungi(e.target.files);
            e.target.value = '';
          }}
        />
        <label htmlFor={idGalleria} className={bottone}>
          <ImagePlus aria-hidden="true" className="size-5" />
          {t('dallaGalleria')}
        </label>
        <input
          id={idGalleria}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          disabled={pieno}
          onChange={(e) => {
            void aggiungi(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      {errore ? <AvvisoErrore errore={errore} /> : null}
    </fieldset>
  );
}
