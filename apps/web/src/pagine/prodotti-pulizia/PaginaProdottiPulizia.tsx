import {
  TIPI_PRODOTTO_PULIZIA,
  type ProdottoPulizia,
  type TipoProdottoPulizia,
} from '@haccp/shared';
import { classiControllo, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryProdottiPulizia, useProdottiPulizia } from '../../api/prodotti-pulizia.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';
import { CampoAllegato } from '../compila/CampoAllegato.js';
import { DettaglioProdotto } from './DettaglioProdotto.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/prodotti-pulizia');
type Risciacquo = 'nd' | 'si' | 'no';
const RISCIACQUI: readonly Risciacquo[] = ['nd', 'si', 'no'];
const daRisciacquo = (r: Risciacquo) => (r === 'nd' ? null : r === 'si');
const aRisciacquo = (v: boolean | null | undefined): Risciacquo =>
  v === null || v === undefined ? 'nd' : v ? 'si' : 'no';

/** Modulo di un prodotto: nuovo (svuotato dopo il salvataggio) o in modifica. */
function ModuloProdotto({
  tenantId,
  prodotto,
  onFine,
}: {
  tenantId: string;
  prodotto?: ProdottoPulizia;
  onFine?: (salvato: boolean) => void;
}) {
  const { t } = useTranslation('prodottiPulizia');
  const op = useProdottiPulizia(tenantId);
  const salva = prodotto ? op.modifica : op.crea;
  const idTipo = useId();
  const idRisciacquo = useId();
  const [nome, setNome] = useState(prodotto?.nome ?? '');
  const [tipo, setTipo] = useState<TipoProdottoPulizia>(prodotto?.tipo ?? 'detergente');
  const [dosaggio, setDosaggio] = useState(prodotto?.dosaggio ?? '');
  const [tempo, setTempo] = useState(
    prodotto?.tempoContattoMinuti === null || prodotto === undefined
      ? ''
      : String(prodotto.tempoContattoMinuti),
  );
  const [risciacquo, setRisciacquo] = useState<Risciacquo>(aRisciacquo(prodotto?.risciacquo));
  const [scheda, setScheda] = useState<string[]>(
    prodotto?.schedaFileId ? [prodotto.schedaFileId] : [],
  );
  const [note, setNote] = useState(prodotto?.note ?? '');
  const [tentato, setTentato] = useState(false);

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!nome.trim()) return;
    const dati = {
      nome: nome.trim(),
      tipo,
      dosaggio,
      tempoContattoMinuti: tempo === '' ? null : Number(tempo),
      risciacquo: daRisciacquo(risciacquo),
      schedaFileId: scheda[0] ?? null,
      note,
    };
    if (prodotto) {
      op.modifica.mutate({ id: prodotto.id, ...dati }, { onSuccess: () => onFine?.(true) });
      return;
    }
    op.crea.mutate(dati, {
      onSuccess: () => {
        setNome('');
        setDosaggio('');
        setTempo('');
        setRisciacquo('nd');
        setScheda([]);
        setNote('');
        setTentato(false);
        onFine?.(true);
      },
    });
  }

  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={prodotto ? t('modificaProdotto', { nome: prodotto.nome }) : t('nuovo')}
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
    >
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
        <label htmlFor={idTipo} className="font-medium">
          {t('tipo')}
        </label>
        <select
          id={idTipo}
          className={classiControllo()}
          value={tipo}
          onChange={(e) => {
            setTipo(e.target.value as TipoProdottoPulizia);
          }}
        >
          {TIPI_PRODOTTO_PULIZIA.map((x) => (
            <option key={x} value={x}>
              {t(`tipi.${x}`)}
            </option>
          ))}
        </select>
      </div>
      <Campo
        etichetta={t('dosaggio')}
        value={dosaggio}
        maxLength={200}
        onChange={(e) => {
          setDosaggio(e.target.value);
        }}
      />
      <Campo
        etichetta={t('tempoContatto')}
        type="number"
        inputMode="numeric"
        min={0}
        max={1440}
        value={tempo}
        onChange={(e) => {
          setTempo(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idRisciacquo} className="font-medium">
          {t('risciacquo')}
        </label>
        <select
          id={idRisciacquo}
          className={classiControllo()}
          value={risciacquo}
          onChange={(e) => {
            setRisciacquo(e.target.value as Risciacquo);
          }}
        >
          {RISCIACQUI.map((r) => (
            <option key={r} value={r}>
              {t(`risciacquoNomi.${r}`)}
            </option>
          ))}
        </select>
      </div>
      <CampoAllegato
        tenantId={tenantId}
        sedeId={null}
        etichetta={t('scheda')}
        valore={scheda}
        onValore={(v) => {
          setScheda(v.slice(-1));
        }}
      />
      <Campo
        etichetta={t('note')}
        value={note}
        maxLength={1000}
        onChange={(e) => {
          setNote(e.target.value);
        }}
      />
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo
        inCorso={salva.isPending}
        testo={prodotto ? t('salvaModifiche') : t('aggiungi')}
        testoInCorso={t('salvataggio')}
      />
      {prodotto ? (
        <button
          type="button"
          className="min-h-tocco font-medium text-accento underline"
          onClick={() => onFine?.(false)}
        >
          {t('annulla')}
        </button>
      ) : null}
    </form>
  );
}

/** F-225: anagrafica dei detergenti e sanificanti dell'azienda. */
export function PaginaProdottiPulizia() {
  const { t } = useTranslation('prodottiPulizia');
  const { tenantId } = rotta.useParams();
  const prodotti = useQuery(queryProdottiPulizia(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';
  const { modifica } = useProdottiPulizia(tenantId);
  const [inModifica, setInModifica] = useState<string | null>(null);
  const [salvato, setSalvato] = useState(false);
  const elenco = prodotti.data?.prodotti ?? [];
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} />
      <p className="text-neutro-600">{t('spiegazione')}</p>
      {prodotti.error ? <AvvisoErrore errore={prodotti.error} /> : null}
      {modifica.error && !inModifica ? <AvvisoErrore errore={modifica.error} /> : null}
      {salvato ? <p role="status">{t('salvato')}</p> : null}
      {prodotti.isSuccess && elenco.length === 0 ? (
        <p className="text-neutro-600">{t('nessuno')}</p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {elenco.map((p) =>
          inModifica === p.id ? (
            <li key={p.id}>
              <ModuloProdotto
                tenantId={tenantId}
                prodotto={p}
                onFine={(ok) => {
                  setInModifica(null);
                  setSalvato(ok);
                }}
              />
            </li>
          ) : (
            <li
              key={p.id}
              className={`flex flex-col gap-1 rounded-lg bg-superficie p-4 shadow-scheda ${p.attivo ? '' : 'opacity-70'}`}
            >
              <span className="font-medium">
                {p.nome}
                {p.attivo ? '' : ` · ${t('disattivato')}`}
              </span>
              <span className="text-sm text-neutro-600">{t(`tipi.${p.tipo}`)}</span>
              <DettaglioProdotto tenantId={tenantId} prodotto={p} />
              {p.note ? <span className="text-sm text-neutro-600">{p.note}</span> : null}
              {gestione ? (
                <span className="flex flex-wrap gap-x-4">
                  <button
                    type="button"
                    className="min-h-tocco font-medium text-accento underline"
                    aria-label={t('modifica', { nome: p.nome })}
                    onClick={() => {
                      setSalvato(false);
                      setInModifica(p.id);
                    }}
                  >
                    {t('modificaBreve')}
                  </button>
                  <Pulsante
                    variante="fantasma"
                    disabled={modifica.isPending}
                    aria-label={
                      p.attivo
                        ? t('disattivaNome', { nome: p.nome })
                        : t('riattivaNome', { nome: p.nome })
                    }
                    onClick={() => {
                      setSalvato(false);
                      modifica.mutate({ id: p.id, attivo: !p.attivo });
                    }}
                  >
                    {p.attivo ? t('disattiva') : t('riattiva')}
                  </Pulsante>
                </span>
              ) : null}
            </li>
          ),
        )}
      </ul>
      {gestione ? (
        <section className="flex flex-col gap-2" aria-label={t('nuovo')}>
          <h2 className="px-1 text-titolo-sezione">{t('nuovo')}</h2>
          <ModuloProdotto
            tenantId={tenantId}
            onFine={(ok) => {
              setSalvato(ok);
            }}
          />
        </section>
      ) : null}
    </ContenitorePagina>
  );
}
