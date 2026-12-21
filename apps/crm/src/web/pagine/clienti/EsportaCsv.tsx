import { Avviso, Dialogo, Pulsante } from '@haccp/ui';
import { useMutation } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { chiamate, type RicercaAziende } from '../../api/chiamate.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { CampoCodice } from '../../componenti/Campo.js';
import { useDopoConfermaErrata } from '../../componenti/useDopoConfermaErrata.js';
import { it } from '../../i18n/it.js';
import { CLASSE_FINESTRA_STRETTA } from '../../sessione/AvvisoScadenza.js';

const t = it.clienti.csv;
const ID_MODULO = 'modulo-esporta-csv';

/**
 * «Esporta CSV»: prima di scaricare ricorda che sono dati dei clienti e chiede un codice nuovo
 * dell'app. Il file passa solo dalla memoria e la si libera appena la finestra si chiude.
 */
export function EsportaCsv({ ricerca, totale }: { ricerca: RicercaAziende; totale: number }) {
  const [aperto, setAperto] = useState(false);
  const [codice, setCodice] = useState('');
  const [errore, setErrore] = useState<string | undefined>();
  const indirizzoFile = useRef<string | null>(null);
  const dopoErrore = useDopoConfermaErrata();

  const libera = () => {
    if (indirizzoFile.current !== null) URL.revokeObjectURL(indirizzoFile.current);
    indirizzoFile.current = null;
  };
  useEffect(() => libera, []);

  const esporta = useMutation({
    mutationFn: chiamate.esportaAziende,
    // Con la finestra chiusa file e codice spariscono subito, non dopo i 5 minuti predefiniti.
    gcTime: 0,
    onSuccess: (file) => {
      libera();
      indirizzoFile.current = URL.createObjectURL(file);
      const collegamento = document.createElement('a');
      collegamento.href = indirizzoFile.current;
      collegamento.download = t.nomeFile;
      collegamento.click();
    },
    onError: dopoErrore,
    // Riuscito o no, il codice è consumato.
    onSettled: () => {
      setCodice('');
    },
  });

  const chiudi = () => {
    setAperto(false);
    setCodice('');
    setErrore(undefined);
    esporta.reset();
    libera();
  };

  const invia = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(codice)) {
      setErrore(it.campi.codiceSeiCifre);
      return;
    }
    setErrore(undefined);
    esporta.mutate({ ...ricerca, codice });
  };

  return (
    <>
      <Pulsante
        variante="secondario"
        disabled={totale === 0}
        onClick={() => {
          setAperto(true);
        }}
      >
        <Download aria-hidden="true" className="size-5 md:size-4" />
        {t.apri}
      </Pulsante>
      <Dialogo
        aperto={aperto}
        onChiudi={chiudi}
        titolo={t.titolo}
        descrizione={t.descrizione(it.clienti.quante(totale))}
        className={CLASSE_FINESTRA_STRETTA}
        azioni={
          <>
            <Pulsante variante="secondario" onClick={chiudi}>
              {esporta.isSuccess ? it.comune.chiudi : it.comune.annulla}
            </Pulsante>
            {esporta.isSuccess ? null : (
              <Pulsante type="submit" form={ID_MODULO} disabled={esporta.isPending}>
                {esporta.isPending ? it.comune.attendere : t.scarica}
              </Pulsante>
            )}
          </>
        }
      >
        <form
          id={ID_MODULO}
          noValidate
          onSubmit={invia}
          className="flex flex-col gap-4 overflow-y-auto p-4"
        >
          {esporta.isSuccess ? (
            <Avviso tono="successo" role="status">
              <p>{t.fatto}</p>
            </Avviso>
          ) : null}
          {esporta.error ? <AvvisoErrore errore={esporta.error} /> : null}
          <Avviso tono="attenzione">
            <p>{t.avviso}</p>
          </Avviso>
          {esporta.isSuccess ? null : (
            <CampoCodice
              etichetta={t.codice}
              name="codice"
              data-autofocus=""
              aiuto={it.codice.aspettaIlProssimo}
              value={codice}
              errore={errore}
              onChange={(e) => {
                setCodice(e.target.value.replace(/\D/g, '').slice(0, 6));
              }}
            />
          )}
          <p className="text-sm text-neutro-600">{t.registro}</p>
        </form>
      </Dialogo>
    </>
  );
}
