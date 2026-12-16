import {
  bloccoVuoto,
  MASSIMO_BLOCCHI_TESTO,
  TIPI_BLOCCO_TESTO,
  type BloccoTesto,
  type ContenutoTesto,
} from '@haccp/shared';
import { AreaTesto, classi, classiControllo, Pulsante, Selezione, Suggerimento } from '@haccp/ui';
import {
  ArrowDown,
  ArrowUp,
  Bold,
  Heading,
  Image,
  List,
  Minus,
  Pilcrow,
  Plus,
  Table2,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { caricaFile } from '../../api/file.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AzioniRiga, PulsanteAzione } from '../../componenti/elenco/azioni.js';

const classeCampo = classiControllo();
const ICONE: Record<BloccoTesto['tipo'], LucideIcon> = {
  titolo: Heading,
  paragrafo: Pilcrow,
  elenco: List,
  tabella: Table2,
  immagine: Image,
};

/** Racchiude la selezione di un campo tra `**` (grassetto). */
function conGrassetto(el: HTMLTextAreaElement | HTMLInputElement | null, valore: string) {
  if (!el) return valore;
  const da = el.selectionStart ?? valore.length;
  const a = el.selectionEnd ?? valore.length;
  return `${valore.slice(0, da)}**${valore.slice(da, a) || '…'}**${valore.slice(a)}`;
}

/**
 * Campo di un blocco con il pulsante del grassetto accanto. `inRiga` (le voci di un elenco) tiene
 * campo e pulsanti su una riga sola, con l'etichetta per i lettori di schermo.
 */
function CampoBlocco({
  etichetta,
  valore,
  onChange,
  multiriga = false,
  inRiga = false,
  children,
}: {
  etichetta: string;
  valore: string;
  onChange: (v: string) => void;
  multiriga?: boolean;
  inRiga?: boolean;
  /** Altri pulsanti dopo il grassetto. */
  children?: ReactNode;
}) {
  const { t } = useTranslation('testi');
  const id = useId();
  const rif = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const controllo = multiriga ? (
    <AreaTesto
      id={id}
      ref={rif}
      rows={4}
      maxLength={5000}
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
      className={classi(classeCampo, inRiga && 'min-w-0 flex-1')}
      value={valore}
      onChange={(e) => {
        onChange(e.target.value);
      }}
    />
  );
  const pulsanti = (
    <span className="flex shrink-0 items-center">
      <PulsanteAzione
        azione={{
          id: 'grassetto',
          Icona: Bold,
          etichetta: t('grassetto'),
          spiegazione: t('spiegazioneGrassetto'),
          onScegli: () => {
            onChange(conGrassetto(rif.current, valore));
          },
        }}
      />
      {children}
    </span>
  );
  if (inRiga) {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <label htmlFor={id} className="sr-only">
          {etichetta}
        </label>
        {controllo}
        {pulsanti}
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {etichetta}
        </label>
        {pulsanti}
      </div>
      {controllo}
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
        <div className="grid gap-x-3 gap-y-2 @md:grid-cols-[11rem_minmax(0,1fr)] @md:items-end">
          <div className="flex flex-col gap-1">
            <label htmlFor={idLivello} className="text-sm font-medium">
              {t('livello')}
            </label>
            <Selezione
              id={idLivello}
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
            </Selezione>
          </div>
          <CampoBlocco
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
        <CampoBlocco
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
          <label className="flex min-h-tocco items-center gap-2.5 self-start md:min-h-controllo md:text-sm">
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
            <div key={i} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="w-5 shrink-0 text-right text-sm text-neutro-600 tabular-nums"
              >
                {b.numerato ? `${String(i + 1)}.` : '•'}
              </span>
              <CampoBlocco
                inRiga
                etichetta={t('voce', { n: i + 1 })}
                valore={v}
                onChange={(nuova) => {
                  onChange({ ...b, voci: b.voci.map((x, j) => (j === i ? nuova : x)) });
                }}
              >
                <PulsanteAzione
                  azione={{
                    id: 'togli',
                    Icona: Trash2,
                    etichetta: t('togliLaVoce'),
                    nome: t('togliVoce', { n: i + 1 }),
                    disattivata: b.voci.length === 1,
                    onScegli: () => {
                      onChange({ ...b, voci: b.voci.filter((_, j) => j !== i) });
                    },
                  }}
                />
              </CampoBlocco>
            </div>
          ))}
          <Pulsante
            variante="fantasma"
            className="self-start"
            disabled={b.voci.length >= 200}
            onClick={() => {
              onChange({ ...b, voci: [...b.voci, ''] });
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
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
            <table className="w-full border-collapse">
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
          <div className="-mx-2 flex flex-wrap">
            <Pulsante
              variante="fantasma"
              disabled={b.righe.length >= 200}
              onClick={() => {
                onChange({ ...b, righe: [...b.righe, Array.from({ length: colonne }, () => '')] });
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('aggiungiRiga')}
            </Pulsante>
            <Pulsante
              variante="fantasma"
              disabled={colonne >= 20}
              onClick={() => {
                onChange({ ...b, righe: b.righe.map((r) => [...r, '']) });
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('aggiungiColonna')}
            </Pulsante>
            <Pulsante
              variante="fantasma"
              disabled={b.righe.length <= 1}
              onClick={() => {
                onChange({ ...b, righe: b.righe.slice(0, -1) });
              }}
            >
              <Minus aria-hidden="true" className="size-4" />
              {t('togliRiga')}
            </Pulsante>
            <Pulsante
              variante="fantasma"
              disabled={colonne <= 1}
              onClick={() => {
                onChange({ ...b, righe: b.righe.map((r) => r.slice(0, -1)) });
              }}
            >
              <Minus aria-hidden="true" className="size-4" />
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
          <CampoBlocco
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
 * F-270: striscia con un pulsante per ogni tipo di blocco, come nella barra di un editor di testi.
 * Su desktop resta in vista sopra i blocchi: icone con la spiegazione al passaggio, e il nome di
 * fianco dove c'è posto. Sul telefono è sotto i blocchi, con il nome sotto l'icona.
 */
function BarraBlocchi({
  disattivata,
  onAggiungi,
}: {
  disattivata: boolean;
  onAggiungi: (tipo: BloccoTesto['tipo']) => void;
}) {
  const { t } = useTranslation('testi');
  return (
    <div
      role="group"
      aria-label={t('aggiungiBlocco')}
      className="vetro sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 order-last flex items-center gap-0.5 rounded-lg p-0.5 shadow-scheda md:top-19 md:bottom-auto md:order-none md:p-1"
    >
      <span aria-hidden="true" className="hidden px-2 text-sm text-neutro-600 md:block">
        {t('aggiungi')}
      </span>
      {TIPI_BLOCCO_TESTO.map((tipo) => {
        const Icona = ICONE[tipo];
        return (
          <Suggerimento key={tipo} titolo={t(`tipi.${tipo}`)} testo={t(`spiegazioniTipi.${tipo}`)}>
            <button
              type="button"
              className="flex min-h-tocco min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md text-xs font-medium text-neutro-700 transition-colors duration-150 hover:bg-primario/10 hover:text-neutro-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento disabled:pointer-events-none disabled:opacity-50 md:min-h-controllo md:w-controllo md:flex-none @xl:w-auto @xl:flex-row @xl:gap-1.5 @xl:px-2.5 @xl:text-sm"
              disabled={disattivata}
              onClick={() => {
                onAggiungi(tipo);
              }}
            >
              <Icona aria-hidden="true" className="size-5 shrink-0 md:size-4.5" />
              <span className="md:sr-only @xl:not-sr-only">{t(`tipi.${tipo}`)}</span>
            </button>
          </Suggerimento>
        );
      })}
    </div>
  );
}

/**
 * F-238: editor a blocchi del documento (titoli, paragrafi con grassetto, elenchi, tabelle,
 * immagini). Ogni blocco si sposta, si elimina e si modifica; nessun HTML. F-270: un blocco nuovo
 * si aggiunge dopo quello in cui si sta scrivendo (in fondo se non se ne è ancora toccato uno) e
 * ci si può scrivere subito.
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
  const elenco = useRef<HTMLOListElement>(null);
  /** Posizione del blocco in cui si sta scrivendo. */
  const attivo = useRef<number | null>(null);
  /** Posizione del blocco appena aggiunto, finché il focus non ci è arrivato. */
  const nuovo = useRef<number | null>(null);
  useEffect(() => {
    if (nuovo.current === null) return;
    elenco.current?.children[nuovo.current]
      ?.querySelector<HTMLElement>('textarea, input:not([type="checkbox"])')
      ?.focus();
    nuovo.current = null;
  }, [blocchi.length]);
  const aggiorna = (nuovi: BloccoTesto[]) => {
    onChange({ blocchi: nuovi });
  };
  const aggiungi = (tipo: BloccoTesto['tipo']) => {
    const posto = attivo.current === null ? blocchi.length : attivo.current + 1;
    nuovo.current = posto;
    attivo.current = posto;
    aggiorna([
      ...blocchi.slice(0, posto),
      tipo === 'immagine' ? { tipo, fileId: FILE_MANCANTE, didascalia: '' } : bloccoVuoto(tipo),
      ...blocchi.slice(posto),
    ]);
  };
  const sposta = (i: number, d: -1 | 1) => {
    const n = [...blocchi];
    const [x] = n.splice(i, 1);
    if (x) n.splice(i + d, 0, x);
    attivo.current = i + d;
    aggiorna(n);
  };
  return (
    <section aria-labelledby="editor-blocchi" className="@container flex flex-col gap-3">
      <h2 id="editor-blocchi" className="sr-only">
        {t('blocchi')}
      </h2>
      <BarraBlocchi disattivata={blocchi.length >= MASSIMO_BLOCCHI_TESTO} onAggiungi={aggiungi} />
      {blocchi.length === 0 ? (
        <p className="rounded-lg bg-superficie px-4 py-8 text-center text-sm text-neutro-600 shadow-scheda">
          {t('nessunBlocco')}
        </p>
      ) : null}
      <ol ref={elenco} className="flex flex-col gap-3 empty:hidden">
        {blocchi.map((b, i) => {
          const n = String(i + 1);
          return (
            <li
              key={i}
              className="flex flex-col overflow-hidden rounded-lg bg-superficie shadow-scheda"
              onFocus={() => {
                attivo.current = i;
              }}
            >
              <div className="flex items-center justify-between gap-2 border-b border-primario/10 py-0.5 pr-1.5 pl-4">
                <h3 className="text-sm font-semibold text-neutro-700">
                  {t('blocco', { n: i + 1, tipo: t(`tipi.${b.tipo}`) })}
                </h3>
                <AzioniRiga
                  nome={t('blocco', { n: i + 1, tipo: t(`tipi.${b.tipo}`) })}
                  principali={[
                    {
                      id: 'su',
                      Icona: ArrowUp,
                      etichetta: t('su'),
                      nome: `${t('su')} (${n})`,
                      disattivata: i === 0,
                      onScegli: () => {
                        sposta(i, -1);
                      },
                    },
                    {
                      id: 'giu',
                      Icona: ArrowDown,
                      etichetta: t('giu'),
                      nome: `${t('giu')} (${n})`,
                      disattivata: i === blocchi.length - 1,
                      onScegli: () => {
                        sposta(i, 1);
                      },
                    },
                    {
                      id: 'elimina',
                      Icona: Trash2,
                      etichetta: t('elimina'),
                      nome: `${t('elimina')} (${n})`,
                      onScegli: () => {
                        attivo.current = i - 1;
                        aggiorna(blocchi.filter((_, j) => j !== i));
                      },
                    },
                  ]}
                />
              </div>
              <div className="flex flex-col gap-2 p-4">
                <EditorBlocco
                  b={b}
                  tenantId={tenantId}
                  sedeId={sedeId}
                  onChange={(modificato) => {
                    aggiorna(blocchi.map((x, j) => (j === i ? modificato : x)));
                  }}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Contenuto senza le immagini non ancora caricate (da salvare). */
export const contenutoDaSalvare = (c: ContenutoTesto): ContenutoTesto => ({
  blocchi: c.blocchi.filter((b) => b.tipo !== 'immagine' || b.fileId !== FILE_MANCANTE),
});
