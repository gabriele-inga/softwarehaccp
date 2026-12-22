import { Pulsante } from '@haccp/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { useRef, useState } from 'react';
import { chiamateLavoro, type DatiCommerciali } from '../../api/lavoro.js';
import { cambiaScheda } from '../../api/memoria-lavoro.js';
import type { SchedaAzienda } from '../../api/schemi.js';
import { Campo } from '../../componenti/Campo.js';
import { CampoScelta, PannelloModulo } from '../../componenti/Modulo.js';
import { it } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';
import { STATI_COMMERCIALI } from '../clienti/ricerca.js';
import { giorniPrima, giorno } from '../clienti/testi-riga.js';
import { CambiatoIntanto, CampiAttuali } from './conflitto.js';
import { dataValida, differenze } from './ModuloPromemoria.js';
import { SceltaOperatore } from './SceltaOperatore.js';

const t = lavoro.commerciale;
/** Quanto dura di solito la prova gratuita. */
const GIORNI_PROVA = 21;

/**
 * Le date da proporre a chi è in prova e non ne ha una: finiscono nel campo solo se si preme, e si
 * salvano solo con «Salva». Da oggi si propone solo quando quella dall'iscrizione è già passata.
 */
function proposte({ azienda, oggi }: SchedaAzienda): { data: string; testo: string }[] {
  if (azienda.stato !== 'prova') return [];
  const data = giorniPrima(azienda.iscrittaIl, -GIORNI_PROVA);
  const passata = data < oggi;
  const daIscrizione = {
    data,
    testo: t.proponiDaIscrizione(giorno(data), GIORNI_PROVA, passata),
  };
  if (!passata) return [daIscrizione];
  const daOggi = giorniPrima(oggi, -GIORNI_PROVA);
  return [daIscrizione, { data: daOggi, testo: t.proponiDaOggi(giorno(daOggi), GIORNI_PROVA) }];
}

function Modulo({ scheda, onChiudi }: { scheda: SchedaAzienda; onChiudi: () => void }) {
  const client = useQueryClient();
  const c = scheda.commerciale;
  const aziendaId = scheda.azienda.id;
  const campoFineProva = useRef<HTMLDivElement>(null);
  // Com'era all'apertura: se la scheda si rilegge intanto, le differenze restano quelle giuste.
  const [partenza] = useState<DatiCommerciali>({
    statoCommerciale: c.statoCommerciale,
    fineProva: c.fineProva,
    assegnatarioId: c.assegnatario?.id ?? null,
  });
  const [allApertura] = useState(c);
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
      {c === allApertura ? null : (
        <CambiatoIntanto conseguenza={lavoro.conflitto.intantoCampi}>
          <CampiAttuali
            campi={[
              [t.stato, it.azienda.statiCommerciali[c.statoCommerciale]],
              [t.fineProva, c.fineProva === null ? it.comune.nonIndicato : giorno(c.fineProva)],
              [t.assegnatario, c.assegnatario?.nome ?? t.nessuno],
            ]}
          />
        </CambiatoIntanto>
      )}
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
      <div ref={campoFineProva} className="flex flex-col items-start gap-2">
        <Campo
          etichetta={t.fineProva}
          aiuto={t.aiutoFineProva}
          className="w-full"
          type="date"
          value={dati.fineProva ?? ''}
          onChange={(e) => {
            cambia({ fineProva: dataValida(e.target.value) ? e.target.value : null });
          }}
        />
        {dati.fineProva === null
          ? proposte(scheda).map(({ data, testo }) => (
              <Pulsante
                key={data}
                type="button"
                variante="secondario"
                onClick={() => {
                  cambia({ fineProva: data });
                  // Il pulsante sparisce: il focus va alla data appena messa.
                  campoFineProva.current?.querySelector('input')?.focus();
                }}
              >
                {testo}
              </Pulsante>
            ))
          : null}
      </div>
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
          scheda={scheda}
          onChiudi={() => {
            setAperto(false);
          }}
        />
      ) : null}
    </>
  );
}
