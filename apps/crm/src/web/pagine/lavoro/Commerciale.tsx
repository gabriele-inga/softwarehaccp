import { Pulsante } from '@haccp/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { chiamateLavoro, type DatiCommerciali } from '../../api/lavoro.js';
import { cambiaScheda } from '../../api/memoria-lavoro.js';
import type { SchedaAzienda } from '../../api/schemi.js';
import { Campo } from '../../componenti/Campo.js';
import { CampoScelta, PannelloModulo } from '../../componenti/Modulo.js';
import { it } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';
import { STATI_COMMERCIALI } from '../clienti/ricerca.js';
import { dataValida, differenze } from './ModuloPromemoria.js';
import { SceltaOperatore } from './SceltaOperatore.js';

const t = lavoro.commerciale;

function Modulo({
  aziendaId,
  commerciale: c,
  onChiudi,
}: {
  aziendaId: string;
  commerciale: SchedaAzienda['commerciale'];
  onChiudi: () => void;
}) {
  const client = useQueryClient();
  // Com'era all'apertura: se la scheda si rilegge intanto, le differenze restano quelle giuste.
  const [partenza] = useState<DatiCommerciali>({
    statoCommerciale: c.statoCommerciale,
    fineProva: c.fineProva,
    assegnatarioId: c.assegnatario?.id ?? null,
  });
  const [dati, setDati] = useState(partenza);
  const cambia = (campi: Partial<DatiCommerciali>) => {
    setDati((d) => ({ ...d, ...campi }));
  };
  const cambiati = differenze(partenza, dati);
  const sporco = Object.keys(cambiati).length > 0;
  const salva = useMutation({
    mutationFn: () => chiamateLavoro.commerciale(aziendaId, cambiati),
    onSuccess: (commerciale) => {
      cambiaScheda(client, aziendaId, () => ({ commerciale }));
      onChiudi();
    },
  });
  return (
    <PannelloModulo
      titolo={t.titolo}
      nonSalvato={sporco}
      inCorso={salva.isPending}
      errore={salva.error}
      onChiudi={onChiudi}
      onInvia={() => {
        if (sporco) salva.mutate();
        else onChiudi();
      }}
    >
      <CampoScelta
        etichetta={t.stato}
        data-autofocus=""
        value={dati.statoCommerciale}
        onChange={(e) => {
          const statoCommerciale = STATI_COMMERCIALI.find((s) => s === e.target.value);
          if (statoCommerciale) cambia({ statoCommerciale });
        }}
      >
        {STATI_COMMERCIALI.map((s) => (
          <option key={s} value={s}>
            {it.azienda.statiCommerciali[s]}
          </option>
        ))}
      </CampoScelta>
      <Campo
        etichetta={t.fineProva}
        aiuto={t.aiutoFineProva}
        type="date"
        value={dati.fineProva ?? ''}
        onChange={(e) => {
          cambia({ fineProva: dataValida(e.target.value) ? e.target.value : null });
        }}
      />
      <SceltaOperatore
        etichetta={t.assegnatario}
        nessuno={t.nessuno}
        valore={dati.assegnatarioId ?? ''}
        attuale={c.assegnatario}
        onCambia={(id) => {
          cambia({ assegnatarioId: id === '' ? null : id });
        }}
      />
    </PannelloModulo>
  );
}

/** «Modifica il rapporto»: rapporto con noi, fine della prova e chi segue l'azienda. */
export function ModificaCommerciale({ scheda }: { scheda: SchedaAzienda }) {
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
        <Pencil aria-hidden="true" className="size-5 md:size-4" />
        {t.modifica}
      </Pulsante>
      {aperto ? (
        <Modulo
          aziendaId={scheda.azienda.id}
          commerciale={scheda.commerciale}
          onChiudi={() => {
            setAperto(false);
          }}
        />
      ) : null}
    </>
  );
}
