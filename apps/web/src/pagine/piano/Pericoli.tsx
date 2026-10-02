import { CATEGORIE_PERICOLO, type Fase, type MatriceRischio, type Pericolo } from '@haccp/shared';
import { IndicatoreStato } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryMatrice, usePericoli } from '../../api/piano.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const classeCampo = 'min-h-tocco w-full rounded-md border border-neutro-300 bg-white px-3';
const STATO_COLORE = {
  verde: 'ok',
  giallo: 'attenzione',
  arancione: 'attenzione',
  rosso: 'critico',
} as const;

function Valore({ p, m }: { p: Pericolo; m: MatriceRischio | null }) {
  const { t } = useTranslation('pericoli');
  if (!m) return null;
  const livelli = m.assi
    .map((a) => {
      const l = a.livelli.find((x) => x.valore === p.valutazione[a.chiave]);
      return l ? `${a.etichetta}: ${l.etichetta}` : null;
    })
    .filter(Boolean)
    .join(' · ');
  if (!p.esito) return livelli ? <span className="text-sm">{livelli}</span> : null;
  const testo = p.esito.soglia
    ? t('valore', { punteggio: p.esito.punteggio, soglia: p.esito.soglia.etichetta })
    : t('punteggio', { punteggio: p.esito.punteggio });
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      <span>{livelli}</span>
      <IndicatoreStato stato={p.esito.soglia ? STATO_COLORE[p.esito.soglia.colore] : 'ok'}>
        {testo}
      </IndicatoreStato>
    </span>
  );
}

function NuovoPericolo({
  operazioni,
  fasi,
  matrice,
}: {
  operazioni: ReturnType<typeof usePericoli>;
  fasi: readonly Fase[];
  matrice: MatriceRischio | null;
}) {
  const { t } = useTranslation('pericoli');
  const id = useId();
  const [faseId, setFaseId] = useState('');
  const [categoria, setCategoria] = useState<(typeof CATEGORIE_PERICOLO)[number]>('biologico');
  const [descrizione, setDescrizione] = useState('');
  const [valutazione, setValutazione] = useState<Record<string, number>>({});
  const [significativo, setSignificativo] = useState(false);
  const [misure, setMisure] = useState('');
  const [tentato, setTentato] = useState(false);
  const valido = faseId !== '' && descrizione.trim() !== '';
  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!valido) return;
    operazioni.nuovo.mutate(
      {
        faseId,
        categoria,
        descrizione: descrizione.trim(),
        valutazione,
        significativo,
        misureControllo: misure,
      },
      {
        onSuccess: () => {
          setDescrizione('');
          setValutazione({});
          setSignificativo(false);
          setMisure('');
          setTentato(false);
        },
      },
    );
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={t('nuovo')}
      className="flex flex-col gap-3 rounded-lg bg-white p-4"
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-fase`} className="font-medium">
          {t('fase')}
        </label>
        <select
          id={`${id}-fase`}
          className={classeCampo}
          value={faseId}
          onChange={(e) => {
            setFaseId(e.target.value);
          }}
        >
          <option value="">{t('scegliFase')}</option>
          {fasi.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-cat`} className="font-medium">
          {t('categoria')}
        </label>
        <select
          id={`${id}-cat`}
          className={classeCampo}
          value={categoria}
          onChange={(e) => {
            setCategoria(e.target.value as typeof categoria);
          }}
        >
          {CATEGORIE_PERICOLO.map((c) => (
            <option key={c} value={c}>
              {t(`categorie.${c}`)}
            </option>
          ))}
        </select>
      </div>
      <Campo
        etichetta={t('descrizione')}
        value={descrizione}
        maxLength={1000}
        onChange={(e) => {
          setDescrizione(e.target.value);
        }}
      />
      {matrice?.assi.map((a) => (
        <div key={a.chiave} className="flex flex-col gap-1">
          <label htmlFor={`${id}-${a.chiave}`} className="font-medium">
            {a.etichetta}
          </label>
          <select
            id={`${id}-${a.chiave}`}
            className={classeCampo}
            value={valutazione[a.chiave] ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              setValutazione((x) => {
                const resto = Object.fromEntries(Object.entries(x).filter(([k]) => k !== a.chiave));
                return v === '' ? resto : { ...resto, [a.chiave]: Number(v) };
              });
            }}
          >
            <option value="">{t('nonValutato')}</option>
            {a.livelli.map((l) => (
              <option key={l.valore} value={l.valore}>
                {l.etichetta}
              </option>
            ))}
          </select>
        </div>
      ))}
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={significativo}
          onChange={(e) => {
            setSignificativo(e.target.checked);
          }}
        />
        <span>{t('significativo')}</span>
      </label>
      <Campo
        etichetta={t('misure')}
        value={misure}
        maxLength={2000}
        onChange={(e) => {
          setMisure(e.target.value);
        }}
      />
      {tentato && !valido ? <p className="text-stato-critico">{t('incompleto')}</p> : null}
      {operazioni.nuovo.error ? <AvvisoErrore errore={operazioni.nuovo.error} /> : null}
      <InviaModulo
        inCorso={operazioni.nuovo.isPending}
        testo={t('aggiungi')}
        testoInCorso={t('salvataggio')}
      />
    </form>
  );
}

/**
 * F-062: analisi dei pericoli per fase con il valore della matrice del consulente. Nessuna
 * classificazione CCP/CP automatica (Q-003).
 */
export function Pericoli({
  tenantId,
  versioneId,
  fasi,
  pericoli,
  modificabile,
}: {
  tenantId: string;
  versioneId: string;
  fasi: readonly Fase[];
  pericoli: readonly Pericolo[];
  modificabile: boolean;
}) {
  const { t } = useTranslation('pericoli');
  const matrice = useQuery(queryMatrice(tenantId));
  const m = matrice.data?.matrice ?? null;
  const operazioni = usePericoli(tenantId, versioneId);
  const [daEliminare, setDaEliminare] = useState<string | null>(null);
  return (
    <section className="flex flex-col gap-3" aria-labelledby="titolo-pericoli">
      <h2 id="titolo-pericoli" className="text-xl font-bold">
        {t('titolo')}
      </h2>
      <p className="text-sm text-neutro-700">{t('avviso')}</p>
      {matrice.isSuccess && !m ? (
        <p className="text-sm">
          {t('senzaMatrice')}{' '}
          <Link to="/t/$tenantId/matrice-rischio" params={{ tenantId }} className="underline">
            {t('apriMatrice')}
          </Link>
        </p>
      ) : null}
      {pericoli.length === 0 ? <p className="text-neutro-700">{t('nessuno')}</p> : null}
      {fasi
        .filter((f) => pericoli.some((p) => p.faseId === f.id))
        .map((f) => (
          <div key={f.id} className="flex flex-col gap-2">
            <h3 className="font-semibold">{f.nome}</h3>
            <ul className="flex flex-col gap-2">
              {pericoli
                .filter((p) => p.faseId === f.id)
                .map((p) => (
                  <li key={p.id} className="flex flex-col gap-1 rounded-lg bg-white p-4">
                    <span className="font-medium">
                      {t(`categorie.${p.categoria}`)} · {p.descrizione}
                    </span>
                    <Valore p={p} m={m} />
                    {p.significativo ? (
                      <span className="text-sm font-semibold">{t('significativoSi')}</span>
                    ) : null}
                    {p.misureControllo ? (
                      <span className="text-sm">
                        {t('misureDi', { misure: p.misureControllo })}
                      </span>
                    ) : null}
                    {modificabile ? (
                      daEliminare === p.id ? (
                        <button
                          type="button"
                          className="min-h-tocco self-start font-semibold text-stato-critico underline"
                          onClick={() => {
                            operazioni.elimina.mutate(p.id);
                            setDaEliminare(null);
                          }}
                        >
                          {t('confermaElimina')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="min-h-tocco self-start underline"
                          aria-label={t('eliminaDi', { descrizione: p.descrizione })}
                          onClick={() => {
                            setDaEliminare(p.id);
                          }}
                        >
                          {t('elimina')}
                        </button>
                      )
                    ) : null}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      {operazioni.elimina.error ? <AvvisoErrore errore={operazioni.elimina.error} /> : null}
      {modificabile && fasi.length > 0 ? (
        <NuovoPericolo operazioni={operazioni} fasi={fasi} matrice={m} />
      ) : null}
    </section>
  );
}
