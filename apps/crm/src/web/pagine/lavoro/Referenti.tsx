import { Pulsante } from '@haccp/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import * as z from 'zod/mini';
import { chiamateLavoro, type DatiReferente } from '../../api/lavoro.js';
import { cambiaScheda, conReferente } from '../../api/memoria-lavoro.js';
import type { Referente } from '../../api/schemi.js';
import { Campo } from '../../componenti/Campo.js';
import { Casella, Conferma, PannelloModulo } from '../../componenti/Modulo.js';
import { it } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';
import { differenze } from './ModuloPromemoria.js';

const t = lavoro.referenti;
const c = lavoro.comune;
const schemaEmail = z.email();

/** Le stesse regole del servizio: cifre, spazi e i segni usati nei numeri, almeno tre cifre. */
export const telefonoValido = (testo: string): boolean =>
  /^[0-9+()./ -]+$/.test(testo) && testo.replaceAll(/[^0-9]/g, '').length >= 3;

const oNiente = (testo: string): string | null => (testo.trim() === '' ? null : testo.trim());

type Errori = Partial<Record<'nome' | 'telefono' | 'email', string>>;

function ModuloReferente({
  aziendaId,
  referente,
  primo,
  onChiudi,
}: {
  aziendaId: string;
  /** Senza: se ne crea uno. */
  referente?: Referente;
  /** Non ce ne sono altri: di partenza è quello da chiamare. */
  primo?: boolean;
  onChiudi: () => void;
}) {
  const client = useQueryClient();
  const [partenza] = useState<DatiReferente>({
    nome: referente?.nome ?? '',
    ruolo: referente?.ruolo ?? null,
    telefono: referente?.telefono ?? null,
    email: referente?.email ?? null,
    principale: referente?.principale ?? primo ?? false,
  });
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
  const cambiati = differenze(partenza, dati);
  const sporco = Object.keys(cambiati).length > 0;
  const salva = useMutation({
    mutationFn: () =>
      referente
        ? chiamateLavoro.modificaReferente(referente.id, cambiati)
        : chiamateLavoro.creaReferente(aziendaId, dati),
    gcTime: 0,
    onSuccess: (r) => {
      cambiaScheda(client, aziendaId, (s) => ({ referenti: conReferente(s.referenti, r) }));
      onChiudi();
    },
  });
  const campo = (nome: keyof typeof scritti) => ({
    value: scritti[nome],
    autoComplete: 'off',
    onChange: (e: { target: { value: string } }) => {
      setScritti((s) => ({ ...s, [nome]: e.target.value }));
      setErrori({});
    },
  });
  return (
    <PannelloModulo
      titolo={referente ? t.modifica : t.nuovoTitolo}
      nonSalvato={sporco}
      inCorso={salva.isPending}
      errore={salva.error}
      onChiudi={onChiudi}
      onInvia={() => {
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
        if (Object.keys(trovati).length > 0) return;
        if (sporco) salva.mutate();
        else onChiudi();
      }}
    >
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
    </PannelloModulo>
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
        <ModuloReferente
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
  const client = useQueryClient();
  const [aperto, setAperto] = useState<'modifica' | 'elimina' | null>(null);
  const chiudi = () => {
    setAperto(null);
  };
  const elimina = useMutation({
    mutationFn: () => chiamateLavoro.eliminaReferente(referente.id),
    onSuccess: () => {
      cambiaScheda(client, aziendaId, (s) => ({
        referenti: s.referenti.filter((r) => r.id !== referente.id),
      }));
    },
  });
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
        <ModuloReferente aziendaId={aziendaId} referente={referente} onChiudi={chiudi} />
      ) : null}
      {aperto === 'elimina' ? (
        <Conferma
          titolo={t.eliminaTitolo}
          testo={t.eliminaTesto}
          inCorso={elimina.isPending}
          errore={elimina.error}
          onChiudi={chiudi}
          onConferma={() => {
            elimina.mutate();
          }}
        />
      ) : null}
    </div>
  );
}
