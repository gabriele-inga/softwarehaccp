import {
  ALLERGENI_UE,
  CATEGORIE_PERICOLO,
  MISURE_CONTAMINAZIONE,
  pulizieRichieste,
  TIPI_CONTAMINAZIONE,
  type CodiceAllergene,
  type Contaminazione,
  type MisuraContaminazione,
  type TipoContaminazione,
} from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContaminazioni, useSalvaContaminazione } from '../../api/contaminazione.js';
import { queryProdottiPulizia } from '../../api/prodotti-pulizia.js';
import { queryPianoPulizie } from '../../api/pulizie.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { ScaricaPdf } from '../../componenti/ScaricaPdf.js';

const rotta = getRouteApi('/t/$tenantId/contaminazione');
const classeSelect =
  'min-h-tocco w-full rounded-md border border-bordo-controllo bg-superficie px-3';
const nomiAllergeni = new Map<string, string>(ALLERGENI_UE.map((a) => [a.codice, a.nome]));

/**
 * F-321: matrice della contaminazione crociata della sede corrente (Reg. CE 852/2004 All. II
 * cap. II punto 1, cap. IX punti 3 e 9). Righe scritte dall'azienda, nessuna precaricata.
 */
export function PaginaContaminazione() {
  const { t } = useTranslation('contaminazione');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const permessi = contesto.data?.permessi;
  const scrive = ['scrittura', 'gestione'].includes(permessi?.piano.livello ?? 'nessuno');
  const esporta = (permessi?.export.livello ?? 'nessuno') !== 'nessuno';
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{t('titolo')}</h1>
        {sede ? <p className="text-neutro-700">{sede.nome}</p> : null}
      </header>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      {sede ? (
        <Matrice
          key={sede.id}
          tenantId={tenantId}
          sedeId={sede.id}
          scrive={scrive}
          esporta={esporta}
        />
      ) : null}
    </div>
  );
}

function Matrice({
  tenantId,
  sedeId,
  scrive,
  esporta,
}: {
  tenantId: string;
  sedeId: string;
  scrive: boolean;
  esporta: boolean;
}) {
  const { t } = useTranslation('contaminazione');
  const righe = useQuery(queryContaminazioni(tenantId, sedeId));
  const salva = useSalvaContaminazione(tenantId, sedeId);
  const [modifica, setModifica] = useState<Contaminazione | 'nuova' | null>(null);
  const elenco = righe.data?.righe ?? [];
  return (
    <>
      <div className="flex flex-wrap items-start gap-4">
        {scrive && modifica === null ? (
          <Pulsante
            onClick={() => {
              setModifica('nuova');
            }}
          >
            {t('nuova')}
          </Pulsante>
        ) : null}
        {esporta ? (
          <ScaricaPdf
            tenantId={tenantId}
            richiesta={{ tipo: 'contaminazione_crociata', sedeId }}
            etichetta={t('scaricaPdf')}
          />
        ) : null}
      </div>
      {modifica !== null ? (
        <Editor
          tenantId={tenantId}
          sedeId={sedeId}
          iniziale={modifica === 'nuova' ? null : modifica}
          chiudi={() => {
            setModifica(null);
          }}
        />
      ) : null}
      {righe.error ? <AvvisoErrore errore={righe.error} /> : null}
      {righe.data && elenco.length === 0 ? <p>{t('nessuna')}</p> : null}
      <ul className="flex flex-col gap-3">
        {elenco.map((r) => (
          <li key={r.id} className="flex flex-col gap-1 rounded-lg bg-superficie p-4">
            <h2 className="text-lg font-semibold">
              {t('coppia', { sorgente: r.sorgente, destinazione: r.destinazione })}
              {r.attiva ? '' : ` ${t('disattivata')}`}
            </h2>
            <p className="text-sm">
              {t(`tipi.${r.tipo}`)} · {t('pericolo')}: {t(`categorie.${r.categoriaPericolo}`)}
              {r.allergeni.length > 0
                ? ` · ${r.allergeni.map((a) => nomiAllergeni.get(a) ?? a).join(', ')}`
                : ''}
            </p>
            <p className="text-sm">
              <strong>{t('misure')}:</strong> {r.misure.map((m) => t(`misura.${m}`)).join(', ')}
              {r.descrizioneMisure ? ` — ${r.descrizioneMisure}` : ''}
            </p>
            {r.vocePulizia ? (
              <p className="text-sm">
                {t('pianoPulizie', { superficie: r.vocePulizia.superficie })}
              </p>
            ) : null}
            {r.prodottoPulizia ? <ProdottoRiga prodotto={r.prodottoPulizia} /> : null}
            {r.responsabile ? (
              <p className="text-sm">{t('responsabileDi', { nome: r.responsabile })}</p>
            ) : null}
            {scrive ? (
              <div className="flex flex-wrap gap-4">
                <button
                  type="button"
                  className="min-h-tocco underline"
                  aria-label={t('modificaDi', {
                    sorgente: r.sorgente,
                    destinazione: r.destinazione,
                  })}
                  onClick={() => {
                    setModifica(r);
                  }}
                >
                  {t('modifica')}
                </button>
                <button
                  type="button"
                  className="min-h-tocco underline"
                  disabled={salva.isPending}
                  onClick={() => {
                    salva.mutate({ id: r.id, attiva: !r.attiva });
                  }}
                >
                  {r.attiva ? t('disattiva') : t('riattiva')}
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    </>
  );
}

function Editor({
  tenantId,
  sedeId,
  iniziale,
  chiudi,
}: {
  tenantId: string;
  sedeId: string;
  iniziale: Contaminazione | null;
  chiudi: () => void;
}) {
  const { t } = useTranslation('contaminazione');
  const salva = useSalvaContaminazione(tenantId, sedeId);
  const pulizie = useQuery(queryPianoPulizie(tenantId, sedeId));
  const prodotti = useQuery(queryProdottiPulizia(tenantId));
  const [sorgente, setSorgente] = useState(iniziale?.sorgente ?? '');
  const [destinazione, setDestinazione] = useState(iniziale?.destinazione ?? '');
  const [tipo, setTipo] = useState<TipoContaminazione>(iniziale?.tipo ?? 'crudo_cotto');
  const [categoria, setCategoria] = useState<Contaminazione['categoriaPericolo']>(
    iniziale?.categoriaPericolo ?? 'biologico',
  );
  const [allergeni, setAllergeni] = useState<CodiceAllergene[]>(iniziale?.allergeni ?? []);
  const [misure, setMisure] = useState<MisuraContaminazione[]>(iniziale?.misure ?? []);
  const [descrizione, setDescrizione] = useState(iniziale?.descrizioneMisure ?? '');
  const [responsabile, setResponsabile] = useState(iniziale?.responsabile ?? '');
  const [voce, setVoce] = useState(iniziale?.vocePulizia?.id ?? '');
  const [prodotto, setProdotto] = useState(iniziale?.prodottoPulizia?.id ?? '');
  const [errori, setErrori] = useState<Record<string, string>>({});
  const servePulizia = pulizieRichieste(tipo, misure);

  const alterna = <T extends string>(v: readonly T[], x: T) =>
    v.includes(x) ? v.filter((y) => y !== x) : [...v, x];

  function invia(e: FormEvent) {
    e.preventDefault();
    const nuovi: Record<string, string> = {};
    if (sorgente.trim() === '') nuovi['sorgente'] = t('obbligatorio');
    if (destinazione.trim() === '') nuovi['destinazione'] = t('obbligatorio');
    if (misure.length === 0) nuovi['misure'] = t('almenoUnaMisura');
    else if (servePulizia) nuovi['misure'] = t('servePulizia');
    setErrori(nuovi);
    if (Object.keys(nuovi).length > 0) return;
    salva.mutate(
      {
        id: iniziale?.id ?? null,
        sorgente: sorgente.trim(),
        destinazione: destinazione.trim(),
        tipo,
        categoriaPericolo: categoria,
        allergeni: tipo === 'allergene' ? allergeni : [],
        misure,
        descrizioneMisure: descrizione.trim() || null,
        responsabile: responsabile.trim() || null,
        vocePuliziaId: voce || null,
        prodottoPuliziaId: prodotto || null,
      },
      { onSuccess: chiudi },
    );
  }

  return (
    <form
      noValidate
      onSubmit={invia}
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4"
      aria-label={iniziale ? t('modifica') : t('nuova')}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Campo
          etichetta={t('sorgente')}
          aiuto={t('aiutoSorgente')}
          value={sorgente}
          maxLength={200}
          errori={errori['sorgente'] ? [errori['sorgente']] : undefined}
          onChange={(e) => {
            setSorgente(e.target.value);
          }}
        />
        <Campo
          etichetta={t('destinazione')}
          aiuto={t('aiutoDestinazione')}
          value={destinazione}
          maxLength={200}
          errori={errori['destinazione'] ? [errori['destinazione']] : undefined}
          onChange={(e) => {
            setDestinazione(e.target.value);
          }}
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="font-medium">{t('tipo')}</span>
          <select
            className={classeSelect}
            value={tipo}
            onChange={(e) => {
              const v = e.target.value as TipoContaminazione;
              setTipo(v);
              if (v === 'allergene') setCategoria('allergene');
            }}
          >
            {TIPI_CONTAMINAZIONE.map((x) => (
              <option key={x} value={x}>
                {t(`tipi.${x}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">{t('pericolo')}</span>
          <select
            className={classeSelect}
            value={categoria}
            onChange={(e) => {
              setCategoria(e.target.value as Contaminazione['categoriaPericolo']);
            }}
          >
            {CATEGORIE_PERICOLO.map((x) => (
              <option key={x} value={x}>
                {t(`categorie.${x}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {tipo === 'allergene' ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-medium">{t('allergeni')}</legend>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {ALLERGENI_UE.map((a) => (
              <label key={a.codice} className="flex min-h-tocco items-center gap-2">
                <input
                  type="checkbox"
                  checked={allergeni.includes(a.codice)}
                  onChange={() => {
                    setAllergeni((v) => alterna(v, a.codice));
                  }}
                />
                {a.nome}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <fieldset className="flex flex-col gap-1" aria-describedby="errore-misure">
        <legend className="mb-1 font-medium">{t('misure')}</legend>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {MISURE_CONTAMINAZIONE.map((m) => (
            <label key={m} className="flex min-h-tocco items-center gap-2">
              <input
                type="checkbox"
                checked={misure.includes(m)}
                onChange={() => {
                  setMisure((v) => alterna(v, m));
                }}
              />
              {t(`misura.${m}`)}
            </label>
          ))}
        </div>
        {servePulizia && !errori['misure'] ? (
          <p className="text-sm text-neutro-700">{t('servePulizia')}</p>
        ) : null}
        {errori['misure'] ? (
          <p id="errore-misure" className="text-sm text-stato-critico" role="alert">
            {errori['misure']}
          </p>
        ) : null}
      </fieldset>
      <Campo
        etichetta={t('descrizioneMisure')}
        aiuto={t('aiutoDescrizione')}
        value={descrizione}
        maxLength={1000}
        onChange={(e) => {
          setDescrizione(e.target.value);
        }}
      />
      <Campo
        etichetta={t('responsabile')}
        value={responsabile}
        maxLength={200}
        onChange={(e) => {
          setResponsabile(e.target.value);
        }}
      />
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t('voceSelect')}</span>
        <select
          className={classeSelect}
          value={voce}
          onChange={(e) => {
            setVoce(e.target.value);
          }}
        >
          <option value="">{t('nessunaVoce')}</option>
          {(pulizie.data?.voci ?? []).map((v) => (
            <option key={v.id} value={v.id}>
              {v.superficie}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-col gap-1">
        <label htmlFor="prodotto-pulizia" className="font-medium">
          {t('prodottoSelect')}
        </label>
        <select
          id="prodotto-pulizia"
          className={classeSelect}
          value={prodotto}
          aria-describedby="aiuto-prodotto-pulizia"
          onChange={(e) => {
            setProdotto(e.target.value);
          }}
        >
          <option value="">{t('nessunProdotto')}</option>
          {(prodotti.data?.prodotti ?? [])
            .filter((p) => p.attivo || p.id === iniziale?.prodottoPulizia?.id)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
        </select>
        <span id="aiuto-prodotto-pulizia" className="text-sm text-neutro-700">
          {t('aiutoProdotto')}
        </span>
      </div>
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <div className="flex flex-wrap gap-3">
        <Pulsante type="submit" disabled={salva.isPending}>
          {t('salva')}
        </Pulsante>
        <button type="button" className="min-h-tocco underline" onClick={chiudi}>
          {t('annulla')}
        </button>
      </div>
    </form>
  );
}

/** F-323: prodotto di pulizia della riga con dosaggio, tempo di contatto e risciacquo. */
function ProdottoRiga({
  prodotto: p,
}: {
  prodotto: NonNullable<Contaminazione['prodottoPulizia']>;
}) {
  const { t } = useTranslation('contaminazione');
  const dettagli: string[] = [
    p.dosaggio ? t('dosaggio', { valore: p.dosaggio }) : null,
    p.tempoContattoMinuti === null ? null : t('contatto', { count: p.tempoContattoMinuti }),
    p.risciacquo === null ? null : p.risciacquo ? t('risciacquoSi') : t('risciacquoNo'),
  ].filter((x) => x !== null);
  return (
    <p className="text-sm">
      {t('prodotto', { nome: p.nome })}
      {p.attivo ? '' : ` ${t('prodottoDisattivato')}`}
      {dettagli.length > 0 ? ` — ${dettagli.join(', ')}` : ''}
    </p>
  );
}
