import { Badge, ElencoRighe, IntestazioneScheda, Pulsante, Scheda, Scheletro } from '@haccp/ui';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText, Handshake, Mail, Phone, Presentation, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { conCodice } from '../../api/errori.js';
import {
  cercaNota,
  chiamateLavoro,
  chiaviLavoro,
  queryNote,
  TIPI_NOTA,
  type Nota,
  type TipoNota,
} from '../../api/lavoro.js';
import { mettiNota, rileggiNote, togliNota } from '../../api/memoria-lavoro.js';
import { ErroreConRiprova } from '../../componenti/Errore.js';
import { ErroreLavoro } from '../../componenti/ErroreLavoro.js';
import {
  BloccoUscita,
  CampoArea,
  CampoScelta,
  Conferma,
  PannelloModulo,
  useChiaveInvio,
} from '../../componenti/Modulo.js';
import { MostraAltre } from '../../componenti/MostraAltre.js';
import { dataOra } from '../../componenti/ora.js';
import { it } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';
import { AvvisoConflitto, nomeAzione, useConVersione } from './conflitto.js';

const t = lavoro.note;
const c = lavoro.comune;
const conflitto = lavoro.conflitto;
const MASSIMO = 5000;

const ICONE: Record<TipoNota, LucideIcon> = {
  telefonata: Phone,
  email: Mail,
  demo: Presentation,
  accordo: Handshake,
  altro: FileText,
};
const tipoNoto = (tipo: string): TipoNota => TIPI_NOTA.find((x) => x === tipo) ?? 'altro';

/** Che cosa non va nel testo, prima di mandarlo. `null` se va bene. */
export function erroreTesto(testo: string): string | null {
  const lungo = testo.trim().length;
  if (lungo === 0) return it.campi.obbligatorio;
  return lungo > MASSIMO ? t.troppoLunga(lungo - MASSIMO) : null;
}

export function SceltaTipo({
  valore,
  onCambia,
  className,
}: {
  valore: TipoNota;
  onCambia: (tipo: TipoNota) => void;
  className?: string;
}) {
  return (
    <CampoScelta
      etichetta={t.tipo}
      className={className}
      value={valore}
      onChange={(e) => {
        onCambia(tipoNoto(e.target.value));
      }}
    >
      {TIPI_NOTA.map((x) => (
        <option key={x} value={x}>
          {t.tipi[x]}
        </option>
      ))}
    </CampoScelta>
  );
}

/** Sempre aperta nella scheda: si scrive mentre si telefona, guardando il resto. */
function NuovaNota({ aziendaId }: { aziendaId: string }) {
  const client = useQueryClient();
  const [tipo, setTipo] = useState<TipoNota>('telefonata');
  const [testo, setTesto] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const [chiave, cambiaChiave] = useChiaveInvio();
  const crea = useMutation({
    mutationFn: () => chiamateLavoro.creaNota(aziendaId, { tipo, testo: testo.trim(), chiave }),
    // Il testo non resta in memoria oltre il salvataggio.
    gcTime: 0,
    onSuccess: (nota) => {
      mettiNota(client, aziendaId, nota);
      setTesto('');
      cambiaChiave();
    },
    onError: (e) => {
      if (!conCodice(e, 'CHIAVE_GIA_USATA')) return;
      // L'invio di prima era arrivato: si mostra, e quello che è scritto adesso è un'altra nota.
      cambiaChiave();
      void client.invalidateQueries({ queryKey: chiaviLavoro.note(aziendaId) });
    },
  });
  const sporco = testo.trim() !== '' && !crea.isPending;
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (crea.isPending) return;
        const trovato = erroreTesto(testo);
        setErrore(trovato);
        if (trovato === null) crea.mutate();
      }}
    >
      <CampoArea
        etichetta={t.nuova}
        aiuto={t.aiuto}
        errore={errore ?? undefined}
        rows={3}
        value={testo}
        onChange={(e) => {
          setTesto(e.target.value);
          setErrore(null);
        }}
      />
      {crea.error ? <ErroreLavoro errore={crea.error} /> : null}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <SceltaTipo valore={tipo} onCambia={setTipo} className="md:w-48" />
        <Pulsante type="submit" disabled={crea.isPending}>
          {crea.isPending ? c.salvataggio : t.salva}
        </Pulsante>
      </div>
      <BloccoUscita sporco={sporco} />
    </form>
  );
}

/** Chi ha scritto la nota e, se è cambiata, chi l'ha cambiata per ultimo. */
function ChiEQuando({ nota }: { nota: Nota }) {
  return (
    <>
      {t.autore(nota.autore.nome, dataOra(nota.creataIl))}
      {nota.modificataIl === null || nota.modificataDa === null ? null : (
        <span className="block">
          {t.modificata(nota.modificataDa.nome, dataOra(nota.modificataIl))}
        </span>
      )}
    </>
  );
}

const TestoDellaNota = ({ testo }: { testo: string }) => (
  /* Sempre testo, senza collegamenti; `bdi` perché non cambi il verso di ciò che ha accanto. */
  <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">
    <bdi>{testo}</bdi>
  </p>
);

/** La nota com'è adesso, dentro l'avviso del conflitto. */
const notaAttuale = (nota: Nota) => (
  <div className="flex flex-col gap-1">
    <p className="tabular-nums">
      {t.tipi[tipoNoto(nota.tipo)]} · <ChiEQuando nota={nota} />
    </p>
    <TestoDellaNota testo={nota.testo} />
  </div>
);

function ModificaNota({
  aziendaId,
  nota,
  adesso,
  onChiudi,
}: {
  aziendaId: string;
  nota: Nota;
  adesso: Nota | undefined;
  onChiudi: () => void;
}) {
  const client = useQueryClient();
  // Com'era all'apertura, anche se l'elenco si rilegge intanto.
  const [partenza] = useState(nota);
  const [tipo, setTipo] = useState(tipoNoto(partenza.tipo));
  const [testo, setTesto] = useState(partenza.testo);
  const [errore, setErrore] = useState<string | null>(null);
  const [chiave, cambiaChiave] = useChiaveInvio();
  const cambiata = tipo !== tipoNoto(partenza.tipo) || testo.trim() !== partenza.testo;
  const salva = useConVersione({
    visto: partenza,
    manda: (versione) =>
      chiamateLavoro.modificaNota(partenza.id, { tipo, testo: testo.trim(), versione }),
    rileggi: () => cercaNota(aziendaId, partenza.id),
    onFatto: (nuova) => {
      if (nuova) mettiNota(client, aziendaId, nuova);
      else rileggiNote(client, aziendaId);
      onChiudi();
    },
  });
  const sparita = salva.fase.tipo === 'sparito';
  const chiudi = () => {
    if (salva.daRileggere) rileggiNote(client, aziendaId);
    onChiudi();
  };
  /** L'altro l'ha eliminata: il testo si può tenere come nota nuova. */
  const crea = useMutation({
    mutationFn: () => chiamateLavoro.creaNota(aziendaId, { tipo, testo: testo.trim(), chiave }),
    gcTime: 0,
    onSuccess: chiudi,
    onError: (e) => {
      if (conCodice(e, 'CHIAVE_GIA_USATA')) cambiaChiave();
    },
  });
  return (
    <PannelloModulo
      titolo={t.modificaTitolo}
      nonSalvato={cambiata}
      inCorso={salva.inCorso || crea.isPending}
      errore={sparita ? crea.error : salva.errore}
      salva={
        nomeAzione(salva.fase, { normale: c.salva, loStesso: conflitto.salvaLoStesso }) ??
        conflitto.nota.salvaNuova
      }
      onChiudi={chiudi}
      onInvia={() => {
        const trovato = erroreTesto(testo);
        setErrore(trovato);
        if (trovato !== null) return;
        if (sparita) {
          // Il secondo clic di un doppio clic su «Salva» non crea una nota.
          if (!salva.appenaComparsa()) crea.mutate();
          return;
        }
        // Dopo un conflitto anche il testo di partenza è una modifica: l'altro l'ha cambiato.
        if (cambiata || salva.daRileggere) salva.avanti();
        else onChiudi();
      }}
    >
      <AvvisoConflitto
        fase={salva.fase}
        visto={partenza}
        adesso={adesso}
        inCorso={salva.inCorso}
        cambiato={conflitto.nota.cambiata}
        sparito={conflitto.nota.sparita}
        conseguenza={conflitto.nota.salvando}
        mostra={notaAttuale}
      />
      <SceltaTipo valore={tipo} onCambia={setTipo} />
      <CampoArea
        etichetta={t.testo}
        errore={errore ?? undefined}
        rows={10}
        data-autofocus=""
        value={testo}
        onChange={(e) => {
          setTesto(e.target.value);
          setErrore(null);
        }}
      />
    </PannelloModulo>
  );
}

function EliminaNota({
  aziendaId,
  nota,
  onChiudi,
}: {
  aziendaId: string;
  nota: Nota;
  onChiudi: () => void;
}) {
  const client = useQueryClient();
  const [partenza] = useState(nota);
  const elimina = useConVersione({
    visto: partenza,
    manda: (versione) => chiamateLavoro.eliminaNota(partenza.id, { versione }),
    rileggi: () => cercaNota(aziendaId, partenza.id),
    onFatto: () => {
      togliNota(client, aziendaId, partenza.id);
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
            cambiato={conflitto.nota.cambiata}
            sparito={conflitto.giaEliminato}
            conseguenza={conflitto.eliminando}
            mostra={notaAttuale}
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
        if (elimina.daRileggere) rileggiNote(client, aziendaId);
        onChiudi();
      }}
      onConferma={elimina.avanti}
    />
  );
}

type Azione = 'modifica' | 'elimina';

function RigaNota({ nota, onApri }: { nota: Nota; onApri: (azione: Azione) => void }) {
  const tipo = tipoNoto(nota.tipo);
  const Icona = ICONE[tipo];
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <Badge icona={<Icona className="size-3.5" />}>{t.tipi[tipo]}</Badge>
        <span className="text-neutro-600 tabular-nums">
          <ChiEQuando nota={nota} />
        </span>
      </div>
      <TestoDellaNota testo={nota.testo} />
      {/* Ognuno può cambiare ed eliminare ogni nota, anche quelle dell'altro (F-356). */}
      <div className="flex flex-wrap gap-2">
        <Pulsante
          variante="fantasma"
          dimensione="compatto"
          onClick={() => {
            onApri('modifica');
          }}
        >
          {c.modifica}
        </Pulsante>
        <Pulsante
          variante="fantasma"
          dimensione="compatto"
          onClick={() => {
            onApri('elimina');
          }}
        >
          {c.elimina}
        </Pulsante>
      </div>
    </li>
  );
}

/** Le note di un'azienda: se ne scrive una e si leggono le altre, dalla più recente. */
export function Note({ aziendaId }: { aziendaId: string }) {
  const note = useInfiniteQuery(queryNote(aziendaId));
  const tutte = note.data?.pages.flatMap((p) => p.note);
  /** Fuori dalle righe: se la nota sparisce dall'elenco, il modulo e il testo scritto restano. */
  const [aperta, setAperta] = useState<{ azione: Azione; nota: Nota } | null>(null);
  const chiudi = () => {
    setAperta(null);
  };
  return (
    <Scheda className="gap-4">
      <IntestazioneScheda titolo={t.titolo} />
      <NuovaNota aziendaId={aziendaId} />
      {note.error ? (
        <ErroreConRiprova
          errore={note.error}
          inCorso={note.isFetching}
          onRiprova={() => {
            void (note.isFetchNextPageError ? note.fetchNextPage() : note.refetch());
          }}
        />
      ) : null}
      {tutte === undefined ? (
        note.error ? null : (
          <div aria-busy="true" className="flex flex-col gap-3">
            <span className="sr-only">{it.comune.caricamento}</span>
            <Scheletro className="h-4 w-1/2" />
            <Scheletro className="h-12 w-full" />
          </div>
        )
      ) : tutte.length === 0 ? (
        <p className="text-sm text-neutro-600">{t.vuota}</p>
      ) : (
        <>
          <ElencoRighe aria-label={t.elenco} className="border-t border-bordo">
            {tutte.map((n) => (
              <RigaNota
                key={n.id}
                nota={n}
                onApri={(azione) => {
                  setAperta({ azione, nota: n });
                }}
              />
            ))}
          </ElencoRighe>
          {/* «Non c'è altro» si dice solo a chi ha chiesto le precedenti. */}
          {note.isFetchNextPageError ||
          (!note.hasNextPage && (note.data?.pages.length ?? 0) < 2) ? null : (
            <MostraAltre
              testo={t.precedenti}
              altre={note.hasNextPage}
              inCorso={note.isFetchingNextPage}
              onMostra={() => note.fetchNextPage()}
            />
          )}
        </>
      )}
      {aperta?.azione === 'modifica' ? (
        <ModificaNota
          aziendaId={aziendaId}
          nota={aperta.nota}
          adesso={tutte?.find((n) => n.id === aperta.nota.id)}
          onChiudi={chiudi}
        />
      ) : null}
      {aperta?.azione === 'elimina' ? (
        <EliminaNota aziendaId={aziendaId} nota={aperta.nota} onChiudi={chiudi} />
      ) : null}
    </Scheda>
  );
}
