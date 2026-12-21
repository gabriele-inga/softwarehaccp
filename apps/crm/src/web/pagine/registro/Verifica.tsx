import { Avviso, IntestazioneScheda, Pulsante, Scheda } from '@haccp/ui';
import { useMutation } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { chiamate } from '../../api/chiamate.js';
import { eErroreApi } from '../../api/errori.js';
import type { VerificaRegistro } from '../../api/schemi.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { numero } from '../../componenti/numeri.js';
import { it } from '../../i18n/it.js';

const t = it.registro.verifica;

function Esito({ esito }: { esito: VerificaRegistro }) {
  // La copia sparita è un allarme quanto quella diversa: c'era, e qualcuno o qualcosa l'ha tolta.
  if (!esito.integra || esito.confronto === 'non_torna' || esito.confronto === 'scomparsa') {
    const motivo = Object.entries(t.motivi).find(([codice]) => codice === esito.motivo)?.[1];
    return (
      <Avviso tono="critico" role="alert">
        <p>
          <strong>
            {!esito.integra ? t.rotto : esito.confronto === 'scomparsa' ? t.scomparsa : t.nonTorna}
          </strong>{' '}
          {[
            motivo,
            esito.primoAnelloRotto === null ? undefined : t.rigaRotta(esito.primoAnelloRotto),
            t.cheFare,
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
      </Avviso>
    );
  }
  // Solo «torna» è una prova completa: ogni altro valore, anche nuovo, si dice.
  if (esito.confronto !== 'torna') {
    const perche = Object.entries(t.confronto).find(([codice]) => codice === esito.confronto)?.[1];
    return (
      <Avviso tono="attenzione" role="status">
        <p>{[t.senzaConfronto(numero(esito.righe)), perche].filter(Boolean).join(' ')}</p>
      </Avviso>
    );
  }
  return (
    <Avviso tono="successo" role="status">
      <p>{t.integro(numero(esito.righe))}</p>
    </Avviso>
  );
}

/** Controllo della catena del registro, solo quando lo si chiede: rilegge tutte le righe. */
export function Verifica() {
  const verifica = useMutation({ mutationFn: chiamate.verificaRegistro });
  const { error } = verifica;
  return (
    <Scheda className="gap-4">
      <IntestazioneScheda
        titolo={t.titolo}
        descrizione={t.descrizione}
        azioni={
          <Pulsante
            variante="secondario"
            disabled={verifica.isPending}
            onClick={() => {
              verifica.mutate();
            }}
          >
            <ShieldCheck aria-hidden="true" className="size-5 md:size-4" />
            {verifica.isPending ? t.inCorso : t.avvia}
          </Pulsante>
        }
      />
      {verifica.data ? <Esito esito={verifica.data} /> : null}
      {eErroreApi(error) && error.stato === 429 ? (
        <Avviso tono="info" role="status">
          <p>{t.troppoPresto}</p>
        </Avviso>
      ) : error ? (
        <AvvisoErrore errore={error} />
      ) : null}
    </Scheda>
  );
}
