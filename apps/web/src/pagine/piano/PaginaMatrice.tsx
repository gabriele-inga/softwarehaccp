import { Avviso, classi, classiControllo, ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryMatrice, useSalvaMatrice } from '../../api/piano.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';
import { bozzaDaMatrice, bozzaVuotaMatrice, matriceDaBozza, type BozzaMatrice } from './matrice.js';

const rotta = getRouteApi('/t/$tenantId/matrice-rischio');
const classeCampo = classiControllo();
const classeArea = classi(classiControllo(), 'py-2 font-mono md:text-sm');

function Editor({ tenantId, iniziale }: { tenantId: string; iniziale: BozzaMatrice }) {
  const { t } = useTranslation('matrice');
  const id = useId();
  const salva = useSalvaMatrice(tenantId);
  const [b, setB] = useState(iniziale);
  const [tentato, setTentato] = useState(false);
  const esito = matriceDaBozza(b);
  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (esito.ok) salva.mutate(esito.matrice);
  }
  const asse = (i: number, campo: 'etichetta' | 'livelli', valore: string) => {
    setB((x) => ({
      ...x,
      assi: x.assi.map((a, j) => (j === i ? { ...a, [campo]: valore } : a)),
    }));
  };
  return (
    <form
      noValidate
      onSubmit={invia}
      className="flex flex-col gap-4 rounded-lg bg-superficie shadow-scheda p-4"
    >
      <Campo
        etichetta={t('nome')}
        value={b.nome}
        maxLength={120}
        onChange={(e) => {
          setB({ ...b, nome: e.target.value });
        }}
      />
      {b.assi.map((a, i) => (
        <fieldset key={i} className="flex flex-col gap-2 rounded-md border border-bordo p-3">
          <legend className="font-medium">{t('asseN', { n: i + 1 })}</legend>
          <Campo
            etichetta={t('etichettaAsse', { n: i + 1 })}
            value={a.etichetta}
            maxLength={60}
            onChange={(e) => {
              asse(i, 'etichetta', e.target.value);
            }}
          />
          <label htmlFor={`${id}-livelli-${String(i)}`} className="font-medium">
            {t('livelliAsse', { n: i + 1 })}
          </label>
          <textarea
            id={`${id}-livelli-${String(i)}`}
            rows={4}
            className={classeArea}
            value={a.livelli}
            onChange={(e) => {
              asse(i, 'livelli', e.target.value);
            }}
          />
          <p className="text-sm text-neutro-600">{t('aiutoLivelli')}</p>
        </fieldset>
      ))}
      {b.assi.length < 3 ? (
        <button
          type="button"
          className="min-h-tocco self-start font-medium text-accento underline"
          onClick={() => {
            setB({ ...b, assi: [...b.assi, { etichetta: '', livelli: '' }] });
          }}
        >
          {t('aggiungiAsse')}
        </button>
      ) : null}
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-op`} className="font-medium">
          {t('operazione')}
        </label>
        <select
          id={`${id}-op`}
          className={classeCampo}
          value={b.operazione}
          onChange={(e) => {
            setB({ ...b, operazione: e.target.value as BozzaMatrice['operazione'] });
          }}
        >
          <option value="prodotto">{t('prodotto')}</option>
          <option value="somma">{t('somma')}</option>
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-soglie`} className="font-medium">
          {t('soglie')}
        </label>
        <textarea
          id={`${id}-soglie`}
          rows={4}
          className={classeArea}
          value={b.soglie}
          onChange={(e) => {
            setB({ ...b, soglie: e.target.value });
          }}
        />
        <p className="text-sm text-neutro-600">{t('aiutoSoglie')}</p>
      </div>
      {tentato && !esito.ok ? (
        <Avviso tono="critico" role="alert">
          <ul>
            {esito.errori.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Avviso>
      ) : null}
      {salva.isSuccess ? <AvvisoOk>{t('salvata')}</AvvisoOk> : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo inCorso={salva.isPending} testo={t('salva')} testoInCorso={t('salvataggio')} />
    </form>
  );
}

/** F-062: matrice del rischio definita dal consulente (nessun valore predefinito, Q-003). */
export function PaginaMatrice() {
  const { t } = useTranslation('matrice');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const matrice = useQuery(queryMatrice(tenantId));
  const livello = contesto.data?.permessi.piano.livello;
  const scrittura = livello === 'scrittura' || livello === 'gestione';
  const m = matrice.data?.matrice ?? null;
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} />
      <Avviso tono="attenzione">
        <p>{t('avviso')}</p>
      </Avviso>
      {matrice.error ? <AvvisoErrore errore={matrice.error} /> : null}
      {matrice.isSuccess && !m ? <p className="text-neutro-600">{t('nessuna')}</p> : null}
      {matrice.isSuccess && scrittura ? (
        <Editor tenantId={tenantId} iniziale={m ? bozzaDaMatrice(m) : bozzaVuotaMatrice()} />
      ) : null}
      {matrice.isSuccess && !scrittura && m ? (
        <section className="flex flex-col gap-2 rounded-lg bg-superficie shadow-scheda p-4">
          <h2 className="text-titolo-sezione">{m.nome}</h2>
          {m.assi.map((a) => (
            <p key={a.chiave}>
              {a.etichetta}: {a.livelli.map((l) => `${String(l.valore)} ${l.etichetta}`).join(', ')}
            </p>
          ))}
          <p>{m.soglie.map((s) => `${String(s.da)}+ ${s.etichetta}`).join(' · ')}</p>
        </section>
      ) : null}
    </ContenitorePagina>
  );
}
