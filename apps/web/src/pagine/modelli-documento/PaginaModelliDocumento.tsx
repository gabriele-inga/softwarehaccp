import type { ModelloDocumento } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryModelliDocumento, useModelliDocumento } from '../../api/modelli-documento.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/documenti/modelli');

function Voce({
  tenantId,
  m,
  scrive,
  onCopia,
  inCorso,
}: {
  tenantId: string;
  m: ModelloDocumento;
  scrive: boolean;
  onCopia: () => void;
  inCorso: boolean;
}) {
  const { t } = useTranslation('modelliDocumento');
  return (
    <li className="flex flex-col gap-2 rounded-lg bg-white p-4">
      <span className="font-medium">{m.titolo}</span>
      {m.descrizione ? <span className="text-sm text-neutro-700">{m.descrizione}</span> : null}
      {m.attivo ? null : <span className="text-sm text-neutro-700">{t('disattivato')}</span>}
      <span className="flex flex-wrap gap-4">
        <Link
          to="/t/$tenantId/documenti/modelli/$modelloId"
          params={{ tenantId, modelloId: m.id }}
          aria-label={t('apriDi', { titolo: m.titolo })}
          className="flex min-h-tocco items-center underline"
        >
          {t('apri')}
        </Link>
        {scrive && m.origine === 'piattaforma' ? (
          <button
            type="button"
            className="min-h-tocco underline"
            disabled={inCorso}
            aria-label={t('usaComeBaseDi', { titolo: m.titolo })}
            onClick={onCopia}
          >
            {t('usaComeBase')}
          </button>
        ) : null}
      </span>
    </li>
  );
}

/** F-164: modelli di documento della piattaforma (esempi) e dell'azienda. */
export function PaginaModelliDocumento() {
  const { t } = useTranslation('modelliDocumento');
  const { tenantId } = rotta.useParams();
  const navigate = useNavigate();
  const contesto = useQuery(queryContesto(tenantId));
  const [tutti, setTutti] = useState(false);
  const modelli = useQuery(queryModelliDocumento(tenantId, tutti));
  const op = useModelliDocumento(tenantId);
  const [titolo, setTitolo] = useState('');
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.documenti.livello ?? 'nessuno',
  );
  const apri = (m: ModelloDocumento) =>
    void navigate({
      to: '/t/$tenantId/documenti/modelli/$modelloId',
      params: { tenantId, modelloId: m.id },
    });
  function crea(e: FormEvent) {
    e.preventDefault();
    if (!titolo.trim()) return;
    op.crea.mutate(
      { titolo: titolo.trim(), sezioni: [{ titolo: t('sezioneNuova'), campi: [] }] },
      { onSuccess: apri },
    );
  }
  const piattaforma = modelli.data?.modelli.filter((m) => m.origine === 'piattaforma') ?? [];
  const azienda = modelli.data?.modelli.filter((m) => m.origine === 'azienda') ?? [];
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <h1 className="text-2xl font-bold">{t('titolo')}</h1>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      {modelli.error ? <AvvisoErrore errore={modelli.error} /> : null}
      {op.copia.error ? <AvvisoErrore errore={op.copia.error} /> : null}
      <section className="flex flex-col gap-2" aria-labelledby="modelli-azienda">
        <h2 id="modelli-azienda" className="text-lg font-semibold">
          {t('azienda')}
        </h2>
        <label className="flex min-h-tocco items-center gap-3">
          <input
            type="checkbox"
            className="size-5"
            checked={tutti}
            onChange={(e) => {
              setTutti(e.target.checked);
            }}
          />
          <span>{t('mostraDisattivati')}</span>
        </label>
        {modelli.data && azienda.length === 0 ? <p>{t('nessuno')}</p> : null}
        <ul className="flex flex-col gap-2">
          {azienda.map((m) => (
            <Voce
              key={m.id}
              tenantId={tenantId}
              m={m}
              scrive={scrive}
              inCorso={false}
              onCopia={() => undefined}
            />
          ))}
        </ul>
        {scrive ? (
          <form
            noValidate
            onSubmit={crea}
            className="flex flex-col gap-3 rounded-lg bg-white p-4"
            aria-labelledby="titolo-nuovo-modello"
          >
            <h3 id="titolo-nuovo-modello" className="font-semibold">
              {t('nuovo')}
            </h3>
            <Campo
              etichetta={t('nuovoTitolo')}
              value={titolo}
              maxLength={200}
              onChange={(e) => {
                setTitolo(e.target.value);
              }}
            />
            {op.crea.error ? <AvvisoErrore errore={op.crea.error} /> : null}
            <InviaModulo
              inCorso={op.crea.isPending}
              testo={t('crea')}
              testoInCorso={t('salvataggio')}
            />
          </form>
        ) : null}
      </section>
      <section className="flex flex-col gap-2" aria-labelledby="modelli-piattaforma">
        <h2 id="modelli-piattaforma" className="text-lg font-semibold">
          {t('piattaforma')}
        </h2>
        <ul className="flex flex-col gap-2">
          {piattaforma.map((m) => (
            <Voce
              key={m.id}
              tenantId={tenantId}
              m={m}
              scrive={scrive}
              inCorso={op.copia.isPending}
              onCopia={() => {
                op.copia.mutate(m.id, { onSuccess: apri });
              }}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}
