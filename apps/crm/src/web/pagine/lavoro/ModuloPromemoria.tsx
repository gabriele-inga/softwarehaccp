import { Pulsante } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { conCodice } from '../../api/errori.js';
import { chiamateLavoro, type DatiPromemoria, type Promemoria } from '../../api/lavoro.js';
import { rileggiPromemoria } from '../../api/memoria-lavoro.js';
import { querySessione } from '../../api/query.js';
import { Campo } from '../../componenti/Campo.js';
import { Conferma, PannelloModulo, useChiaveInvio } from '../../componenti/Modulo.js';
import { it } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';
import { giorniPrima, giorno } from '../clienti/testi-riga.js';
import {
  AvvisoConflitto,
  CampiAttuali,
  nomeAzione,
  useCampiCambiati,
  useConVersione,
} from './conflitto.js';
import { SceltaOperatore } from './SceltaOperatore.js';

const t = lavoro.promemoria;
const conflitto = lavoro.conflitto;
export const MASSIMO_TITOLO = 200;

/** Il campo data del browser dà una data intera o niente. */
export const dataValida = (data: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(data);

interface Errori {
  titolo?: string;
  scadenza?: string;
}

const controlla = ({ titolo, scadenza }: DatiPromemoria): Errori => ({
  ...(titolo.trim() === '' ? { titolo: it.campi.obbligatorio } : {}),
  ...(dataValida(scadenza) ? {} : { scadenza: t.dataNonValida }),
});

function Campi({
  dati,
  errori,
  attuale,
  onCambia,
}: {
  dati: DatiPromemoria;
  errori: Errori;
  attuale: { id: string; nome: string } | null;
  onCambia: (campi: Partial<DatiPromemoria>) => void;
}) {
  return (
    <>
      <Campo
        etichetta={t.cheCosa}
        data-autofocus=""
        maxLength={MASSIMO_TITOLO}
        autoComplete="off"
        value={dati.titolo}
        errore={errori.titolo}
        onChange={(e) => {
          onCambia({ titolo: e.target.value });
        }}
      />
      <Campo
        etichetta={t.quando}
        type="date"
        value={dati.scadenza}
        errore={errori.scadenza}
        onChange={(e) => {
          onCambia({ scadenza: e.target.value });
        }}
      />
      <SceltaOperatore
        etichetta={t.chi}
        valore={dati.assegnatarioId}
        attuale={attuale}
        onCambia={(assegnatarioId) => {
          onCambia({ assegnatarioId });
        }}
      />
    </>
  );
}

function useModulo(partenza: DatiPromemoria) {
  const [dati, setDati] = useState(partenza);
  const [errori, setErrori] = useState<Errori>({});
  return {
    dati,
    errori,
    cambia: (campi: Partial<DatiPromemoria>) => {
      setDati((d) => ({ ...d, ...campi }));
      setErrori({});
    },
    /** Vero se si può mandare. */
    controllato: () => {
      const trovati = controlla(dati);
      setErrori(trovati);
      return Object.keys(trovati).length === 0;
    },
  };
}

/** Un promemoria nuovo: di partenza è per domani ed è di chi lo scrive. */
export function NuovoPromemoria({
  aziendaId,
  oggi,
  onChiudi,
}: {
  aziendaId: string;
  oggi: string;
  onChiudi: () => void;
}) {
  const client = useQueryClient();
  const io = useQuery(querySessione).data?.operatore ?? null;
  const [chiave, cambiaChiave] = useChiaveInvio();
  const {
    dati: scritti,
    errori,
    cambia,
    controllato,
  } = useModulo({ titolo: '', scadenza: giorniPrima(oggi, -1), assegnatarioId: '' });
  // Finché non si sceglie un'altra persona è di chi lo scrive, anche se la sessione arriva dopo.
  const dati = { ...scritti, assegnatarioId: scritti.assegnatarioId || (io?.id ?? '') };
  const crea = useMutation({
    mutationFn: () =>
      chiamateLavoro.creaPromemoria(aziendaId, { ...dati, titolo: dati.titolo.trim(), chiave }),
    gcTime: 0,
    onSuccess: () => {
      rileggiPromemoria(client);
      onChiudi();
    },
    onError: (e) => {
      if (!conCodice(e, 'CHIAVE_GIA_USATA')) return;
      cambiaChiave();
      rileggiPromemoria(client);
    },
  });
  return (
    <PannelloModulo
      titolo={t.nuovo}
      nonSalvato={dati.titolo.trim() !== ''}
      pronto={io !== null}
      inCorso={crea.isPending}
      errore={crea.error}
      onChiudi={onChiudi}
      onInvia={() => {
        if (controllato()) crea.mutate();
      }}
    >
      <Campi dati={dati} errori={errori} attuale={io} onCambia={cambia} />
    </PannelloModulo>
  );
}

/** Solo ciò che è cambiato rispetto a quando si è aperto il modulo. */
export function differenze<T extends object>(prima: T, dopo: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(dopo).filter(([k, v]) => v !== prima[k as keyof T]),
  ) as Partial<T>;
}

/** Com'è adesso, tra quelli ancora da fare della stessa azienda. */
const rileggiQuesto = async (p: Promemoria) =>
  (await chiamateLavoro.promemoria({ aziendaId: p.azienda.id })).promemoria.find(
    (x) => x.id === p.id,
  );

const promemoriaAttuale = (p: Promemoria) => (
  <CampiAttuali
    campi={[
      [t.cheCosa, p.titolo],
      [t.quando, giorno(p.scadenza)],
      [t.chi, p.assegnatario.nome],
    ]}
  />
);

function TogliPromemoria({
  promemoria,
  onFatto,
  onChiudi,
}: {
  promemoria: Promemoria;
  onFatto: () => void;
  /** `daRileggere`: intanto è cambiato, l'elenco dietro è vecchio. */
  onChiudi: (daRileggere: boolean) => void;
}) {
  const [partenza] = useState(promemoria);
  const togli = useConVersione({
    visto: partenza,
    manda: (versione) =>
      chiamateLavoro.modificaPromemoria(partenza.id, { stato: 'annullato', versione }),
    rileggi: () => rileggiQuesto(partenza),
    onFatto,
  });
  return (
    <Conferma
      titolo={t.togliTitolo}
      testo={t.togliTesto}
      avviso={
        togli.daRileggere ? (
          <AvvisoConflitto
            fase={togli.fase}
            inCorso={togli.inCorso}
            cambiato={conflitto.promemoria.cambiato}
            sparito={conflitto.promemoria.chiuso}
            conseguenza={conflitto.promemoria.togliendo}
            mostra={promemoriaAttuale}
          />
        ) : undefined
      }
      azione={nomeAzione(togli.fase, {
        normale: t.togliConferma,
        loStesso: conflitto.togliLoStesso,
      })}
      inCorso={togli.inCorso}
      errore={togli.errore}
      onConferma={togli.avanti}
      onChiudi={() => {
        onChiudi(togli.daRileggere);
      }}
    />
  );
}

export function ModificaPromemoria({
  promemoria,
  adesso,
  onChiudi,
}: {
  promemoria: Promemoria;
  adesso: Promemoria | undefined;
  onChiudi: () => void;
}) {
  const client = useQueryClient();
  // Com'era all'apertura, anche se l'elenco si rilegge intanto.
  const [p] = useState(promemoria);
  const [toglie, setToglie] = useState(false);
  const [vecchio, setVecchio] = useState(false);
  const partenza = {
    titolo: p.titolo,
    scadenza: p.scadenza,
    assegnatarioId: p.assegnatario.id,
  };
  const { dati, errori, cambia, controllato } = useModulo(partenza);
  const { cambiati, sporco, segnaMandati } = useCampiCambiati(partenza, {
    ...dati,
    titolo: dati.titolo.trim(),
  });
  const fine = () => {
    rileggiPromemoria(client);
    onChiudi();
  };
  const salva = useConVersione({
    visto: p,
    manda: (versione) => chiamateLavoro.modificaPromemoria(p.id, { ...cambiati, versione }),
    rileggi: () => rileggiQuesto(p),
    onFatto: fine,
  });
  const attuale = salva.fase.tipo === 'cambiato' ? salva.fase.attuale : p;
  return (
    <>
      <PannelloModulo
        titolo={t.modificaTitolo}
        nonSalvato={sporco}
        inCorso={salva.inCorso}
        errore={salva.errore}
        salva={nomeAzione(salva.fase, {
          normale: lavoro.comune.salva,
          loStesso: conflitto.salvaLoStesso,
        })}
        onChiudi={salva.daRileggere || vecchio ? fine : onChiudi}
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
          visto={p}
          adesso={adesso}
          inCorso={salva.inCorso}
          cambiato={conflitto.promemoria.cambiato}
          sparito={conflitto.promemoria.chiusoConTesto}
          conseguenza={conflitto.salvandoCampi}
          mostra={promemoriaAttuale}
        />
        <Campi dati={dati} errori={errori} attuale={p.assegnatario} onCambia={cambia} />
        {salva.fase.tipo === 'sparito' ? null : (
          <Pulsante
            variante="secondario"
            className="self-start"
            onClick={() => {
              setToglie(true);
            }}
          >
            {t.togli}
          </Pulsante>
        )}
      </PannelloModulo>
      {toglie ? (
        <TogliPromemoria
          promemoria={attuale}
          onFatto={fine}
          onChiudi={(daRileggere) => {
            if (daRileggere) setVecchio(true);
            setToglie(false);
          }}
        />
      ) : null}
    </>
  );
}
