import { schemaElencoPunti } from '@haccp/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { caricaFile } from '../../api/file.js';
import { queryPlanimetria, useImpostaPlanimetria } from '../../api/infestanti.js';
import {
  chiaviQuery,
  queryContesto,
  queryLocali,
  queryModelli,
  queryPunti,
} from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { InviaModulo } from '../accesso/comune.js';
import { StatoPunto } from '../punti/StatoPunto.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/infestanti');
const classeCampo = 'min-h-tocco w-full rounded-md border border-neutro-300 bg-white px-3';
const bottone =
  'flex min-h-tocco cursor-pointer items-center gap-2 self-start rounded-lg border border-neutro-300 bg-white px-4 font-medium hover:bg-neutro-100';

function Planimetria({
  tenantId,
  sedeId,
  gestione,
}: {
  tenantId: string;
  sedeId: string;
  gestione: boolean;
}) {
  const { t } = useTranslation('infestanti');
  const id = useId();
  const planimetria = useQuery(queryPlanimetria(tenantId, sedeId));
  const imposta = useImpostaPlanimetria(tenantId, sedeId);
  const [caricamento, setCaricamento] = useState(false);
  const [errore, setErrore] = useState<unknown>(null);

  async function carica(file: File | undefined) {
    if (!file) return;
    setErrore(null);
    setCaricamento(true);
    try {
      // File di configurazione: chi compila la vede tramite l'URL firmato della planimetria.
      const f = await caricaFile(tenantId, file, { funzionalita: 'config_registri', sedeId });
      await imposta.mutateAsync(f.id);
    } catch (e) {
      setErrore(e);
    } finally {
      setCaricamento(false);
    }
  }

  const fileId = planimetria.data?.fileId ?? null;
  return (
    <section className="flex flex-col gap-3 rounded-lg bg-white p-4" aria-labelledby={id}>
      <h2 id={id} className="text-lg font-semibold">
        {t('planimetria')}
      </h2>
      {planimetria.error ? <AvvisoErrore errore={planimetria.error} /> : null}
      {planimetria.data?.url ? (
        <a href={planimetria.data.url} target="_blank" rel="noreferrer">
          <img
            src={planimetria.data.url}
            alt={t('planimetriaAlt')}
            className="max-h-96 w-full rounded-md border border-neutro-300 object-contain"
          />
        </a>
      ) : null}
      {planimetria.isSuccess && !fileId ? <p>{t('nessunaPlanimetria')}</p> : null}
      {errore ? <AvvisoErrore errore={errore} /> : null}
      {caricamento ? <p role="status">{t('caricamento')}</p> : null}
      {gestione ? (
        <div className="flex flex-wrap gap-2">
          <label htmlFor={`${id}-file`} className={bottone}>
            {fileId ? t('sostituisci') : t('carica')}
          </label>
          <input
            id={`${id}-file`}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={caricamento}
            onChange={(e) => {
              void carica(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {fileId ? (
            <button
              type="button"
              className="min-h-tocco px-2 underline"
              onClick={() => {
                imposta.mutate(null);
              }}
            >
              {t('togli')}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function NuovePostazioni({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('infestanti');
  const id = useId();
  const queryClient = useQueryClient();
  const locali = useQuery(queryLocali(tenantId, sedeId));
  const [righe, setRighe] = useState('');
  const [localeId, setLocaleId] = useState('');
  const crea = useMutation({
    mutationFn: (nomi: string[]) =>
      api.post(
        `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/punti-controllo/guidata`,
        {
          template: 'infestanti',
          apparecchi: nomi.map((nome) => ({ nome, localeId: localeId || null })),
        },
        schemaElencoPunti,
      ),
    onSuccess: async () => {
      setRighe('');
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.punti(tenantId, sedeId) });
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.modelli(tenantId) });
    },
  });

  function invia(e: FormEvent) {
    e.preventDefault();
    const nomi = righe
      .split('\n')
      .map((r) => r.trim())
      .filter(Boolean);
    if (nomi.length > 0) crea.mutate(nomi);
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby={`${id}-titolo`}>
      <h2 id={`${id}-titolo`} className="text-lg font-semibold">
        {t('aggiungi')}
      </h2>
      {crea.error ? <AvvisoErrore errore={crea.error} /> : null}
      <form noValidate onSubmit={invia} className="flex flex-col gap-4 rounded-lg bg-white p-4">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-nomi`} className="font-medium">
            {t('nomi')}
          </label>
          <textarea
            id={`${id}-nomi`}
            rows={4}
            value={righe}
            onChange={(e) => {
              setRighe(e.currentTarget.value);
            }}
            aria-describedby={`${id}-aiuto`}
            className="w-full rounded-md border border-neutro-300 bg-white px-3 py-2"
          />
          <p id={`${id}-aiuto`} className="text-sm text-neutro-700">
            {t('aiutoNomi')}
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-locale`} className="font-medium">
            {t('locale')}
          </label>
          <select
            id={`${id}-locale`}
            className={classeCampo}
            value={localeId}
            onChange={(e) => {
              setLocaleId(e.target.value);
            }}
          >
            <option value="">{t('nessunLocale')}</option>
            {locali.data?.locali.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nome}
              </option>
            ))}
          </select>
        </div>
        <InviaModulo inCorso={crea.isPending} testo={t('crea')} testoInCorso={t('inCorso')} />
      </form>
    </section>
  );
}

/** F-042: postazioni del controllo infestanti della sede e planimetria. */
export function PaginaInfestanti() {
  const { t } = useTranslation('infestanti');
  const { tenantId } = rotta.useParams();
  const { sede, caricate } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const modelli = useQuery(queryModelli(tenantId));
  const punti = useQuery({ ...queryPunti(tenantId, sede?.id ?? ''), enabled: Boolean(sede) });
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';
  const modelliInfestanti = new Set(
    (modelli.data?.modelli ?? []).filter((m) => m.template === 'infestanti').map((m) => m.id),
  );
  const postazioni = (punti.data?.punti ?? []).filter((p) => modelliInfestanti.has(p.modelloId));

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{t('titolo')}</h1>
        {sede ? <p className="text-neutro-700">{sede.nome}</p> : null}
      </header>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      {caricate && !sede ? <p>{t('nessunaSede')}</p> : null}
      {sede ? <Planimetria tenantId={tenantId} sedeId={sede.id} gestione={gestione} /> : null}
      <h2 className="text-lg font-semibold">{t('postazioni')}</h2>
      {punti.error ? <AvvisoErrore errore={punti.error} /> : null}
      {punti.isSuccess && modelli.isSuccess && postazioni.length === 0 ? (
        <p>{t('nessunaPostazione')}</p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {postazioni.map((p) => (
          <li key={p.id}>
            <Link
              to="/t/$tenantId/impostazioni/punti-controllo/$sedeId/$puntoId"
              params={{ tenantId, sedeId: p.sedeId, puntoId: p.id }}
              className="flex min-h-tocco items-center justify-between gap-3 rounded-lg bg-white px-4 py-2 hover:bg-neutro-100"
            >
              <span className="flex flex-col gap-1">
                <span className="font-medium">{p.nome}</span>
                <StatoPunto punto={p} />
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
            </Link>
          </li>
        ))}
      </ul>
      {gestione && sede ? <NuovePostazioni tenantId={tenantId} sedeId={sede.id} /> : null}
    </div>
  );
}
