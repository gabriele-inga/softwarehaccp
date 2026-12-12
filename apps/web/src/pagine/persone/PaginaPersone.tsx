import { RUOLI_INVITABILI, type MembroApi, type RuoloInvitabile } from '@haccp/shared';
import { Badge, classiControllo, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryPersone,
  useInvita,
  useModificaMembro,
  useRevocaInvito,
  useRevocaMembro,
} from '../../api/persone.js';
import { queryContesto, querySedi } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';
import { formattaData } from '../documenti/comune.js';
import { ImpostaPin } from './ImpostaPin.js';
import { Permessi } from './Permessi.js';
import { SceltaSedi } from './SceltaSedi.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/persone');
const classeCampo = classiControllo();

type RuoloScelto = RuoloInvitabile | 'auditor';

function SceltaRuolo<R extends RuoloScelto>({
  valore,
  onValore,
  conAdmin,
  conAuditor = false,
  etichetta,
}: {
  valore: R;
  onValore: (r: R) => void;
  conAdmin: boolean;
  /** F-024: l'Auditor si può solo invitare (con la fine dell'accesso). */
  conAuditor?: boolean;
  etichetta: string;
}) {
  const { t } = useTranslation('persone');
  return (
    <label className="flex flex-col gap-1">
      <span className="font-medium">{etichetta}</span>
      <select
        className={classeCampo}
        value={valore}
        onChange={(e) => {
          onValore(e.target.value as R);
        }}
      >
        {[...RUOLI_INVITABILI, ...(conAuditor ? (['auditor'] as const) : [])]
          .filter((r) => conAdmin || r !== 'admin')
          .map((r) => (
            <option key={r} value={r}>
              {t(`ruoli.${r}`)}
            </option>
          ))}
      </select>
    </label>
  );
}

function Invita({
  tenantId,
  sedi,
  conAdmin,
}: {
  tenantId: string;
  sedi: { id: string; nome: string }[];
  conAdmin: boolean;
}) {
  const { t } = useTranslation('persone');
  const invita = useInvita(tenantId);
  const [email, setEmail] = useState('');
  const [ruolo, setRuolo] = useState<RuoloScelto>('dipendente');
  const [fine, setFine] = useState('');
  const [tutte, setTutte] = useState(sedi.length <= 1);
  const [scelte, setScelte] = useState<string[]>([]);
  const [inviato, setInviato] = useState('');

  function invia(e: FormEvent) {
    e.preventDefault();
    invita.mutate(
      {
        email: email.trim(),
        ruolo,
        tutteLeSedi: tutte,
        sedi: tutte ? [] : scelte,
        // Fino alla fine del giorno scelto (ora locale).
        ...(ruolo === 'auditor' && fine
          ? { validoAl: new Date(`${fine}T23:59:00`).toISOString() }
          : {}),
      },
      {
        onSuccess: (i) => {
          setInviato(i.email);
          setEmail('');
        },
      },
    );
  }

  return (
    <form
      noValidate
      onSubmit={invia}
      className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
      aria-label={t('invita')}
    >
      <h2 className="text-titolo-sezione">{t('invita')}</h2>
      <Campo
        etichetta={t('email')}
        type="email"
        inputMode="email"
        autoComplete="off"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          setInviato('');
        }}
      />
      <SceltaRuolo
        etichetta={t('ruolo')}
        valore={ruolo}
        onValore={setRuolo}
        conAdmin={conAdmin}
        conAuditor
      />
      {ruolo === 'auditor' ? (
        <Campo
          etichetta={t('fineAccesso')}
          aiuto={t('aiutoFineAccesso')}
          type="date"
          value={fine}
          onChange={(e) => {
            setFine(e.target.value);
          }}
        />
      ) : null}
      <SceltaSedi
        sedi={sedi}
        tutte={tutte}
        scelte={scelte}
        onTutte={setTutte}
        onScelte={setScelte}
      />
      {inviato ? <AvvisoOk>{t('invitoInviato', { email: inviato })}</AvvisoOk> : null}
      {invita.error ? <AvvisoErrore errore={invita.error} /> : null}
      <InviaModulo
        inCorso={invita.isPending}
        testo={t('inviaInvito')}
        testoInCorso={t('invioInCorso')}
      />
    </form>
  );
}

function Membro({
  tenantId,
  m,
  sedi,
  gestione,
  conAdmin,
}: {
  tenantId: string;
  m: MembroApi;
  sedi: { id: string; nome: string }[];
  gestione: boolean;
  conAdmin: boolean;
}) {
  const { t } = useTranslation('persone');
  const modifica = useModificaMembro(tenantId);
  const revoca = useRevocaMembro(tenantId);
  const [aperto, setAperto] = useState(false);
  const [permessi, setPermessi] = useState(false);
  const [ruolo, setRuolo] = useState<RuoloInvitabile>(
    m.ruolo === 'auditor' ? 'dipendente' : m.ruolo,
  );
  const [tutte, setTutte] = useState(m.tutteLeSedi);
  const [scelte, setScelte] = useState(m.sedi);
  const nomiSedi = m.tutteLeSedi
    ? t('tutteLeSedi')
    : m.sedi.map((id) => sedi.find((s) => s.id === id)?.nome ?? '').join(', ');
  // Solo un Amministratore tocca gli Amministratori; nessuno modifica sé stesso.
  const modificabile = gestione && !m.io && (conAdmin || m.ruolo !== 'admin');

  return (
    <li className="flex flex-col gap-2 rounded-lg bg-superficie shadow-scheda p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">
          {m.nome}
          {m.io ? ` (${t('tu')})` : ''}
        </span>
        <Badge tono="neutro">{t(`ruoli.${m.ruolo}`)}</Badge>
      </div>
      <span className="text-sm break-all text-neutro-600">{m.email}</span>
      <span className="text-sm">{nomiSedi}</span>
      {m.validoAl ? (
        <span className="text-sm text-neutro-600">
          {t('accessoFino', { data: formattaData(new Date(m.validoAl)) })}
        </span>
      ) : null}
      {modificabile ? (
        aperto ? (
          <div className="flex flex-col gap-3 border-t border-bordo pt-3">
            <SceltaRuolo
              etichetta={t('ruoloDi', { nome: m.nome })}
              valore={ruolo}
              onValore={setRuolo}
              conAdmin={conAdmin}
            />
            <SceltaSedi
              sedi={sedi}
              tutte={tutte}
              scelte={scelte}
              onTutte={setTutte}
              onScelte={setScelte}
            />
            {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
            <div className="flex flex-wrap gap-2">
              <Pulsante
                disabled={modifica.isPending}
                onClick={() => {
                  modifica.mutate(
                    { id: m.id, ruolo, tutteLeSedi: tutte, sedi: tutte ? [] : scelte },
                    {
                      onSuccess: () => {
                        setAperto(false);
                      },
                    },
                  );
                }}
              >
                {t('salva')}
              </Pulsante>
              <Pulsante
                variante="secondario"
                disabled={revoca.isPending}
                onClick={() => {
                  if (window.confirm(t('confermaRevoca', { nome: m.nome }))) revoca.mutate(m.id);
                }}
              >
                {t('revoca')}
              </Pulsante>
              <Pulsante
                variante="fantasma"
                onClick={() => {
                  setAperto(false);
                }}
              >
                {t('annulla')}
              </Pulsante>
            </div>
            {revoca.error ? <AvvisoErrore errore={revoca.error} /> : null}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Pulsante
              variante="secondario"
              onClick={() => {
                setAperto(true);
              }}
            >
              {t('modifica', { nome: m.nome })}
            </Pulsante>
            <Pulsante
              variante="fantasma"
              aria-expanded={permessi}
              onClick={() => {
                setPermessi((v) => !v);
              }}
            >
              {t('permessi', { nome: m.nome })}
            </Pulsante>
          </div>
        )
      ) : null}
      {modificabile && m.ruolo !== 'admin' && m.ruolo !== 'consulente' && m.stato === 'attivo' ? (
        <ImpostaPin tenantId={tenantId} membroId={m.id} nome={m.nome} />
      ) : null}
      {modificabile && permessi && !aperto ? (
        <Permessi tenantId={tenantId} membroId={m.id} nome={m.nome} sedi={sedi} />
      ) : null}
    </li>
  );
}

/** F-020: persone dell'azienda, inviti in attesa e nuovo invito (docs/08). */
export function PaginaPersone() {
  const { t } = useTranslation('persone');
  const { tenantId } = rotta.useParams();
  const persone = useQuery(queryPersone(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const elencoSedi = useQuery(querySedi(tenantId));
  const revocaInvito = useRevocaInvito(tenantId);
  const gestione = contesto.data?.permessi.utenti.livello === 'gestione';
  const conAdmin = contesto.data?.ruolo === 'admin';
  const sedi = elencoSedi.data?.sedi ?? [];

  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} />
      {persone.error ? <AvvisoErrore errore={persone.error} /> : null}
      {gestione && elencoSedi.data ? (
        <Invita tenantId={tenantId} sedi={sedi} conAdmin={conAdmin} />
      ) : null}
      {persone.data ? (
        <>
          <section className="flex flex-col gap-2" aria-label={t('membri')}>
            <h2 className="px-1 text-titolo-sezione">{t('membri')}</h2>
            <ul className="flex flex-col gap-2">
              {persone.data.membri.map((m) => (
                <Membro
                  key={m.id}
                  tenantId={tenantId}
                  m={m}
                  sedi={sedi}
                  gestione={gestione}
                  conAdmin={conAdmin}
                />
              ))}
            </ul>
          </section>
          {persone.data.inviti.length > 0 ? (
            <section className="flex flex-col gap-2" aria-label={t('inviti')}>
              <h2 className="px-1 text-titolo-sezione">{t('inviti')}</h2>
              <ul className="flex flex-col gap-2">
                {persone.data.inviti.map((i) => (
                  <li
                    key={i.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-superficie shadow-scheda p-4"
                  >
                    <span className="flex flex-col">
                      <span className="break-all">{i.email}</span>
                      <span className="text-sm text-neutro-600">
                        {t(`ruoli.${i.ruolo}`)} · {i.scaduto ? t('scaduto') : t('inAttesa')}
                      </span>
                    </span>
                    {gestione ? (
                      <Pulsante
                        variante="secondario"
                        disabled={revocaInvito.isPending}
                        onClick={() => {
                          revocaInvito.mutate(i.id);
                        }}
                      >
                        {t('revocaInvito', { email: i.email })}
                      </Pulsante>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}
    </ContenitorePagina>
  );
}
