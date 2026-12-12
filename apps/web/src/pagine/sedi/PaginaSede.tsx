import {
  schemaElencoLocali,
  schemaLocale,
  schemaModificaSede,
  schemaSede,
  type DatiSede,
  type Locale,
} from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { ArrowDown, ArrowUp, Archive } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { chiaviQuery, queryContesto, queryLocali, querySede } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import {
  AvvisoOk,
  erroriLocali,
  erroriServer,
  InviaModulo,
  valoriModulo,
  type ErroriCampi,
} from '../accesso/comune.js';
import { CampiSede } from './CampiSede.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/sedi/$sedeId');

const pulsanteIcona =
  'flex size-12 items-center justify-center rounded-lg bg-superficie shadow-pulsante hover:bg-superficie-tenue disabled:opacity-40';

/** F-018: dati della sede, archiviazione e locali (aggiunta, ordine, archiviazione). */
export function PaginaSede() {
  const { t } = useTranslation('sedi');
  const { tenantId, sedeId } = rotta.useParams();
  const queryClient = useQueryClient();
  const base = `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}`;
  const sede = useQuery(querySede(tenantId, sedeId));
  const locali = useQuery(queryLocali(tenantId, sedeId));
  const contesto = useQuery(queryContesto(tenantId));
  const [campi, setCampi] = useState<ErroriCampi>({});
  const [nuovo, setNuovo] = useState('');
  const modificabile = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.anagrafica.livello ?? 'nessuno',
  );

  const aggiornaSedi = () =>
    queryClient.invalidateQueries({ queryKey: chiaviQuery.sedi(tenantId) });
  const salva = useMutation({
    mutationFn: (dati: Partial<DatiSede>) => api.patch(base, dati, schemaSede),
    onSuccess: aggiornaSedi,
  });
  const archivio = useMutation({
    mutationFn: (azione: 'archivia' | 'ripristina') =>
      api.post(`${base}/${azione}`, undefined, schemaSede),
    onSuccess: aggiornaSedi,
  });
  const aggiornaLocali = (dati: { locali: Locale[] } | Locale) =>
    'locali' in dati
      ? queryClient.setQueryData(chiaviQuery.locali(tenantId, sedeId), dati)
      : queryClient.invalidateQueries({ queryKey: chiaviQuery.locali(tenantId, sedeId) });
  const aggiungi = useMutation({
    mutationFn: (nome: string) => api.post(`${base}/locali`, { nome }, schemaLocale),
    onSuccess: async (l) => {
      setNuovo('');
      await aggiornaLocali(l);
    },
  });
  const ordina = useMutation({
    mutationFn: (ids: string[]) => api.put(`${base}/locali/ordine`, { ids }, schemaElencoLocali),
    onSuccess: aggiornaLocali,
  });
  const archiviaLocale = useMutation({
    mutationFn: (id: string) =>
      api.patch(`${base}/locali/${encodeURIComponent(id)}`, { archiviato: true }, schemaLocale),
    onSuccess: aggiornaLocali,
  });

  if (sede.error) return <AvvisoErrore errore={sede.error} />;
  if (!sede.data) return <p role="status">{t('inCorso')}</p>;
  const s = sede.data;
  const elenco = locali.data?.locali ?? [];

  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const valori = valoriModulo(e.currentTarget);
    if (schemaModificaSede.safeParse(valori).success) {
      setCampi({});
      salva.mutate(valori);
    } else {
      setCampi(erroriLocali(schemaModificaSede, valori) as ErroriCampi);
    }
  }

  const sposta = (i: number, delta: number) => {
    const ids = elenco.map((l) => l.id);
    const [preso] = ids.splice(i, 1);
    if (preso) ids.splice(i + delta, 0, preso);
    ordina.mutate(ids);
  };
  const errore =
    salva.error ?? archivio.error ?? aggiungi.error ?? ordina.error ?? archiviaLocale.error;

  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={
          <>
            {s.nome}
            {s.archiviata ? (
              <span className="text-base font-normal text-neutro-600"> · {t('archiviata')}</span>
            ) : null}
          </>
        }
      />
      {modificabile ? null : <p>{t('soloLettura')}</p>}
      {salva.isSuccess ? <AvvisoOk>{t('salvata')}</AvvisoOk> : null}
      {errore ? <AvvisoErrore errore={errore} /> : null}
      <form
        noValidate
        onSubmit={invia}
        className="flex flex-col gap-4 rounded-lg bg-superficie p-4 shadow-scheda"
      >
        <CampiSede
          errori={{ ...erroriServer(salva.error), ...campi }}
          valori={s}
          disabilitati={!modificabile}
        />
        {modificabile ? (
          <InviaModulo inCorso={salva.isPending} testo={t('salva')} testoInCorso={t('inCorso')} />
        ) : null}
      </form>

      <section
        className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
        aria-labelledby="titolo-locali"
      >
        <h2 id="titolo-locali" className="text-titolo-sezione">
          {t('locali')}
        </h2>
        {locali.data && elenco.length === 0 ? (
          <p className="text-neutro-600">{t('nessunLocale')}</p>
        ) : null}
        <ol className="-mx-4 flex flex-col divide-y divide-bordo border-y border-bordo empty:hidden">
          {elenco.map((l, i) => (
            <li key={l.id} className="flex min-h-tocco items-center gap-2 py-1 pr-2 pl-4">
              <span className="min-w-0 flex-1 truncate">{l.nome}</span>
              {modificabile ? (
                <>
                  <button
                    type="button"
                    className={pulsanteIcona}
                    aria-label={t('sposta_su', { nome: l.nome })}
                    disabled={i === 0 || ordina.isPending}
                    onClick={() => {
                      sposta(i, -1);
                    }}
                  >
                    <ArrowUp aria-hidden="true" className="size-5" />
                  </button>
                  <button
                    type="button"
                    className={pulsanteIcona}
                    aria-label={t('sposta_giu', { nome: l.nome })}
                    disabled={i === elenco.length - 1 || ordina.isPending}
                    onClick={() => {
                      sposta(i, 1);
                    }}
                  >
                    <ArrowDown aria-hidden="true" className="size-5" />
                  </button>
                  <button
                    type="button"
                    className={pulsanteIcona}
                    aria-label={t('archiviaLocale', { nome: l.nome })}
                    disabled={archiviaLocale.isPending}
                    onClick={() => {
                      archiviaLocale.mutate(l.id);
                    }}
                  >
                    <Archive aria-hidden="true" className="size-5" />
                  </button>
                </>
              ) : null}
            </li>
          ))}
        </ol>
        {modificabile ? (
          <form
            noValidate
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (nuovo.trim()) aggiungi.mutate(nuovo.trim());
            }}
          >
            <Campo
              className="flex-1"
              etichetta={t('nuovoLocale')}
              name="nuovoLocale"
              value={nuovo}
              onChange={(e) => {
                setNuovo(e.currentTarget.value);
              }}
            />
            <Pulsante type="submit" disabled={aggiungi.isPending || !nuovo.trim()}>
              {t('aggiungiLocale')}
            </Pulsante>
          </form>
        ) : null}
      </section>

      {modificabile ? (
        <section className="flex flex-col items-start gap-2">
          <p className="text-sm text-neutro-600">{t('notaArchivio')}</p>
          <Pulsante
            variante="secondario"
            disabled={archivio.isPending}
            onClick={() => {
              archivio.mutate(s.archiviata ? 'ripristina' : 'archivia');
            }}
          >
            {s.archiviata ? t('ripristina') : t('archivia')}
          </Pulsante>
        </section>
      ) : null}
    </ContenitorePagina>
  );
}
