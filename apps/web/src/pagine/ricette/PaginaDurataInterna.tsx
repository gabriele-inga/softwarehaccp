import type { DurataInterna } from '@haccp/shared';
import { interoTra } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante, Scheda } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Printer } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryDurataInterna, useSalvaDurataInterna } from '../../api/etichette-interne.js';
import { queryContesto } from '../../api/query.js';
import { queryRicetta } from '../../api/ricette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';
import { AvvisoOk } from '../accesso/comune.js';
import { useCollegamentiRicetta } from './collegamenti.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/ricette/$ricettaId/etichetta-interna');

/**
 * F-103: durata interna e conservazione delle preparazioni di una ricetta, stampate sulle
 * etichette interne. Le stabilisce l'azienda: nessun valore proposto.
 */
export function PaginaDurataInterna() {
  const { t } = useTranslation('etichetteInterne');
  const { tenantId, ricettaId } = rotta.useParams();
  const ricetta = useQuery(queryRicetta(tenantId, ricettaId));
  const durata = useQuery(queryDurataInterna(tenantId, ricettaId));
  const contesto = useQuery(queryContesto(tenantId));
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.config_registri.livello ?? 'nessuno',
  );
  const errore = ricetta.error ?? durata.error;
  const collegamenti = useCollegamentiRicetta(tenantId);
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('durata.titolo', { nome: ricetta.data?.nome ?? '' })}
        indietro={
          <Indietro
            nome={t('durata.torna')}
            collegamento={<Link to="/t/$tenantId/impostazioni/ricette" params={{ tenantId }} />}
          />
        }
        azioni={
          <AzioniPagina
            azioni={[
              ...(ricetta.data ? collegamenti(ricetta.data).filter((a) => a.id !== 'interna') : []),
              {
                id: 'stampa',
                Icona: Printer,
                etichetta: t('titolo'),
                spiegazione: t('durata.spiegazioneStampa'),
                collegamento: <Link to="/t/$tenantId/etichette-interne" params={{ tenantId }} />,
              },
            ]}
            aiuto={
              <Aiuto argomento={t('titolo')}>
                <p>{t('durata.spiegazione')}</p>
              </Aiuto>
            }
          />
        }
      />
      {errore ? <AvvisoErrore errore={errore} /> : null}
      {durata.data ? (
        <Modulo tenantId={tenantId} ricettaId={ricettaId} d={durata.data} scrive={scrive} />
      ) : null}
    </ContenitorePagina>
  );
}

function Modulo({
  tenantId,
  ricettaId,
  d,
  scrive,
}: {
  tenantId: string;
  ricettaId: string;
  d: DurataInterna;
  scrive: boolean;
}) {
  const { t } = useTranslation('etichetteInterne');
  const salva = useSalvaDurataInterna(tenantId, ricettaId);
  const [giorni, setGiorni] = useState(d.giorni === null ? '' : String(d.giorni));
  const [conservazione, setConservazione] = useState(d.conservazione ?? '');
  const [nonValidi, setNonValidi] = useState(false);
  function invia(e: FormEvent) {
    e.preventDefault();
    // F-408: intero letto con il lettore unico dei numeri («1e3» non valido).
    const n = giorni.trim() === '' ? null : interoTra(giorni, 0, 3650);
    if (giorni.trim() !== '' && n === null) {
      setNonValidi(true);
      return;
    }
    setNonValidi(false);
    salva.mutate({ giorni: n, conservazione: conservazione.trim() || null });
  }
  return (
    <form noValidate onSubmit={invia}>
      <Scheda className="gap-4 md:p-5">
        <fieldset
          disabled={!scrive}
          className="grid min-w-0 items-start gap-4 sm:grid-cols-[14rem_minmax(0,1fr)] lg:gap-6"
        >
          <Campo
            etichetta={t('durata.giorni')}
            type="number"
            inputMode="numeric"
            min={0}
            max={3650}
            value={giorni}
            aiuto={t('durata.aiutoGiorni')}
            errori={nonValidi ? [t('durata.giorniNonValidi')] : undefined}
            onChange={(e) => {
              setGiorni(e.target.value);
            }}
          />
          <Campo
            etichetta={t('durata.conservazione')}
            maxLength={120}
            value={conservazione}
            aiuto={t('durata.aiutoConservazione')}
            onChange={(e) => {
              setConservazione(e.target.value);
            }}
          />
        </fieldset>
        {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
        {salva.isSuccess ? <AvvisoOk>{t('durata.salvata')}</AvvisoOk> : null}
        {scrive ? (
          <Pulsante
            type="submit"
            className="md:min-w-40 md:self-start"
            disabled={salva.isPending}
            aria-busy={salva.isPending}
          >
            {salva.isPending ? t('durata.salvataggio') : t('durata.salva')}
          </Pulsante>
        ) : null}
      </Scheda>
    </form>
  );
}
