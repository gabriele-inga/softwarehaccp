import { Avviso, Pulsante } from '@haccp/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { destinazione, leggiMotivo, leggiRitorno, type MotivoAccesso } from '../../accesso.js';
import { chiamate, type Conferma } from '../../api/chiamate.js';
import { eErroreApi, eNonAutenticato } from '../../api/errori.js';
import { segnaEntratoConRecupero, SENZA_RITORNO_ALL_ACCESSO } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo, CampoCodice } from '../../componenti/Campo.js';
import { oraTra } from '../../componenti/ora.js';
import { PaginaLibera, useTitoloDocumento } from '../../componenti/PaginaLibera.js';
import { PulsanteTesto } from '../../componenti/PulsanteTesto.js';
import { RiquadroAccesso } from '../../componenti/RiquadroAccesso.js';
import { it } from '../../i18n/it.js';

const rotta = getRouteApi('/accedi');

const FRASI_MOTIVO: Record<MotivoAccesso, string> = {
  scaduta: it.accesso.sessioneScaduta,
  uscita: it.accesso.uscito,
  'uscita-ovunque': it.accesso.uscitoOvunque,
  attivato: it.accesso.attivazioneFatta,
  cambiato: it.accesso.credenzialiCambiate,
};

type Passo = 'password' | 'codice' | 'recupero' | 'blocco';

/**
 * Accesso in due passi (docs/12-crm.md §6.4): email e password, poi il codice a 6 cifre o un
 * codice di recupero. Il primo passo risponde sempre allo stesso modo, quindi l'esito si sa solo
 * al secondo, con un messaggio unico che non dice quale dato è sbagliato né se l'email esiste.
 * Di un blocco si mostra l'ora in cui si può riprovare, mai quanti tentativi restano.
 */
export function PaginaAccedi() {
  useTitoloDocumento(it.accesso.titoloDocumento);
  // Il router unisce i parametri validati a quelli grezzi dell'indirizzo: qui si rilegge
  // tutto (motivo, pagina di ritorno e suoi filtri), così un valore inventato non arriva mai alla pagina.
  const ricerca = rotta.useSearch();
  const motivo = leggiMotivo(ricerca.motivo);
  const ritorno = leggiRitorno({ ...ricerca });
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [passo, setPasso] = useState<Passo>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [codice, setCodice] = useState('');
  const [codiceRecupero, setCodiceRecupero] = useState('');
  const [erroriCampi, setErroriCampi] = useState<{
    email?: string;
    password?: string;
    codice?: string;
  }>({});
  /** Ora (HH:MM) in cui finisce il blocco, se il servizio l'ha detta. */
  const [sbloccoAlle, setSbloccoAlle] = useState<string | undefined>();

  const blocca = (errore: unknown): boolean => {
    if (!eErroreApi(errore) || errore.stato !== 429) return false;
    setSbloccoAlle(
      errore.riprovaTraSecondi === undefined ? undefined : oraTra(errore.riprovaTraSecondi),
    );
    setPasso('blocco');
    return true;
  };

  const primoPasso = useMutation({
    mutationFn: chiamate.accessoPassword,
    meta: SENZA_RITORNO_ALL_ACCESSO,
    onSuccess: () => {
      // La password non serve più: non resta nello stato della pagina.
      setPassword('');
      setCodice('');
      setPasso('codice');
    },
    onError: blocca,
  });

  const secondoPasso = useMutation({
    mutationFn: (conferma: Conferma) => chiamate.accessoCodice(conferma),
    meta: SENZA_RITORNO_ALL_ACCESSO,
    onSuccess: async (_esito, conferma) => {
      // Sessione nuova: niente di ciò che la pagina sapeva prima vale ancora.
      queryClient.clear();
      if ('codiceRecupero' in conferma) segnaEntratoConRecupero(queryClient);
      await navigate(destinazione(ritorno));
    },
    onError: (errore) => {
      setCodice('');
      setCodiceRecupero('');
      blocca(errore);
    },
  });

  const ricomincia = () => {
    primoPasso.reset();
    secondoPasso.reset();
    setPassword('');
    setCodice('');
    setCodiceRecupero('');
    setErroriCampi({});
    setPasso('password');
  };

  const inviaPassword = (e: FormEvent) => {
    e.preventDefault();
    const errori: typeof erroriCampi = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) errori.email = it.campi.emailNonValida;
    if (password === '') errori.password = it.campi.obbligatorio;
    setErroriCampi(errori);
    if (Object.keys(errori).length > 0) return;
    secondoPasso.reset();
    primoPasso.mutate({ email: email.trim(), password });
  };

  const inviaCodice = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(codice)) {
      setErroriCampi({ codice: it.campi.codiceSeiCifre });
      return;
    }
    setErroriCampi({});
    secondoPasso.mutate({ codice });
  };

  const inviaRecupero = (e: FormEvent) => {
    e.preventDefault();
    const pulito = codiceRecupero.replace(/\s+/g, '');
    if (pulito === '') {
      setErroriCampi({ codice: it.campi.obbligatorio });
      return;
    }
    setErroriCampi({});
    secondoPasso.mutate({ codiceRecupero: pulito });
  };

  /** Il messaggio unico del secondo passo, o l'errore generico (rete, servizio). */
  const esitoSecondoPasso = secondoPasso.error ? (
    eNonAutenticato(secondoPasso.error) ? (
      <Avviso tono="critico" role="alert">
        <p>{it.accesso.nonRiuscito}</p>
      </Avviso>
    ) : (
      <AvvisoErrore errore={secondoPasso.error} />
    )
  ) : null;

  const collegamentoRicomincia = (
    <PulsanteTesto className="self-center" onClick={ricomincia}>
      {it.accesso.ricomincia}
    </PulsanteTesto>
  );

  return (
    <PaginaLibera>
      {passo === 'password' ? (
        <RiquadroAccesso titolo={it.accesso.titolo} introduzione={it.accesso.introduzione}>
          {motivo ? (
            <Avviso tono={motivo === 'scaduta' ? 'attenzione' : 'info'} role="status">
              <p>{FRASI_MOTIVO[motivo]}</p>
            </Avviso>
          ) : null}
          <form className="flex flex-col gap-4" onSubmit={inviaPassword} noValidate>
            {primoPasso.error ? <AvvisoErrore errore={primoPasso.error} /> : null}
            <Campo
              etichetta={it.accesso.email}
              type="email"
              name="email"
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              errore={erroriCampi.email}
              onChange={(e) => {
                setEmail(e.target.value);
              }}
            />
            <Campo
              etichetta={it.accesso.password}
              segreto
              name="password"
              autoComplete="current-password"
              value={password}
              errore={erroriCampi.password}
              onChange={(e) => {
                setPassword(e.target.value);
              }}
            />
            <Pulsante type="submit" className="w-full" disabled={primoPasso.isPending}>
              {primoPasso.isPending ? it.comune.attendere : it.comune.continua}
            </Pulsante>
          </form>
          <p className="text-center text-sm text-neutro-600">{it.accesso.nessunaIscrizione}</p>
        </RiquadroAccesso>
      ) : null}

      {passo === 'codice' ? (
        <RiquadroAccesso
          titolo={it.accesso.titoloCodice}
          introduzione={it.accesso.introduzioneCodice}
        >
          <form className="flex flex-col gap-4" onSubmit={inviaCodice} noValidate>
            {esitoSecondoPasso}
            <CampoCodice
              name="codice"
              aiuto={it.codice.aiuto}
              value={codice}
              errore={erroriCampi.codice}
              autoFocus
              onChange={(e) => {
                setCodice(e.target.value.replace(/\D/g, '').slice(0, 6));
              }}
            />
            <Pulsante type="submit" className="w-full" disabled={secondoPasso.isPending}>
              {secondoPasso.isPending ? it.comune.attendere : it.accesso.entra}
            </Pulsante>
          </form>
          <PulsanteTesto
            className="self-center"
            onClick={() => {
              setErroriCampi({});
              setPasso('recupero');
            }}
          >
            {it.accesso.usaRecupero}
          </PulsanteTesto>
          {collegamentoRicomincia}
        </RiquadroAccesso>
      ) : null}

      {passo === 'recupero' ? (
        <RiquadroAccesso
          titolo={it.accesso.titoloRecupero}
          introduzione={it.accesso.introduzioneRecupero}
        >
          <form className="flex flex-col gap-4" onSubmit={inviaRecupero} noValidate>
            {esitoSecondoPasso}
            <Campo
              etichetta={it.accesso.codiceRecupero}
              name="codiceRecupero"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aiuto={it.accesso.aiutoRecupero}
              value={codiceRecupero}
              errore={erroriCampi.codice}
              autoFocus
              onChange={(e) => {
                setCodiceRecupero(e.target.value);
              }}
            />
            <Avviso tono="attenzione">
              <p>{it.accesso.avvisoRecupero}</p>
            </Avviso>
            <Pulsante type="submit" className="w-full" disabled={secondoPasso.isPending}>
              {secondoPasso.isPending ? it.comune.attendere : it.accesso.entraConRecupero}
            </Pulsante>
          </form>
          <PulsanteTesto
            className="self-center"
            onClick={() => {
              setErroriCampi({});
              setPasso('codice');
            }}
          >
            {it.accesso.tornaAlCodice}
          </PulsanteTesto>
          {collegamentoRicomincia}
          <p className="text-center text-sm text-neutro-600">{it.accesso.finitiICodici}</p>
        </RiquadroAccesso>
      ) : null}

      {passo === 'blocco' ? (
        <RiquadroAccesso titolo={it.accesso.titoloBlocco}>
          <Avviso tono="critico" role="alert">
            <p className="tabular-nums">
              {sbloccoAlle ? it.accesso.bloccoFinoAlle(sbloccoAlle) : it.accesso.blocco}
            </p>
          </Avviso>
          <p className="text-center text-sm text-neutro-600">{it.accesso.bloccoAvviso}</p>
          <p className="text-center text-sm text-neutro-600">{it.accesso.passwordDimenticata}</p>
          <Pulsante variante="secondario" className="w-full" onClick={ricomincia}>
            {it.accesso.ricomincia}
          </Pulsante>
        </RiquadroAccesso>
      ) : null}
    </PaginaLibera>
  );
}
