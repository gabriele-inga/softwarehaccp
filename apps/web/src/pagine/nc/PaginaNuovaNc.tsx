import { ContenitorePagina, IntestazionePagina, Scheda } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryGravita, useApriNc } from '../../api/nc.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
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
      <div className="grid gap-4 *:min-w-0 lg:grid-cols-2">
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
            <AreaTesto
              etichetta={t('campi.azioneImmediata')}
              valore={azione}
              onValore={setAzione}
            />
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
      </div>
      {apri.error ? <AvvisoErrore errore={apri.error} /> : null}
      <div className="md:min-w-56 md:self-end">
        <InviaModulo inCorso={apri.isPending} testo={t('apriNc')} testoInCorso={t('salvataggio')} />
      </div>
    </form>
  );
}

/**
 * F-051: apertura manuale di una non conformità nella sede corrente. Resta una pagina: ci si arriva
 * anche dalla tracciabilità, con titolo e descrizione già proposti nell'indirizzo. F-270: le due
 * sezioni (che cosa è successo, che cosa è stato fatto subito) sono affiancate da 1024 px.
 */
export function PaginaNuovaNc() {
  const { t } = useTranslation('nc');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('nuova')}
        sottotitolo={sede?.nome}
        indietro={
          <Indietro
            nome={t('tornaElenco')}
            collegamento={<Link to="/t/$tenantId/nc" params={{ tenantId }} />}
          />
        }
      />
      {sede ? <Modulo tenantId={tenantId} sedeId={sede.id} /> : null}
    </ContenitorePagina>
  );
}
