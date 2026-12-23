import type { ScortaMateria } from '@haccp/shared';
import { Badge, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { PackageOpen, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryMateriePrime, queryScorte, useScorte } from '../../api/lotti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';

const numero = (n: number) => String(n).replace('.', ',');

/** F-250: ancora del riquadro delle scorte, aperta dal cruscotto di produzione. */
export const ANCORA_SOTTO_SCORTA = 'sotto-scorta';

/**
 * F-241: scorte minime della sede (decise dall'azienda) con la giacenza dei lotti non esauriti
 * nella stessa unità; chi gestisce l'anagrafica imposta, modifica e toglie i minimi. F-270: un
 * riquadro basso sopra i lotti che mostra solo le materie sotto scorta, salvo chiederle tutte; il
 * minimo si imposta nel pannello laterale.
 */
export function ScorteMinime({
  tenantId,
  sedeId,
  scriveMinimi,
}: {
  tenantId: string;
  sedeId: string;
  scriveMinimi: boolean;
}) {
  const { t } = useTranslation('lotti');
  const [soloSotto, setSoloSotto] = useState(true);
  const scorte = useQuery(queryScorte(tenantId, sedeId));
  const op = useScorte(tenantId, sedeId);
  /** `nuovo`, la scorta da modificare o nessun pannello aperto. */
  const [modulo, setModulo] = useState<'nuovo' | ScortaMateria | null>(null);
  const [salvato, setSalvato] = useState(false);

  const tutte = scorte.data?.scorte ?? [];
  // Stessa regola dell'api con `sottoScorta=true`: solo le materie attive.
  const sotto = tutte.filter((s) => s.attiva && s.sottoScorta);
  const elenco = soloSotto ? sotto : tutte;

  return (
    <section
      id={ANCORA_SOTTO_SCORTA}
      className="flex scroll-mt-20 flex-col overflow-hidden rounded-lg bg-superficie shadow-scheda"
      aria-labelledby="titolo-scorte"
    >
      <div className="flex flex-wrap items-center gap-x-2 py-1 pr-1 pl-4 md:min-h-13 md:pr-2">
        <PackageOpen
          aria-hidden="true"
          className="size-[1.125rem] shrink-0 text-accento max-md:hidden"
        />
        <h2 id="titolo-scorte" className="text-titolo-scheda">
          {t('scorte.titolo')}
        </h2>
        {/* Sul telefono bastano le etichette delle materie elencate sotto. */}
        {sotto.length > 0 ? (
          <Badge tono="critico" className="max-md:hidden">
            {t('scorte.numeroSotto', { count: sotto.length })}
          </Badge>
        ) : null}
        <Aiuto argomento={t('scorte.titolo')}>
          <p>{t('scorte.spiegazione')}</p>
          <p>{t('scorte.limite')}</p>
        </Aiuto>
        {scriveMinimi ? (
          <Pulsante
            variante="secondario"
            className="max-md:ml-auto md:order-last"
            aria-label={t('scorte.imposta')}
            onClick={() => {
              setSalvato(false);
              setModulo('nuovo');
            }}
          >
            {/* Sul telefono la prima parola, per stare sulla riga del titolo. */}
            <span className="md:hidden">{t('scorte.impostaBreve')}</span>
            <span className="max-md:hidden">{t('scorte.imposta')}</span>
          </Pulsante>
        ) : null}
        {scorte.data && elenco.length === 0 ? (
          <p className="min-w-0 text-sm text-neutro-600 max-md:basis-full">
            {tutte.length === 0 ? t('scorte.nessuna') : t('scorte.nessunaSotto')}
          </p>
        ) : null}
        {tutte.length > 0 ? (
          <label className="flex min-h-tocco items-center gap-2.5 text-sm max-md:basis-full md:ml-auto md:min-h-controllo md:pr-2">
            <input
              type="checkbox"
              checked={soloSotto}
              onChange={(e) => {
                setSoloSotto(e.target.checked);
              }}
            />
            <span>{t('scorte.soloSotto')}</span>
          </label>
        ) : (
          <span className="md:flex-1" />
        )}
      </div>
      {scorte.error ? <AvvisoErrore errore={scorte.error} className="m-4 mt-0" /> : null}
      {op.togli.error ? <AvvisoErrore errore={op.togli.error} className="m-4 mt-0" /> : null}
      {/* Sempre presente, anche vuota: i lettori di schermo annunciano ciò che vi compare. */}
      <p role="status" className="px-4 text-sm font-medium text-tono-successo not-empty:pb-3">
        {salvato ? t('scorte.salvato') : null}
      </p>
      {elenco.length > 0 ? (
        <ul
          aria-label={t('scorte.titolo')}
          className="-mb-px grid border-t border-primario/10 md:grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))]"
        >
          {elenco.map((s) => (
            <li
              key={s.materiaPrimaId}
              className="flex items-center gap-2 border-b border-primario/10 py-2 pr-1 pl-4 md:pr-2"
            >
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-semibold md:text-sm">{s.materia}</span>
                  {!s.attiva ? (
                    <Badge>{t('scorte.disattivata')}</Badge>
                  ) : s.sottoScorta ? (
                    <Badge tono="critico">{t('scorte.sotto')}</Badge>
                  ) : (
                    <Badge tono="successo">{t('scorte.sufficiente')}</Badge>
                  )}
                </span>
                <span className="text-sm text-neutro-600 tabular-nums">
                  {t('scorte.dettaglio', {
                    giacenza: numero(s.giacenza),
                    minimo: numero(s.minimo),
                    unita: s.unita,
                  })}
                </span>
                {s.lottiNonConfrontabili > 0 ? (
                  <span className="text-sm text-neutro-600">
                    {t('scorte.nonConfrontabili', { count: s.lottiNonConfrontabili })}
                  </span>
                ) : null}
              </div>
              {scriveMinimi ? (
                <AzioniRiga
                  nome={s.materia}
                  principali={[
                    {
                      id: 'modifica',
                      Icona: Pencil,
                      etichetta: t('scorte.modifica'),
                      nome: t('scorte.modificaDi', { materia: s.materia }),
                      onScegli: () => {
                        setSalvato(false);
                        setModulo(s);
                      },
                    },
                    {
                      id: 'togli',
                      Icona: Trash2,
                      etichetta: t('scorte.togli'),
                      nome: t('scorte.togliDi', { materia: s.materia }),
                      onScegli: () => {
                        setSalvato(false);
                        op.togli.mutate(s.materiaPrimaId);
                      },
                    },
                  ]}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {modulo ? (
        <ModuloMinimo
          tenantId={tenantId}
          sedeId={sedeId}
          scorte={tutte}
          daModificare={modulo === 'nuovo' ? null : modulo}
          onChiudi={() => {
            setModulo(null);
          }}
          onSalvato={() => {
            setModulo(null);
            setSalvato(true);
          }}
        />
      ) : null}
    </section>
  );
}

/** Scorta minima di una materia prima: nuova o da modificare. */
function ModuloMinimo({
  tenantId,
  sedeId,
  scorte,
  daModificare,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  sedeId: string;
  scorte: readonly ScortaMateria[];
  daModificare: ScortaMateria | null;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('lotti');
  const materie = useQuery(queryMateriePrime(tenantId));
  const { salva } = useScorte(tenantId, sedeId);
  const [valori, setValori] = useState({
    materiaPrimaId: daModificare?.materiaPrimaId ?? '',
    minimo: daModificare ? numero(daModificare.minimo) : '',
    unita: daModificare?.unita ?? '',
  });
  const [tentato, setTentato] = useState(false);

  function scegliMateria(id: string) {
    const m = materie.data?.materie.find((x) => x.id === id);
    const esistente = scorte.find((s) => s.materiaPrimaId === id);
    setValori({
      materiaPrimaId: id,
      minimo: esistente ? numero(esistente.minimo) : '',
      unita: esistente?.unita ?? m?.unita ?? '',
    });
  }
  const minimoLetto = useNumeri().leggi(valori.minimo, {
    negativi: false,
    zero: false,
    massimo: 1_000_000,
  });
  const minimo = minimoLetto.valore ?? 0;
  const valido = Boolean(valori.materiaPrimaId) && minimo > 0 && Boolean(valori.unita.trim());
  function invia() {
    setTentato(true);
    if (!valido) return;
    salva.mutate(
      { materiaPrimaId: valori.materiaPrimaId, minimo, unita: valori.unita.trim() },
      { onSuccess: onSalvato },
    );
  }

  return (
    <PannelloModulo
      titolo={
        daModificare
          ? t('scorte.modificaDi', { materia: daModificare.materia })
          : t('scorte.imposta')
      }
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('scorte.salva')}
      azioneInCorso={t('scorte.salvataggio')}
      inCorso={salva.isPending}
      avviso={
        tentato && !valido ? (
          <p className="text-sm font-medium text-tono-critico">{t('scorte.nonValido')}</p>
        ) : salva.error ? (
          <AvvisoErrore errore={salva.error} />
        ) : null
      }
    >
      <p className="text-sm text-neutro-600">{t('scorte.descrizioneModulo')}</p>
      {daModificare ? null : (
        <label className="flex flex-col gap-1">
          <span className="font-medium md:text-sm">{t('scorte.materia')}</span>
          <Selezione
            data-autofocus=""
            value={valori.materiaPrimaId}
            errore={tentato && !valori.materiaPrimaId}
            onChange={(e) => {
              scegliMateria(e.target.value);
            }}
          >
            <option value="">{t('scegli')}</option>
            {materie.data?.materie.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </Selezione>
        </label>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo
          data-autofocus={daModificare ? '' : undefined}
          etichetta={t('scorte.minimo')}
          inputMode="decimal"
          value={valori.minimo}
          aria-invalid={tentato && !(minimo > 0) ? true : undefined}
          errori={minimoLetto.errore ? [minimoLetto.errore] : undefined}
          onChange={(e) => {
            setValori((v) => ({ ...v, minimo: e.target.value }));
          }}
        />
        <Campo
          etichetta={t('scorte.unita')}
          value={valori.unita}
          aria-invalid={tentato && !valori.unita.trim() ? true : undefined}
          onChange={(e) => {
            setValori((v) => ({ ...v, unita: e.target.value }));
          }}
        />
      </div>
    </PannelloModulo>
  );
}
