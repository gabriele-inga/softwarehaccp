import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { DatiConferma } from '../../api/cambi.js';
import { CODICI_ERRORE, conCodice, eErroreApi } from '../../api/errori.js';
import { cambiaScheda } from '../../api/memoria-lavoro.js';
import { chiaviQuery } from '../../api/query.js';
import type { SchedaAzienda } from '../../api/schemi.js';
import { fraseErrore } from '../../componenti/AvvisoErrore.js';
import { useDopoConfermaErrata } from '../../componenti/useDopoConfermaErrata.js';
import { cambi } from '../../i18n/cambi.js';
import { it } from '../../i18n/it.js';

const MOTIVO_MINIMO = 10;
const MOTIVO_MASSIMO = 500;

/** Quanti caratteri si vedono, contati come nel servizio: gli spazi ripetuti valgono uno. */
const visibili = (testo: string): number =>
  testo
    .replace(/[\t\n\v\f\r\u0085\u2028\u2029\u2800]/gu, ' ')
    .replace(/[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, '')
    .normalize('NFC')
    .replace(/\s+/gu, ' ')
    .trim().length;

type Scritti = Omit<DatiConferma, 'causale'>;
type Errori = Partial<Record<keyof Scritti, string>>;
const VUOTI: Scritti = { motivo: '', confermaNome: '', codice: '' };

const NOME_DIVERSO = 'NOME_DIVERSO';
const CAMBIATO = 'CAMBIATO_NEL_FRATTEMPO';

/** Senza una risposta leggibile, o con un errore del servizio, il cambio può essere arrivato lo stesso. */
const forseFatto = (e: unknown) =>
  !eErroreApi(e) || ((e.stato < 400 || e.stato >= 500) && e.codice !== CODICI_ERRORE.occupato);

function frase(e: unknown): string {
  if (forseFatto(e)) return cambi.errori.forseFatto;
  if (conCodice(e, CAMBIATO)) return cambi.errori.cambiatoNelFrattempo;
  if (conCodice(e, 'CAMBIO_NON_AMMESSO')) return cambi.errori.nonAmmesso;
  if (conCodice(e, CODICI_ERRORE.validazione)) return cambi.errori.datiNonValidi;
  if (conCodice(e, CODICI_ERRORE.occupato)) return cambi.errori.occupato;
  return fraseErrore(e);
}

/**
 * Motivo, nome e codice di un cambio, e il suo invio. Vivono solo finché il pannello è aperto:
 * niente resta in memoria dopo la chiusura o alla fine della sessione.
 */
export function useCambio<T>({
  scheda,
  invia,
  applica,
  onCambiato,
  onFatto,
}: {
  scheda: SchedaAzienda;
  invia: (dati: Scritti) => Promise<{ prima: T; dopo: T }>;
  /** Il valore nuovo dentro la scheda. */
  applica: (dopo: T) => Partial<SchedaAzienda['azienda']>;
  /** Il valore non è più quello mostrato: la scelta fatta non vale più. */
  onCambiato: () => void;
  onFatto: (esito: { prima: T; dopo: T }) => void;
}) {
  const client = useQueryClient();
  const dopoErrata = useDopoConfermaErrata();
  const [scritti, setScritti] = useState(VUOTI);
  const [errori, setErrori] = useState<Errori>({});
  const campi = useRef<HTMLDivElement>(null);
  const [giro, setGiro] = useState(0);
  /** Subito, senza aspettare il disegno: un doppio clic non manda due volte lo stesso codice. */
  const inViaggio = useRef(false);
  const { id } = scheda.azienda;

  // Dopo un rifiuto si va al primo campo da correggere: il pannello è lungo.
  useEffect(() => {
    if (giro > 0) campi.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [giro]);
  const segnala = (e: Errori) => {
    setErrori(e);
    setGiro((n) => n + 1);
  };

  const rileggi = () => {
    // Anche l'elenco: mostra gli stessi stato e piano.
    for (const queryKey of [chiaviQuery.scheda(id), chiaviQuery.aziende]) {
      void client.invalidateQueries({ queryKey });
    }
  };

  const salva = useMutation({
    mutationFn: invia,
    // Motivo e codice non restano in memoria dopo la chiusura.
    gcTime: 0,
    onSettled: () => {
      inViaggio.current = false;
    },
    onSuccess: (esito) => {
      cambiaScheda(client, id, (s) => ({ azienda: { ...s.azienda, ...applica(esito.dopo) } }));
      rileggi();
      onFatto(esito);
    },
    onError: (e) => {
      if (conCodice(e, NOME_DIVERSO)) {
        // Il codice non è stato usato: resta.
        segnala({ confermaNome: cambi.errori.nomeDiverso });
        return;
      }
      setScritti((s) => ({ ...s, codice: '' }));
      if (conCodice(e, CODICI_ERRORE.confermaErrata)) {
        segnala({ codice: cambi.errori.codiceSbagliato });
        dopoErrata(e);
        return;
      }
      if (conCodice(e, CAMBIATO)) onCambiato();
      if (conCodice(e, CAMBIATO) || forseFatto(e)) rileggi();
    },
  });

  return {
    scritti,
    errori,
    campi,
    inCorso: salva.isPending,
    sporco: Object.values(scritti).some((x) => x !== ''),
    /** Gli errori di nome e codice stanno accanto al campo. */
    avviso:
      salva.error === null ||
      conCodice(salva.error, NOME_DIVERSO) ||
      conCodice(salva.error, CODICI_ERRORE.confermaErrata)
        ? undefined
        : frase(salva.error),
    scrivi: (nuovi: Partial<Scritti>) => {
      setScritti((s) => ({ ...s, ...nuovi }));
      setErrori((e) =>
        Object.fromEntries(Object.entries(e).filter(([campo]) => !(campo in nuovi))),
      );
    },
    conferma: () => {
      if (inViaggio.current) return;
      const motivo = scritti.motivo.trim();
      const trovati: Errori = {
        ...(visibili(motivo) < MOTIVO_MINIMO
          ? { motivo: cambi.motivoCorto }
          : motivo.length > MOTIVO_MASSIMO
            ? { motivo: cambi.motivoLungo(motivo.length - MOTIVO_MASSIMO) }
            : {}),
        ...(scritti.confermaNome.trim() === '' ? { confermaNome: cambi.nomeVuoto } : {}),
        ...(/^\d{6}$/.test(scritti.codice) ? {} : { codice: it.campi.codiceSeiCifre }),
      };
      if (Object.keys(trovati).length > 0) segnala(trovati);
      else {
        inViaggio.current = true;
        salva.mutate({ ...scritti, motivo });
      }
    },
  };
}
export type Cambio = ReturnType<typeof useCambio>;
