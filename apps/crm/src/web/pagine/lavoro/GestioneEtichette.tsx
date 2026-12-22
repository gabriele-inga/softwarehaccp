import { ElencoRighe, IntestazioneScheda, Pulsante, Scheda, Scheletro } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import {
  chiamateLavoro,
  COLORI_ETICHETTA,
  queryEtichetteUsate,
  type ColoreEtichetta,
  type EtichettaUsata,
} from '../../api/lavoro.js';
import { rileggiEtichette } from '../../api/memoria-lavoro.js';
import { Campo } from '../../componenti/Campo.js';
import { ErroreConRiprova } from '../../componenti/Errore.js';
import { EtichettaAzienda } from '../../componenti/EtichettaAzienda.js';
import { CampoScelta, Conferma, PannelloModulo } from '../../componenti/Modulo.js';
import { it } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';
import { CambiatoIntanto } from './conflitto.js';

const t = lavoro.etichette;
const c = lavoro.comune;

const coloreNoto = (colore: string | undefined): ColoreEtichetta =>
  COLORI_ETICHETTA.find((x) => x === colore) ?? 'neutro';

function ModuloEtichetta({
  etichetta,
  adesso,
  onChiudi,
}: {
  etichetta?: EtichettaUsata;
  /** Com'è nell'elenco dietro, che si aggiorna da solo. */
  adesso?: EtichettaUsata | undefined;
  onChiudi: () => void;
}) {
  const client = useQueryClient();
  const [nome, setNome] = useState(etichetta?.nome ?? '');
  const [colore, setColore] = useState(coloreNoto(etichetta?.colore));
  const [errore, setErrore] = useState<string>();
  const sporco =
    nome.trim() !== (etichetta?.nome ?? '') || colore !== coloreNoto(etichetta?.colore);
  const salva = useMutation({
    mutationFn: () => {
      const dati = { nome: nome.trim(), colore };
      return etichetta
        ? chiamateLavoro.modificaEtichetta(etichetta.id, dati)
        : chiamateLavoro.creaEtichetta(dati);
    },
    onSuccess: () => {
      rileggiEtichette(client);
      onChiudi();
    },
  });
  return (
    <PannelloModulo
      titolo={etichetta ? t.modificaTitolo : t.nuova}
      nonSalvato={sporco}
      inCorso={salva.isPending}
      errore={salva.error}
      onChiudi={onChiudi}
      onInvia={() => {
        if (nome.trim() === '') {
          setErrore(it.campi.obbligatorio);
          return;
        }
        if (sporco) salva.mutate();
        else onChiudi();
      }}
    >
      {etichetta &&
      adesso &&
      (adesso.nome !== etichetta.nome || adesso.colore !== etichetta.colore) ? (
        <CambiatoIntanto conseguenza={lavoro.conflitto.intantoTutto}>
          <EtichettaAzienda etichetta={adesso} />
        </CambiatoIntanto>
      ) : null}
      <Campo
        etichetta={t.nome}
        data-autofocus=""
        maxLength={40}
        autoComplete="off"
        value={nome}
        errore={errore}
        onChange={(e) => {
          setNome(e.target.value);
          setErrore(undefined);
        }}
      />
      <CampoScelta
        etichetta={t.colore}
        value={colore}
        onChange={(e) => {
          setColore(coloreNoto(e.target.value));
        }}
      >
        {COLORI_ETICHETTA.map((x) => (
          <option key={x} value={x}>
            {t.colori[x]}
          </option>
        ))}
      </CampoScelta>
      {nome.trim() === '' ? null : (
        <p className="flex">
          <EtichettaAzienda etichetta={{ id: '', nome: nome.trim(), colore }} />
        </p>
      )}
    </PannelloModulo>
  );
}

function EliminaEtichetta({
  etichetta: e,
  onChiudi,
}: {
  etichetta: EtichettaUsata;
  onChiudi: () => void;
}) {
  const client = useQueryClient();
  const elimina = useMutation({
    mutationFn: () => chiamateLavoro.eliminaEtichetta(e.id),
    onSuccess: () => {
      rileggiEtichette(client);
      onChiudi();
    },
  });
  return (
    <Conferma
      titolo={t.eliminaTitolo(e.nome)}
      testo={t.eliminaTesto(e.aziende)}
      inCorso={elimina.isPending}
      errore={elimina.error}
      onChiudi={onChiudi}
      onConferma={() => {
        elimina.mutate();
      }}
    />
  );
}

type Azione = 'modifica' | 'elimina';

function RigaEtichetta({
  etichetta: e,
  onApri,
}: {
  etichetta: EtichettaUsata;
  onApri: (azione: Azione) => void;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 max-md:basis-full">
        <EtichettaAzienda etichetta={e} />
        <span className="text-sm text-neutro-600 tabular-nums">{t.usata(e.aziende)}</span>
      </span>
      <span className="flex gap-2">
        <Pulsante
          variante="fantasma"
          aria-label={lavoro.promemoria.di(c.modifica, e.nome)}
          onClick={() => {
            onApri('modifica');
          }}
        >
          {c.modifica}
        </Pulsante>
        <Pulsante
          variante="fantasma"
          aria-label={lavoro.promemoria.di(c.elimina, e.nome)}
          onClick={() => {
            onApri('elimina');
          }}
        >
          {c.elimina}
        </Pulsante>
      </span>
    </li>
  );
}

/** Impostazioni → Etichette: si creano, si rinominano e si eliminano per tutte le aziende. */
export function GestioneEtichette() {
  const etichette = useQuery(queryEtichetteUsate);
  const [nuova, setNuova] = useState(false);
  /** Fuori dalle righe: se l'etichetta sparisce dall'elenco, il modulo resta. */
  const [aperta, setAperta] = useState<{ azione: Azione; etichetta: EtichettaUsata } | null>(null);
  const chiudi = () => {
    setAperta(null);
  };
  const elenco = etichette.data?.etichette;
  return (
    <Scheda spaziatura="nessuno" className="gap-0 overflow-hidden">
      <IntestazioneScheda
        className="p-4"
        titolo={t.titolo}
        descrizione={t.descrizione}
        azioni={
          <Pulsante
            onClick={() => {
              setNuova(true);
            }}
          >
            <Plus aria-hidden="true" className="size-5 md:size-4" />
            {t.nuova}
          </Pulsante>
        }
      />
      {etichette.error ? (
        <div className="border-t border-bordo p-4">
          <ErroreConRiprova
            errore={etichette.error}
            inCorso={etichette.isFetching}
            onRiprova={() => {
              void etichette.refetch();
            }}
          />
        </div>
      ) : null}
      {etichette.isPending ? (
        <div aria-busy="true" className="border-t border-bordo p-4">
          <span className="sr-only">{it.comune.caricamento}</span>
          <Scheletro className="h-4 w-1/2" />
        </div>
      ) : null}
      {elenco?.length === 0 ? (
        <p className="border-t border-bordo p-4 text-sm text-neutro-600">{t.nessuna}</p>
      ) : null}
      {elenco && elenco.length > 0 ? (
        <ElencoRighe aria-label={t.elenco} className="border-t border-bordo">
          {elenco.map((e) => (
            <RigaEtichetta
              key={e.id}
              etichetta={e}
              onApri={(azione) => {
                setAperta({ azione, etichetta: e });
              }}
            />
          ))}
        </ElencoRighe>
      ) : null}
      {aperta?.azione === 'modifica' ? (
        <ModuloEtichetta
          etichetta={aperta.etichetta}
          adesso={elenco?.find((e) => e.id === aperta.etichetta.id)}
          onChiudi={chiudi}
        />
      ) : null}
      {aperta?.azione === 'elimina' ? (
        <EliminaEtichetta etichetta={aperta.etichetta} onChiudi={chiudi} />
      ) : null}
      {nuova ? (
        <ModuloEtichetta
          onChiudi={() => {
            setNuova(false);
          }}
        />
      ) : null}
    </Scheda>
  );
}
