import { ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import type { Riferimento } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import {
  queryRiferimenti,
  useEliminaRiferimento,
  useSalvaRiferimento,
} from '../../api/riferimenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/riferimenti');

function Modulo({
  tenantId,
  riferimento,
  onFine,
}: {
  tenantId: string;
  riferimento?: Riferimento;
  onFine?: () => void;
}) {
  const { t } = useTranslation('riferimenti');
  const salva = useSalvaRiferimento(tenantId);
  const [titolo, setTitolo] = useState(riferimento?.titolo ?? '');
  const [estremi, setEstremi] = useState(riferimento?.estremi ?? '');
  const [articolo, setArticolo] = useState(riferimento?.articolo ?? '');
  const [url, setUrl] = useState(riferimento?.url ?? '');
  const [note, setNote] = useState(riferimento?.note ?? '');
  const [tentato, setTentato] = useState(false);
  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!titolo.trim()) return;
    salva.mutate(
      {
        ...(riferimento ? { id: riferimento.id } : {}),
        titolo: titolo.trim(),
        estremi,
        articolo,
        url,
        note,
      },
      {
        onSuccess: () => {
          if (!riferimento) {
            setTitolo('');
            setEstremi('');
            setArticolo('');
            setUrl('');
            setNote('');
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
      aria-label={riferimento ? t('modificaDi', { titolo: riferimento.titolo }) : t('nuovo')}
      className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
    >
      <Campo
        etichetta={t('titoloCampo')}
        value={titolo}
        maxLength={200}
        errori={tentato && !titolo.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setTitolo(e.target.value);
        }}
      />
      <Campo
        etichetta={t('estremi')}
        value={estremi}
        maxLength={200}
        onChange={(e) => {
          setEstremi(e.target.value);
        }}
      />
      <Campo
        etichetta={t('articolo')}
        value={articolo}
        maxLength={100}
        onChange={(e) => {
          setArticolo(e.target.value);
        }}
      />
      <Campo
        etichetta={t('url')}
        type="url"
        value={url}
        maxLength={500}
        onChange={(e) => {
          setUrl(e.target.value);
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
        testo={riferimento ? t('salva') : t('aggiungi')}
        testoInCorso={t('salvataggio')}
      />
      {riferimento ? (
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

/** F-065: catalogo dei riferimenti normativi dell'azienda, vuoto finché il consulente non li inserisce. */
export function PaginaRiferimenti() {
  const { t } = useTranslation('riferimenti');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery(queryRiferimenti(tenantId));
  const elimina = useEliminaRiferimento(tenantId);
  const [inModifica, setInModifica] = useState<string | null>(null);
  const [daEliminare, setDaEliminare] = useState<string | null>(null);
  const livello = contesto.data?.permessi.piano.livello;
  const scrittura = livello === 'scrittura' || livello === 'gestione';
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={t('spiegazione')} />
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.isSuccess && elenco.data.riferimenti.length === 0 ? (
        <p className="text-neutro-600">{t('nessuno')}</p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {elenco.data?.riferimenti.map((r) =>
          inModifica === r.id ? (
            <li key={r.id}>
              <Modulo
                tenantId={tenantId}
                riferimento={r}
                onFine={() => {
                  setInModifica(null);
                }}
              />
            </li>
          ) : (
            <li
              key={r.id}
              className="flex flex-col gap-1 rounded-lg bg-superficie shadow-scheda p-4"
            >
              <span className="font-medium">{r.titolo}</span>
              {r.estremi || r.articolo ? (
                <span className="text-sm">
                  {[r.estremi, r.articolo].filter(Boolean).join(' · ')}
                </span>
              ) : null}
              {r.url ? (
                <a
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-medium text-accento underline"
                >
                  {r.url}
                </a>
              ) : null}
              {r.note ? <span className="text-sm text-neutro-600">{r.note}</span> : null}
              {scrittura ? (
                <span className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    className="min-h-tocco font-medium text-accento underline"
                    aria-label={t('modificaDi', { titolo: r.titolo })}
                    onClick={() => {
                      setInModifica(r.id);
                    }}
                  >
                    {t('modifica')}
                  </button>
                  {daEliminare === r.id ? (
                    <button
                      type="button"
                      className="min-h-tocco font-semibold text-tono-critico underline"
                      onClick={() => {
                        elimina.mutate(r.id);
                        setDaEliminare(null);
                      }}
                    >
                      {t('confermaElimina', { titolo: r.titolo })}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="min-h-tocco font-medium text-accento underline"
                      aria-label={t('eliminaDi', { titolo: r.titolo })}
                      onClick={() => {
                        setDaEliminare(r.id);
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
      {elimina.error ? <AvvisoErrore errore={elimina.error} /> : null}
      {scrittura ? (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-titolo-sezione">{t('nuovo')}</h2>
          <Modulo tenantId={tenantId} />
        </section>
      ) : null}
    </ContenitorePagina>
  );
}
