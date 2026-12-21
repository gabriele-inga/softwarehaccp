import { Pulsante } from '@haccp/ui';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import * as z from 'zod/mini';
import { chiamate } from '../../api/chiamate.js';
import { chiamateLavoro, type DatiReferente } from '../../api/lavoro.js';
import { cambiaScheda, conReferente, rileggiScheda } from '../../api/memoria-lavoro.js';
import type { Referente } from '../../api/schemi.js';
import { Campo } from '../../componenti/Campo.js';
import { Casella, Conferma, PannelloModulo } from '../../componenti/Modulo.js';
import { it } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';
import {
  AvvisoConflitto,
  CampiAttuali,
  nomeAzione,
  useCampiCambiati,
  useConVersione,
} from './conflitto.js';
import { differenze } from './ModuloPromemoria.js';

const t = lavoro.referenti;
const c = lavoro.comune;
const conflitto = lavoro.conflitto;
const schemaEmail = z.email();

/** Le stesse regole del servizio: cifre, spazi e i segni usati nei numeri, almeno tre cifre. */
export const telefonoValido = (testo: string): boolean =>
  /^[0-9+()./ -]+$/.test(testo) && testo.replaceAll(/[^0-9]/g, '').length >= 3;

const oNiente = (testo: string): string | null => (testo.trim() === '' ? null : testo.trim());

type Errori = Partial<Record<'nome' | 'telefono' | 'email', string>>;

/** I campi di un referente e i loro controlli, per crearlo e per modificarlo. */
function useCampiReferente(partenza: DatiReferente) {
  const [scritti, setScritti] = useState({
    nome: partenza.nome,
    ruolo: partenza.ruolo ?? '',
    telefono: partenza.telefono ?? '',
    email: partenza.email ?? '',
  });
  const [principale, setPrincipale] = useState(partenza.principale);
  const [errori, setErrori] = useState<Errori>({});
  const dati: DatiReferente = {
    nome: scritti.nome.trim(),
    ruolo: oNiente(scritti.ruolo),
    telefono: oNiente(scritti.telefono),
    email: oNiente(scritti.email),
    principale,
  };
  const campo = (nome: keyof typeof scritti) => ({
    value: scritti[nome],
    autoComplete: 'off',
    onChange: (e: { target: { value: string } }) => {
      setScritti((s) => ({ ...s, [nome]: e.target.value }));
      setErrori({});
    },
  });
  return {
    dati,
    /** Vero se si può mandare. */
    controllato: () => {
      const trovati: Errori = {
        ...(dati.nome === '' ? { nome: it.campi.obbligatorio } : {}),
        ...(dati.telefono !== null && !telefonoValido(dati.telefono)
          ? { telefono: t.telefonoNonValido }
          : {}),
        ...(dati.email !== null && !schemaEmail.safeParse(dati.email).success
          ? { email: it.campi.emailNonValida }
          : {}),
      };
      setErrori(trovati);
      return Object.keys(trovati).length === 0;
    },
    campi: (
      <>
        <Campo
          etichetta={t.nome}
          data-autofocus=""
          maxLength={200}
          errore={errori.nome}
          {...campo('nome')}
        />
        <Campo etichetta={t.ruolo} maxLength={120} {...campo('ruolo')} />
        <Campo
          etichetta={t.telefono}
          type="tel"
          maxLength={40}
          errore={errori.telefono}
          {...campo('telefono')}
        />
        <Campo
          etichetta={t.email}
          type="email"
          maxLength={254}
          errore={errori.email}
          {...campo('email')}
        />
        <Casella
          etichetta={t.principale}
          checked={principale}
          onChange={(e) => {
            setPrincipale(e.target.checked);
          }}
        />
      </>
    ),
  };
}

/** Si vede subito, e poi si rilegge: può essere cambiato anche il principale di prima. */
function mettiReferente(client: QueryClient, aziendaId: string, r: Referente | undefined): void {
  if (r) cambiaScheda(client, aziendaId, (s) => ({ referenti: conReferente(s.referenti, r) }));
  rileggiScheda(client, aziendaId);
}

function NuovoReferente({
  aziendaId,
  primo,
  onChiudi,
}: {
  aziendaId: string;
  /** Non ce ne sono altri: di partenza è quello da chiamare. */
  primo: boolean;
  onChiudi: () => void;
}) {
  const client = useQueryClient();
  const [partenza] = useState<DatiReferente>({
    nome: '',
    ruolo: null,
    telefono: null,
    email: null,
    principale: primo,
  });
  const { dati, controllato, campi } = useCampiReferente(partenza);
  const crea = useMutation({
    mutationFn: () => chiamateLavoro.creaReferente(aziendaId, dati),
    gcTime: 0,
    onSuccess: (r) => {
      mettiReferente(client, aziendaId, r);
      onChiudi();
    },
  });
  return (
    <PannelloModulo
      titolo={t.nuovoTitolo}
      nonSalvato={Object.keys(differenze(partenza, dati)).length > 0}
      inCorso={crea.isPending}
      errore={crea.error}
      onChiudi={onChiudi}
      onInvia={() => {
        if (controllato()) crea.mutate();
      }}
    >
      {campi}
    </PannelloModulo>
  );
}

const rileggiQuesto = async (aziendaId: string, id: string) =>
  (await chiamate.scheda(aziendaId)).referenti.find((r) => r.id === id);

const referenteAttuale = (r: Referente) => (
  <CampiAttuali
    campi={[
      [t.nome, r.nome],
      [t.ruolo, r.ruolo ?? it.comune.nonIndicato],
      [t.telefono, r.telefono ?? it.comune.nonIndicato],
      [t.email, r.email ?? it.comune.nonIndicato],
      [t.principale, r.principale ? conflitto.referente.si : conflitto.referente.no],
    ]}
  />
);

function ModificaReferente({
  aziendaId,
  referente,
  onChiudi,
}: {
  aziendaId: string;
  referente: Referente;
  onChiudi: () => void;
}) {
  const client = useQueryClient();
  // Com'era all'apertura, anche se la scheda si rilegge intanto.
  const [visto] = useState(referente);
  const { nome, ruolo, telefono, email, principale } = visto;
  const partenza: DatiReferente = { nome, ruolo, telefono, email, principale };
  const { dati, controllato, campi } = useCampiReferente(partenza);
  const { cambiati, sporco, segnaMandati } = useCampiCambiati(partenza, dati);
  const salva = useConVersione({
    visto,
    manda: (versione) => chiamateLavoro.modificaReferente(visto.id, { ...cambiati, versione }),
    rileggi: () => rileggiQuesto(aziendaId, visto.id),
    onFatto: (r) => {
      mettiReferente(client, aziendaId, r);
      onChiudi();
    },
  });
  return (
    <PannelloModulo
      titolo={t.modifica}
      nonSalvato={sporco}
      inCorso={salva.inCorso}
      errore={salva.errore}
      salva={nomeAzione(salva.fase, { normale: c.salva, loStesso: conflitto.salvaLoStesso })}
      onChiudi={() => {
        if (salva.daRileggere) rileggiScheda(client, aziendaId);
        onChiudi();
      }}
      onInvia={() => {
        if (!controllato()) return;
        if (!sporco) {
          onChiudi();
          return;
        }
        segnaMandati();
        salva.avanti();
      }}
    >
      <AvvisoConflitto
        fase={salva.fase}
        inCorso={salva.inCorso}
        cambiato={conflitto.referente.cambiato}
        sparito={conflitto.referente.sparito}
        conseguenza={conflitto.salvandoCampi}
        mostra={referenteAttuale}
      />
      {campi}
    </PannelloModulo>
  );
}

function EliminaReferente({
  aziendaId,
  referente,
  onChiudi,
}: {
  aziendaId: string;
  referente: Referente;
  onChiudi: () => void;
}) {
  const client = useQueryClient();
  const [visto] = useState(referente);
  const elimina = useConVersione({
    visto,
    manda: (versione) => chiamateLavoro.eliminaReferente(visto.id, { versione }),
    rileggi: () => rileggiQuesto(aziendaId, visto.id),
    onFatto: () => {
      cambiaScheda(client, aziendaId, (s) => ({
        referenti: s.referenti.filter((r) => r.id !== visto.id),
      }));
      onChiudi();
    },
  });
  return (
    <Conferma
      titolo={t.eliminaTitolo}
      testo={t.eliminaTesto}
      avviso={
        elimina.daRileggere ? (
          <AvvisoConflitto
            fase={elimina.fase}
            inCorso={elimina.inCorso}
            cambiato={conflitto.referente.cambiato}
            sparito={conflitto.giaEliminato}
            conseguenza={conflitto.eliminando}
            mostra={referenteAttuale}
          />
        ) : undefined
      }
      azione={nomeAzione(elimina.fase, {
        normale: c.elimina,
        loStesso: conflitto.eliminaLoStesso,
      })}
      inCorso={elimina.inCorso}
      errore={elimina.errore}
      onChiudi={() => {
        if (elimina.daRileggere) rileggiScheda(client, aziendaId);
        onChiudi();
      }}
      onConferma={elimina.avanti}
    />
  );
}

export function AggiungiReferente({ aziendaId, primo }: { aziendaId: string; primo: boolean }) {
  const [aperto, setAperto] = useState(false);
  return (
    <>
      <Pulsante
        variante="secondario"
        className="self-start"
        onClick={() => {
          setAperto(true);
        }}
      >
        <UserPlus aria-hidden="true" className="size-5 md:size-4" />
        {t.aggiungi}
      </Pulsante>
      {aperto ? (
        <NuovoReferente
          aziendaId={aziendaId}
          primo={primo}
          onChiudi={() => {
            setAperto(false);
          }}
        />
      ) : null}
    </>
  );
}

/** «Modifica» ed «Elimina» sotto un referente. */
export function AzioniReferente({
  aziendaId,
  referente,
}: {
  aziendaId: string;
  referente: Referente;
}) {
  const [aperto, setAperto] = useState<'modifica' | 'elimina' | null>(null);
  const chiudi = () => {
    setAperto(null);
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Pulsante
        variante="fantasma"
        dimensione="compatto"
        aria-label={lavoro.promemoria.di(c.modifica, referente.nome)}
        onClick={() => {
          setAperto('modifica');
        }}
      >
        {c.modifica}
      </Pulsante>
      <Pulsante
        variante="fantasma"
        dimensione="compatto"
        aria-label={lavoro.promemoria.di(c.elimina, referente.nome)}
        onClick={() => {
          setAperto('elimina');
        }}
      >
        {c.elimina}
      </Pulsante>
      {aperto === 'modifica' ? (
        <ModificaReferente aziendaId={aziendaId} referente={referente} onChiudi={chiudi} />
      ) : null}
      {aperto === 'elimina' ? (
        <EliminaReferente aziendaId={aziendaId} referente={referente} onChiudi={chiudi} />
      ) : null}
    </div>
  );
}
