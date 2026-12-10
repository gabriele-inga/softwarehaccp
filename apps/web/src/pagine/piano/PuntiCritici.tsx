import { classi, classiControllo } from '@haccp/ui';
import { TIPI_PUNTO_CRITICO, type Fase, type Pericolo, type PuntoCritico } from '@haccp/shared';
import { Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { usePuntiCritici } from '../../api/piano.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const classeCampo = classiControllo();
const TESTI = ['limitiCritici', 'monitoraggio', 'azioniCorrettive', 'verifiche'] as const;

function ModuloPuntoCritico({
  operazioni,
  fasi,
  pericoli,
  punto,
  onFine,
}: {
  operazioni: ReturnType<typeof usePuntiCritici>;
  fasi: readonly Fase[];
  pericoli: readonly Pericolo[];
  punto?: PuntoCritico;
  onFine?: () => void;
}) {
  const { t } = useTranslation('puntiCritici');
  const id = useId();
  const [faseId, setFaseId] = useState(punto?.faseId ?? '');
  const [pericoloId, setPericoloId] = useState(punto?.pericoloId ?? '');
  const [tipo, setTipo] = useState<(typeof TIPI_PUNTO_CRITICO)[number]>(punto?.tipo ?? 'CCP');
  const [codice, setCodice] = useState(punto?.codice ?? '');
  const [testi, setTesti] = useState<Record<(typeof TESTI)[number], string>>({
    limitiCritici: punto?.limitiCritici ?? '',
    monitoraggio: punto?.monitoraggio ?? '',
    azioniCorrettive: punto?.azioniCorrettive ?? '',
    verifiche: punto?.verifiche ?? '',
  });
  const [responsabile, setResponsabile] = useState(punto?.responsabile ?? '');
  const [tentato, setTentato] = useState(false);
  const valido = faseId !== '' && codice.trim() !== '';
  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!valido) return;
    operazioni.salva.mutate(
      {
        ...(punto ? { id: punto.id } : {}),
        faseId,
        pericoloId: pericoloId || null,
        tipo,
        codice: codice.trim(),
        ...testi,
        responsabile,
      },
      {
        onSuccess: () => {
          if (!punto) {
            setCodice('');
            setTesti({ limitiCritici: '', monitoraggio: '', azioniCorrettive: '', verifiche: '' });
            setResponsabile('');
            setTentato(false);
          }
          onFine?.();
        },
      },
    );
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={punto ? t('modificaDi', { codice: punto.codice }) : t('nuovo')}
      className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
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
            setPericoloId('');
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
        <label htmlFor={`${id}-pericolo`} className="font-medium">
          {t('pericolo')}
        </label>
        <select
          id={`${id}-pericolo`}
          className={classeCampo}
          value={pericoloId}
          onChange={(e) => {
            setPericoloId(e.target.value);
          }}
        >
          <option value="">{t('nessunPericolo')}</option>
          {pericoli
            .filter((p) => p.faseId === faseId)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.descrizione}
              </option>
            ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-tipo`} className="font-medium">
          {t('tipo')}
        </label>
        <select
          id={`${id}-tipo`}
          className={classeCampo}
          value={tipo}
          onChange={(e) => {
            setTipo(e.target.value as typeof tipo);
          }}
        >
          {TIPI_PUNTO_CRITICO.map((x) => (
            <option key={x} value={x}>
              {t(`tipi.${x}`)}
            </option>
          ))}
        </select>
      </div>
      <Campo
        etichetta={t('codice')}
        aiuto={t('aiutoCodice')}
        value={codice}
        maxLength={40}
        onChange={(e) => {
          setCodice(e.target.value);
        }}
      />
      {TESTI.map((k) => (
        <div key={k} className="flex flex-col gap-1">
          <label htmlFor={`${id}-${k}`} className="font-medium">
            {t(k)}
          </label>
          <textarea
            id={`${id}-${k}`}
            rows={2}
            maxLength={2000}
            className={classi(classiControllo(), 'py-2')}
            value={testi[k]}
            onChange={(e) => {
              setTesti((x) => ({ ...x, [k]: e.target.value }));
            }}
          />
        </div>
      ))}
      <Campo
        etichetta={t('responsabile')}
        value={responsabile}
        maxLength={200}
        onChange={(e) => {
          setResponsabile(e.target.value);
        }}
      />
      {tentato && !valido ? <p className="text-tono-critico">{t('incompleto')}</p> : null}
      {operazioni.salva.error ? <AvvisoErrore errore={operazioni.salva.error} /> : null}
      <InviaModulo
        inCorso={operazioni.salva.isPending}
        testo={punto ? t('salva') : t('aggiungi')}
        testoInCorso={t('salvataggio')}
      />
      {punto ? (
        <button
          type="button"
          className="min-h-tocco font-medium text-accento underline"
          onClick={onFine}
        >
          {t('annulla')}
        </button>
      ) : null}
    </form>
  );
}

/**
 * F-063: punti critici del piano (tipo scelto dal consulente) con i punti di controllo
 * operativi collegati per codice.
 */
export function PuntiCritici({
  tenantId,
  versioneId,
  fasi,
  pericoli,
  punti,
  modificabile,
}: {
  tenantId: string;
  versioneId: string;
  fasi: readonly Fase[];
  pericoli: readonly Pericolo[];
  punti: readonly PuntoCritico[];
  modificabile: boolean;
}) {
  const { t } = useTranslation('puntiCritici');
  const operazioni = usePuntiCritici(tenantId, versioneId);
  const [inModifica, setInModifica] = useState<string | null>(null);
  const [daEliminare, setDaEliminare] = useState<string | null>(null);
  const nomeFase = (id: string) => fasi.find((f) => f.id === id)?.nome ?? '';
  return (
    <section className="flex flex-col gap-3" aria-labelledby="titolo-punti-critici">
      <h2 id="titolo-punti-critici" className="text-titolo-sezione">
        {t('titolo')}
      </h2>
      {punti.length === 0 ? <p className="text-neutro-600">{t('nessuno')}</p> : null}
      <ul className="flex flex-col gap-2">
        {punti.map((p) =>
          inModifica === p.id ? (
            <li key={p.id}>
              <ModuloPuntoCritico
                operazioni={operazioni}
                fasi={fasi}
                pericoli={pericoli}
                punto={p}
                onFine={() => {
                  setInModifica(null);
                }}
              />
            </li>
          ) : (
            <li
              key={p.id}
              className="flex flex-col gap-1 rounded-lg bg-superficie shadow-scheda p-4"
            >
              <span className="font-semibold">
                {t('intestazione', {
                  tipo: t(`tipi.${p.tipo}`),
                  codice: p.codice,
                  fase: nomeFase(p.faseId),
                })}
              </span>
              {p.pericoloId ? (
                <span className="text-sm">
                  {t('perPericolo', {
                    pericolo: pericoli.find((x) => x.id === p.pericoloId)?.descrizione ?? '',
                  })}
                </span>
              ) : null}
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                {[...TESTI, 'responsabile' as const].map((k) =>
                  p[k] ? (
                    <div key={k} className="contents">
                      <dt className="text-neutro-600">{t(k)}:</dt>
                      <dd>{p[k]}</dd>
                    </div>
                  ) : null,
                )}
              </dl>
              <Link
                to="/t/$tenantId/impostazioni/punti-controllo"
                params={{ tenantId }}
                className="min-h-tocco content-center text-sm font-medium text-accento underline"
              >
                {t('collegati', { count: p.puntiCollegati })}
              </Link>
              {modificabile ? (
                <span className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    className="min-h-tocco font-medium text-accento underline"
                    aria-label={t('modificaDi', { codice: p.codice })}
                    onClick={() => {
                      setInModifica(p.id);
                    }}
                  >
                    {t('modifica')}
                  </button>
                  {daEliminare === p.id ? (
                    <button
                      type="button"
                      className="min-h-tocco font-semibold text-tono-critico underline"
                      onClick={() => {
                        operazioni.elimina.mutate(p.id);
                        setDaEliminare(null);
                      }}
                    >
                      {t('confermaElimina', { codice: p.codice })}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="min-h-tocco font-medium text-accento underline"
                      aria-label={t('eliminaDi', { codice: p.codice })}
                      onClick={() => {
                        setDaEliminare(p.id);
                      }}
                    >
                      {t('elimina')}
                    </button>
                  )}
                </span>
              ) : null}
            </li>
          ),
        )}
      </ul>
      {operazioni.elimina.error ? <AvvisoErrore errore={operazioni.elimina.error} /> : null}
      {modificabile && fasi.length > 0 ? (
        <ModuloPuntoCritico operazioni={operazioni} fasi={fasi} pericoli={pericoli} />
      ) : null}
    </section>
  );
}
