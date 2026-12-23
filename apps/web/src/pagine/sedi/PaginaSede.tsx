import {
  schemaElencoLocali,
  schemaLocale,
  schemaModificaSede,
  schemaSede,
  type DatiSede,
  type Locale,
} from '@haccp/shared';
import {
  Badge,
  ContenitorePagina,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Archive, ArrowDown, ArrowUp, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { ErroreApi } from '../../api/errori.js';
import { chiaviQuery, queryContesto, queryLocali, querySede } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PulsanteAzione } from '../../componenti/elenco/azioni.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import {
  AvvisoOk,
  erroriLocali,
  erroriServer,
  valoriModulo,
  type ErroriCampi,
} from '../accesso/comune.js';
import { CampiSede } from './CampiSede.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/sedi/$sedeId');

/**
 * F-018: dati della sede, archiviazione e locali (aggiunta, ordine, archiviazione). F-270: dati a
 * sinistra e locali a destra, «Nuovo locale» nel pannello.
 */
export function PaginaSede() {
  const { t } = useTranslation('sedi');
  const { tenantId, sedeId } = rotta.useParams();
  const queryClient = useQueryClient();
  const base = `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}`;
  const sede = useQuery(querySede(tenantId, sedeId));
  const locali = useQuery(queryLocali(tenantId, sedeId));
  const contesto = useQuery(queryContesto(tenantId));
  const [campi, setCampi] = useState<ErroriCampi>({});
  const [nuovo, setNuovo] = useState<string | null>(null);
  const [tentato, setTentato] = useState(false);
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
      setNuovo(null);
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
  // F-411: il nome già usato nella sede si segnala accanto al campo.
  const localeDoppio =
    aggiungi.error instanceof ErroreApi && aggiungi.error.codice === 'NOME_DUPLICATO';
  const errore = salva.error ?? archivio.error ?? ordina.error ?? archiviaLocale.error;

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={s.nome}
        accessori={s.archiviata ? <Badge tono="neutro">{t('archiviata')}</Badge> : null}
        sottotitolo={modificabile ? undefined : t('soloLettura')}
        indietro={
          <Indietro
            nome={t('torna')}
            collegamento={<Link to="/t/$tenantId/impostazioni/sedi" params={{ tenantId }} />}
          />
        }
      />
      {salva.isSuccess ? <AvvisoOk>{t('salvata')}</AvvisoOk> : null}
      {errore ? <AvvisoErrore errore={errore} /> : null}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_26rem]">
        <Scheda>
          <form noValidate aria-label={t('dati')} onSubmit={invia} className="flex flex-col gap-5">
            <CampiSede
              errori={{ ...erroriServer(salva.error), ...campi }}
              valori={s}
              disabilitati={!modificabile}
            />
            {modificabile ? (
              <Pulsante
                type="submit"
                className="md:self-end"
                disabled={salva.isPending}
                aria-busy={salva.isPending}
              >
                {salva.isPending ? t('inCorso') : t('salva')}
              </Pulsante>
            ) : null}
          </form>
        </Scheda>

        <div className="flex flex-col gap-4">
          <Scheda>
            <section aria-label={t('locali')} className="flex flex-col gap-3">
              <IntestazioneScheda
                titolo={t('locali')}
                azioni={
                  modificabile ? (
                    <Pulsante
                      variante="secondario"
                      onClick={() => {
                        aggiungi.reset();
                        setTentato(false);
                        setNuovo('');
                      }}
                    >
                      <Plus aria-hidden="true" className="size-4" />
                      {t('nuovoLocaleBreve')}
                    </Pulsante>
                  ) : null
                }
              />
              {locali.data && elenco.length === 0 ? (
                <p className="text-neutro-600">{t('nessunLocale')}</p>
              ) : null}
              <ol className="-mx-4 flex flex-col divide-y divide-primario/10 empty:hidden">
                {elenco.map((l, i) => (
                  <li key={l.id} className="flex min-h-tocco items-center py-0.5 pr-2 pl-4">
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{l.nome}</span>
                    {modificabile ? (
                      <span className="flex shrink-0">
                        <PulsanteAzione
                          azione={{
                            id: 'su',
                            Icona: ArrowUp,
                            etichetta: t('sposta_su', { nome: l.nome }),
                            disattivata: i === 0 || ordina.isPending,
                            onScegli: () => {
                              sposta(i, -1);
                            },
                          }}
                        />
                        <PulsanteAzione
                          azione={{
                            id: 'giu',
                            Icona: ArrowDown,
                            etichetta: t('sposta_giu', { nome: l.nome }),
                            disattivata: i === elenco.length - 1 || ordina.isPending,
                            onScegli: () => {
                              sposta(i, 1);
                            },
                          }}
                        />
                        <PulsanteAzione
                          azione={{
                            id: 'archivia',
                            Icona: Archive,
                            etichetta: t('archiviaLocale', { nome: l.nome }),
                            disattivata: archiviaLocale.isPending,
                            onScegli: () => {
                              archiviaLocale.mutate(l.id);
                            },
                          }}
                        />
                      </span>
                    ) : null}
                  </li>
                ))}
              </ol>
            </section>
          </Scheda>
          {modificabile ? (
            <Scheda className="items-start">
              <IntestazioneScheda titolo={t('archivio')} descrizione={t('notaArchivio')} />
              <Pulsante
                variante="secondario"
                disabled={archivio.isPending}
                onClick={() => {
                  archivio.mutate(s.archiviata ? 'ripristina' : 'archivia');
                }}
              >
                {s.archiviata ? t('ripristina') : t('archivia')}
              </Pulsante>
            </Scheda>
          ) : null}
        </div>
      </div>
      {nuovo === null ? null : (
        <PannelloModulo
          titolo={t('nuovoLocaleBreve')}
          descrizione={s.nome}
          onChiudi={() => {
            setNuovo(null);
          }}
          onInvia={() => {
            setTentato(true);
            if (nuovo.trim()) aggiungi.mutate(nuovo.trim());
          }}
          azione={t('aggiungiLocale')}
          azioneInCorso={t('inCorso')}
          inCorso={aggiungi.isPending}
          avviso={aggiungi.error && !localeDoppio ? <AvvisoErrore errore={aggiungi.error} /> : null}
        >
          <Campo
            etichetta={t('nuovoLocale')}
            aiuto={t('aiutoLocale')}
            name="nuovoLocale"
            data-autofocus=""
            value={nuovo}
            errori={
              tentato && !nuovo.trim()
                ? [t('localeObbligatorio')]
                : localeDoppio
                  ? [t('localeDoppio')]
                  : undefined
            }
            onChange={(e) => {
              setNuovo(e.currentTarget.value);
              if (localeDoppio) aggiungi.reset();
            }}
          />
        </PannelloModulo>
      )}
    </ContenitorePagina>
  );
}
