import { Avviso, classiControllo, ContenitorePagina, Pulsante, Scheda } from '@haccp/ui';
import { REGIONI, type TipologiaAttivita } from '@haccp/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { useInvita } from '../../api/persone.js';
import {
  chiaviQuery,
  queryModelli,
  querySessione,
  querySedi,
  queryTemplate,
} from '../../api/query.js';
import { queryProfiloRegionale, useRegionale } from '../../api/regionale.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, erroriServer, InviaModulo } from '../accesso/comune.js';
import { erroreEmailInvito } from '../persone/controlli-invito.js';
import {
  ProcedureDaAdottare,
  SelettoreTipologia,
  useProcedureAdottate,
} from '../procedure/PacchettoAvvio.js';

import { PASSI_AVVIO as PASSI, type PassoAvvio as Passo } from './ricerca.js';

const rotta = getRouteApi('/t/$tenantId/avvio');
const classeCampo = classiControllo();

/** Passo raggiunto, ricordato per azienda su questo dispositivo (procedura riprendibile). */
const chiave = (tenantId: string) => `haccp.avvio.${tenantId}`;
function passoRicordato(tenantId: string): Passo | null {
  try {
    const v = Number(localStorage.getItem(chiave(tenantId)));
    return (PASSI as readonly number[]).includes(v) ? (v as Passo) : null;
  } catch {
    return null;
  }
}
function ricordaPasso(tenantId: string, passo: Passo): void {
  try {
    localStorage.setItem(chiave(tenantId), String(passo));
  } catch {
    // archiviazione non disponibile: si riparte dal passo calcolato dai dati
  }
}

/**
 * Passo 1: azienda creata e Regione (F-230). Collaudo A-03: la Regione scelta si salva premendo
 * «Avanti» (prima serviva un pulsante separato che passava inosservato); se il salvataggio
 * fallisce si resta sul passo con l'errore. Senza cambi rispetto a quella salvata non parte
 * nessuna chiamata.
 */
function PassoAzienda({
  tenantId,
  nomeAzienda,
  onAvanti,
}: {
  tenantId: string;
  nomeAzienda: string;
  onAvanti: () => void;
}) {
  const { t } = useTranslation('avvio');
  const { t: tR } = useTranslation('regionale');
  const idRegione = useId();
  const profilo = useQuery(queryProfiloRegionale(tenantId));
  const { impostaRegione } = useRegionale(tenantId);
  // null = l'utente non ha ancora toccato la scelta: vale quella salvata.
  const [scelta, setScelta] = useState<string | null>(null);
  const salvata = profilo.data?.regione ?? '';
  const regione = scelta ?? salvata;
  function avanti() {
    const daSalvare = REGIONI.find((r) => r.codice === regione);
    if (!daSalvare || regione === salvata) {
      onAvanti();
      return;
    }
    impostaRegione.mutate(daSalvare.codice, { onSuccess: onAvanti });
  }
  return (
    <div className="flex flex-col gap-4">
      <AvvisoOk>{t('aziendaCreata', { nome: nomeAzienda })}</AvvisoOk>
      <p>{t('aziendaIntro')}</p>
      {profilo.data ? (
        <section className="flex flex-col gap-2">
          <p>{tR('avvioRegione')}</p>
          <label htmlFor={idRegione} className="font-medium">
            {tR('regione')}
          </label>
          <select
            id={idRegione}
            className={classeCampo}
            value={regione}
            onChange={(e) => {
              setScelta(e.target.value);
            }}
          >
            <option value="">{tR('sceltaRegione')}</option>
            {REGIONI.map((r) => (
              <option key={r.codice} value={r.codice}>
                {r.nome}
              </option>
            ))}
          </select>
        </section>
      ) : null}
      {impostaRegione.error ? <AvvisoErrore errore={impostaRegione.error} /> : null}
      <Pulsante dimensione="grande" disabled={impostaRegione.isPending} onClick={avanti}>
        {impostaRegione.isPending ? t('salvataggio') : t('avanti')}
      </Pulsante>
    </div>
  );
}

function PassoSedi({ tenantId, onAvanti }: { tenantId: string; onAvanti: () => void }) {
  const { t } = useTranslation('avvio');
  const queryClient = useQueryClient();
  const sedi = useQuery(querySedi(tenantId));
  const [nome, setNome] = useState('');
  const [indirizzo, setIndirizzo] = useState('');
  const [registrazione, setRegistrazione] = useState('');
  const [locali, setLocali] = useState('');
  const crea = useMutation({
    mutationFn: async () => {
      const sede = await api.post<{ id: string }>(`/t/${encodeURIComponent(tenantId)}/sedi`, {
        nome: nome.trim(),
        indirizzo: indirizzo.trim() || null,
        numeroRegistrazione: registrazione.trim() || null,
      });
      for (const l of locali
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)) {
        await api.post(
          `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sede.id)}/locali`,
          { nome: l },
        );
      }
    },
    onSuccess: async () => {
      setNome('');
      setIndirizzo('');
      setRegistrazione('');
      setLocali('');
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.sedi(tenantId) });
    },
  });
  const elenco = sedi.data?.sedi ?? [];
  function invia(e: FormEvent) {
    e.preventDefault();
    if (nome.trim()) crea.mutate();
  }
  return (
    <div className="flex flex-col gap-4">
      <p>{t('sediIntro')}</p>
      {elenco.length > 0 ? (
        <ul className="flex flex-col gap-1" aria-label={t('sediCreate')}>
          {elenco.map((s) => (
            <li key={s.id} className="rounded-md bg-superficie-tenue px-3 py-2">
              {s.nome}
            </li>
          ))}
        </ul>
      ) : null}
      <form
        noValidate
        onSubmit={invia}
        className="flex flex-col gap-3 rounded-lg border border-bordo p-4"
      >
        <Campo
          etichetta={t('nomeSede')}
          value={nome}
          maxLength={120}
          onChange={(e) => {
            setNome(e.target.value);
          }}
        />
        <Campo
          etichetta={t('indirizzo')}
          value={indirizzo}
          onChange={(e) => {
            setIndirizzo(e.target.value);
          }}
        />
        <Campo
          etichetta={t('registrazione')}
          aiuto={t('aiutoRegistrazione')}
          value={registrazione}
          onChange={(e) => {
            setRegistrazione(e.target.value);
          }}
        />
        <Campo
          etichetta={t('locali')}
          aiuto={t('aiutoLocali')}
          value={locali}
          onChange={(e) => {
            setLocali(e.target.value);
          }}
        />
        {crea.error ? <AvvisoErrore errore={crea.error} /> : null}
        <InviaModulo
          inCorso={crea.isPending}
          testo={t('aggiungiSede')}
          testoInCorso={t('salvataggio')}
        />
      </form>
      <Pulsante dimensione="grande" disabled={elenco.length === 0} onClick={onAvanti}>
        {t('avanti')}
      </Pulsante>
    </div>
  );
}

function PassoPersone({ tenantId, onAvanti }: { tenantId: string; onAvanti: () => void }) {
  const { t } = useTranslation('avvio');
  const { t: tP } = useTranslation('persone');
  const invita = useInvita(tenantId);
  const [email, setEmail] = useState('');
  const [ruolo, setRuolo] = useState<'dipendente' | 'responsabile_haccp' | 'consulente'>(
    'consulente',
  );
  const [inviati, setInviati] = useState<string[]>([]);
  // Collaudo M-11: email vuota o scritta male segnalata sul campo, prima dell'invio.
  const [erroreEmail, setErroreEmail] = useState<ReturnType<typeof erroreEmailInvito>>(null);
  return (
    <div className="flex flex-col gap-4">
      <p>{t('personeIntro')}</p>
      <form
        noValidate
        className="flex flex-col gap-3 rounded-lg border border-bordo p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const errore = erroreEmailInvito(email);
          setErroreEmail(errore);
          if (errore) {
            invita.reset();
            return;
          }
          invita.mutate(
            { email: email.trim(), ruolo, tutteLeSedi: true, sedi: [] },
            {
              onSuccess: (i) => {
                setInviati((v) => [...v, i.email]);
                setEmail('');
              },
            },
          );
        }}
      >
        <Campo
          etichetta={tP('email')}
          type="email"
          value={email}
          errori={erroreEmail ? [tP(erroreEmail)] : erroriServer(invita.error)['email']}
          onChange={(e) => {
            setEmail(e.target.value);
            setErroreEmail(null);
          }}
        />
        <label className="flex flex-col gap-1">
          <span className="font-medium">{tP('ruolo')}</span>
          <select
            className={classeCampo}
            value={ruolo}
            onChange={(e) => {
              setRuolo(e.target.value as typeof ruolo);
            }}
          >
            {(['consulente', 'responsabile_haccp', 'dipendente'] as const).map((r) => (
              <option key={r} value={r}>
                {tP(`ruoli.${r}`)}
              </option>
            ))}
          </select>
        </label>
        {invita.error ? <AvvisoErrore errore={invita.error} /> : null}
        {inviati.length > 0 ? (
          <AvvisoOk>{t('invitati', { elenco: inviati.join(', ') })}</AvvisoOk>
        ) : null}
        <InviaModulo
          inCorso={invita.isPending}
          testo={tP('inviaInvito')}
          testoInCorso={t('salvataggio')}
        />
      </form>
      <Pulsante dimensione="grande" onClick={onAvanti}>
        {inviati.length > 0 ? t('avanti') : t('salta')}
      </Pulsante>
    </div>
  );
}

function PassoRegistri({ tenantId, onFine }: { tenantId: string; onFine: () => void }) {
  const { t } = useTranslation('avvio');
  const queryClient = useQueryClient();
  const template = useQuery(queryTemplate(tenantId));
  const modelli = useQuery(queryModelli(tenantId));
  const [scelti, setScelti] = useState<string[]>([]);
  // F-104: tipologia di attività e procedure del pacchetto di partenza (proposta modificabile).
  const [tipologia, setTipologia] = useState<TipologiaAttivita | null>(null);
  const [procedure, setProcedure] = useState<string[]>([]);
  const { puoScrivere, adottate } = useProcedureAdottate(tenantId);
  const attivi = new Set((modelli.data?.modelli ?? []).map((m) => m.template));
  const attiva = useMutation({
    mutationFn: async () => {
      for (const codice of scelti.filter((c) => !attivi.has(c))) {
        await api.post(`/t/${encodeURIComponent(tenantId)}/modelli-registro/da-template`, {
          codice,
        });
      }
      // Dopo i registri, così la procedura adottata li trova già attivi e li collega.
      if (puoScrivere && tipologia) {
        for (const modelloCodice of procedure.filter((c) => !adottate.has(c))) {
          await api.post(`/t/${encodeURIComponent(tenantId)}/procedure`, {
            modelloCodice,
            sedeId: null,
          });
        }
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['t', tenantId] });
      onFine();
    },
  });
  return (
    <div className="flex flex-col gap-4">
      <div role="note">
        <Avviso tono="attenzione">
          <p>{t('avvisoConsulente')}</p>
        </Avviso>
      </div>
      <SelettoreTipologia
        valore={tipologia}
        onCambia={(p) => {
          setTipologia(p?.tipologia ?? null);
          setScelti(p ? [...p.templateRegistro] : []);
          setProcedure(p ? [...p.procedure] : []);
        }}
      />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium">{t('registriDaAttivare')}</legend>
        {(template.data?.template ?? []).map((x) => (
          <label key={x.codice} className="flex min-h-tocco items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              disabled={attivi.has(x.codice)}
              checked={attivi.has(x.codice) || scelti.includes(x.codice)}
              onChange={(e) => {
                setScelti((v) =>
                  e.target.checked ? [...v, x.codice] : v.filter((c) => c !== x.codice),
                );
              }}
            />
            <span>
              {x.nome}
              {attivi.has(x.codice) ? ` · ${t('giaAttivo')}` : ''}
            </span>
          </label>
        ))}
      </fieldset>
      {tipologia ? (
        <ProcedureDaAdottare tenantId={tenantId} scelte={procedure} onCambia={setProcedure} />
      ) : null}
      {attiva.error ? <AvvisoErrore errore={attiva.error} /> : null}
      <Pulsante
        dimensione="grande"
        disabled={attiva.isPending}
        onClick={() => {
          attiva.mutate();
        }}
      >
        {attiva.isPending ? t('salvataggio') : t('termina')}
      </Pulsante>
    </div>
  );
}

/**
 * F-025 (docs/03 UF-01): avvio guidato di una nuova azienda in 4 passi (azienda, sedi e locali,
 * persone, registri da attivare), riprendibile. Nessun valore HACCP: limiti e frequenze li
 * definisce il consulente sui punti di controllo.
 */
export function PaginaAvvio() {
  const { t } = useTranslation('avvio');
  const { tenantId } = rotta.useParams();
  const navigate = useNavigate();
  const { passo: passoUrl } = rotta.useSearch();
  const sessione = useQuery(querySessione);
  const sedi = useQuery(querySedi(tenantId));
  const azienda = sessione.data?.membership.find((m) => m.tenantId === tenantId);
  const [ricordato] = useState<Passo | null>(() => passoRicordato(tenantId));
  const calcolato: Passo | null = sedi.data ? (sedi.data.sedi.length > 0 ? 3 : 1) : null;
  // F-404 (collaudo B-27): il passo sta nell'indirizzo, così «Indietro» del browser torna al
  // passo prima. Senza (prima apertura o ripresa) vale quello ricordato o calcolato dai dati.
  const corrente: Passo = passoUrl ?? ricordato ?? calcolato ?? 1;
  const iniziale = passoUrl === undefined ? (ricordato ?? calcolato) : null;
  useEffect(() => {
    // Il passo di partenza entra nell'indirizzo senza una voce in più nella cronologia.
    if (iniziale !== null) void navigate({ to: '.', search: { passo: iniziale }, replace: true });
  }, [iniziale, navigate]);
  useEffect(() => {
    // Anche tornando indietro col browser, la ripresa riparte dal passo che si vede.
    if (passoUrl !== undefined) ricordaPasso(tenantId, passoUrl);
  }, [passoUrl, tenantId]);
  const vai = (p: Passo) => {
    ricordaPasso(tenantId, p);
    void navigate({ to: '.', search: { passo: p } });
  };
  const titoli: Record<Passo, string> = {
    1: t('passo1'),
    2: t('passo2'),
    3: t('passo3'),
    4: t('passo4'),
  };

  return (
    <ContenitorePagina larghezza="stretta" className="max-w-xl">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-neutro-600">
          {t('passoDi', { n: corrente, totale: 4 })}
        </p>
        <h1 className="text-titolo-pagina">{titoli[corrente]}</h1>
        <ol className="flex gap-1" aria-label={t('avanzamento')}>
          {PASSI.map((p) => (
            <li
              key={p}
              aria-current={p === corrente ? 'step' : undefined}
              className={`h-1.5 flex-1 rounded-full ${p <= corrente ? 'bg-accento' : 'bg-neutro-200'}`}
            >
              <span className="sr-only">{titoli[p]}</span>
            </li>
          ))}
        </ol>
      </div>
      <Scheda className="gap-4 md:p-6">
        {corrente === 1 ? (
          <PassoAzienda
            tenantId={tenantId}
            nomeAzienda={azienda?.ragioneSociale ?? ''}
            onAvanti={() => {
              vai(2);
            }}
          />
        ) : null}
        {corrente === 2 ? (
          <PassoSedi
            tenantId={tenantId}
            onAvanti={() => {
              vai(3);
            }}
          />
        ) : null}
        {corrente === 3 ? (
          <PassoPersone
            tenantId={tenantId}
            onAvanti={() => {
              vai(4);
            }}
          />
        ) : null}
        {corrente === 4 ? (
          <PassoRegistri
            tenantId={tenantId}
            onFine={() => {
              void navigate({ to: '/t/$tenantId', params: { tenantId } });
            }}
          />
        ) : null}
      </Scheda>
      {corrente > 1 ? (
        <Pulsante
          variante="fantasma"
          className="self-start"
          onClick={() => {
            vai((corrente - 1) as Passo);
          }}
        >
          {t('indietro')}
        </Pulsante>
      ) : null}
    </ContenitorePagina>
  );
}
