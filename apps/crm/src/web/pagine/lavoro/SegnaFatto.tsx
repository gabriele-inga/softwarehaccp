import { Avviso } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { conCodice } from '../../api/errori.js';
import { chiamateLavoro, type Promemoria, type TipoNota } from '../../api/lavoro.js';
import { mettiNota, rileggiNote, rileggiPromemoria } from '../../api/memoria-lavoro.js';
import { querySessione } from '../../api/query.js';
import { Campo } from '../../componenti/Campo.js';
import { CampoArea, Casella, PannelloModulo, useChiaveInvio } from '../../componenti/Modulo.js';
import { it } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';
import { giorniPrima } from '../clienti/testi-riga.js';
import { dataValida, MASSIMO_TITOLO } from './ModuloPromemoria.js';
import { erroreTesto, SceltaTipo } from './Note.js';

const t = lavoro.fatto;
const p = lavoro.promemoria;

/**
 * Chiude un promemoria. Com'è andata è facoltativo; «per risentirlo» ne crea un altro con una
 * seconda chiamata, solo se la prima è riuscita: se fallisce la seconda, si riprova solo quella.
 */
export function SegnaFatto({
  promemoria,
  oggi,
  onChiudi,
}: {
  promemoria: Promemoria;
  oggi: string;
  onChiudi: () => void;
}) {
  const client = useQueryClient();
  const io = useQuery(querySessione).data?.operatore.id;
  const [tipo, setTipo] = useState<TipoNota>('telefonata');
  const [testo, setTesto] = useState('');
  const [risentire, setRisentire] = useState(false);
  const [titolo, setTitolo] = useState(promemoria.titolo);
  const [quando, setQuando] = useState(() => giorniPrima(oggi, -7));
  const [errori, setErrori] = useState<{ testo?: string; titolo?: string; quando?: string }>({});
  const [chiave, cambiaChiave] = useChiaveInvio();
  /** Il promemoria è già stato chiuso: vale anche se poi la seconda chiamata fallisce. */
  const chiuso = useRef(false);
  const [soloMeta, setSoloMeta] = useState(false);

  const salva = useMutation({
    mutationFn: async () => {
      if (!chiuso.current) {
        const { nota } = await chiamateLavoro.completa(
          promemoria.id,
          testo.trim() === '' ? undefined : { tipo, testo: testo.trim() },
        );
        chiuso.current = true;
        if (nota) mettiNota(client, promemoria.azienda.id, nota);
      }
      if (risentire) {
        await chiamateLavoro.creaPromemoria(promemoria.azienda.id, {
          titolo: titolo.trim(),
          scadenza: quando,
          // Un incarico nuovo va solo a chi è attivo: altrimenti lo prende chi lo sta creando.
          assegnatarioId: promemoria.assegnatario.attivo
            ? promemoria.assegnatario.id
            : (io ?? promemoria.assegnatario.id),
          chiave,
        });
      }
    },
    gcTime: 0,
    onSuccess: () => {
      rileggiPromemoria(client);
      onChiudi();
    },
    onError: (e) => {
      // Il nuovo c'è già con altri dati: si decide qui se salvarne un altro, mai da solo.
      if (conCodice(e, 'CHIAVE_GIA_USATA')) cambiaChiave();
      setSoloMeta(chiuso.current);
    },
  });

  const chiudi = () => {
    // Dopo un errore non si sa che cosa è arrivato: si rilegge. Farlo prima toglierebbe la riga,
    // e con lei questo pannello con il testo scritto.
    if (salva.isError || chiuso.current) {
      rileggiPromemoria(client);
      rileggiNote(client, promemoria.azienda.id);
    }
    onChiudi();
  };

  const giaChiuso = conCodice(salva.error, 'PROMEMORIA_CHIUSO');

  const invia = () => {
    const lungo = testo.trim() === '' ? null : erroreTesto(testo);
    const trovati = {
      ...(lungo === null ? {} : { testo: lungo }),
      ...(risentire && titolo.trim() === '' ? { titolo: it.campi.obbligatorio } : {}),
      ...(risentire && !dataValida(quando) ? { quando: p.dataNonValida } : {}),
    };
    setErrori(trovati);
    if (Object.keys(trovati).length === 0) salva.mutate();
  };

  return (
    <PannelloModulo
      titolo={t.titolo}
      nonSalvato={!soloMeta && testo.trim() !== ''}
      inCorso={salva.isPending}
      errore={giaChiuso ? null : salva.error}
      avviso={
        soloMeta ? (
          <Avviso tono="attenzione" role="status">
            <p>{t.soloMeta}</p>
          </Avviso>
        ) : giaChiuso ? (
          <Avviso tono="critico" role="alert">
            <p>{testo.trim() === '' ? t.giaChiuso : t.giaChiusoConTesto}</p>
          </Avviso>
        ) : null
      }
      salva={soloMeta ? t.riprovaNuovo : t.conferma}
      onChiudi={chiudi}
      onInvia={invia}
    >
      <p className="font-semibold [overflow-wrap:anywhere]">
        <bdi>{promemoria.titolo}</bdi>
      </p>
      {soloMeta ? null : (
        <>
          <CampoArea
            etichetta={t.comeAndata}
            aiuto={t.aiuto}
            errore={errori.testo}
            data-autofocus=""
            value={testo}
            onChange={(e) => {
              setTesto(e.target.value);
              setErrori({});
            }}
          />
          {testo.trim() === '' ? null : <SceltaTipo valore={tipo} onCambia={setTipo} />}
          <Casella
            etichetta={t.risentirlo}
            checked={risentire}
            onChange={(e) => {
              setRisentire(e.target.checked);
            }}
          />
        </>
      )}
      {risentire ? (
        <>
          <Campo
            etichetta={p.cheCosa}
            maxLength={MASSIMO_TITOLO}
            autoComplete="off"
            value={titolo}
            errore={errori.titolo}
            onChange={(e) => {
              setTitolo(e.target.value);
              setErrori({});
            }}
          />
          <Campo
            etichetta={p.quando}
            type="date"
            value={quando}
            errore={errori.quando}
            onChange={(e) => {
              setQuando(e.target.value);
              setErrori({});
            }}
          />
        </>
      ) : null}
    </PannelloModulo>
  );
}
