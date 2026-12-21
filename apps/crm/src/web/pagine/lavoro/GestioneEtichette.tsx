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

const t = lavoro.etichette;
const c = lavoro.comune;

const coloreNoto = (colore: string | undefined): ColoreEtichetta =>
  COLORI_ETICHETTA.find((x) => x === colore) ?? 'neutro';

function ModuloEtichetta({
  etichetta,
  onChiudi,
}: {
  etichetta?: EtichettaUsata;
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

function RigaEtichetta({ etichetta: e }: { etichetta: EtichettaUsata }) {
  const client = useQueryClient();
  const [aperto, setAperto] = useState<'modifica' | 'elimina' | null>(null);
  const chiudi = () => {
    setAperto(null);
  };
  const elimina = useMutation({
    mutationFn: () => chiamateLavoro.eliminaEtichetta(e.id),
    onSuccess: () => {
      rileggiEtichette(client);
      chiudi();
    },
  });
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
            setAperto('modifica');
          }}
        >
          {c.modifica}
        </Pulsante>
        <Pulsante
          variante="fantasma"
          aria-label={lavoro.promemoria.di(c.elimina, e.nome)}
          onClick={() => {
            setAperto('elimina');
          }}
        >
          {c.elimina}
        </Pulsante>
      </span>
      {aperto === 'modifica' ? <ModuloEtichetta etichetta={e} onChiudi={chiudi} /> : null}
      {aperto === 'elimina' ? (
        <Conferma
          titolo={t.eliminaTitolo(e.nome)}
          testo={t.eliminaTesto(e.aziende)}
          inCorso={elimina.isPending}
          errore={elimina.error}
          onChiudi={chiudi}
          onConferma={() => {
            elimina.mutate();
          }}
        />
      ) : null}
    </li>
  );
}

/** Impostazioni → Etichette: si creano, si rinominano e si eliminano per tutte le aziende. */
export function GestioneEtichette() {
  const etichette = useQuery(queryEtichetteUsate);
  const [nuova, setNuova] = useState(false);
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
            <RigaEtichetta key={e.id} etichetta={e} />
          ))}
        </ElencoRighe>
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
