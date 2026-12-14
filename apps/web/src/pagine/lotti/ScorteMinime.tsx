import { Avviso, Badge, classiControllo } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryMateriePrime, queryScorte, useScorte } from '../../api/lotti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const numero = (n: number) => String(n).replace('.', ',');

/** F-250: ancora dell'elenco «sotto scorta», aperta dal cruscotto di produzione con il filtro attivo. */
export const ANCORA_SOTTO_SCORTA = 'sotto-scorta';
const classeSelect = classiControllo();

/**
 * F-241: scorte minime della sede (decise dall'azienda) con la giacenza dei lotti non esauriti
 * nella stessa unità; chi gestisce l'anagrafica imposta, modifica e toglie i minimi.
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
  const hash = useLocation({ select: (l) => l.hash });
  const [soloSotto, setSoloSotto] = useState(hash === ANCORA_SOTTO_SCORTA);
  const scorte = useQuery(queryScorte(tenantId, sedeId, soloSotto));
  const materie = useQuery({ ...queryMateriePrime(tenantId), enabled: scriveMinimi });
  const op = useScorte(tenantId, sedeId);
  const [modulo, setModulo] = useState({ materiaPrimaId: '', minimo: '', unita: '' });
  const [nonValido, setNonValido] = useState(false);
  const [salvato, setSalvato] = useState(false);

  function scegliMateria(id: string) {
    const m = materie.data?.materie.find((x) => x.id === id);
    const esistente = scorte.data?.scorte.find((s) => s.materiaPrimaId === id);
    setModulo({
      materiaPrimaId: id,
      minimo: esistente ? numero(esistente.minimo) : '',
      unita: esistente?.unita ?? m?.unita ?? '',
    });
    setSalvato(false);
  }
  function invia(e: FormEvent) {
    e.preventDefault();
    const minimo = Number(modulo.minimo.replace(',', '.'));
    if (!modulo.materiaPrimaId || !(minimo > 0) || !modulo.unita.trim()) {
      setNonValido(true);
      return;
    }
    setNonValido(false);
    op.salva.mutate(
      { materiaPrimaId: modulo.materiaPrimaId, minimo, unita: modulo.unita.trim() },
      {
        onSuccess: () => {
          setModulo({ materiaPrimaId: '', minimo: '', unita: '' });
          setSalvato(true);
        },
      },
    );
  }

  const elenco = scorte.data?.scorte ?? [];
  return (
    <section
      id={ANCORA_SOTTO_SCORTA}
      className="flex scroll-mt-4 flex-col gap-3"
      aria-labelledby="titolo-scorte"
    >
      <h2 id="titolo-scorte" className="text-titolo-sezione">
        {t('scorte.titolo')}
      </h2>
      <p className="text-neutro-600">{t('scorte.spiegazione')}</p>
      <p className="text-sm text-neutro-600">{t('scorte.limite')}</p>
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={soloSotto}
          onChange={(e) => {
            setSoloSotto(e.target.checked);
          }}
        />
        <span>{t('scorte.soloSotto')}</span>
      </label>
      {scorte.error ? <AvvisoErrore errore={scorte.error} /> : null}
      {op.togli.error ? <AvvisoErrore errore={op.togli.error} /> : null}
      {scorte.data && elenco.length === 0 ? (
        <p className="text-neutro-600">
          {soloSotto ? t('scorte.nessunaSotto') : t('scorte.nessuna')}
        </p>
      ) : null}
      <ul
        className="flex flex-col divide-y divide-bordo overflow-hidden rounded-lg bg-superficie shadow-scheda empty:hidden"
        aria-label={t('scorte.titolo')}
      >
        {elenco.map((s) => (
          <li key={s.materiaPrimaId} className="flex flex-col gap-1 px-4 py-3">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{s.materia}</span>
              {!s.attiva ? (
                <Badge>{t('scorte.disattivata')}</Badge>
              ) : s.sottoScorta ? (
                <Badge tono="critico">{t('scorte.sotto')}</Badge>
              ) : (
                <Badge tono="successo">{t('scorte.sufficiente')}</Badge>
              )}
            </span>
            <span className="text-sm text-neutro-600">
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
            {scriveMinimi ? (
              <span className="flex flex-wrap gap-4">
                <button
                  type="button"
                  className="min-h-tocco font-medium text-accento underline"
                  aria-label={t('scorte.modificaDi', { materia: s.materia })}
                  onClick={() => {
                    setModulo({
                      materiaPrimaId: s.materiaPrimaId,
                      minimo: numero(s.minimo),
                      unita: s.unita,
                    });
                    setSalvato(false);
                  }}
                >
                  {t('scorte.modifica')}
                </button>
                <button
                  type="button"
                  className="min-h-tocco font-medium text-accento underline"
                  aria-label={t('scorte.togliDi', { materia: s.materia })}
                  onClick={() => {
                    op.togli.mutate(s.materiaPrimaId);
                  }}
                >
                  {t('scorte.togli')}
                </button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {scriveMinimi ? (
        <form
          noValidate
          onSubmit={invia}
          className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
          aria-labelledby="titolo-imposta-scorta"
        >
          <h3 id="titolo-imposta-scorta" className="font-semibold">
            {t('scorte.imposta')}
          </h3>
          <label className="flex flex-col gap-1">
            <span>{t('scorte.materia')}</span>
            <select
              className={classeSelect}
              value={modulo.materiaPrimaId}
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
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo
              etichetta={t('scorte.minimo')}
              inputMode="decimal"
              value={modulo.minimo}
              onChange={(e) => {
                setModulo((m) => ({ ...m, minimo: e.target.value.replace(/[^\d,.]/g, '') }));
              }}
            />
            <Campo
              etichetta={t('scorte.unita')}
              value={modulo.unita}
              onChange={(e) => {
                setModulo((m) => ({ ...m, unita: e.target.value }));
              }}
            />
          </div>
          {nonValido ? <Avviso tono="critico">{t('scorte.nonValido')}</Avviso> : null}
          {op.salva.error ? <AvvisoErrore errore={op.salva.error} /> : null}
          {salvato ? (
            <p role="status" className="text-sm">
              {t('scorte.salvato')}
            </p>
          ) : null}
          <InviaModulo
            inCorso={op.salva.isPending}
            testo={t('scorte.salva')}
            testoInCorso={t('scorte.salvataggio')}
          />
        </form>
      ) : null}
    </section>
  );
}
