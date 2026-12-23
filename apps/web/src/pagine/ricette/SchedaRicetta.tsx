import {
  numeroOppureNull,
  UNITA_INGREDIENTE,
  type DettaglioRicetta,
  type MateriaPrima,
  type Ricetta,
  type RigaComposizione,
  type UnitaIngrediente,
} from '@haccp/shared';
import {
  Avviso,
  Badge,
  BarraPannello,
  CampoTesto,
  CorpoPannello,
  PannelloLaterale,
  Pulsante,
  Segmenti,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { cloneElement, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryRicetta, useRicette } from '../../api/ricette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import {
  classePulsanteIcona,
  PulsanteAzione,
  type Azione,
} from '../../componenti/elenco/azioni.js';
import { useTestiPannello } from '../../componenti/elenco/PannelloModulo.js';
import { useDesktop } from '../../componenti/useDesktop.js';
import { PannelloAllergeni } from './Allergeni.js';
import { useCollegamentiRicetta } from './collegamenti.js';
import { ErroreRicetta } from './ErroreRicetta.js';
import { PannelloNutrizione } from './Nutrizione.js';

const VISTE = ['ricetta', 'allergeni', 'nutrizione'] as const;
type Vista = (typeof VISTE)[number];

/** F-408: lettore unico dei numeri («1.000» = 1000, «1e3» non valido). Testo numerico del campo → numero (accetta la virgola), `null` se vuoto, `NaN` se errato. */
function numero(testo: string): number | null {
  return numeroOppureNull(testo);
}
const testoDi = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

interface Riga {
  /** `m:<id>` materia prima, `r:<id>` semilavorato, `''` da scegliere. */
  scelta: string;
  quantita: string;
  unita: UnitaIngrediente;
}
const completa = (r: Riga) => {
  const q = numero(r.quantita);
  return r.scelta !== '' && q !== null && q > 0;
};

interface ProprietaScheda {
  tenantId: string;
  ricetta: Pick<Ricetta, 'id' | 'nome' | 'tipo'>;
  ricette: readonly Ricetta[];
  materie: readonly MateriaPrima[];
  nomi: Map<string, string>;
  onChiudi: () => void;
  onSalvata: () => void;
}

/**
 * F-300/F-270: la ricetta nel pannello largo. «Ricetta» tiene insieme resa, porzioni e ingredienti
 * (si scrivono e si salvano insieme); allergeni e valori nutrizionali, calcolati, hanno la loro
 * scheda. In testa le pagine della ricetta: etichetta, scheda prodotto, etichetta interna.
 */
export function SchedaRicetta(props: ProprietaScheda) {
  const { tenantId, ricetta, onChiudi } = props;
  const { t } = useTranslation('ricette');
  const { t: tComune } = useTranslation('comune');
  const testi = useTestiPannello();
  const dettaglio = useQuery(queryRicetta(tenantId, ricetta.id));
  const [modificata, setModificata] = useState(false);
  const usataIn = dettaglio.data?.usataIn ?? [];
  return (
    <PannelloLaterale
      aperto
      larghezza="larga"
      onChiudi={onChiudi}
      titolo={ricetta.nome}
      accessori={<Badge>{t(`tipi.${ricetta.tipo}`)}</Badge>}
      descrizione={
        usataIn.length > 0
          ? t('usataIn', { elenco: usataIn.map((u) => u.nome).join(', ') })
          : undefined
      }
      nonSalvato={modificata}
      testi={testi}
    >
      {dettaglio.data ? (
        <ModuloRicetta
          {...props}
          dettaglio={dettaglio.data}
          modificata={modificata}
          onModificata={() => {
            setModificata(true);
          }}
        />
      ) : (
        <CorpoPannello>
          {dettaglio.error ? (
            <AvvisoErrore errore={dettaglio.error} />
          ) : (
            <p>{tComune('caricamento')}</p>
          )}
        </CorpoPannello>
      )}
    </PannelloLaterale>
  );
}

function ModuloRicetta({
  tenantId,
  dettaglio,
  ricette,
  materie,
  nomi,
  onSalvata,
  modificata,
  onModificata,
}: ProprietaScheda & {
  dettaglio: DettaglioRicetta;
  modificata: boolean;
  onModificata: () => void;
}) {
  const { t } = useTranslation('ricette');
  const testi = useTranslation('barraStrumenti').t;
  const desktop = useDesktop();
  const modulo = useRef<HTMLFormElement>(null);
  const op = useRicette(tenantId);
  const collegamenti = useCollegamentiRicetta(tenantId)(dettaglio);
  const [vista, setVista] = useState<Vista>('ricetta');
  const [resa, setResa] = useState(testoDi(dettaglio.resaPercentuale));
  const [peso, setPeso] = useState(testoDi(dettaglio.pesoPorzioneG));
  const [porzioni, setPorzioni] = useState(testoDi(dettaglio.porzioniPerRicetta));
  const [righe, setRighe] = useState<Riga[]>(() =>
    dettaglio.composizione.map((c) => ({
      scelta: c.materiaPrimaId ? `m:${c.materiaPrimaId}` : `r:${c.sottoRicettaId ?? ''}`,
      quantita: testoDi(c.quantita),
      unita: c.unita,
    })),
  );
  const [incompleta, setIncompleta] = useState(false);
  const semilavorati = ricette.filter(
    (r) =>
      r.id !== dettaglio.id &&
      (r.tipo === 'semilavorato' || righe.some((x) => x.scelta === `r:${r.id}`)),
  );
  const cambia = (i: number, campo: Partial<Riga>) => {
    setRighe((l) => l.map((x, j) => (j === i ? { ...x, ...campo } : x)));
  };
  const errore = op.modifica.error ?? op.componi.error;
  const inCorso = op.modifica.isPending || op.componi.isPending;

  function invia() {
    if (!righe.every(completa)) {
      setIncompleta(true);
      setVista('ricetta');
      // Dopo il disegno degli errori: il focus va al primo campo da completare.
      requestAnimationFrame(() => {
        modulo.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      return;
    }
    setIncompleta(false);
    const composizione: RigaComposizione[] = righe.map((r) => {
      const id = r.scelta.slice(2);
      const q = { quantita: numero(r.quantita) ?? 0, unita: r.unita };
      return r.scelta.startsWith('m:')
        ? { materiaPrimaId: id, ...q }
        : { sottoRicettaId: id, ...q };
    });
    const porz = numero(porzioni);
    op.modifica.mutate(
      {
        id: dettaglio.id,
        resaPercentuale: numero(resa),
        pesoPorzioneG: numero(peso),
        porzioniPerRicetta: porz === null ? null : Math.round(porz),
      },
      {
        onSuccess: () => {
          op.componi.mutate({ id: dettaglio.id, righe: composizione }, { onSuccess: onSalvata });
        },
      },
    );
  }

  return (
    <form
      ref={modulo}
      noValidate
      aria-label={t('apriDi', { nome: dettaglio.nome })}
      className="flex min-h-0 flex-1 flex-col"
      onChange={onModificata}
      onSubmit={(e) => {
        e.preventDefault();
        invia();
      }}
    >
      <CorpoPannello className="gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Segmenti
            etichetta={t('viste.etichetta')}
            opzioni={VISTE.map((v) => ({ valore: v, etichetta: t(`viste.${v}`) }))}
            valore={vista}
            onCambia={setVista}
            className="w-full md:w-96"
          />
          {desktop ? (
            <span className="flex items-center">
              {collegamenti.map((a) => (
                <PulsanteAzione key={a.id} azione={a} />
              ))}
            </span>
          ) : null}
        </div>
        {/* Allergeni e nutrienti li calcola l'api sulla ricetta salvata: va detto qui, non nell'aiuto. */}
        {modificata && vista !== 'ricetta' ? (
          <Avviso tono="attenzione">
            <p>{t('calcoliSalvati')}</p>
          </Avviso>
        ) : null}
        {vista === 'ricetta' ? (
          <>
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-titolo-scheda">{t('composizione')}</legend>
              {righe.length === 0 ? (
                <p className="text-sm text-neutro-600">{t('nessunIngrediente')}</p>
              ) : (
                <div className="flex flex-col gap-3 md:gap-1.5">
                  <div
                    aria-hidden="true"
                    className="hidden gap-2 text-xs font-semibold text-neutro-600 md:grid md:grid-cols-[minmax(0,1fr)_7rem_6rem_2.25rem]"
                  >
                    <span>{t('colonneComposizione.ingrediente')}</span>
                    <span>{t('colonneComposizione.quantita')}</span>
                    <span>{t('colonneComposizione.unita')}</span>
                  </div>
                  {righe.map((r, i) => {
                    const n = i + 1;
                    const q = numero(r.quantita);
                    return (
                      <div
                        key={i}
                        className="grid grid-cols-[minmax(0,1fr)_5.5rem_3rem] gap-2 rounded-md bg-primario/5 p-2 md:grid-cols-[minmax(0,1fr)_7rem_6rem_2.25rem] md:rounded-none md:bg-transparent md:p-0"
                      >
                        <Selezione
                          className="col-span-3 md:col-span-1"
                          aria-label={t('ingrediente', { n })}
                          value={r.scelta}
                          errore={incompleta && r.scelta === ''}
                          onChange={(e) => {
                            cambia(i, { scelta: e.target.value });
                          }}
                        >
                          <option value="">{t('scegli')}</option>
                          <optgroup label={t('materiePrime')}>
                            {materie.map((m) => (
                              <option key={m.id} value={`m:${m.id}`}>
                                {m.nome}
                              </option>
                            ))}
                          </optgroup>
                          {semilavorati.length > 0 ? (
                            <optgroup label={t('semilavorati')}>
                              {semilavorati.map((s) => (
                                <option key={s.id} value={`r:${s.id}`}>
                                  {s.nome}
                                </option>
                              ))}
                            </optgroup>
                          ) : null}
                        </Selezione>
                        <CampoTesto
                          aria-label={t('quantita', { n })}
                          placeholder={desktop ? undefined : t('colonneComposizione.quantita')}
                          inputMode="decimal"
                          value={r.quantita}
                          errore={incompleta && !(q !== null && q > 0)}
                          onChange={(e) => {
                            cambia(i, { quantita: e.target.value });
                          }}
                        />
                        <Selezione
                          aria-label={t('unita', { n })}
                          value={r.unita}
                          onChange={(e) => {
                            cambia(i, { unita: e.target.value as UnitaIngrediente });
                          }}
                        >
                          {UNITA_INGREDIENTE.map((u) => (
                            <option key={u} value={u}>
                              {t(`unitaNomi.${u}`)}
                            </option>
                          ))}
                        </Selezione>
                        <button
                          type="button"
                          className={classePulsanteIcona}
                          onClick={() => {
                            onModificata();
                            setRighe((l) => l.filter((_, j) => j !== i));
                          }}
                        >
                          <Trash2 aria-hidden="true" className="size-5 md:size-4.5" />
                          <span className="sr-only">{t('togli', { n })}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              <Pulsante
                variante="secondario"
                className="self-start"
                onClick={() => {
                  onModificata();
                  setRighe((l) => [...l, { scelta: '', quantita: '', unita: 'g' }]);
                }}
              >
                <Plus aria-hidden="true" className="size-4" />
                {t('aggiungiRiga')}
              </Pulsante>
            </fieldset>
            <fieldset className="flex flex-col gap-3 border-t border-primario/10 pt-4">
              <legend className="sr-only">{t('dati')}</legend>
              <p aria-hidden="true" className="text-titolo-scheda">
                {t('dati')}
              </p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <Campo
                  etichetta={t('resa')}
                  aiuto={t('aiutoResa')}
                  inputMode="decimal"
                  value={resa}
                  onChange={(e) => {
                    setResa(e.target.value);
                  }}
                />
                <Campo
                  etichetta={t('pesoPorzione')}
                  inputMode="decimal"
                  value={peso}
                  onChange={(e) => {
                    setPeso(e.target.value);
                  }}
                />
                <Campo
                  etichetta={t('porzioni')}
                  inputMode="numeric"
                  value={porzioni}
                  onChange={(e) => {
                    setPorzioni(e.target.value);
                  }}
                />
              </div>
            </fieldset>
            {desktop ? null : <Collegamenti azioni={collegamenti} />}
          </>
        ) : vista === 'allergeni' ? (
          <PannelloAllergeni tenantId={tenantId} id={dettaglio.id} />
        ) : (
          <PannelloNutrizione tenantId={tenantId} id={dettaglio.id} />
        )}
      </CorpoPannello>
      <BarraPannello
        annulla={testi('pannello.annulla')}
        avviso={
          errore ? (
            <ErroreRicetta errore={errore} nomi={nomi} />
          ) : incompleta ? (
            <p role="alert" className="text-sm font-medium text-tono-critico">
              {t('rigaIncompleta')}
            </p>
          ) : null
        }
      >
        <Pulsante type="submit" disabled={inCorso} aria-busy={inCorso}>
          {inCorso ? t('salvataggio') : t('salva')}
        </Pulsante>
      </BarraPannello>
    </form>
  );
}

/** Sul telefono non c'è il passaggio del mouse a spiegare le icone: righe con il nome. */
function Collegamenti({ azioni }: { azioni: readonly Azione[] }) {
  return (
    <ul className="flex flex-col divide-y divide-primario/10 rounded-md bg-primario/5">
      {azioni.map((a) => (
        <li key={a.id}>
          {a.collegamento
            ? cloneElement(a.collegamento, {
                className:
                  'flex min-h-tocco items-center gap-3 px-3 font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento',
                children: (
                  <>
                    <a.Icona aria-hidden="true" className="size-5 shrink-0 text-accento" />
                    <span className="min-w-0 flex-1">{a.etichetta}</span>
                    <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-600" />
                  </>
                ),
              })
            : null}
        </li>
      ))}
    </ul>
  );
}
