import { z } from 'zod';
import { Avviso, ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { PERCORSO_ACCESSO } from '../../accesso.js';
import { api } from '../../api/client.js';
import { ErroreApi } from '../../api/errori.js';
import { querySessione } from '../../api/query.js';
import { scegliSede } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ultimaAzienda } from '../../navigazione.js';
import { AiutoSigla } from '../../componenti/AiutoSigla.js';

const rotta = getRouteApi('/qr/$token');
const schemaQr = z.object({
  sedeId: z.uuid(),
  puntoId: z.uuid().nullable(),
  /** F-047: QR della scheda di un'attrezzatura. */
  attrezzaturaId: z.uuid().nullable().optional(),
  nome: z.string(),
});

/**
 * F-036: link del QR di un punto (o, F-047, di un'attrezzatura). F-170: `/qr/<token>`, aperto
 * anche dalla fotocamera del telefono (senza sessione: accesso e poi ritorno qui). Il token si cerca
 * nelle aziende dell'utente (prima l'ultima usata); trovato ⇒ si apre il form di compilazione sulla
 * sede del punto, altrimenti un avviso.
 */
export function PaginaQr() {
  const { t } = useTranslation('qr');
  const { token } = rotta.useParams();
  const navigate = useNavigate();
  const sessione = useQuery(querySessione);
  const aziende = (sessione.data?.membership ?? []).map((m) => m.tenantId);
  const preferita = ultimaAzienda();
  const ordine = [...aziende].sort((a, b) => (a === preferita ? -1 : b === preferita ? 1 : 0));
  const risolto = useQuery({
    queryKey: ['qr', token, ordine],
    enabled: sessione.isSuccess && sessione.data !== null,
    retry: false,
    queryFn: async ({ signal }) => {
      for (const tenantId of ordine) {
        try {
          const r = await api.get(
            `/t/${encodeURIComponent(tenantId)}/qr/${encodeURIComponent(token)}`,
            schemaQr,
            signal,
          );
          return { tenantId, ...r };
        } catch (e) {
          if (!(e instanceof ErroreApi) || (e.stato !== 404 && e.stato !== 403)) throw e;
        }
      }
      return null;
    },
  });
  const trovato = risolto.data;
  // Senza sessione: accesso e poi di nuovo qui.
  const senzaSessione = sessione.isSuccess && !sessione.isFetching && sessione.data === null;
  useEffect(() => {
    if (senzaSessione)
      void navigate({ to: PERCORSO_ACCESSO, search: { ritorno: `/qr/${token}` }, replace: true });
  }, [senzaSessione, navigate, token]);
  useEffect(() => {
    if (!trovato) return;
    scegliSede(trovato.tenantId, trovato.sedeId);
    if (trovato.attrezzaturaId) {
      void navigate({
        to: '/t/$tenantId/attrezzature/$sedeId/$attrezzaturaId',
        params: {
          tenantId: trovato.tenantId,
          sedeId: trovato.sedeId,
          attrezzaturaId: trovato.attrezzaturaId,
        },
        replace: true,
      });
      return;
    }
    if (!trovato.puntoId) return;
    void navigate({
      to: '/t/$tenantId/compila/$puntoId',
      params: { tenantId: trovato.tenantId, puntoId: trovato.puntoId },
      replace: true,
    });
  }, [trovato, navigate]);

  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} accessori={<AiutoSigla sigla="QR" />} />
      {risolto.error ? <AvvisoErrore errore={risolto.error} /> : null}
      {risolto.isSuccess && trovato === null ? (
        <>
          <Avviso tono="attenzione">{t('nonValido')}</Avviso>
          <Link to="/" className="min-h-tocco content-center font-medium text-accento underline">
            {t('home')}
          </Link>
        </>
      ) : (
        <p role="status">{t('apertura')}</p>
      )}
    </ContenitorePagina>
  );
}
