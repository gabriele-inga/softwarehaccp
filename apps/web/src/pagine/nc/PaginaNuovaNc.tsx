import { Avviso, ContenitorePagina, IntestazionePagina, Pulsante, Scheda } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { leggiBozza, togliBozza, useBozzaLocale, useChiaveBozza } from '../../api/bozza-locale.js';
import { useInvioUnico } from '../../api/invio-unico.js';
import { queryGravita, useApriNc } from '../../api/nc.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { InviaModulo } from '../accesso/comune.js';
import { AreaTesto, SceltaGravita } from './campi.js';

const rotta = getRouteApi('/t/$tenantId/nc/nuova');

/** F-401: quello che si sta scrivendo, con l'id della NC deciso qui (stesso id nei tentativi). */
const schemaBozza = z.object({
  id: z.uuid(),
  titolo: z.string(),
  descrizione: z.string(),
  azione: z.string(),
  gravitaId: z.string(),
});

function Modulo({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('nc');
  const navigate = useNavigate();
  const apri = useApriNc(tenantId, sedeId);
  const gravita = useQuery(queryGravita(tenantId));
  const proposta = rotta.useSearch();
  const invio = useInvioUnico();
  // F-401: la bozza resta su questa scheda (ricarica, «Indietro», nuovo accesso) e per sede.
  const chiaveBozza = useChiaveBozza(tenantId, 'nc-nuova', sedeId);
  const [ripresa, setRipresa] = useState(() => leggiBozza(chiaveBozza, schemaBozza));
  const [id, setId] = useState(() => ripresa?.id ?? crypto.randomUUID());
  const [titolo, setTitolo] = useState(ripresa?.titolo ?? proposta.titolo ?? '');
  const [descrizione, setDescrizione] = useState(
    ripresa?.descrizione ?? proposta.descrizione ?? '',
  );
  const [azione, setAzione] = useState(ripresa?.azione ?? '');
  const [gravitaId, setGravitaId] = useState(ripresa?.gravitaId ?? '');
  const [tentato, setTentato] = useState(false);
  const [aperta, setAperta] = useState(false);
  const scritto = Boolean(titolo.trim() || descrizione.trim() || azione.trim());
  useBozzaLocale(chiaveBozza, { id, titolo, descrizione, azione, gravitaId }, scritto && !aperta);

  function ricomincia() {
    togliBozza(chiaveBozza);
    setRipresa(null);
    setId(crypto.randomUUID());
    setTitolo('');
    setDescrizione('');
    setAzione('');
    setGravitaId('');
    setTentato(false);
    apri.reset();
  }

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!titolo.trim()) return;
    void invio(async () => {
      // Stesso id per i nuovi tentativi (risposta persa, doppio tocco): l'api non crea doppioni.
      const nc = await apri.mutateAsync({
        id,
        titolo: titolo.trim(),
        descrizione: descrizione.trim() || null,
        azioneImmediata: azione.trim() || null,
        gravitaId: gravitaId || null,
      });
      setAperta(true);
      togliBozza(chiaveBozza);
      // «Indietro» dopo l'apertura non ripropone il modulo vuoto: si torna all'elenco.
      void navigate({
        to: '/t/$tenantId/nc/$ncId',
        params: { tenantId, ncId: nc.id },
        replace: true,
      });
    });
  }

  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-4">
      {ripresa ? (
        <Avviso role="status" className="flex-wrap items-center">
          <p className="flex-1">{t('bozzaRipresa')}</p>
          <Pulsante type="button" variante="secondario" onClick={ricomincia}>
            {t('ricomincia')}
          </Pulsante>
        </Avviso>
      ) : null}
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
      {/* F-401: un modulo per sede: cambiando sede si passa alla bozza di quella sede. */}
      {sede ? <Modulo key={sede.id} tenantId={tenantId} sedeId={sede.id} /> : null}
    </ContenitorePagina>
  );
}
