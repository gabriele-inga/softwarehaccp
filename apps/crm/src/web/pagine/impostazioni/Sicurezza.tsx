import { Avviso, IndicatoreStato, IntestazioneScheda, Pulsante, Scheda } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Smartphone } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { chiamate, type Conferma } from '../../api/chiamate.js';
import { CODICI_ERRORE, conCodice } from '../../api/errori.js';
import { chiaviQuery, dimenticaRecupero, querySessione } from '../../api/query.js';
import type { SecondoFattore as DatiSecondoFattore } from '../../api/schemi.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo, CampoCodice } from '../../componenti/Campo.js';
import { CodiceQr } from '../../componenti/CodiceQr.js';
import { CodiciRecupero } from '../../componenti/CodiciRecupero.js';
import { erroreLunghezzaPassword, MisuraPassword } from '../../componenti/MisuraPassword.js';
import { PulsanteTesto } from '../../componenti/PulsanteTesto.js';
import { it } from '../../i18n/it.js';

const t = it.impostazioni;
const soloCifre = (valore: string) => valore.replace(/\D/g, '').slice(0, 6);
const eCodice = (valore: string) => /^\d{6}$/.test(valore);

type Errori = Partial<Record<'attuale' | 'nuova' | 'ripeti' | 'codice', string>>;

/**
 * Dopo una conferma sbagliata (403 `CONFERMA_ERRATA`) si rilegge la sessione: alla quinta il
 * servizio la chiude, la lettura risponde 401 e si torna alla pagina di accesso.
 */
function useControlloDopoConfermaErrata() {
  const queryClient = useQueryClient();
  return (errore: unknown) => {
    if (conCodice(errore, CODICI_ERRORE.confermaErrata)) {
      void queryClient.invalidateQueries({ queryKey: chiaviQuery.sessione });
    }
  };
}

/**
 * Codici di recupero rifatti: le altre sessioni sono state chiuse e il numero dei codici rimasti è
 * cambiato, quindi si rileggono tutti e due (P-002, P-005).
 */
function useDopoCodiciNuovi() {
  const queryClient = useQueryClient();
  return () => {
    dimenticaRecupero(queryClient);
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: chiaviQuery.sessioni }),
      queryClient.invalidateQueries({ queryKey: chiaviQuery.sessione }),
    ]);
  };
}

/** Cambio della password: chiede quella di adesso e un codice nuovo dell'app. */
function CambioPassword() {
  const queryClient = useQueryClient();
  const [attuale, setAttuale] = useState('');
  const [nuova, setNuova] = useState('');
  const [ripeti, setRipeti] = useState('');
  const [codice, setCodice] = useState('');
  const [errori, setErrori] = useState<Errori>({});
  const idMisura = useId();
  const dopoErrore = useControlloDopoConfermaErrata();

  const cambio = useMutation({
    mutationFn: chiamate.cambiaPassword,
    onError: dopoErrore,
    onSettled: () => {
      // Riuscito o no, il codice è consumato e le password non restano nella pagina.
      setAttuale('');
      setNuova('');
      setRipeti('');
      setCodice('');
    },
    // Il cambio chiude le altre sessioni: l'elenco va riletto.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiaviQuery.sessioni }),
  });

  const invia = (e: FormEvent) => {
    e.preventDefault();
    const trovati: Errori = {};
    if (attuale === '') trovati.attuale = it.campi.obbligatorio;
    const lunghezza = erroreLunghezzaPassword(nuova);
    if (lunghezza) trovati.nuova = lunghezza;
    else if (nuova === attuale) trovati.nuova = it.campi.passwordUgualeAllaVecchia;
    else if (nuova !== ripeti) trovati.ripeti = it.campi.passwordDiverse;
    if (!eCodice(codice)) trovati.codice = it.campi.codiceSeiCifre;
    setErrori(trovati);
    if (Object.keys(trovati).length > 0) return;
    cambio.mutate({ passwordAttuale: attuale, passwordNuova: nuova, codice });
  };

  return (
    <Scheda>
      <IntestazioneScheda titolo={t.password.titolo} descrizione={t.password.descrizione} />
      <form className="flex max-w-md flex-col gap-4" onSubmit={invia} noValidate>
        {cambio.isSuccess ? (
          <Avviso tono="successo" role="status">
            <p>{t.password.fatto}</p>
          </Avviso>
        ) : null}
        {cambio.error ? <AvvisoErrore errore={cambio.error} /> : null}
        <Campo
          etichetta={t.password.attuale}
          segreto
          name="passwordAttuale"
          autoComplete="current-password"
          value={attuale}
          errore={errori.attuale}
          onChange={(e) => {
            setAttuale(e.target.value);
          }}
        />
        <div className="flex flex-col gap-2">
          <Campo
            etichetta={t.password.nuova}
            segreto
            name="passwordNuova"
            autoComplete="new-password"
            aiuto={t.password.aiutoNuova}
            value={nuova}
            errore={errori.nuova}
            aria-details={idMisura}
            onChange={(e) => {
              setNuova(e.target.value);
            }}
          />
          <MisuraPassword password={nuova} id={idMisura} />
        </div>
        <Campo
          etichetta={t.password.ripeti}
          segreto
          name="passwordRipetuta"
          autoComplete="new-password"
          value={ripeti}
          errore={errori.ripeti}
          onChange={(e) => {
            setRipeti(e.target.value);
          }}
        />
        <CampoCodice
          etichetta={t.password.codice}
          name="codice"
          aiuto={`${t.password.aiutoCodice} ${it.codice.aspettaIlProssimo}`}
          value={codice}
          errore={errori.codice}
          onChange={(e) => {
            setCodice(soloCifre(e.target.value));
          }}
        />
        <div>
          <Pulsante type="submit" disabled={cambio.isPending}>
            {cambio.isPending ? it.comune.attendere : t.password.invia}
          </Pulsante>
        </div>
      </form>
    </Scheda>
  );
}

/** Password di adesso più codice: la conferma chiesta prima delle azioni delicate. */
function useConferma() {
  const [password, setPassword] = useState('');
  const [codice, setCodice] = useState('');
  const [errori, setErrori] = useState<Errori>({});
  const svuota = () => {
    setPassword('');
    setCodice('');
    setErrori({});
  };
  return { password, setPassword, codice, setCodice, errori, setErrori, svuota };
}

/** Il codice della nuova app è sbagliato o già passato (403 `CONFERMA_ERRATA`). */
const eCodiceSbagliato = (errore: unknown) => conCodice(errore, CODICI_ERRORE.confermaErrata);

/**
 * Rifare il secondo fattore: conferma (password più codice della vecchia app, oppure un codice di
 * recupero), nuovo QR, codice della nuova app, nuovi codici di recupero. Qui la chiave da
 * scrivere a mano non si mostra: c'è solo in attivazione.
 */
function SecondoFattore() {
  const queryClient = useQueryClient();
  const dopoCodiciNuovi = useDopoCodiciNuovi();
  const [passo, setPasso] = useState<'chiuso' | 'conferma' | 'qr' | 'codici'>('chiuso');
  const [conRecupero, setConRecupero] = useState(false);
  const conferma = useConferma();
  const [dati, setDati] = useState<DatiSecondoFattore | null>(null);
  const [codiceNuovo, setCodiceNuovo] = useState('');
  const [erroreNuovo, setErroreNuovo] = useState<string | undefined>();
  const [codici, setCodici] = useState<readonly string[]>([]);
  const [salvati, setSalvati] = useState(false);
  /** Il nuovo QR è scaduto prima della conferma: si ricomincia dalla conferma, con un avviso. */
  const [qrScaduto, setQrScaduto] = useState(false);
  const dopoErrore = useControlloDopoConfermaErrata();

  const prepara = useMutation({
    mutationFn: chiamate.secondoFattorePrepara,
    onSuccess: (risposta, conferma) => {
      setQrScaduto(false);
      setDati(risposta);
      setPasso('qr');
      // Il codice di recupero usato per confermare è consumato: ne resta uno in meno.
      if ('codiceRecupero' in conferma)
        void queryClient.invalidateQueries({ queryKey: chiaviQuery.sessione });
    },
    onError: dopoErrore,
    onSettled: conferma.svuota,
  });

  const completa = useMutation({
    mutationFn: chiamate.secondoFattoreConferma,
    onError: (errore) => {
      dopoErrore(errore);
      if (conCodice(errore, CODICI_ERRORE.nienteDaConfermare)) {
        setDati(null);
        setQrScaduto(true);
        setPasso('conferma');
      }
    },
    onSuccess: (risposta) => {
      setDati(null);
      setCodici(risposta.codiciRecupero);
      setSalvati(false);
      setPasso('codici');
      return dopoCodiciNuovi();
    },
    onSettled: () => {
      setCodiceNuovo('');
    },
  });

  const chiudi = () => {
    prepara.reset();
    completa.reset();
    conferma.svuota();
    setDati(null);
    setCodici([]);
    setCodiceNuovo('');
    setErroreNuovo(undefined);
    setConRecupero(false);
    setQrScaduto(false);
    setPasso('chiuso');
  };

  const inviaConferma = (e: FormEvent) => {
    e.preventDefault();
    const trovati: Errori = {};
    if (conferma.password === '') trovati.attuale = it.campi.obbligatorio;
    const pulito = conferma.codice.replace(/\s+/g, '');
    if (conRecupero ? pulito === '' : !eCodice(pulito))
      trovati.codice = conRecupero ? it.campi.obbligatorio : it.campi.codiceSeiCifre;
    conferma.setErrori(trovati);
    if (Object.keys(trovati).length > 0) return;
    const prova: Conferma = conRecupero ? { codiceRecupero: pulito } : { codice: pulito };
    prepara.mutate({ passwordAttuale: conferma.password, ...prova });
  };

  const inviaNuovo = (e: FormEvent) => {
    e.preventDefault();
    if (!eCodice(codiceNuovo)) {
      setErroreNuovo(it.campi.codiceSeiCifre);
      return;
    }
    setErroreNuovo(undefined);
    completa.mutate(codiceNuovo);
  };

  return (
    <Scheda>
      <IntestazioneScheda
        titolo={t.secondoFattore.titolo}
        descrizione={t.secondoFattore.descrizione}
        azioni={<IndicatoreStato stato="ok">{t.secondoFattore.attivo}</IndicatoreStato>}
      />

      {passo === 'chiuso' ? (
        <>
          <p className="text-sm">{t.secondoFattore.spiegazione}</p>
          <div>
            <Pulsante
              variante="secondario"
              onClick={() => {
                setPasso('conferma');
              }}
            >
              <Smartphone aria-hidden="true" className="size-5" />
              {t.secondoFattore.apri}
            </Pulsante>
          </div>
        </>
      ) : null}

      {passo === 'conferma' ? (
        <form className="flex max-w-md flex-col gap-4" onSubmit={inviaConferma} noValidate>
          <h3 className="text-titolo-scheda">{t.secondoFattore.titoloConferma}</h3>
          {prepara.error ? (
            <AvvisoErrore errore={prepara.error} />
          ) : qrScaduto ? (
            <Avviso tono="attenzione" role="alert">
              <p>{t.secondoFattore.qrScaduto}</p>
            </Avviso>
          ) : null}
          <Campo
            etichetta={t.secondoFattore.passwordAttuale}
            segreto
            name="passwordAttuale"
            autoComplete="current-password"
            value={conferma.password}
            errore={conferma.errori.attuale}
            onChange={(e) => {
              conferma.setPassword(e.target.value);
            }}
          />
          {conRecupero ? (
            <Campo
              etichetta={t.secondoFattore.codiceRecupero}
              name="codiceRecupero"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={conferma.codice}
              errore={conferma.errori.codice}
              onChange={(e) => {
                conferma.setCodice(e.target.value);
              }}
            />
          ) : (
            <CampoCodice
              etichetta={t.secondoFattore.codiceOppureRecupero}
              name="codice"
              aiuto={it.codice.aspettaIlProssimo}
              value={conferma.codice}
              errore={conferma.errori.codice}
              onChange={(e) => {
                conferma.setCodice(soloCifre(e.target.value));
              }}
            />
          )}
          <PulsanteTesto
            className="self-start text-left"
            onClick={() => {
              conferma.setCodice('');
              setConRecupero((v) => !v);
            }}
          >
            {conRecupero ? t.secondoFattore.usaCodice : t.secondoFattore.usaRecupero}
          </PulsanteTesto>
          <Avviso tono="attenzione">
            <p>{t.secondoFattore.avvisoCambio}</p>
          </Avviso>
          <div className="flex flex-wrap gap-2">
            <Pulsante type="submit" disabled={prepara.isPending}>
              {prepara.isPending ? it.comune.attendere : it.comune.continua}
            </Pulsante>
            <Pulsante variante="secondario" onClick={chiudi}>
              {it.comune.annulla}
            </Pulsante>
          </div>
        </form>
      ) : null}

      {passo === 'qr' && dati ? (
        <div className="flex max-w-md flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-titolo-scheda">{t.secondoFattore.titoloQr}</h3>
            <p className="text-sm text-neutro-600">{t.secondoFattore.introduzioneQr}</p>
          </div>
          <CodiceQr matrice={dati.matrice} />
          <form className="flex flex-col gap-4" onSubmit={inviaNuovo} noValidate>
            {completa.error ? (
              eCodiceSbagliato(completa.error) ? (
                <Avviso tono="critico" role="alert">
                  <p>{t.secondoFattore.codiceNonValido}</p>
                </Avviso>
              ) : (
                <AvvisoErrore errore={completa.error} />
              )
            ) : null}
            <CampoCodice
              etichetta={t.secondoFattore.codiceNuovo}
              name="codiceNuovo"
              value={codiceNuovo}
              errore={erroreNuovo}
              onChange={(e) => {
                setCodiceNuovo(soloCifre(e.target.value));
              }}
            />
            <div className="flex flex-wrap gap-2">
              <Pulsante type="submit" disabled={completa.isPending}>
                {completa.isPending ? it.comune.attendere : t.secondoFattore.conferma}
              </Pulsante>
              <Pulsante variante="secondario" onClick={chiudi}>
                {it.comune.annulla}
              </Pulsante>
            </div>
          </form>
        </div>
      ) : null}

      {passo === 'codici' ? (
        <div className="flex max-w-md flex-col gap-4">
          <Avviso tono="successo" role="status">
            <p>{t.secondoFattore.fatto}</p>
          </Avviso>
          <CodiciRecupero codici={codici} salvati={salvati} onSalvati={setSalvati} />
          <div>
            <Pulsante disabled={!salvati} onClick={chiudi}>
              {t.secondoFattore.hoFinito}
            </Pulsante>
          </div>
        </div>
      ) : null}
    </Scheda>
  );
}

/** Da qui in giù la pagina consiglia di rifare i codici di recupero. */
const POCHI_CODICI = 2;

/** Nuovi codici di recupero: quelli vecchi smettono di valere. */
function NuoviCodici() {
  const [passo, setPasso] = useState<'chiuso' | 'conferma' | 'codici'>('chiuso');
  const conferma = useConferma();
  const [codici, setCodici] = useState<readonly string[]>([]);
  const [salvati, setSalvati] = useState(false);
  const rimasti = useQuery(querySessione).data?.codiciRecuperoRimasti;
  const dopoErrore = useControlloDopoConfermaErrata();
  const dopoCodiciNuovi = useDopoCodiciNuovi();

  const crea = useMutation({
    mutationFn: chiamate.nuoviCodiciRecupero,
    onError: dopoErrore,
    onSuccess: (risposta) => {
      setCodici(risposta.codiciRecupero);
      setSalvati(false);
      setPasso('codici');
      return dopoCodiciNuovi();
    },
    onSettled: conferma.svuota,
  });

  const chiudi = () => {
    crea.reset();
    conferma.svuota();
    setCodici([]);
    setPasso('chiuso');
  };

  const invia = (e: FormEvent) => {
    e.preventDefault();
    const trovati: Errori = {};
    if (conferma.password === '') trovati.attuale = it.campi.obbligatorio;
    if (!eCodice(conferma.codice)) trovati.codice = it.campi.codiceSeiCifre;
    conferma.setErrori(trovati);
    if (Object.keys(trovati).length > 0) return;
    crea.mutate({ passwordAttuale: conferma.password, codice: conferma.codice });
  };

  return (
    <Scheda>
      <IntestazioneScheda titolo={t.codici.titolo} descrizione={t.codici.descrizione} />

      {passo === 'chiuso' ? (
        <>
          {rimasti === undefined ? null : rimasti <= POCHI_CODICI ? (
            <Avviso tono="attenzione">
              <p className="tabular-nums">{t.codici.pochi(rimasti)}</p>
            </Avviso>
          ) : (
            <p className="text-sm font-semibold tabular-nums">{t.codici.rimasti(rimasti)}</p>
          )}
          <p className="text-sm text-neutro-600">{t.codici.spiegazione}</p>
          <div>
            <Pulsante
              variante="secondario"
              onClick={() => {
                setPasso('conferma');
              }}
            >
              <KeyRound aria-hidden="true" className="size-5" />
              {t.codici.apri}
            </Pulsante>
          </div>
        </>
      ) : null}

      {passo === 'conferma' ? (
        <form className="flex max-w-md flex-col gap-4" onSubmit={invia} noValidate>
          <h3 className="text-titolo-scheda">{t.codici.titoloConferma}</h3>
          {crea.error ? <AvvisoErrore errore={crea.error} /> : null}
          <Campo
            etichetta={t.codici.passwordAttuale}
            segreto
            name="passwordAttuale"
            autoComplete="current-password"
            value={conferma.password}
            errore={conferma.errori.attuale}
            onChange={(e) => {
              conferma.setPassword(e.target.value);
            }}
          />
          <CampoCodice
            etichetta={t.codici.codice}
            name="codice"
            aiuto={it.codice.aspettaIlProssimo}
            value={conferma.codice}
            errore={conferma.errori.codice}
            onChange={(e) => {
              conferma.setCodice(soloCifre(e.target.value));
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Pulsante type="submit" disabled={crea.isPending}>
              {crea.isPending ? it.comune.attendere : t.codici.invia}
            </Pulsante>
            <Pulsante variante="secondario" onClick={chiudi}>
              {it.comune.annulla}
            </Pulsante>
          </div>
        </form>
      ) : null}

      {passo === 'codici' ? (
        <div className="flex max-w-md flex-col gap-4">
          <Avviso tono="successo" role="status">
            <p>{t.codici.fatto}</p>
          </Avviso>
          <CodiciRecupero codici={codici} salvati={salvati} onSalvati={setSalvati} />
          <div>
            <Pulsante disabled={!salvati} onClick={chiudi}>
              {t.codici.hoFinito}
            </Pulsante>
          </div>
        </div>
      ) : null}
    </Scheda>
  );
}

export function ParteSicurezza() {
  return (
    <>
      <CambioPassword />
      <SecondoFattore />
      <NuoviCodici />
    </>
  );
}
