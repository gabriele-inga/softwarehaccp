import { Badge, ElencoRighe, IntestazioneScheda, Pulsante, Scheda, Scheletro } from '@haccp/ui';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText, Handshake, Mail, Phone, Presentation, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { conCodice } from '../../api/errori.js';
import {
  chiamateLavoro,
  chiaviLavoro,
  queryNote,
  TIPI_NOTA,
  type Nota,
  type TipoNota,
} from '../../api/lavoro.js';
import { mettiNota, togliNota } from '../../api/memoria-lavoro.js';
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

const t = lavoro.note;
const c = lavoro.comune;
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

function ModificaNota({
  aziendaId,
  nota,
  onChiudi,
}: {
  aziendaId: string;
  nota: Nota;
  onChiudi: () => void;
}) {
  const client = useQueryClient();
  const [tipo, setTipo] = useState(tipoNoto(nota.tipo));
  const [testo, setTesto] = useState(nota.testo);
  const [errore, setErrore] = useState<string | null>(null);
  const cambiata = tipo !== tipoNoto(nota.tipo) || testo.trim() !== nota.testo;
  const salva = useMutation({
    mutationFn: () => chiamateLavoro.modificaNota(nota.id, { tipo, testo: testo.trim() }),
    gcTime: 0,
    onSuccess: (nuova) => {
      mettiNota(client, aziendaId, nuova);
      onChiudi();
    },
  });
  return (
    <PannelloModulo
      titolo={t.modificaTitolo}
      nonSalvato={cambiata}
      inCorso={salva.isPending}
      errore={salva.error}
      onChiudi={onChiudi}
      onInvia={() => {
        const trovato = erroreTesto(testo);
        setErrore(trovato);
        if (trovato !== null) return;
        if (cambiata) salva.mutate();
        else onChiudi();
      }}
    >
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
  const elimina = useMutation({
    mutationFn: () => chiamateLavoro.eliminaNota(nota.id),
    onSuccess: () => {
      togliNota(client, aziendaId, nota.id);
      onChiudi();
    },
  });
  return (
    <Conferma
      titolo={t.eliminaTitolo}
      testo={t.eliminaTesto}
      inCorso={elimina.isPending}
      errore={elimina.error}
      onChiudi={onChiudi}
      onConferma={() => {
        elimina.mutate();
      }}
    />
  );
}

function RigaNota({ aziendaId, nota }: { aziendaId: string; nota: Nota }) {
  const [aperto, setAperto] = useState<'modifica' | 'elimina' | null>(null);
  const chiudi = () => {
    setAperto(null);
  };
  const tipo = tipoNoto(nota.tipo);
  const Icona = ICONE[tipo];
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <Badge icona={<Icona className="size-3.5" />}>{t.tipi[tipo]}</Badge>
        <span className="text-neutro-600 tabular-nums">
          {t.autore(nota.autore.nome, dataOra(nota.creataIl))}
          {nota.modificataIl === null ? null : (
            <span className="block">{t.modificata(dataOra(nota.modificataIl))}</span>
          )}
        </span>
      </div>
      {/* Sempre testo, senza collegamenti; `bdi` perché non cambi il verso di ciò che ha accanto. */}
      <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">
        <bdi>{nota.testo}</bdi>
      </p>
      {nota.modificabile || nota.eliminabile ? (
        <div className="flex flex-wrap gap-2">
          {nota.modificabile ? (
            <Pulsante
              variante="fantasma"
              dimensione="compatto"
              onClick={() => {
                setAperto('modifica');
              }}
            >
              {c.modifica}
            </Pulsante>
          ) : null}
          {nota.eliminabile ? (
            <Pulsante
              variante="fantasma"
              dimensione="compatto"
              onClick={() => {
                setAperto('elimina');
              }}
            >
              {c.elimina}
            </Pulsante>
          ) : null}
        </div>
      ) : null}
      {aperto === 'modifica' ? (
        <ModificaNota aziendaId={aziendaId} nota={nota} onChiudi={chiudi} />
      ) : null}
      {aperto === 'elimina' ? (
        <EliminaNota aziendaId={aziendaId} nota={nota} onChiudi={chiudi} />
      ) : null}
    </li>
  );
}

/** Le note di un'azienda: se ne scrive una e si leggono le altre, dalla più recente. */
export function Note({ aziendaId }: { aziendaId: string }) {
  const note = useInfiniteQuery(queryNote(aziendaId));
  const tutte = note.data?.pages.flatMap((p) => p.note);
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
              <RigaNota key={n.id} aziendaId={aziendaId} nota={n} />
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
    </Scheda>
  );
}
