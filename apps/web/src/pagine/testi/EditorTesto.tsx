import {
  bloccoVuoto,
  MASSIMO_BLOCCHI_TESTO,
  TIPI_BLOCCO_TESTO,
  type BloccoTesto,
  type ContenutoTesto,
} from '@haccp/shared';
import { classiControllo, Pulsante } from '@haccp/ui';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { caricaFile } from '../../api/file.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';

const classeCampo = classiControllo();
const classeIcona =
  'flex size-11 items-center justify-center rounded-md border border-bordo hover:bg-superficie-tenue disabled:opacity-40';

/** Racchiude la selezione di un campo tra `**` (grassetto). */
function conGrassetto(el: HTMLTextAreaElement | HTMLInputElement | null, valore: string) {
  if (!el) return valore;
  const da = el.selectionStart ?? valore.length;
  const a = el.selectionEnd ?? valore.length;
  return `${valore.slice(0, da)}**${valore.slice(da, a) || '…'}**${valore.slice(a)}`;
}

function CampoTesto({
  etichetta,
  valore,
  onChange,
  multiriga,
}: {
  etichetta: string;
  valore: string;
  onChange: (v: string) => void;
  multiriga?: boolean;
}) {
  const { t } = useTranslation('testi');
  const id = useId();
  const rif = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {etichetta}
        </label>
        <button
          type="button"
          className="flex min-h-tocco items-center px-2 text-sm font-bold underline"
          onClick={() => {
            onChange(conGrassetto(rif.current, valore));
          }}
        >
          {t('grassetto')}
        </button>
      </div>
      {multiriga ? (
        <textarea
          id={id}
          ref={rif}
          rows={4}
          maxLength={5000}
          className={classeCampo}
          value={valore}
          onChange={(e) => {
            onChange(e.target.value);
          }}
        />
      ) : (
        <input
          id={id}
          ref={rif}
          maxLength={1000}
          className={classeCampo}
          value={valore}
          onChange={(e) => {
            onChange(e.target.value);
          }}
        />
      )}
    </div>
  );
}

function EditorBlocco({
  b,
  onChange,
  tenantId,
  sedeId,
}: {
  b: BloccoTesto;
  onChange: (b: BloccoTesto) => void;
  tenantId: string;
  sedeId: string | null;
}) {
  const { t } = useTranslation('testi');
  const idLivello = useId();
  const [errore, setErrore] = useState<unknown>(null);
  const [carica, setCarica] = useState(false);
  switch (b.tipo) {
    case 'titolo':
      return (
        <div className="flex flex-col gap-2">
          <label htmlFor={idLivello} className="text-sm font-medium">
            {t('livello')}
          </label>
          <select
            id={idLivello}
            className={classeCampo}
            value={b.livello}
            onChange={(e) => {
              onChange({ ...b, livello: Number(e.target.value) as 1 | 2 | 3 });
            }}
          >
            {(['1', '2', '3'] as const).map((l) => (
              <option key={l} value={l}>
                {t(`livelli.${l}`)}
              </option>
            ))}
          </select>
          <CampoTesto
            etichetta={t('testo')}
            valore={b.testo}
            onChange={(testo) => {
              onChange({ ...b, testo });
            }}
          />
        </div>
      );
    case 'paragrafo':
      return (
        <CampoTesto
          multiriga
          etichetta={t('testo')}
          valore={b.testo}
          onChange={(testo) => {
            onChange({ ...b, testo });
          }}
        />
      );
    case 'elenco':
      return (
        <div className="flex flex-col gap-2">
          <label className="flex min-h-tocco items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={b.numerato}
              onChange={(e) => {
                onChange({ ...b, numerato: e.target.checked });
              }}
            />
            <span>{t('numerato')}</span>
          </label>
          {b.voci.map((v, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1">
                <CampoTesto
                  etichetta={t('voce', { n: i + 1 })}
                  valore={v}
                  onChange={(nuova) => {
                    onChange({ ...b, voci: b.voci.map((x, j) => (j === i ? nuova : x)) });
                  }}
                />
              </div>
              <button
                type="button"
                className={classeIcona}
                aria-label={t('togliVoce', { n: i + 1 })}
                disabled={b.voci.length === 1}
                onClick={() => {
                  onChange({ ...b, voci: b.voci.filter((_, j) => j !== i) });
                }}
              >
                <Trash2 aria-hidden="true" className="size-5" />
              </button>
            </div>
          ))}
          <Pulsante
            type="button"
            variante="secondario"
            className="self-start"
            disabled={b.voci.length >= 200}
            onClick={() => {
              onChange({ ...b, voci: [...b.voci, ''] });
            }}
          >
            {t('aggiungiVoce')}
          </Pulsante>
        </div>
      );
    case 'tabella': {
      const colonne = b.righe[0]?.length ?? 1;
      return (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-neutro-600">{t('intestazione')}</p>
          <div className="overflow-x-auto">
            <table className="border-collapse">
              <tbody>
                {b.righe.map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) => (
                      <td key={j} className="p-0.5">
                        <input
                          aria-label={t('cella', { riga: i + 1, colonna: j + 1 })}
                          maxLength={1000}
                          className={`${classeCampo} min-w-32 ${i === 0 ? 'font-semibold' : ''}`}
                          value={c}
                          onChange={(e) => {
                            onChange({
                              ...b,
                              righe: b.righe.map((rr, ii) =>
                                ii === i
                                  ? rr.map((cc, jj) => (jj === j ? e.target.value : cc))
                                  : rr,
                              ),
                            });
                          }}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <Pulsante
              type="button"
              variante="secondario"
              disabled={b.righe.length >= 200}
              onClick={() => {
                onChange({ ...b, righe: [...b.righe, Array.from({ length: colonne }, () => '')] });
              }}
            >
              {t('aggiungiRiga')}
            </Pulsante>
            <Pulsante
              type="button"
              variante="secondario"
              disabled={colonne >= 20}
              onClick={() => {
                onChange({ ...b, righe: b.righe.map((r) => [...r, '']) });
              }}
            >
              {t('aggiungiColonna')}
            </Pulsante>
            <Pulsante
              type="button"
              variante="secondario"
              disabled={b.righe.length <= 1}
              onClick={() => {
                onChange({ ...b, righe: b.righe.slice(0, -1) });
              }}
            >
              {t('togliRiga')}
            </Pulsante>
            <Pulsante
              type="button"
              variante="secondario"
              disabled={colonne <= 1}
              onClick={() => {
                onChange({ ...b, righe: b.righe.map((r) => r.slice(0, -1)) });
              }}
            >
              {t('togliColonna')}
            </Pulsante>
          </div>
        </div>
      );
    }
    case 'immagine':
      return (
        <div className="flex flex-col gap-2">
          {carica ? <p aria-live="polite">{t('caricamento')}</p> : null}
          {errore ? <AvvisoErrore errore={errore} /> : null}
          <CampoTesto
            etichetta={t('didascalia')}
            valore={b.didascalia}
            onChange={(didascalia) => {
              onChange({ ...b, didascalia: didascalia.slice(0, 300) });
            }}
          />
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t('sceltaImmagine')}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setCarica(true);
                setErrore(null);
                caricaFile(tenantId, f, { funzionalita: 'documenti', sedeId })
                  .then((caricato) => {
                    onChange({ ...b, fileId: caricato.id });
                  })
                  .catch((err: unknown) => {
                    setErrore(err);
                  })
                  .finally(() => {
                    setCarica(false);
                  });
              }}
            />
          </label>
        </div>
      );
  }
}

/** Blocco immagine ancora senza file: resta nell'editor finché non si sceglie l'immagine. */
export const FILE_MANCANTE = '00000000-0000-4000-8000-000000000000';

/**
 * F-238: editor a blocchi del documento (titoli, paragrafi con grassetto, elenchi, tabelle,
 * immagini). Ogni blocco si sposta, si elimina e si modifica; nessun HTML.
 */
export function EditorTesto({
  contenuto,
  onChange,
  tenantId,
  sedeId,
}: {
  contenuto: ContenutoTesto;
  onChange: (c: ContenutoTesto) => void;
  tenantId: string;
  sedeId: string | null;
}) {
  const { t } = useTranslation('testi');
  const blocchi = contenuto.blocchi;
  const aggiorna = (nuovi: BloccoTesto[]) => {
    onChange({ blocchi: nuovi });
  };
  const sposta = (i: number, d: -1 | 1) => {
    const n = [...blocchi];
    const [x] = n.splice(i, 1);
    if (x) n.splice(i + d, 0, x);
    aggiorna(n);
  };
  return (
    <section aria-labelledby="editor-blocchi" className="flex flex-col gap-3">
      <h2 id="editor-blocchi" className="font-semibold">
        {t('blocchi')}
      </h2>
      {blocchi.length === 0 ? <p>{t('nessunBlocco')}</p> : null}
      <ol className="flex flex-col gap-3">
        {blocchi.map((b, i) => (
          <li
            key={i}
            className="flex flex-col gap-2 rounded-lg border border-bordo bg-superficie p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">
                {t('blocco', { n: i + 1, tipo: t(`tipi.${b.tipo}`) })}
              </h3>
              <div className="flex gap-1">
                <button
                  type="button"
                  className={classeIcona}
                  aria-label={`${t('su')} (${String(i + 1)})`}
                  disabled={i === 0}
                  onClick={() => {
                    sposta(i, -1);
                  }}
                >
                  <ArrowUp aria-hidden="true" className="size-5" />
                </button>
                <button
                  type="button"
                  className={classeIcona}
                  aria-label={`${t('giu')} (${String(i + 1)})`}
                  disabled={i === blocchi.length - 1}
                  onClick={() => {
                    sposta(i, 1);
                  }}
                >
                  <ArrowDown aria-hidden="true" className="size-5" />
                </button>
                <button
                  type="button"
                  className={classeIcona}
                  aria-label={`${t('elimina')} (${String(i + 1)})`}
                  onClick={() => {
                    aggiorna(blocchi.filter((_, j) => j !== i));
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-5" />
                </button>
              </div>
            </div>
            <EditorBlocco
              b={b}
              tenantId={tenantId}
              sedeId={sedeId}
              onChange={(nuovo) => {
                aggiorna(blocchi.map((x, j) => (j === i ? nuovo : x)));
              }}
            />
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{t('aggiungi')}</span>
        {TIPI_BLOCCO_TESTO.map((tipo) => (
          <Pulsante
            key={tipo}
            type="button"
            variante="secondario"
            disabled={blocchi.length >= MASSIMO_BLOCCHI_TESTO}
            onClick={() => {
              aggiorna([
                ...blocchi,
                tipo === 'immagine'
                  ? { tipo, fileId: FILE_MANCANTE, didascalia: '' }
                  : bloccoVuoto(tipo),
              ]);
            }}
          >
            {t(`tipi.${tipo}`)}
          </Pulsante>
        ))}
      </div>
    </section>
  );
}

/** Contenuto senza le immagini non ancora caricate (da salvare). */
export const contenutoDaSalvare = (c: ContenutoTesto): ContenutoTesto => ({
  blocchi: c.blocchi.filter((b) => b.tipo !== 'immagine' || b.fileId !== FILE_MANCANTE),
});
