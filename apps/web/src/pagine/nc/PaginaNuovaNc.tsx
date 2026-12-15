import { ContenitorePagina, IntestazionePagina, Scheda } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryGravita, useApriNc } from '../../api/nc.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';
import { AreaTesto, SceltaGravita } from './campi.js';

const rotta = getRouteApi('/t/$tenantId/nc/nuova');

function Modulo({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('nc');
  const navigate = useNavigate();
  const apri = useApriNc(tenantId, sedeId);
  const gravita = useQuery(queryGravita(tenantId));
  const proposta = rotta.useSearch();
  const [titolo, setTitolo] = useState(proposta.titolo ?? '');
  const [descrizione, setDescrizione] = useState(proposta.descrizione ?? '');
  const [azione, setAzione] = useState('');
  const [gravitaId, setGravitaId] = useState('');
  const [tentato, setTentato] = useState(false);

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!titolo.trim()) return;
    apri.mutate(
      {
        titolo: titolo.trim(),
        descrizione: descrizione.trim() || null,
        azioneImmediata: azione.trim() || null,
        gravitaId: gravitaId || null,
      },
      {
        onSuccess: (nc) => {
          void navigate({ to: '/t/$tenantId/nc/$ncId', params: { tenantId, ncId: nc.id } });
        },
      },
    );
  }

  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-4">
      <Scheda className="gap-4 md:p-5">
        <fieldset className="flex min-w-0 flex-col gap-4">
          <legend className="mb-3 text-titolo-sezione">{t('sezioni.cosa')}</legend>
          <Campo
            etichetta={t('campi.titolo')}
            value={titolo}
            maxLength={200}
            errori={tentato && !titolo.trim() ? [t('obbligatorio')] : undefined}
            onChange={(e) => {
              setTitolo(e.target.value);
            }}
          />
          <AreaTesto
            etichetta={t('campi.descrizione')}
            valore={descrizione}
            onValore={setDescrizione}
          />
        </fieldset>
      </Scheda>
      <Scheda className="gap-4 md:p-5">
        <fieldset className="flex min-w-0 flex-col gap-4">
          <legend className="mb-3 text-titolo-sezione">{t('sezioni.risposta')}</legend>
          <AreaTesto etichetta={t('campi.azioneImmediata')} valore={azione} onValore={setAzione} />
          {gravita.data && gravita.data.gravita.length > 0 ? (
            <div className="sm:max-w-xs">
              <SceltaGravita
                gravita={gravita.data.gravita}
                valore={gravitaId}
                onValore={setGravitaId}
              />
            </div>
          ) : null}
        </fieldset>
      </Scheda>
      {apri.error ? <AvvisoErrore errore={apri.error} /> : null}
      <div className="md:min-w-56 md:self-end">
        <InviaModulo inCorso={apri.isPending} testo={t('apriNc')} testoInCorso={t('salvataggio')} />
      </div>
    </form>
  );
}

/**
 * F-051: apertura manuale di una non conformità nella sede corrente. F-266: resta una colonna da
 * modulo (672 px, non la larghezza piena degli elenchi), con due sezioni: che cosa è successo e
 * che cosa è stato fatto subito.
 */
export function PaginaNuovaNc() {
  const { t } = useTranslation('nc');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={t('nuova')}
        sottotitolo={sede?.nome}
        indietro={
          <Link
            to="/t/$tenantId/nc"
            params={{ tenantId }}
            aria-label={t('tornaElenco')}
            className="flex size-12 shrink-0 items-center justify-center rounded-md text-neutro-700 hover:bg-primario/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      {sede ? <Modulo tenantId={tenantId} sedeId={sede.id} /> : null}
    </ContenitorePagina>
  );
}
