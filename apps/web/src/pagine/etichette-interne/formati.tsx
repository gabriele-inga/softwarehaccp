import {
  numeroOppureNull,
  MODELLI_FORMATO_STAMPA,
  TIPI_FORMATO_STAMPA,
  corpoTestoEtichetta,
  impaginaEtichette,
  problemiFormato,
  type FormatoStampa,
  type MisureFormato,
  type TipoFormatoStampa,
} from '@haccp/shared';
import { Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryFormatiStampa, useSalvaFormatoStampa } from '../../api/etichette-interne.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk } from '../accesso/comune.js';

/**
 * F-145: formati di stampa delle etichette (fogli a più etichette e rotoli). La stampa la fa il
 * browser con la pagina grande quanto il formato (`@page`), così funziona anche da smartphone e
 * tablet e con le stampanti di etichette tramite il loro driver o la loro app di stampa.
 */

const chiaveScelta = (tenantId: string) => `haccp:formato-etichette:${tenantId}`;

/** Ultimo formato scelto su questo dispositivo ('' = A4 a due colonne). */
export function useFormatoScelto(tenantId: string): [string, (id: string) => void] {
  const [id, setId] = useState(() => {
    try {
      return localStorage.getItem(chiaveScelta(tenantId)) ?? '';
    } catch {
      return '';
    }
  });
  return [
    id,
    (nuovo: string) => {
      setId(nuovo);
      try {
        localStorage.setItem(chiaveScelta(tenantId), nuovo);
      } catch {
        // Archivio del browser non disponibile: la scelta vale solo per questa pagina.
      }
    },
  ];
}

/** Formati attivi dell'azienda; un id scelto che non c'è più vale come predefinito. */
export function useFormatiAttivi(tenantId: string) {
  const q = useQuery(queryFormatiStampa(tenantId));
  return { formati: q.data?.formati ?? [], errore: q.error };
}

export function SceltaFormato({
  formati,
  valore,
  onCambia,
}: {
  formati: readonly FormatoStampa[];
  valore: string;
  onCambia: (id: string) => void;
}) {
  const { t } = useTranslation('formatiStampa');
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {t('formato')}
      </label>
      <Selezione
        id={id}
        value={formati.some((f) => f.id === valore) ? valore : ''}
        aria-describedby={`${id}-aiuto`}
        onChange={(e) => {
          onCambia(e.target.value);
        }}
      >
        <option value="">{t('predefinito')}</option>
        {formati.map((f) => (
          <option key={f.id} value={f.id}>
            {t('voceFormato', { nome: f.nome })}
          </option>
        ))}
      </Selezione>
      <p id={`${id}-aiuto`} className="text-sm text-neutro-600">
        {formati.length === 0 ? t('nessunFormato') : t('aiutoFormato')}
      </p>
    </div>
  );
}

/**
 * Foglio da stampare (nascosto a schermo). Senza formato: A4 a due colonne come prima di F-145;
 * con il formato: una pagina per foglio o per etichetta del rotolo, posizioni in mm.
 */
export function FoglioStampa({
  formato,
  copie,
  salta = 0,
  etichetta,
}: {
  formato: FormatoStampa | null;
  copie: number;
  salta?: number;
  etichetta: (compatta: boolean) => ReactNode;
}) {
  const { t } = useTranslation('formatiStampa');
  if (!formato)
    return (
      <div
        data-foglio-etichette
        data-stampa
        className="hidden print:grid print:grid-cols-2 print:gap-2 print:bg-superficie print:p-2"
      >
        {Array.from({ length: copie }, (_, i) => (
          <div key={i}>{etichetta(false)}</div>
        ))}
      </div>
    );
  const pagine = impaginaEtichette(formato, copie, salta);
  const mm = (v: number) => `${String(v)}mm`;
  return (
    <div data-foglio-etichette data-formato={formato.id} data-stampa className="hidden print:block">
      <style>{`@page { size: ${mm(formato.paginaLarghezzaMm)} ${mm(formato.paginaAltezzaMm)}; margin: 0; }`}</style>
      {pagine.map((posti, n) => (
        <section
          key={n}
          aria-label={t('pagina', { n: n + 1 })}
          className="relative overflow-hidden bg-superficie tema-chiaro"
          style={{
            width: mm(formato.paginaLarghezzaMm),
            // Un filo meno della pagina: con gli arrotondamenti del browser ne uscirebbe un'altra vuota.
            height: `calc(${mm(formato.paginaAltezzaMm)} - 0.2mm)`,
            breakAfter: n < pagine.length - 1 ? 'page' : 'auto',
          }}
        >
          {posti.map((p, i) => (
            <div
              key={i}
              data-etichetta
              className="absolute overflow-hidden"
              style={{
                left: mm(p.xMm),
                top: mm(p.yMm),
                width: mm(formato.etichettaLarghezzaMm),
                height: mm(formato.etichettaAltezzaMm),
                fontSize: `${String(corpoTestoEtichetta(formato))}pt`,
              }}
            >
              {etichetta(true)}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

type Testi = Record<
  | 'nome'
  | 'paginaLarghezzaMm'
  | 'paginaAltezzaMm'
  | 'etichettaLarghezzaMm'
  | 'etichettaAltezzaMm'
  | 'colonne'
  | 'righe'
  | 'margineAltoMm'
  | 'margineSinistroMm'
  | 'spazioColonneMm'
  | 'spazioRigheMm',
  string
>;

/** F-408: lettore unico dei numeri; `null` se vuoto o non valido. */
const numero = (s: string) => {
  const v = numeroOppureNull(s);
  return v !== null && Number.isFinite(v) ? v : null;
};
const testo = (v: number) => String(v).replace('.', ',');

function testiDa(f: MisureFormato & { nome: string }): Testi {
  return {
    nome: f.nome,
    paginaLarghezzaMm: testo(f.paginaLarghezzaMm),
    paginaAltezzaMm: testo(f.paginaAltezzaMm),
    etichettaLarghezzaMm: testo(f.etichettaLarghezzaMm),
    etichettaAltezzaMm: testo(f.etichettaAltezzaMm),
    colonne: String(f.colonne),
    righe: String(f.righe),
    margineAltoMm: testo(f.margineAltoMm),
    margineSinistroMm: testo(f.margineSinistroMm),
    spazioColonneMm: testo(f.spazioColonneMm),
    spazioRigheMm: testo(f.spazioRigheMm),
  };
}

const VUOTO: Testi = {
  nome: '',
  paginaLarghezzaMm: '210',
  paginaAltezzaMm: '297',
  etichettaLarghezzaMm: '',
  etichettaAltezzaMm: '',
  colonne: '1',
  righe: '1',
  margineAltoMm: '0',
  margineSinistroMm: '0',
  spazioColonneMm: '0',
  spazioRigheMm: '0',
};

/** F-145: formati dell'azienda, per chi configura i registri (`config_registri`). */
export function GestioneFormati({
  tenantId,
  onModificato,
}: {
  tenantId: string;
  /** F-270: modulo con misure non salvate, per la conferma alla chiusura del pannello. */
  onModificato: (modificato: boolean) => void;
}) {
  const { t } = useTranslation('formatiStampa');
  const q = useQuery(queryFormatiStampa(tenantId, true));
  const salva = useSalvaFormatoStampa(tenantId);
  const [modifica, setModifica] = useState<FormatoStampa | 'nuovo' | null>(null);
  return (
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="titolo-formati">
      <h3 id="titolo-formati" className="text-titolo-scheda">
        {t('gestione.titolo')}
      </h3>
      <p className="text-sm text-neutro-600">{t('gestione.spiegazione')}</p>
      {q.error ? <AvvisoErrore errore={q.error} /> : null}
      {salva.error && modifica === null ? <AvvisoErrore errore={salva.error} /> : null}
      {q.data && q.data.formati.length === 0 ? <p>{t('gestione.nessuno')}</p> : null}
      <ul className="flex flex-col divide-y divide-primario/10 empty:hidden">
        {q.data?.formati.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center gap-2 py-1.5">
            <span className="min-w-48 flex-1 text-sm">
              {t('gestione.voce', {
                nome: f.nome,
                tipo: t(`gestione.tipi.${f.tipo}`),
                l: testo(f.etichettaLarghezzaMm),
                a: testo(f.etichettaAltezzaMm),
              })}{' '}
              {f.attivo ? null : t('gestione.disattivato')}
            </span>
            <Pulsante
              type="button"
              variante="secondario"
              dimensione="compatto"
              aria-label={t('gestione.modificaDi', { nome: f.nome })}
              onClick={() => {
                salva.reset();
                setModifica(f);
              }}
            >
              {t('gestione.modifica')}
            </Pulsante>
            <Pulsante
              type="button"
              variante="fantasma"
              dimensione="compatto"
              aria-label={t(f.attivo ? 'gestione.disattivaDi' : 'gestione.riattivaDi', {
                nome: f.nome,
              })}
              disabled={salva.isPending}
              onClick={() => {
                salva.mutate({ id: f.id, dati: { attivo: !f.attivo } });
              }}
            >
              {f.attivo ? t('gestione.disattiva') : t('gestione.riattiva')}
            </Pulsante>
          </li>
        ))}
      </ul>
      {modifica === null ? (
        <Pulsante
          type="button"
          variante="secondario"
          className="self-start"
          onClick={() => {
            salva.reset();
            setModifica('nuovo');
          }}
        >
          {t('gestione.nuovo')}
        </Pulsante>
      ) : (
        <ModuloFormato
          key={modifica === 'nuovo' ? 'nuovo' : modifica.id}
          iniziale={modifica === 'nuovo' ? null : modifica}
          inCorso={salva.isPending}
          errore={salva.error}
          onSalva={(id, dati) => {
            salva.mutate(id === null ? { id: null, dati } : { id, dati }, {
              onSuccess: () => {
                onModificato(false);
                setModifica(null);
              },
            });
          }}
          onModificato={() => {
            onModificato(true);
          }}
          onAnnulla={() => {
            onModificato(false);
            setModifica(null);
          }}
        />
      )}
      {salva.isSuccess && modifica === null ? <AvvisoOk>{t('gestione.salvato')}</AvvisoOk> : null}
    </section>
  );
}

function ModuloFormato({
  iniziale,
  inCorso,
  errore,
  onSalva,
  onModificato,
  onAnnulla,
}: {
  iniziale: FormatoStampa | null;
  inCorso: boolean;
  errore: Error | null;
  onSalva: (id: string | null, dati: MisureFormato & { nome: string }) => void;
  onModificato: () => void;
  onAnnulla: () => void;
}) {
  const { t } = useTranslation('formatiStampa');
  const id = useId();
  const [tipo, setTipo] = useState<TipoFormatoStampa>(iniziale?.tipo ?? 'foglio');
  const [v, setV] = useState<Testi>(iniziale ? testiDa(iniziale) : VUOTO);
  const [inviato, setInviato] = useState(false);
  const rotolo = tipo === 'rotolo';
  const n = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, numero(x)])) as Record<
    keyof Testi,
    number | null
  >;
  const misure: (MisureFormato & { nome: string }) | null =
    n.etichettaLarghezzaMm !== null &&
    n.etichettaAltezzaMm !== null &&
    n.margineAltoMm !== null &&
    n.margineSinistroMm !== null &&
    (rotolo ||
      (n.paginaLarghezzaMm !== null &&
        n.paginaAltezzaMm !== null &&
        n.colonne !== null &&
        n.righe !== null &&
        n.spazioColonneMm !== null &&
        n.spazioRigheMm !== null))
      ? {
          nome: v.nome.trim(),
          tipo,
          etichettaLarghezzaMm: n.etichettaLarghezzaMm,
          etichettaAltezzaMm: n.etichettaAltezzaMm,
          margineAltoMm: n.margineAltoMm,
          margineSinistroMm: n.margineSinistroMm,
          // Nel rotolo la pagina è l'etichetta con i margini; una sola etichetta.
          paginaLarghezzaMm: rotolo
            ? n.etichettaLarghezzaMm + 2 * n.margineSinistroMm
            : (n.paginaLarghezzaMm ?? 0),
          paginaAltezzaMm: rotolo
            ? n.etichettaAltezzaMm + 2 * n.margineAltoMm
            : (n.paginaAltezzaMm ?? 0),
          colonne: rotolo ? 1 : (n.colonne ?? 1),
          righe: rotolo ? 1 : (n.righe ?? 1),
          spazioColonneMm: rotolo ? 0 : (n.spazioColonneMm ?? 0),
          spazioRigheMm: rotolo ? 0 : (n.spazioRigheMm ?? 0),
        }
      : null;
  const problemi = misure ? problemiFormato(misure) : [];
  const erroreCampo = (k: keyof Testi) =>
    inviato && n[k] === null && k !== 'nome' ? [t('gestione.numeroNonValido')] : undefined;
  function invia(e: FormEvent) {
    e.preventDefault();
    setInviato(true);
    if (!misure || !misure.nome || problemi.length > 0) return;
    onSalva(iniziale?.id ?? null, misure);
  }
  const campo = (k: Exclude<keyof Testi, 'nome'>, etichetta: string, intero = false) => (
    <Campo
      etichetta={etichetta}
      inputMode={intero ? 'numeric' : 'decimal'}
      value={v[k]}
      errori={erroreCampo(k)}
      onChange={(e) => {
        const x = e.target.value;
        setV((p) => ({ ...p, [k]: x }));
      }}
    />
  );
  return (
    <form
      noValidate
      onSubmit={invia}
      onChange={onModificato}
      className="flex flex-col gap-3 rounded-md bg-primario/5 p-3"
    >
      {iniziale ? null : (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-modello`} className="font-medium md:text-sm">
            {t('gestione.modello')}
          </label>
          <Selezione
            id={`${id}-modello`}
            defaultValue=""
            onChange={(e) => {
              const m = MODELLI_FORMATO_STAMPA.find((x) => x.codice === e.target.value);
              if (m) {
                setTipo(m.tipo);
                setV(testiDa(m));
              }
            }}
          >
            <option value="">{t('gestione.nessunModello')}</option>
            {MODELLI_FORMATO_STAMPA.map((m) => (
              <option key={m.codice} value={m.codice}>
                {m.nome}
              </option>
            ))}
          </Selezione>
        </div>
      )}
      <Campo
        etichetta={t('gestione.nome')}
        maxLength={60}
        value={v.nome}
        errori={inviato && !v.nome.trim() ? [t('gestione.nomeObbligatorio')] : undefined}
        onChange={(e) => {
          const x = e.target.value;
          setV((p) => ({ ...p, nome: x }));
        }}
      />
      <fieldset className="flex flex-col gap-1">
        <legend className="font-medium md:text-sm">{t('gestione.tipo')}</legend>
        {TIPI_FORMATO_STAMPA.map((x) => (
          <label
            key={x}
            className="flex min-h-tocco items-center gap-2.5 md:min-h-controllo md:text-sm"
          >
            <input
              type="radio"
              name={`${id}-tipo`}
              checked={tipo === x}
              onChange={() => {
                setTipo(x);
              }}
            />
            {x === 'foglio' ? t('gestione.tipoFoglio') : t('gestione.tipoRotolo')}
          </label>
        ))}
      </fieldset>
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
        {campo('etichettaLarghezzaMm', t('gestione.etichettaLarghezza'))}
        {campo('etichettaAltezzaMm', t('gestione.etichettaAltezza'))}
        {rotolo ? (
          <p className="text-sm text-neutro-600 sm:col-span-2">{t('gestione.aiutoRotolo')}</p>
        ) : (
          <>
            {campo('paginaLarghezzaMm', t('gestione.paginaLarghezza'))}
            {campo('paginaAltezzaMm', t('gestione.paginaAltezza'))}
            {campo('colonne', t('gestione.colonne'), true)}
            {campo('righe', t('gestione.righe'), true)}
            {campo('spazioColonneMm', t('gestione.spazioColonne'))}
            {campo('spazioRigheMm', t('gestione.spazioRighe'))}
          </>
        )}
        {campo('margineAltoMm', t('gestione.margineAlto'))}
        {campo('margineSinistroMm', t('gestione.margineSinistro'))}
      </div>
      {problemi.length > 0 ? (
        <ul role="alert" className="list-disc pl-5 text-sm text-tono-critico">
          {problemi.map((p) => (
            <li key={p.codice}>{t(`gestione.problemi.${p.codice}`)}</li>
          ))}
        </ul>
      ) : null}
      {errore ? <AvvisoErrore errore={errore} /> : null}
      <div className="flex flex-wrap gap-2">
        <Pulsante type="submit" disabled={inCorso}>
          {inCorso ? t('gestione.salvataggio') : t('gestione.salva')}
        </Pulsante>
        <Pulsante type="button" variante="secondario" onClick={onAnnulla}>
          {t('gestione.annulla')}
        </Pulsante>
      </div>
    </form>
  );
}
