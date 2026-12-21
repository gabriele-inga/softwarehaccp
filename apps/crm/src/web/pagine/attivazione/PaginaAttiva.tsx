import { Avviso, classi, Pulsante } from '@haccp/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { chiamate } from '../../api/chiamate.js';
import { CODICI_ERRORE, conCodice } from '../../api/errori.js';
import { SENZA_RITORNO_ALL_ACCESSO } from '../../api/query.js';
import type { ScopoAttivazione, SecondoFattore } from '../../api/schemi.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo, CampoCodice } from '../../componenti/Campo.js';
import { CodiceQr } from '../../componenti/CodiceQr.js';
import { CodiciRecupero } from '../../componenti/CodiciRecupero.js';
import { erroreLunghezzaPassword, MisuraPassword } from '../../componenti/MisuraPassword.js';
import { PaginaLibera, useTitoloDocumento } from '../../componenti/PaginaLibera.js';
import { RiquadroAccesso } from '../../componenti/RiquadroAccesso.js';
import { it } from '../../i18n/it.js';
import { leggiTokenDallIndirizzo, togliTokenDallIndirizzo } from './token.js';

/**
 * Il servizio rifiuta allo stesso modo (404 `COLLEGAMENTO_NON_VALIDO`) un collegamento scaduto,
 * usato, sostituito o inventato, anche dopo cinque conferme sbagliate. Un token con una forma
 * impossibile (copiato a metà) è rifiutato prima, come dato non valido: per chi legge è lo stesso.
 */
function eCollegamentoNonValido(errore: unknown): boolean {
  return (
    conCodice(errore, CODICI_ERRORE.collegamentoNonValido) ||
    conCodice(errore, CODICI_ERRORE.validazione)
  );
}

/** Il codice della nuova app è sbagliato o già passato (403 `CONFERMA_ERRATA`). */
const eCodiceSbagliato = (errore: unknown) => conCodice(errore, CODICI_ERRORE.confermaErrata);

const PASSI = [
  it.attivazione.passi.password,
  it.attivazione.passi.app,
  it.attivazione.passi.codici,
];

function Passi({ attuale }: { attuale: 1 | 2 | 3 }) {
  return (
    <ol
      aria-label={it.attivazione.passi.etichetta}
      className="flex justify-center gap-1.5 text-xs font-semibold"
    >
      {PASSI.map((nome, i) => (
        <li
          key={nome}
          aria-current={i + 1 === attuale ? 'step' : undefined}
          className={classi(
            'inline-flex items-center gap-1 rounded-lg px-2 py-0.5',
            i + 1 === attuale
              ? 'bg-primario text-primario-testo'
              : 'bg-tono-neutro-sfondo text-tono-neutro',
          )}
        >
          <span className="sr-only">{it.attivazione.passi.passo}</span>
          <span>{String(i + 1)}</span>
          <span aria-hidden="true">·</span>
          <span>{nome}</span>
        </li>
      ))}
    </ol>
  );
}

function NonValido() {
  return (
    <RiquadroAccesso titolo={it.attivazione.titoloNonValido}>
      <Avviso tono="critico" role="alert">
        <p>{it.attivazione.nonValido}</p>
      </Avviso>
      <p className="text-center text-sm text-neutro-600">{it.attivazione.nonValidoCosaFare}</p>
      <Pulsante variante="secondario" className="w-full" asChild>
        <Link to="/accedi">{it.attivazione.vaiAllAccesso}</Link>
      </Pulsante>
    </RiquadroAccesso>
  );
}

type Passo = 'password' | 'app' | 'codici' | 'fatto' | 'non-valido';

/** I passi dopo la verifica del collegamento: cambiano con lo scopo (§6.1). */
function Percorso({
  token,
  scopo,
  nome,
}: {
  token: string;
  scopo: ScopoAttivazione;
  nome: string;
}) {
  const [passo, setPasso] = useState<Passo>('password');
  const [password, setPassword] = useState('');
  const [ripeti, setRipeti] = useState('');
  const [codiceAttuale, setCodiceAttuale] = useState('');
  const [codiceNuovo, setCodiceNuovo] = useState('');
  const [errori, setErrori] = useState<{ password?: string; ripeti?: string; codice?: string }>({});
  const [secondoFattore, setSecondoFattore] = useState<SecondoFattore | null>(null);
  const [codici, setCodici] = useState<readonly string[]>([]);
  const [salvati, setSalvati] = useState(false);
  const idMisura = useId();

  /** Con `nuovo_secondo_fattore` la password è quella che l'operatore ha già: non si sceglie. */
  const sceglieLaPassword = scopo !== 'nuovo_secondo_fattore';
  const chiedeIlCodiceAttuale = scopo === 'nuova_password';
  const conPassi = scopo !== 'nuova_password';

  const prepara = useMutation({
    mutationFn: chiamate.attivazionePrepara,
    meta: SENZA_RITORNO_ALL_ACCESSO,
    onSuccess: (risposta) => {
      // Password e codici non servono più nello stato della pagina.
      setPassword('');
      setRipeti('');
      setCodiceAttuale('');
      if (risposta.secondoFattore) {
        setSecondoFattore(risposta.secondoFattore);
        setPasso('app');
      } else {
        setPasso('fatto');
      }
    },
    onError: (errore) => {
      if (eCollegamentoNonValido(errore)) setPasso('non-valido');
    },
  });

  const completa = useMutation({
    mutationFn: chiamate.attivazioneCompleta,
    meta: SENZA_RITORNO_ALL_ACCESSO,
    onSuccess: (risposta) => {
      setSecondoFattore(null);
      setCodiceNuovo('');
      setCodici(risposta.codiciRecupero);
      setPasso('codici');
    },
    onError: (errore) => {
      setCodiceNuovo('');
      if (eCollegamentoNonValido(errore)) setPasso('non-valido');
    },
  });

  const inviaPassword = (e: FormEvent) => {
    e.preventDefault();
    const trovati: typeof errori = {};
    if (sceglieLaPassword) {
      const lunghezza = erroreLunghezzaPassword(password);
      if (lunghezza) trovati.password = lunghezza;
      else if (password !== ripeti) trovati.ripeti = it.campi.passwordDiverse;
    } else if (password === '') {
      trovati.password = it.campi.obbligatorio;
    }
    if (chiedeIlCodiceAttuale && !/^\d{6}$/.test(codiceAttuale))
      trovati.codice = it.campi.codiceSeiCifre;
    setErrori(trovati);
    if (Object.keys(trovati).length > 0) return;
    prepara.mutate({
      token,
      password,
      ...(chiedeIlCodiceAttuale ? { codice: codiceAttuale } : {}),
    });
  };

  const inviaCodiceNuovo = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(codiceNuovo)) {
      setErrori({ codice: it.campi.codiceSeiCifre });
      return;
    }
    setErrori({});
    completa.mutate({ token, codice: codiceNuovo });
  };

  if (passo === 'non-valido') return <NonValido />;

  if (passo === 'password') {
    const [titolo, introduzione] =
      scopo === 'attivazione'
        ? [it.attivazione.titoloPassword, it.attivazione.introduzionePassword(nome)]
        : scopo === 'nuova_password'
          ? [it.attivazione.titoloNuovaPassword, it.attivazione.introduzioneNuovaPassword(nome)]
          : [
              it.attivazione.titoloConfermaPassword,
              it.attivazione.introduzioneConfermaPassword(nome),
            ];
    return (
      <RiquadroAccesso
        titolo={titolo}
        introduzione={introduzione}
        sopra={conPassi ? <Passi attuale={1} /> : undefined}
      >
        <form className="flex flex-col gap-4" onSubmit={inviaPassword} noValidate>
          {prepara.error ? <AvvisoErrore errore={prepara.error} /> : null}
          {sceglieLaPassword ? (
            <>
              <div className="flex flex-col gap-2">
                <Campo
                  etichetta={it.attivazione.nuovaPassword}
                  segreto
                  name="passwordNuova"
                  autoComplete="new-password"
                  aiuto={it.attivazione.aiutoPassword}
                  value={password}
                  errore={errori.password}
                  aria-details={idMisura}
                  onChange={(e) => {
                    setPassword(e.target.value);
                  }}
                />
                <MisuraPassword password={password} id={idMisura} />
              </div>
              <Campo
                etichetta={it.attivazione.ripetiPassword}
                segreto
                name="passwordRipetuta"
                autoComplete="new-password"
                value={ripeti}
                errore={errori.ripeti}
                onChange={(e) => {
                  setRipeti(e.target.value);
                }}
              />
              <Avviso tono="info">
                <p>{it.attivazione.consiglioPassword}</p>
              </Avviso>
            </>
          ) : (
            <Campo
              etichetta={it.attivazione.passwordAttuale}
              segreto
              name="password"
              autoComplete="current-password"
              value={password}
              errore={errori.password}
              onChange={(e) => {
                setPassword(e.target.value);
              }}
            />
          )}
          {chiedeIlCodiceAttuale ? (
            <CampoCodice
              etichetta={it.attivazione.codiceAttuale}
              name="codice"
              aiuto={it.codice.aspettaIlProssimo}
              value={codiceAttuale}
              errore={errori.codice}
              onChange={(e) => {
                setCodiceAttuale(e.target.value.replace(/\D/g, '').slice(0, 6));
              }}
            />
          ) : null}
          <Pulsante type="submit" className="w-full" disabled={prepara.isPending}>
            {prepara.isPending ? it.comune.attendere : it.comune.continua}
          </Pulsante>
        </form>
      </RiquadroAccesso>
    );
  }

  if (passo === 'app' && secondoFattore) {
    return (
      <RiquadroAccesso
        titolo={it.attivazione.titoloApp}
        introduzione={it.attivazione.introduzioneApp}
        sopra={conPassi ? <Passi attuale={2} /> : undefined}
      >
        {/* La chiave da scrivere a mano c'è solo qui, in attivazione, e dietro un clic. */}
        <CodiceQr matrice={secondoFattore.matrice} chiave={secondoFattore.chiave} />
        <form className="flex flex-col gap-4" onSubmit={inviaCodiceNuovo} noValidate>
          {completa.error ? (
            eCodiceSbagliato(completa.error) ? (
              <Avviso tono="critico" role="alert">
                <p>{it.attivazione.codiceNonValido}</p>
              </Avviso>
            ) : (
              <AvvisoErrore errore={completa.error} />
            )
          ) : null}
          <CampoCodice
            etichetta={it.attivazione.codiceNuovaApp}
            name="codice"
            aiuto={it.attivazione.aiutoCodiceNuovaApp}
            value={codiceNuovo}
            errore={errori.codice}
            onChange={(e) => {
              setCodiceNuovo(e.target.value.replace(/\D/g, '').slice(0, 6));
            }}
          />
          <Pulsante type="submit" className="w-full" disabled={completa.isPending}>
            {completa.isPending ? it.comune.attendere : it.comune.continua}
          </Pulsante>
        </form>
      </RiquadroAccesso>
    );
  }

  if (passo === 'codici') {
    return (
      <RiquadroAccesso
        titolo={it.attivazione.titoloCodici}
        introduzione={it.attivazione.introduzioneCodici}
        sopra={conPassi ? <Passi attuale={3} /> : undefined}
      >
        <CodiciRecupero codici={codici} salvati={salvati} onSalvati={setSalvati} />
        {/* L'attivazione non apre una sessione: si entra dalla pagina di accesso (§6.1). */}
        {salvati ? (
          <Pulsante className="w-full" asChild>
            <Link to="/accedi" search={{ motivo: 'attivato' }}>
              {it.attivazione.vaiAdAccedere}
            </Link>
          </Pulsante>
        ) : (
          <Pulsante className="w-full" disabled>
            {it.attivazione.vaiAdAccedere}
          </Pulsante>
        )}
      </RiquadroAccesso>
    );
  }

  return (
    <RiquadroAccesso titolo={it.attivazione.titoloFatto}>
      <Avviso tono="successo" role="status">
        <p>{it.attivazione.fatto}</p>
      </Avviso>
      <Pulsante className="w-full" asChild>
        <Link to="/accedi" search={{ motivo: 'cambiato' }}>
          {it.attivazione.vaiAdAccedere}
        </Link>
      </Pulsante>
    </RiquadroAccesso>
  );
}

/**
 * Attivazione dell'account da collegamento monouso (§6.1), e gli stessi passi dopo che dal
 * server è stata azzerata la password o il secondo fattore. Non apre una sessione.
 */
export function PaginaAttiva() {
  useTitoloDocumento(it.attivazione.titoloDocumento);
  /** `giro` cambia a ogni collegamento letto: ricomincia tutto da capo, senza il token in giro. */
  const [{ token, giro }, setCollegamento] = useState(() => ({
    token: leggiTokenDallIndirizzo(),
    giro: 0,
  }));
  useEffect(() => {
    togliTokenDallIndirizzo();
    // Un collegamento nuovo incollato in questa stessa scheda cambia solo il frammento: il browser
    // non ricarica la pagina (P-003). Il token si legge e si toglie subito dall'indirizzo.
    const leggiNuovo = () => {
      const nuovo = leggiTokenDallIndirizzo();
      togliTokenDallIndirizzo();
      if (nuovo !== '') setCollegamento((c) => ({ token: nuovo, giro: c.giro + 1 }));
    };
    window.addEventListener('hashchange', leggiNuovo);
    return () => {
      window.removeEventListener('hashchange', leggiNuovo);
    };
  }, []);

  const verifica = useQuery({
    // Il token non entra nella chiave: resta solo nella chiamata.
    queryKey: ['attivazione', 'verifica', giro],
    queryFn: () => chiamate.attivazioneVerifica(token),
    enabled: token !== '',
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    meta: SENZA_RITORNO_ALL_ACCESSO,
  });

  return (
    <PaginaLibera>
      {token === '' || (verifica.error && eCollegamentoNonValido(verifica.error)) ? (
        <NonValido />
      ) : verifica.error ? (
        <RiquadroAccesso titolo={it.attivazione.titoloPassword}>
          <AvvisoErrore errore={verifica.error} />
          <Pulsante
            variante="secondario"
            className="w-full"
            onClick={() => {
              void verifica.refetch();
            }}
          >
            {it.comune.riprova}
          </Pulsante>
        </RiquadroAccesso>
      ) : verifica.data ? (
        <Percorso key={giro} token={token} scopo={verifica.data.scopo} nome={verifica.data.nome} />
      ) : (
        <p role="status" className="pt-8 text-center text-sm text-neutro-600">
          {it.attivazione.verifica}
        </p>
      )}
    </PaginaLibera>
  );
}
