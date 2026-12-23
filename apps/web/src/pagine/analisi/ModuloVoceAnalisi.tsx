import {
  ESEMPI_CRITERI_ANALISI,
  MATRICI_ANALISI,
  UNITA_FREQUENZA_MANUTENZIONE,
  type CriterioAnalisi,
  type DatiParametroAnalisi,
  type DatiVoceAnalisi,
  type MatriceAnalisi,
  type VoceAnalisi,
} from '@haccp/shared';
import { Avviso, classiControllo, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPericoliAnalisi } from '../../api/analisi.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { numeroDa, numeroIt } from '../strumenti/comune.js';
import { testoCriterio } from './comune.js';

const classeCampo = classiControllo();
type Unita = (typeof UNITA_FREQUENZA_MANUTENZIONE)[number];
type TipoCriterio = 'nessuno' | CriterioAnalisi['tipo'];

/** Parametro in modifica (testi come digitati). */
interface ParametroModulo {
  chiave: number;
  id?: string;
  nome: string;
  metodo: string;
  tipo: TipoCriterio;
  limite: string;
  limiteMassimo: string;
  unita: string;
  quantita: string;
  fonte: string;
}

const VUOTO: Omit<ParametroModulo, 'chiave'> = {
  nome: '',
  metodo: '',
  tipo: 'nessuno',
  limite: '',
  limiteMassimo: '',
  unita: '',
  quantita: '',
  fonte: '',
};

function daParametro(
  chiave: number,
  p: { id?: string; nome: string; metodo?: string | null; fonte?: string | null },
  c: CriterioAnalisi | null | undefined,
): ParametroModulo {
  return {
    ...VUOTO,
    chiave,
    ...(p.id ? { id: p.id } : {}),
    nome: p.nome,
    metodo: p.metodo ?? '',
    fonte: p.fonte ?? '',
    tipo: c?.tipo ?? 'nessuno',
    ...(c?.tipo === 'limite'
      ? {
          limite: numeroIt(c.limite),
          limiteMassimo: c.limiteMassimo == null ? '' : numeroIt(c.limiteMassimo),
          unita: c.unita,
        }
      : {}),
    ...(c?.tipo === 'assenza' ? { quantita: c.quantita ?? '' } : {}),
  };
}

/** Parametro da inviare, oppure `null` se i valori non sono validi. */
function aParametro(p: ParametroModulo): DatiParametroAnalisi | null {
  if (!p.nome.trim()) return null;
  const comune = {
    ...(p.id ? { id: p.id } : {}),
    nome: p.nome.trim(),
    metodo: p.metodo,
    fonte: p.fonte,
  };
  if (p.tipo === 'nessuno') return { ...comune, criterio: null };
  if (p.tipo === 'assenza')
    return { ...comune, criterio: { tipo: 'assenza', quantita: p.quantita } };
  const m = numeroDa(p.limite, { negativi: false });
  const M = numeroDa(p.limiteMassimo, { negativi: false });
  if (m === null || !Number.isFinite(m) || m < 0 || !p.unita.trim()) return null;
  if (M !== null && (!Number.isFinite(M) || M <= m)) return null;
  return {
    ...comune,
    criterio: { tipo: 'limite', limite: m, limiteMassimo: M, unita: p.unita.trim() },
  };
}

function EditorParametro({
  n,
  p,
  onCambia,
  onTogli,
  tentato,
}: {
  n: number;
  p: ParametroModulo;
  onCambia: (p: ParametroModulo) => void;
  onTogli?: () => void;
  tentato: boolean;
}) {
  const { t } = useTranslation('analisi');
  const id = useId();
  const cambia = (campi: Partial<ParametroModulo>) => {
    onCambia({ ...p, ...campi });
  };
  const numeri = useNumeri();
  const erroreNumero = (testo: string) => {
    const e = numeri.leggi(testo, { negativi: false }).errore;
    return e ? [e] : undefined;
  };
  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border border-bordo p-3">
      <legend className="px-1 font-medium">{t('parametroN', { n })}</legend>
      <Campo
        etichetta={t('nomeParametro')}
        value={p.nome}
        maxLength={120}
        errori={tentato && !p.nome.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          cambia({ nome: e.target.value });
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-criterio`} className="font-medium">
          {t('criterio')}
        </label>
        <select
          id={`${id}-criterio`}
          className={classeCampo}
          value={p.tipo}
          onChange={(e) => {
            cambia({ tipo: e.target.value as TipoCriterio });
          }}
        >
          {(['nessuno', 'limite', 'assenza'] as const).map((v) => (
            <option key={v} value={v}>
              {t(`criteri.${v}`)}
            </option>
          ))}
        </select>
      </div>
      {p.tipo === 'limite' ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo
            etichetta={t('limite')}
            inputMode="decimal"
            value={p.limite}
            maxLength={20}
            errori={erroreNumero(p.limite)}
            onChange={(e) => {
              cambia({ limite: e.target.value });
            }}
          />
          <Campo
            etichetta={t('limiteMassimo')}
            inputMode="decimal"
            value={p.limiteMassimo}
            maxLength={20}
            errori={erroreNumero(p.limiteMassimo)}
            onChange={(e) => {
              cambia({ limiteMassimo: e.target.value });
            }}
          />
          <Campo
            etichetta={t('unita')}
            value={p.unita}
            maxLength={30}
            onChange={(e) => {
              cambia({ unita: e.target.value });
            }}
          />
        </div>
      ) : null}
      {p.tipo === 'assenza' ? (
        <Campo
          etichetta={t('quantita')}
          value={p.quantita}
          maxLength={40}
          onChange={(e) => {
            cambia({ quantita: e.target.value });
          }}
        />
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo
          etichetta={t('metodo')}
          value={p.metodo}
          maxLength={120}
          onChange={(e) => {
            cambia({ metodo: e.target.value });
          }}
        />
        <Campo
          etichetta={t('fonte')}
          value={p.fonte}
          maxLength={300}
          onChange={(e) => {
            cambia({ fonte: e.target.value });
          }}
        />
      </div>
      {onTogli ? (
        <Pulsante variante="fantasma" className="self-start" onClick={onTogli}>
          {t('togliParametro', { n })}
        </Pulsante>
      ) : null}
    </fieldset>
  );
}

/**
 * F-222: dati di una voce del piano di campionamento (nuova o esistente). Criteri, frequenza e
 * preavviso partono vuoti: li decide l'azienda; gli esempi del Reg. 2073/2005 si aggiungono
 * solo scegliendoli.
 */
export function ModuloVoceAnalisi({
  tenantId,
  sedeId,
  iniziale,
  inCorso,
  errore,
  testo,
  etichetta,
  onSalva,
  onChiudi,
}: {
  tenantId: string;
  sedeId: string;
  iniziale?: VoceAnalisi;
  inCorso: boolean;
  errore: unknown;
  testo: string;
  etichetta: string;
  onSalva: (dati: DatiVoceAnalisi) => void;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('analisi');
  const id = useId();
  const pericoli = useQuery(queryPericoliAnalisi(tenantId, sedeId));
  const prossimaChiave = useRef(1);
  const nuovaChiave = () => prossimaChiave.current++;
  const [nome, setNome] = useState(iniziale?.nome ?? '');
  const [matrice, setMatrice] = useState<MatriceAnalisi>(iniziale?.matrice ?? 'alimento');
  const [oggetto, setOggetto] = useState(iniziale?.oggetto ?? '');
  const [pericoloId, setPericoloId] = useState(
    iniziale?.pericoloAttuale ? (iniziale.pericoloId ?? '') : '',
  );
  const [motivazione, setMotivazione] = useState(iniziale?.motivazione ?? '');
  const [laboratorio, setLaboratorio] = useState(iniziale?.laboratorio ?? '');
  const [parametri, setParametri] = useState<ParametroModulo[]>(() =>
    iniziale
      ? iniziale.parametri.map((p, n) => daParametro(-1 - n, p, p.criterio))
      : [{ ...VUOTO, chiave: 0 }],
  );
  const [ogni, setOgni] = useState(iniziale?.intervallo ? String(iniziale.intervallo.ogni) : '');
  const [unita, setUnita] = useState<Unita>(iniziale?.intervallo?.unita ?? 'mesi');
  const [prossimo, setProssimo] = useState(iniziale?.prossimoIl ?? '');
  const [preavviso, setPreavviso] = useState(
    iniziale?.preavvisoGiorni == null ? '' : String(iniziale.preavvisoGiorni),
  );
  const [tentato, setTentato] = useState(false);

  const inviati = parametri.map(aParametro);
  const numeri = useNumeri();
  const ogniLetto = numeri.leggi(ogni, { decimali: 0, negativi: false, zero: false, massimo: 366 });
  const preavvisoLetto = numeri.leggi(preavviso, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 365,
  });
  const n = ogniLetto.valore;
  const p = preavvisoLetto.valore;
  const numeriValidi =
    inviati.every((x) => x !== null) && !ogniLetto.errore && !preavvisoLetto.errore;
  const valido =
    nome.trim() !== '' &&
    oggetto.trim() !== '' &&
    pericoloId !== '' &&
    parametri.length > 0 &&
    numeriValidi;
  const elencoPericoli = pericoli.data?.pericoli ?? [];

  function invia() {
    setTentato(true);
    if (!valido) return;
    onSalva({
      nome: nome.trim(),
      matrice,
      oggetto: oggetto.trim(),
      pericoloId,
      motivazione,
      laboratorio,
      parametri: inviati.filter((x): x is DatiParametroAnalisi => x !== null),
      intervallo: n === null ? null : { ogni: n, unita },
      prossimoIl: prossimo || null,
      preavvisoGiorni: p,
    });
  }

  const campi = (
    <>
      <Campo
        etichetta={t('nome')}
        value={nome}
        maxLength={120}
        errori={tentato && !nome.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-matrice`} className="font-medium">
          {t('matrice')}
        </label>
        <select
          id={`${id}-matrice`}
          className={classeCampo}
          value={matrice}
          onChange={(e) => {
            setMatrice(e.target.value as MatriceAnalisi);
          }}
        >
          {MATRICI_ANALISI.map((v) => (
            <option key={v} value={v}>
              {t(`matrici.${v}`)}
            </option>
          ))}
        </select>
      </div>
      <Campo
        etichetta={t('oggetto')}
        value={oggetto}
        maxLength={200}
        errori={tentato && !oggetto.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setOggetto(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-pericolo`} className="font-medium">
          {t('pericolo')}
        </label>
        <select
          id={`${id}-pericolo`}
          className={classeCampo}
          value={pericoloId}
          aria-invalid={tentato && !pericoloId ? true : undefined}
          onChange={(e) => {
            setPericoloId(e.target.value);
          }}
        >
          <option value="">{t('sceltaPericolo')}</option>
          {elencoPericoli.map((x) => (
            <option key={x.id} value={x.id}>
              {t('pericoloOpzione', { descrizione: x.descrizione, fase: x.fase, piano: x.piano })}
            </option>
          ))}
        </select>
        {tentato && !pericoloId ? (
          <p className="text-sm font-medium text-tono-critico">{t('obbligatorio')}</p>
        ) : null}
        {pericoli.isSuccess && elencoPericoli.length === 0 ? (
          <Avviso tono="attenzione" className="mt-1">
            <p>{t('nessunPericolo')}</p>
            <Link
              to="/t/$tenantId/piano"
              params={{ tenantId }}
              className="flex min-h-tocco items-center font-medium underline"
            >
              {t('apriPiano')}
            </Link>
          </Avviso>
        ) : null}
        {pericoli.error ? <AvvisoErrore errore={pericoli.error} /> : null}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-motivazione`} className="font-medium">
          {t('motivazione')}
        </label>
        <textarea
          id={`${id}-motivazione`}
          rows={2}
          maxLength={2000}
          className={classeCampo}
          value={motivazione}
          onChange={(e) => {
            setMotivazione(e.target.value);
          }}
        />
      </div>
      <Campo
        etichetta={t('laboratorio')}
        value={laboratorio}
        maxLength={200}
        onChange={(e) => {
          setLaboratorio(e.target.value);
        }}
      />
      <fieldset className="flex flex-col gap-3 border-t border-bordo pt-3">
        <legend className="font-medium">{t('parametri')}</legend>
        {parametri.map((x, i) => (
          <EditorParametro
            key={x.chiave}
            n={i + 1}
            p={x}
            tentato={tentato}
            onCambia={(nuovo) => {
              setParametri((ps) => ps.map((y) => (y.chiave === x.chiave ? nuovo : y)));
            }}
            {...(parametri.length > 1
              ? {
                  onTogli: () => {
                    setParametri((ps) => ps.filter((y) => y.chiave !== x.chiave));
                  },
                }
              : {})}
          />
        ))}
        <Pulsante
          variante="secondario"
          className="self-start"
          onClick={() => {
            setParametri((ps) => [...ps, { ...VUOTO, chiave: nuovaChiave() }]);
          }}
        >
          {t('aggiungiParametro')}
        </Pulsante>
        <details className="rounded-lg border border-bordo p-3">
          <summary className="min-h-tocco cursor-pointer content-center font-medium">
            {t('esempi')}
          </summary>
          <p className="mt-2 text-sm text-neutro-600">{t('esempiNota')}</p>
          <ul className="mt-2 flex flex-col gap-2">
            {ESEMPI_CRITERI_ANALISI.map((es) => (
              <li key={es.id} className="flex flex-col gap-1">
                <Pulsante
                  variante="secondario"
                  className="self-start text-left"
                  onClick={() => {
                    // Senza l'id dell'esempio: il parametro è nuovo per la voce.
                    const nuovo = daParametro(
                      nuovaChiave(),
                      { nome: es.nome, metodo: es.metodo, fonte: es.fonte },
                      es.criterio,
                    );
                    setParametri((ps) =>
                      // Il primo parametro ancora vuoto viene sostituito dall'esempio.
                      ps.length === 1 && !ps[0]?.nome.trim() ? [nuovo] : [...ps, nuovo],
                    );
                  }}
                >
                  {t('usaEsempio', { nome: es.nome, criterio: testoCriterio(t, es.criterio) })}
                </Pulsante>
                <span className="text-sm text-neutro-600">{es.fonte}</span>
              </li>
            ))}
          </ul>
        </details>
      </fieldset>
      <fieldset className="flex flex-col gap-3 border-t border-bordo pt-3">
        <legend className="font-medium">{t('configurazione')}</legend>
        <p className="text-sm text-neutro-600">{t('configurazioneNota')}</p>
        <div className="grid grid-cols-2 gap-2">
          <Campo
            etichetta={t('intervallo')}
            inputMode="numeric"
            value={ogni}
            maxLength={6}
            errori={ogniLetto.errore ? [ogniLetto.errore] : undefined}
            onChange={(e) => {
              setOgni(e.target.value);
            }}
          />
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-unita`} className="font-medium">
              {t('unitaIntervallo')}
            </label>
            <select
              id={`${id}-unita`}
              className={classeCampo}
              value={unita}
              onChange={(e) => {
                setUnita(e.target.value as Unita);
              }}
            >
              {UNITA_FREQUENZA_MANUTENZIONE.map((u) => (
                <option key={u} value={u}>
                  {t(`unitaValori.${u}`)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Campo
          etichetta={t('prossimo')}
          type="date"
          value={prossimo}
          onChange={(e) => {
            setProssimo(e.target.value);
          }}
        />
        <Campo
          etichetta={t('preavviso')}
          inputMode="numeric"
          value={preavviso}
          maxLength={6}
          errori={preavvisoLetto.errore ? [preavvisoLetto.errore] : undefined}
          onChange={(e) => {
            setPreavviso(e.target.value);
          }}
        />
      </fieldset>
    </>
  );
  const avviso = (
    <>
      {tentato && !numeriValidi ? (
        <Avviso tono="critico">
          <p>{t('valoriNonValidi')}</p>
        </Avviso>
      ) : null}
      {tentato && !valido && numeriValidi ? (
        <p className="text-tono-critico">{t('incompleto')}</p>
      ) : null}
      {errore ? <AvvisoErrore errore={errore} /> : null}
    </>
  );
  return (
    <PannelloModulo
      titolo={etichetta}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={testo}
      azioneInCorso={t('salvataggio')}
      inCorso={inCorso}
      avviso={avviso}
    >
      {campi}
    </PannelloModulo>
  );
}
