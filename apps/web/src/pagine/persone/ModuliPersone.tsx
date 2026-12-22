import {
  RUOLI_INVITABILI,
  VALIDITA_LINK_ORE,
  type MembroApi,
  type RuoloInvitabile,
} from '@haccp/shared';
import { Selezione } from '@haccp/ui';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { useInvioUnico } from '../../api/invio-unico.js';
import { useInvita, useModificaMembro } from '../../api/persone.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { erroriServer } from '../accesso/comune.js';
import { dataIt } from '../documenti/comune.js';
import {
  erroreEmailInvito,
  erroreFineAccesso,
  fineGiorno,
  primoGiornoFineAccesso,
} from './controlli-invito.js';
import { SceltaSedi } from './SceltaSedi.js';

type RuoloScelto = RuoloInvitabile | 'auditor';
interface SedeBreve {
  id: string;
  nome: string;
}
interface ErroriInvito {
  email?: ReturnType<typeof erroreEmailInvito> | undefined;
  validoAl?: ReturnType<typeof erroreFineAccesso> | undefined;
}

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
      <span className="font-medium md:text-sm">{etichetta}</span>
      <Selezione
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
      </Selezione>
    </label>
  );
}

/** F-020: invito con ruolo e sedi; F-270: nel pannello laterale aperto da «Invita una persona». */
export function InvitaPersona({
  tenantId,
  sedi,
  conAdmin,
  onChiudi,
  onInviato,
}: {
  tenantId: string;
  sedi: SedeBreve[];
  conAdmin: boolean;
  onChiudi: () => void;
  onInviato: (email: string) => void;
}) {
  const { t } = useTranslation('persone');
  const invita = useInvita(tenantId);
  // F-401: un solo invio per tocco ripetuto; per la stessa email lo stesso id nei nuovi tentativi
  // (l'api non crea un secondo invito né manda un'altra email).
  const invio = useInvioUnico();
  const idInviti = useRef(new Map<string, string>());
  const idPer = (indirizzo: string) => {
    const k = indirizzo.trim().toLowerCase();
    const id = idInviti.current.get(k) ?? crypto.randomUUID();
    idInviti.current.set(k, id);
    return id;
  };
  const [email, setEmail] = useState('');
  const [ruolo, setRuolo] = useState<RuoloScelto>('dipendente');
  const [fine, setFine] = useState('');
  const [tutte, setTutte] = useState(sedi.length <= 1);
  const [scelte, setScelte] = useState<string[]>([]);
  // Collaudo M-11: errori trovati prima dell'invio, mostrati sul campo.
  const [locali, setLocali] = useState<ErroriInvito>({});
  const server = erroriServer(invita.error);
  const fineVicina =
    invita.error instanceof ErroreApi && invita.error.codice === 'SCADENZA_NON_VALIDA';
  const minimoFine = primoGiornoFineAccesso();
  const erroreEmail = locali.email ? [t(locali.email)] : server['email'];
  const testoFine = { data: dataIt(minimoFine), giorni: VALIDITA_LINK_ORE.invito / 24 };
  const erroreFine = locali.validoAl
    ? [t(locali.validoAl, testoFine)]
    : fineVicina
      ? [t('fineTroppoVicina', testoFine)]
      : server['validoAl'];

  function invia() {
    const trovati: ErroriInvito = {
      email: erroreEmailInvito(email),
      validoAl: ruolo === 'auditor' ? erroreFineAccesso(fine) : null,
    };
    setLocali(trovati);
    if (trovati.email || trovati.validoAl) {
      invita.reset();
      return;
    }
    void invio(async () => {
      const i = await invita.mutateAsync({
        id: idPer(email),
        email: email.trim(),
        ruolo,
        tutteLeSedi: tutte,
        sedi: tutte ? [] : scelte,
        ...(ruolo === 'auditor' && fine ? { validoAl: fineGiorno(fine).toISOString() } : {}),
      });
      onInviato(i.email);
    });
  }

  return (
    <PannelloModulo
      titolo={t('invita')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('inviaInvito')}
      azioneInCorso={t('invioInCorso')}
      inCorso={invita.isPending}
      avviso={invita.error ? <AvvisoErrore errore={invita.error} /> : null}
    >
      <Campo
        etichetta={t('email')}
        type="email"
        inputMode="email"
        autoComplete="off"
        data-autofocus=""
        value={email}
        errori={erroreEmail}
        onChange={(e) => {
          setEmail(e.target.value);
          setLocali((v) => ({ ...v, email: null }));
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
          min={minimoFine}
          value={fine}
          errori={erroreFine}
          onChange={(e) => {
            setFine(e.target.value);
            setLocali((v) => ({ ...v, validoAl: null }));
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
    </PannelloModulo>
  );
}

/** Ruolo e sedi di una persona che ha già l'accesso. */
export function ModificaPersona({
  tenantId,
  m,
  sedi,
  conAdmin,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  m: MembroApi;
  sedi: SedeBreve[];
  conAdmin: boolean;
  onChiudi: () => void;
  onSalvata: () => void;
}) {
  const { t } = useTranslation('persone');
  const modifica = useModificaMembro(tenantId);
  const [ruolo, setRuolo] = useState<RuoloInvitabile>(
    m.ruolo === 'auditor' ? 'dipendente' : m.ruolo,
  );
  const [tutte, setTutte] = useState(m.tutteLeSedi);
  const [scelte, setScelte] = useState(m.sedi);
  return (
    <PannelloModulo
      titolo={t('modifica', { nome: m.nome })}
      descrizione={m.email}
      onChiudi={onChiudi}
      onInvia={() => {
        modifica.mutate(
          { id: m.id, ruolo, tutteLeSedi: tutte, sedi: tutte ? [] : scelte },
          { onSuccess: onSalvata },
        );
      }}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={modifica.isPending}
      avviso={modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
    >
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
    </PannelloModulo>
  );
}
