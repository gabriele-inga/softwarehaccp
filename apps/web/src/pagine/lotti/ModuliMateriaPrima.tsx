import {
  MAX_DURATA_GIORNI,
  NUTRIENTI_UE,
  leggiNumero,
  fonteNutrientiBancaDati,
  nutrientiDaBancaDati,
  type AlimentoBancaDati,
  type Fornitore,
  type MateriaPrima,
} from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useInvioUnico } from '../../api/invio-unico.js';
import { useMateriePrime } from '../../api/lotti.js';
import { useSchedeMaterie } from '../../api/materie-prime.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { CercaBancaDati } from '../materie-prime/CercaBancaDati.js';

/**
 * F-241: durata dal campo di testo; vuoto = nessuna, `undefined` = non valida. F-408: letta con
 * il lettore unico dei numeri («1.000» = 1000, «1e3» rifiutato).
 */
export function leggiDurata(testo: string): number | null | undefined {
  const l = leggiNumero(testo, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: MAX_DURATA_GIORNI,
  });
  return l.ok ? l.valore : undefined;
}

const numero = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });

/** Che cosa è successo ai valori nutrizionali scelti con «Cerca ingrediente» (F-297). */
export type EsitoValori = 'nessuno' | 'salvati' | 'non_salvati';

/**
 * F-139: nuova materia prima; F-270: nel pannello laterale. F-297: «Cerca ingrediente» propone
 * il nome e, dopo «Aggiungi», salva i valori nutrizionali nella scheda della materia prima.
 */
export function NuovaMateriaPrima({
  tenantId,
  fornitori,
  onChiudi,
  onCreata,
}: {
  tenantId: string;
  fornitori: readonly Fornitore[];
  onChiudi: () => void;
  onCreata: (nome: string, valori: EsitoValori) => void;
}) {
  const { t } = useTranslation('lotti');
  const { crea } = useMateriePrime(tenantId);
  const { salva } = useSchedeMaterie(tenantId);
  /** Alimento scelto nella banca dati e nome che ha proposto (finché l'utente non lo cambia). */
  const [alimento, setAlimento] = useState<AlimentoBancaDati | null>(null);
  const [nomeProposto, setNomeProposto] = useState('');
  const [nuova, setNuova] = useState({
    nome: '',
    categoria: '',
    unita: '',
    fornitori: [] as string[],
    durata: '',
  });
  const [tentato, setTentato] = useState(false);
  // F-412 (collaudo B-34): un solo invio per tocchi ripetuti e stesso id nei nuovi tentativi, così
  // non compare un errore per la materia prima appena creata.
  const invio = useInvioUnico();
  const [id] = useState(() => crypto.randomUUID());
  const nome = nuova.nome.trim();
  const durataGiorni = leggiDurata(nuova.durata);
  const numeri = useNumeri();
  /** Motivo del numero scritto male, oppure «durata non valida» (fuori dai limiti) al salvataggio. */
  const erroreDurata = (testo: string, durata: number | null | undefined) => {
    const motivo = numeri.leggi(testo, { decimali: 0, negativi: false }).errore;
    if (motivo) return [motivo];
    return tentato && durata === undefined ? [t('materie.durataNonValida')] : undefined;
  };
  function invia() {
    setTentato(true);
    if (!nome || durataGiorni === undefined) return;
    void invio(async () => {
      const creata = await crea.mutateAsync({
        id,
        nome,
        categoria: nuova.categoria.trim() || null,
        unita: nuova.unita.trim() || null,
        fornitori: nuova.fornitori,
        durataGiorni,
      });
      if (!alimento) {
        onCreata(nome, 'nessuno');
        return;
      }
      // La materia prima esiste già: se la scheda non si salva lo si dice, senza perderla.
      try {
        await salva.mutateAsync({
          id: creata.id,
          nutrienti: nutrientiDaBancaDati(alimento).nutrienti,
          riferimentoNutrienti: alimento.riferimento,
          baseNutrienti: 'dati_generali',
          fonteNutrienti: fonteNutrientiBancaDati(alimento),
        });
        onCreata(nome, 'salvati');
      } catch {
        onCreata(nome, 'non_salvati');
      }
    });
  }
  function scegli(a: AlimentoBancaDati) {
    setAlimento(a);
    setNomeProposto(a.nome);
    // Il nome scritto a mano non si tocca; quello proposto da una scelta precedente sì.
    setNuova((n) => (n.nome.trim() === '' || n.nome === nomeProposto ? { ...n, nome: a.nome } : n));
  }
  const proposti = alimento ? nutrientiDaBancaDati(alimento) : null;
  const obbligatori = NUTRIENTI_UE.filter((n) => n.obbligatorio);
  return (
    <PannelloModulo
      titolo={t('materie.nuova')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('materie.crea')}
      azioneInCorso={t('materie.creazione')}
      inCorso={crea.isPending || salva.isPending}
      avviso={crea.error ? <AvvisoErrore errore={crea.error} /> : null}
    >
      <CercaBancaDati
        tenantId={tenantId}
        onScegli={scegli}
        senzaEsito
        aiuto={t('materie.bancaDati.aiuto')}
      />
      {alimento && proposti ? (
        <div role="status" className="flex flex-col gap-2 rounded-md bg-primario/5 p-3 text-sm">
          <p>
            {t('materie.bancaDati.scelto', {
              nome: alimento.nome,
              fonte: t(`materie.bancaDati.fonte.${alimento.fonte}`),
              riferimento: t(`materie.bancaDati.riferimento.${alimento.riferimento}`),
            })}
          </p>
          <p className="tabular-nums">
            {obbligatori
              .filter((n) => proposti.nutrienti[n.codice] !== undefined)
              .map(
                (n) => `${n.nome} ${numero.format(proposti.nutrienti[n.codice] ?? 0)} ${n.unita}`,
              )
              .join(' · ')}
          </p>
          {obbligatori.some((n) => proposti.nutrienti[n.codice] === undefined) ? (
            <p>
              {t('materie.bancaDati.mancanti', {
                nutrienti: obbligatori
                  .filter((n) => proposti.nutrienti[n.codice] === undefined)
                  .map((n) => `${n.nome} (${n.unita})`)
                  .join(', '),
              })}
            </p>
          ) : null}
          {proposti.convertiti.length > 0 ? <p>{t('materie.bancaDati.convertiti')}</p> : null}
          <p>{t('materie.bancaDati.dopo')}</p>
          <Pulsante
            type="button"
            variante="secondario"
            className="self-start"
            onClick={() => {
              setAlimento(null);
            }}
          >
            {t('materie.bancaDati.togli')}
          </Pulsante>
        </div>
      ) : null}
      <Campo
        data-autofocus=""
        etichetta={t('materie.nome')}
        value={nuova.nome}
        errori={tentato && !nome ? [t('materie.erroreNome')] : undefined}
        onChange={(e) => {
          setNuova((n) => ({ ...n, nome: e.target.value }));
        }}
      />
      <Campo
        etichetta={t('materie.categoria')}
        value={nuova.categoria}
        onChange={(e) => {
          setNuova((n) => ({ ...n, categoria: e.target.value }));
        }}
      />
      <Campo
        etichetta={t('materie.unita')}
        value={nuova.unita}
        onChange={(e) => {
          setNuova((n) => ({ ...n, unita: e.target.value }));
        }}
      />
      <Campo
        etichetta={t('materie.durata')}
        aiuto={t('materie.durataAiuto')}
        inputMode="numeric"
        value={nuova.durata}
        maxLength={8}
        errori={erroreDurata(nuova.durata, durataGiorni)}
        onChange={(e) => {
          setNuova((n) => ({ ...n, durata: e.target.value }));
        }}
      />
      {fornitori.length > 0 ? (
        <fieldset className="flex flex-col">
          <legend className="mb-1 font-medium md:text-sm">{t('materie.fornitori')}</legend>
          {fornitori.map((f) => (
            <label
              key={f.id}
              className="flex min-h-tocco items-center gap-3 md:min-h-controllo md:text-sm"
            >
              <input
                type="checkbox"
                checked={nuova.fornitori.includes(f.id)}
                onChange={(e) => {
                  setNuova((n) => ({
                    ...n,
                    fornitori: e.target.checked
                      ? [...n.fornitori, f.id]
                      : n.fornitori.filter((x) => x !== f.id),
                  }));
                }}
              />
              <span>{f.ragioneSociale}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
    </PannelloModulo>
  );
}

/** F-241: modifica della durata di una materia prima (vuoto = nessuna durata). */
export function ModificaDurata({
  tenantId,
  materia,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  materia: MateriaPrima;
  onChiudi: () => void;
  onSalvata: () => void;
}) {
  const { t } = useTranslation('lotti');
  const { modifica } = useMateriePrime(tenantId);
  const [valore, setValore] = useState(
    materia.durataGiorni === null ? '' : String(materia.durataGiorni),
  );
  const [tentato, setTentato] = useState(false);
  const durataGiorni = leggiDurata(valore);
  const numeri = useNumeri();
  /** Motivo del numero scritto male, oppure «durata non valida» (fuori dai limiti) al salvataggio. */
  const erroreDurata = (testo: string, durata: number | null | undefined) => {
    const motivo = numeri.leggi(testo, { decimali: 0, negativi: false }).errore;
    if (motivo) return [motivo];
    return tentato && durata === undefined ? [t('materie.durataNonValida')] : undefined;
  };
  return (
    <PannelloModulo
      titolo={t('materie.modificaDurataDi', { nome: materia.nome })}
      onChiudi={onChiudi}
      onInvia={() => {
        setTentato(true);
        if (durataGiorni === undefined) return;
        modifica.mutate({ id: materia.id, durataGiorni }, { onSuccess: onSalvata });
      }}
      azione={t('materie.salvaDurata')}
      azioneInCorso={t('materie.creazione')}
      inCorso={modifica.isPending}
      avviso={modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
    >
      <Campo
        data-autofocus=""
        etichetta={t('materie.durataDi', { nome: materia.nome })}
        aiuto={t('materie.durataAiuto')}
        inputMode="numeric"
        value={valore}
        maxLength={8}
        errori={erroreDurata(valore, durataGiorni)}
        onChange={(e) => {
          setValore(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}
