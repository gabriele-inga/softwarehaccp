import type { DatiPreparazione, Lotto } from '@haccp/shared';
import { Pulsante, Selezione } from '@haccp/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryLotti,
  queryPreparazioni,
  queryRicette,
  useNuovaPreparazione,
} from '../../api/lotti.js';
// ── corsia B ── F-315: materie prime proposte dalla composizione della ricetta (F-300).
import { queryRicetta } from '../../api/ricette.js';
// ── fine corsia B ──
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';

/** Valore di una scelta di ingrediente: `l:<id>` lotto ricevuto, `p:<id>` preparazione. */
type Scelta = string;

/** F-142: nuova preparazione dai lotti usati; F-270: nel pannello laterale. */
export function NuovaPreparazione({
  tenantId,
  sedeId,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  sedeId: string;
  onChiudi: () => void;
  /** Lotto interno assegnato alla preparazione appena registrata. */
  onSalvata: (lottoInterno: string) => void;
}) {
  const { t } = useTranslation('lotti');
  const id = useId();
  const ricette = useQuery(queryRicette(tenantId));
  const lotti = useQuery(queryLotti(tenantId, sedeId, true));
  const preparazioni = useQuery(queryPreparazioni(tenantId, sedeId));
  const salva = useNuovaPreparazione(tenantId, sedeId);
  const [ricettaId, setRicettaId] = useState('');
  const [nome, setNome] = useState('');
  const [scelte, setScelte] = useState<Scelta[]>(['']);
  const [quantita, setQuantita] = useState('');
  const letta = useNumeri().leggi(quantita, { negativi: false, zero: false, massimo: 1_000_000 });
  // F-270: dopo il primo invio i campi che mancano lo dicono (prima il modulo restava muto).
  const [tentato, setTentato] = useState(false);
  // ── corsia B ── F-315: una riga per ogni ingrediente della composizione; per le materie prime
  // si propongono i loro lotti, per i semilavorati tutte le scelte. Senza composizione, una riga.
  const qc = useQueryClient();
  const [materieProposte, setMaterieProposte] = useState<(string | undefined)[]>([]);
  const ultimaRicetta = useRef('');
  function proponiDaComposizione(idRicetta: string) {
    ultimaRicetta.current = idRicetta;
    setMaterieProposte([]);
    void qc.fetchQuery(queryRicetta(tenantId, idRicetta)).then(
      (d) => {
        // Una risposta arrivata dopo il cambio di ricetta non vale più.
        if (ultimaRicetta.current !== idRicetta) return;
        const materie = d.composizione.map((c) => c.materiaPrimaId ?? undefined);
        setMaterieProposte(materie);
        setScelte(materie.length > 0 ? materie.map(() => '') : ['']);
      },
      () => undefined,
    );
  }
  // ── fine corsia B ──
  const lottiDi = (materiaId?: string): Lotto[] =>
    (lotti.data?.lotti ?? []).filter((l) => !materiaId || l.materiaPrimaId === materiaId);
  function scegliRicetta(idRicetta: string) {
    setRicettaId(idRicetta);
    const r = ricette.data?.ricette.find((x) => x.id === idRicetta);
    if (r) {
      setNome(r.nome);
      setScelte(['']);
      proponiDaComposizione(r.id); // corsia B (F-315)
    } else {
      ultimaRicetta.current = ''; // corsia B (F-315)
      setMaterieProposte([]); // corsia B (F-315)
    }
  }
  const senzaLotti = !scelte.some(Boolean);
  function invia() {
    setTentato(true);
    const ingredienti: DatiPreparazione['ingredienti'] = scelte
      .filter(Boolean)
      .map((s) => (s.startsWith('l:') ? { lottoId: s.slice(2) } : { preparazioneId: s.slice(2) }));
    if (!nome.trim() || ingredienti.length === 0) return;
    // F-400: quantità scritta all'italiana; un valore non valido si corregge, non si perde.
    if (letta.errore) return;
    salva.mutate(
      {
        ricettaId: ricettaId || null,
        nome: nome.trim(),
        preparataIl: new Date().toISOString(),
        ingredienti,
        quantita: letta.valore,
      },
      {
        onSuccess: (p) => {
          onSalvata(p.lottoInterno);
        },
      },
    );
  }
  const opzioniLotti = (materiaId?: string) =>
    lottiDi(materiaId).map((l) => (
      <option key={l.id} value={`l:${l.id}`}>
        {t('opzioneLotto', {
          materia: l.materia,
          codice: l.codice,
          scadenza: l.scadenza ? l.scadenza.split('-').reverse().join('/') : '—',
        })}
      </option>
    ));
  return (
    <PannelloModulo
      titolo={t('preparazioni.nuova')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('preparazioni.salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      {ricette.data && ricette.data.ricette.length > 0 ? (
        <label className="flex flex-col gap-1">
          <span className="font-medium md:text-sm">{t('preparazioni.ricetta')}</span>
          <Selezione
            data-autofocus=""
            value={ricettaId}
            onChange={(e) => {
              scegliRicetta(e.target.value);
            }}
          >
            <option value="">{t('preparazioni.senzaRicetta')}</option>
            {ricette.data.ricette.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nome}
              </option>
            ))}
          </Selezione>
        </label>
      ) : null}
      <Campo
        etichetta={t('preparazioni.nome')}
        value={nome}
        errori={tentato && !nome.trim() ? [t('preparazioni.erroreNome')] : undefined}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-titolo-scheda">{t('preparazioni.ingredienti')}</legend>
        {scelte.map((s, i) => {
          const materiaId = materieProposte[i]; // corsia B (F-315)
          const errore = tentato && senzaLotti && i === 0;
          return (
            <label key={i} className="flex flex-col gap-1">
              <span className="font-medium md:text-sm">
                {t('preparazioni.ingrediente', { n: i + 1 })}
              </span>
              <Selezione
                value={s}
                errore={errore}
                aria-describedby={errore ? `${id}-lotti` : undefined}
                onChange={(e) => {
                  const v = e.target.value;
                  setScelte((l) => l.map((x, j) => (j === i ? v : x)));
                }}
              >
                <option value="">{t('scegli')}</option>
                <optgroup label={t('preparazioni.lottiRicevuti')}>
                  {opzioniLotti(materiaId)}
                </optgroup>
                {materiaId ? null : (
                  <optgroup label={t('preparazioni.altrePreparazioni')}>
                    {preparazioni.data?.preparazioni.map((p) => (
                      <option key={p.id} value={`p:${p.id}`}>
                        {t('opzionePreparazione', { nome: p.nome, lotto: p.lottoInterno })}
                      </option>
                    ))}
                  </optgroup>
                )}
              </Selezione>
            </label>
          );
        })}
        {tentato && senzaLotti ? (
          <p id={`${id}-lotti`} className="text-sm font-medium text-tono-critico">
            {t('preparazioni.erroreLotti')}
          </p>
        ) : null}
        <Pulsante
          variante="secondario"
          className="self-start"
          onClick={() => {
            setScelte((l) => [...l, '']);
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
          {t('preparazioni.altroIngrediente')}
        </Pulsante>
      </fieldset>
      <Campo
        className="sm:max-w-xs"
        etichetta={t('quantita')}
        inputMode="decimal"
        value={quantita}
        errori={letta.errore ? [letta.errore] : undefined}
        onChange={(e) => {
          setQuantita(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}
