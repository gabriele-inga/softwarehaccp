import { schemaElencoPunti } from '@haccp/shared';
import {
  Avviso,
  classiControllo,
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Scheda,
} from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { BASE_API } from '../../api/client.js';
import { ChevronRight } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import {
  chiaviQuery,
  queryContesto,
  queryLocali,
  queryPunti,
  queryTemplate,
} from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { InviaModulo } from '../accesso/comune.js';
import { StatoPunto } from './StatoPunto.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/punti-controllo');

/** Aggiunta guidata: un punto per riga, dal template scelto, senza limiti né frequenza. */
function AggiuntaGuidata({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('punti');
  const id = useId();
  const queryClient = useQueryClient();
  const template = useQuery(queryTemplate(tenantId));
  const locali = useQuery(queryLocali(tenantId, sedeId));
  const [righe, setRighe] = useState('');
  const crea = useMutation({
    mutationFn: (dati: {
      template: string;
      apparecchi: { nome: string; localeId: string | null }[];
    }) =>
      api.post(
        `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/punti-controllo/guidata`,
        dati,
        schemaElencoPunti,
      ),
    onSuccess: async () => {
      setRighe('');
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.punti(tenantId, sedeId) });
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.modelli(tenantId) });
    },
  });

  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dati = new FormData(e.currentTarget);
    const nomi = righe
      .split('\n')
      .map((r) => r.trim())
      .filter(Boolean);
    const tipo = String(dati.get('template') ?? '');
    if (nomi.length === 0 || !tipo) return;
    const localeId = String(dati.get('localeId') ?? '') || null;
    crea.mutate({
      template: tipo,
      apparecchi: nomi.map((nome) => ({ nome, localeId })),
    });
  }

  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
      aria-labelledby={`${id}-titolo`}
    >
      <h2 id={`${id}-titolo`} className="text-titolo-sezione">
        {t('aggiungi')}
      </h2>
      {crea.error ? <AvvisoErrore errore={crea.error} /> : null}
      <form noValidate onSubmit={invia} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-template`} className="font-medium">
            {t('template')}
          </label>
          <select id={`${id}-template`} name="template" className={classiControllo()}>
            {template.data?.template.map((x) => (
              <option key={x.codice} value={x.codice}>
                {x.nome}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-apparecchi`} className="font-medium">
            {t('apparecchi')}
          </label>
          <textarea
            id={`${id}-apparecchi`}
            rows={4}
            value={righe}
            onChange={(e) => {
              setRighe(e.currentTarget.value);
            }}
            aria-describedby={`${id}-aiuto`}
            className={`${classiControllo()} py-2`}
          />
          <p id={`${id}-aiuto`} className="text-sm text-neutro-600">
            {t('aiutoApparecchi')}
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-locale`} className="font-medium">
            {t('locale')}
          </label>
          <select id={`${id}-locale`} name="localeId" className={classiControllo()}>
            <option value="">{t('nessunLocale')}</option>
            {locali.data?.locali.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nome}
              </option>
            ))}
          </select>
        </div>
        {/* Finché i template non sono caricati il tipo di registro sarebbe vuoto. */}
        <InviaModulo
          inCorso={crea.isPending || !template.data}
          testo={t('crea')}
          testoInCorso={t('inCorso')}
        />
      </form>
    </section>
  );
}

/** F-137: punti di controllo della sede corrente, con stato della configurazione. */
export function PaginaPunti() {
  const { t } = useTranslation('punti');
  const { t: tQr } = useTranslation('qr');
  const { t: tAnteprima } = useTranslation('anteprima');
  const { tenantId } = rotta.useParams();
  const { sede, caricate } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const punti = useQuery({ ...queryPunti(tenantId, sede?.id ?? ''), enabled: Boolean(sede) });
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';

  return (
    <ContenitorePagina>
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={sede ? t('sede', { nome: sede.nome }) : undefined}
      />
      <Avviso tono="attenzione">{t('avviso')}</Avviso>
      {caricate && !sede ? <p className="text-neutro-600">{t('nessunaSede')}</p> : null}
      {punti.error ? <AvvisoErrore errore={punti.error} /> : null}
      {punti.data?.punti.length === 0 ? <p className="text-neutro-600">{t('nessuno')}</p> : null}
      {sede && (punti.data?.punti.length ?? 0) > 0 ? (
        <ApriFile
          sorgente={sorgenteUrl(
            tAnteprima('nomi.etichetteQr'),
            `${BASE_API}/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sede.id)}/punti-controllo/etichette.pdf`,
          )}
          className="min-h-tocco content-center self-start text-left font-semibold text-accento underline"
        >
          {tQr('etichette')}
        </ApriFile>
      ) : null}
      {(punti.data?.punti.length ?? 0) > 0 ? (
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ElencoRighe>
            {punti.data?.punti.map((p) => (
              <li key={p.id}>
                <Link
                  to="/t/$tenantId/impostazioni/punti-controllo/$sedeId/$puntoId"
                  params={{ tenantId, sedeId: p.sedeId, puntoId: p.id }}
                  className={classiRigaElenco}
                >
                  <span className="flex flex-col gap-1">
                    <span className="font-medium">{p.nome}</span>
                    <StatoPunto punto={p} />
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
                </Link>
              </li>
            ))}
          </ElencoRighe>
        </Scheda>
      ) : null}
      {gestione && sede ? <AggiuntaGuidata tenantId={tenantId} sedeId={sede.id} /> : null}
    </ContenitorePagina>
  );
}
