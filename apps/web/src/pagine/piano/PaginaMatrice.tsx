import type { MatriceRischio } from '@haccp/shared';
import {
  AreaTesto,
  Avviso,
  classi,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryMatrice, useSalvaMatrice } from '../../api/piano.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AttesaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';
import { bozzaDaMatrice, bozzaVuotaMatrice, matriceDaBozza, type BozzaMatrice } from './matrice.js';

const rotta = getRouteApi('/t/$tenantId/matrice-rischio');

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
  const treAssi = b.assi.length > 2;
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-4">
      <Scheda className="md:p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            etichetta={t('nome')}
            value={b.nome}
            maxLength={120}
            onChange={(e) => {
              setB({ ...b, nome: e.target.value });
            }}
          />
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-op`} className="font-medium md:text-sm">
              {t('operazione')}
            </label>
            <Selezione
              id={`${id}-op`}
              value={b.operazione}
              onChange={(e) => {
                setB({ ...b, operazione: e.target.value as BozzaMatrice['operazione'] });
              }}
            >
              <option value="prodotto">{t('prodotto')}</option>
              <option value="somma">{t('somma')}</option>
            </Selezione>
          </div>
        </div>
      </Scheda>
      {/* Gli assi affiancati come si leggono in una matrice; con due, le soglie sono la terza. */}
      <div className={classi('grid gap-4 *:min-w-0 lg:grid-cols-2', !treAssi && 'xl:grid-cols-3')}>
        {b.assi.map((a, i) => (
          <Scheda key={i} className="md:p-5">
            <fieldset className="flex min-w-0 flex-col gap-4">
              <legend className="mb-3 text-titolo-sezione">{t('asseN', { n: i + 1 })}</legend>
              <Campo
                etichetta={t('etichettaAsse', { n: i + 1 })}
                value={a.etichetta}
                maxLength={60}
                onChange={(e) => {
                  asse(i, 'etichetta', e.target.value);
                }}
              />
              <Righe
                etichetta={t('livelliAsse', { n: i + 1 })}
                aiuto={t('aiutoLivelli')}
                valore={a.livelli}
                onCambia={(valore) => {
                  asse(i, 'livelli', valore);
                }}
              />
            </fieldset>
          </Scheda>
        ))}
        <Scheda className={classi('gap-4 md:p-5', !treAssi && 'lg:col-span-2 xl:col-span-1')}>
          <Righe
            etichetta={t('soglie')}
            titolo
            aiuto={t('aiutoSoglie')}
            valore={b.soglie}
            onCambia={(soglie) => {
              setB({ ...b, soglie });
            }}
          />
        </Scheda>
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
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        {treAssi ? (
          <span />
        ) : (
          <Pulsante
            variante="secondario"
            className="self-start"
            onClick={() => {
              setB({ ...b, assi: [...b.assi, { etichetta: '', livelli: '' }] });
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {t('aggiungiAsse')}
          </Pulsante>
        )}
        <div className="md:min-w-56">
          <InviaModulo
            inCorso={salva.isPending}
            testo={t('salva')}
            testoInCorso={t('salvataggio')}
          />
        </div>
      </div>
    </form>
  );
}

/** Area di testo con un valore per riga, la sua etichetta e l'esempio di come si scrive. */
function Righe({
  etichetta,
  titolo = false,
  aiuto,
  valore,
  onCambia,
}: {
  etichetta: string;
  /** L'etichetta fa da titolo della scheda: dentro c'è solo questo campo. */
  titolo?: boolean;
  aiuto: string;
  valore: string;
  onCambia: (valore: string) => void;
}) {
  const id = useId();
  return (
    <div className={classi('flex flex-col', titolo ? 'gap-3' : 'gap-1')}>
      <label htmlFor={id} className={titolo ? 'text-titolo-sezione' : 'font-medium md:text-sm'}>
        {etichetta}
      </label>
      <AreaTesto
        id={id}
        rows={5}
        className="font-mono"
        aria-describedby={`${id}-aiuto`}
        value={valore}
        onChange={(e) => {
          onCambia(e.target.value);
        }}
      />
      <p id={`${id}-aiuto`} className="text-sm text-neutro-600">
        {aiuto}
      </p>
    </div>
  );
}

/** La matrice per chi la consulta: gli stessi riquadri del modulo, senza campi. */
function Lettura({ m }: { m: MatriceRischio }) {
  const { t } = useTranslation('matrice');
  const righe = [
    ...m.assi.map((a) => ({
      id: a.chiave,
      titolo: a.etichetta,
      valori: a.livelli.map((l) => `${String(l.valore)} ${l.etichetta}`),
    })),
    {
      id: 'soglie',
      titolo: t('soglie'),
      valori: m.soglie.map((s) => `${String(s.da)}+ ${s.etichetta}`),
    },
  ];
  return (
    <section aria-labelledby="matrice-nome" className="flex flex-col gap-3">
      <h2 id="matrice-nome" className="text-titolo-sezione">
        {m.nome}
      </h2>
      <p className="text-sm text-neutro-600">
        {t('operazione')}: {t(m.operazione)}
      </p>
      <div
        className={classi(
          'grid gap-4 *:min-w-0 sm:grid-cols-2',
          righe.length > 3 ? 'xl:grid-cols-4' : 'xl:grid-cols-3',
        )}
      >
        {righe.map((r) => (
          <Scheda key={r.id} className="gap-2">
            <h3 className="text-titolo-scheda">{r.titolo}</h3>
            <ul className="flex flex-col gap-1 text-sm">
              {r.valori.map((v) => (
                <li key={v}>{v}</li>
              ))}
            </ul>
          </Scheda>
        ))}
      </div>
    </section>
  );
}

/**
 * F-062: matrice del rischio definita dal consulente (nessun valore predefinito, Q-003). F-270: a
 * tutta larghezza, con gli assi affiancati.
 */
export function PaginaMatrice() {
  const { t } = useTranslation('matrice');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const matrice = useQuery(queryMatrice(tenantId));
  const livello = contesto.data?.permessi.piano.livello;
  const scrittura = livello === 'scrittura' || livello === 'gestione';
  const m = matrice.data?.matrice ?? null;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={matrice.isSuccess && !m ? t('nessuna') : undefined}
      />
      <Avviso tono="attenzione">
        <p>{t('avviso')}</p>
      </Avviso>
      {matrice.error ? <AvvisoErrore errore={matrice.error} /> : null}
      {matrice.isPending ? <AttesaElenco /> : null}
      {matrice.isSuccess && scrittura ? (
        <Editor tenantId={tenantId} iniziale={m ? bozzaDaMatrice(m) : bozzaVuotaMatrice()} />
      ) : null}
      {matrice.isSuccess && contesto.isSuccess && !scrittura && m ? <Lettura m={m} /> : null}
    </ContenitorePagina>
  );
}
