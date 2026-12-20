import {
  Avviso,
  ContenitorePagina,
  IntestazionePagina,
  IntestazioneScheda,
  Scheda,
  Segmenti,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { querySessione } from '../../api/query.js';
import { useTitoloDocumento } from '../../componenti/PaginaLibera.js';
import { it } from '../../i18n/it.js';
import { PREFERENZE_TEMA, scegliTema, usePreferenzaTema } from '../../tema.js';
import { leggiParte, PARTI_IMPOSTAZIONI, type ParteImpostazioni } from './parti.js';
import { ParteSessioni } from './Sessioni.js';
import { ParteSicurezza } from './Sicurezza.js';

const rotta = getRouteApi('/dentro/impostazioni');
const t = it.impostazioni;

function ParteAccount() {
  const sessione = useQuery(querySessione);
  const tema = usePreferenzaTema();
  return (
    <>
      <Scheda>
        <IntestazioneScheda titolo={t.account.titolo} />
        <dl className="text-sm">
          <dt className="text-xs font-semibold text-neutro-600">{t.account.nome}</dt>
          <dd>{sessione.data?.operatore.nome ?? it.comune.caricamento}</dd>
        </dl>
        <p className="text-sm text-neutro-600">{t.account.nota}</p>
      </Scheda>
      <Scheda>
        <IntestazioneScheda titolo={t.account.aspetto} />
        <Segmenti
          etichetta={t.account.tema}
          className="md:self-start"
          opzioni={PREFERENZE_TEMA.map((valore) => ({ valore, etichetta: t.account[valore] }))}
          valore={tema}
          onCambia={scegliTema}
        />
        <p className="text-xs text-neutro-600">{t.account.notaTema}</p>
      </Scheda>
      <Avviso tono="info">
        <p>
          <strong>{t.account.regoleTitolo}</strong> {t.account.regole}
        </p>
      </Avviso>
    </>
  );
}

/** Il registro si consulta da qui: la tabella arriva con la sua voce di lavoro (F-349). */
function ParteRegistro() {
  return (
    <Scheda>
      <IntestazioneScheda titolo={t.registro.titolo} descrizione={t.registro.descrizione} />
      <Avviso tono="info">
        <p>{t.registro.inArrivo}</p>
      </Avviso>
    </Scheda>
  );
}

/**
 * Impostazioni: il mio account, password e secondo fattore, sessioni attive, registro. La parte
 * aperta sta nell'indirizzo (`?parte=…`), così il menu può portare dritto al registro.
 */
export function PaginaImpostazioni() {
  useTitoloDocumento(t.titoloDocumento);
  // Riletta qui: il router unisce i parametri validati a quelli grezzi dell'indirizzo.
  const parte = leggiParte(rotta.useSearch().parte) ?? 'account';
  const navigate = useNavigate();
  // Sul telefono le parti non stanno tutte in una riga: quella scelta si porta in vista.
  const contenitoreParti = useRef<HTMLDivElement>(null);
  useEffect(() => {
    contenitoreParti.current
      ?.querySelector<HTMLElement>('[aria-pressed="true"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [parte]);
  const vaiAllaParte = (scelta: ParteImpostazioni) => {
    void navigate({
      to: '/impostazioni',
      search: scelta === 'account' ? {} : { parte: scelta },
      replace: true,
    });
  };
  return (
    <ContenitorePagina larghezza="larga">
      <IntestazionePagina titolo={t.titolo} sottotitolo={t.sottotitolo} />
      <div ref={contenitoreParti} className="flex min-w-0 flex-col md:self-start">
        <Segmenti
          etichetta={t.parti.etichetta}
          className="overflow-x-auto"
          opzioni={PARTI_IMPOSTAZIONI.map((valore) => ({ valore, etichetta: t.parti[valore] }))}
          valore={parte}
          onCambia={vaiAllaParte}
        />
      </div>
      {parte === 'account' ? <ParteAccount /> : null}
      {parte === 'sicurezza' ? <ParteSicurezza /> : null}
      {parte === 'sessioni' ? <ParteSessioni /> : null}
      {parte === 'registro' ? <ParteRegistro /> : null}
    </ContenitorePagina>
  );
}
