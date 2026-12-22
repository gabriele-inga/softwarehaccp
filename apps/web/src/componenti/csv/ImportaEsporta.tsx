import { LIMITI_IMPORT_CSV } from '@haccp/shared';
import { BarraPannello, CorpoPannello, PannelloLaterale, Pulsante } from '@haccp/ui';
import { FileDown, FileUp } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useImportaCsvTabella, type EsitoImportaCsv } from '../../api/csv.js';
import { AvvisoOk } from '../../pagine/accesso/comune.js';
import { sorgenteUrl } from '../anteprima/sorgenti.js';
import { AvvisoErrore } from '../AvvisoErrore.js';
import type { Azione } from '../elenco/azioni.js';
import { useTestiPannello } from '../elenco/PannelloModulo.js';

/** Il file da scaricare con «Esporta» (si apre nel visualizzatore, F-237). */
export interface EsportaCsv {
  /** Titolo nel visualizzatore, es. «Clienti delle spedizioni (CSV)». */
  nome: string;
  url: string;
  spiegazione?: string;
}

/** L'import della tabella; `null` per chi non può creare le voci a mano. */
export interface ImportaCsv {
  /** Rotta dentro l'azienda, es. `/clienti-spedizioni/importa`. */
  percorso: string;
  /** Titolo del pannello, es. «Importa i clienti». */
  titolo: string;
  /** Che cosa contiene una riga e come si riconosce una voce già presente. */
  colonne: string;
  /** Il CSV con la sola intestazione (`modelloCsv` di `@haccp/shared`). */
  modello: string;
  fileModello: string;
}

/** F-405 (GASTRO-08): il file è una cartella di lavoro Excel, non un CSV (anche se rinominato). */
export class FileExcel extends Error {
  constructor() {
    super('File Excel, non CSV');
    this.name = 'FileExcel';
  }
}

/** Firme iniziali di .xlsx (archivio ZIP «PK\x03\x04») e del vecchio .xls (OLE2 «D0 CF 11 E0»). */
const FIRME_EXCEL = [
  [0x50, 0x4b, 0x03, 0x04],
  [0xd0, 0xcf, 0x11, 0xe0],
];

/**
 * Excel in italiano salva «CSV» in Windows-1252: se il file non è UTF-8 valido lo si rilegge
 * così, invece di mostrare lettere accentate storpiate. Un file Excel vero (.xlsx o .xls, anche
 * rinominato .csv) è rifiutato con `FileExcel`, perché letto come testo darebbe errori fuorvianti.
 */
export async function leggiFileCsv(file: Blob): Promise<string> {
  const byte = await file.arrayBuffer();
  const inizio = new Uint8Array(byte, 0, Math.min(4, byte.byteLength));
  if (FIRME_EXCEL.some((f) => f.every((b, i) => inizio[i] === b))) throw new FileExcel();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(byte);
  } catch {
    return new TextDecoder('windows-1252').decode(byte);
  }
}

/**
 * F-279: i due pulsanti «Importa» ed «Esporta» di una tabella, sempre nello stesso punto (barra
 * strumenti; sul telefono nel menu «Altre azioni»), più il pannello dell'import da montare nella
 * pagina. «Importa» c'è solo dove l'import esiste e solo per chi può scrivere.
 */
export function useImportaEsporta({
  tenantId,
  esporta,
  importa,
}: {
  tenantId: string;
  esporta: EsportaCsv | null;
  importa: ImportaCsv | null;
}): {
  azioni: Azione[];
  /** Conferma dell'ultimo import, da mettere sotto l'intestazione. */
  esito: ReactNode;
  pannello: ReactNode;
} {
  const { t } = useTranslation('csv');
  const [aperto, setAperto] = useState(false);
  const [fatto, setFatto] = useState<string | null>(null);
  const azioni: Azione[] = [];
  if (importa)
    azioni.push({
      id: 'importa',
      Icona: FileUp,
      etichetta: t('importa'),
      spiegazione: t('spiegazioneImporta'),
      onScegli: () => {
        setFatto(null);
        setAperto(true);
      },
    });
  if (esporta)
    azioni.push({
      id: 'esporta',
      Icona: FileDown,
      etichetta: t('esporta'),
      spiegazione: esporta.spiegazione ?? t('spiegazioneEsporta'),
      file: sorgenteUrl(esporta.nome, esporta.url),
    });
  return {
    azioni,
    esito: fatto ? <AvvisoOk>{fatto}</AvvisoOk> : null,
    pannello:
      aperto && importa ? (
        <PannelloImporta
          tenantId={tenantId}
          importa={importa}
          onChiudi={() => {
            setAperto(false);
          }}
          onImportato={(messaggio) => {
            setAperto(false);
            setFatto(messaggio);
          }}
        />
      ) : null,
  };
}

/**
 * Import in due passi: «Controlla il file» mostra l'anteprima riga per riga senza scrivere nulla;
 * solo se non ci sono errori compare «Importa», che applica tutto. Cambiare file o la scelta
 * «aggiorna» riporta al controllo.
 */
function PannelloImporta({
  tenantId,
  importa,
  onChiudi,
  onImportato,
}: {
  tenantId: string;
  importa: ImportaCsv;
  onChiudi: () => void;
  onImportato: (messaggio: string) => void;
}) {
  const { t } = useTranslation('csv');
  const tBarra = useTranslation('barraStrumenti').t;
  const testi = useTestiPannello();
  const idLimiti = useId();
  const [testo, setTesto] = useState<string | null>(null);
  const [nonLeggibile, setNonLeggibile] = useState<'excel' | 'altro' | null>(null);
  const [sovrascrivi, setSovrascrivi] = useState(false);
  const richiesta = useImportaCsvTabella(tenantId, importa.percorso);
  const esito = richiesta.data;
  const conErrori =
    !!esito && (esito.errori.length > 0 || esito.righe.some((r) => r.errori.length > 0));
  const pronto = !!esito && !esito.applicato && !conErrori && esito.righe.length > 0;
  const invia = (conferma: boolean) => {
    if (testo === null) return;
    richiesta.mutate(
      { csv: testo, conferma, sovrascrivi },
      {
        onSuccess: (e) => {
          if (e.applicato)
            onImportato(
              t('fatto', { create: e.create, aggiornate: e.aggiornate, saltate: e.saltate }),
            );
        },
      },
    );
  };
  return (
    <PannelloLaterale
      aperto
      onChiudi={onChiudi}
      titolo={importa.titolo}
      descrizione={t('spiegazioneImporta')}
      testi={testi}
    >
      <CorpoPannello>
        <div className="flex flex-col gap-1">
          <label className="flex flex-col gap-1">
            <span className="font-medium md:text-sm">{t('file')}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              aria-describedby={idLimiti}
              className="min-h-tocco max-w-full md:min-h-controllo"
              data-autofocus=""
              onChange={(e) => {
                const f = e.target.files?.[0];
                richiesta.reset();
                setNonLeggibile(null);
                setTesto(null);
                if (!f) return;
                leggiFileCsv(f).then(setTesto, (e: unknown) => {
                  setNonLeggibile(e instanceof FileExcel ? 'excel' : 'altro');
                });
              }}
            />
          </label>
          <p id={idLimiti} className="text-sm text-neutro-700">
            {t('limiti', { righe: LIMITI_IMPORT_CSV.righe.toLocaleString('it-IT') })}
          </p>
        </div>
        {nonLeggibile ? (
          <p role="alert" className="text-sm font-medium text-tono-critico">
            {t(nonLeggibile === 'excel' ? 'fileExcel' : 'nonLeggibile')}
          </p>
        ) : null}
        <div className="flex flex-col gap-1">
          <label className="flex min-h-tocco items-center gap-2.5 md:min-h-controllo md:text-sm">
            <input
              type="checkbox"
              checked={sovrascrivi}
              onChange={(e) => {
                setSovrascrivi(e.target.checked);
                richiesta.reset();
              }}
            />
            <span>{t('sovrascrivi')}</span>
          </label>
          <p className="text-sm text-neutro-700">{t('spiegazioneSovrascrivi')}</p>
        </div>
        {esito && !esito.applicato ? <Anteprima esito={esito} sovrascrivi={sovrascrivi} /> : null}
        <section className="flex flex-col items-start gap-1 border-t border-primario/10 pt-4">
          <h3 className="text-titolo-scheda">{t('colonne')}</h3>
          <p className="text-sm text-neutro-700">{importa.colonne}</p>
          {/* Solo l'intestazione: nasce nel browser, non c'è nulla da chiedere al server. */}
          <a
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(importa.modello)}`}
            download={importa.fileModello}
            className="inline-flex min-h-tocco items-center gap-2 text-sm font-medium text-accento underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-controllo"
          >
            <FileDown aria-hidden="true" className="size-4" />
            {t('modello')}
          </a>
        </section>
      </CorpoPannello>
      <BarraPannello
        annulla={tBarra('pannello.annulla')}
        avviso={richiesta.error ? <AvvisoErrore errore={richiesta.error} /> : null}
      >
        {pronto ? (
          <Pulsante
            disabled={richiesta.isPending}
            onClick={() => {
              invia(true);
            }}
          >
            {t('conferma')}
          </Pulsante>
        ) : (
          <Pulsante
            disabled={testo === null || richiesta.isPending}
            onClick={() => {
              invia(false);
            }}
          >
            {richiesta.isPending ? t('inCorso') : t('anteprima')}
          </Pulsante>
        )}
      </BarraPannello>
    </PannelloLaterale>
  );
}

function Anteprima({ esito, sovrascrivi }: { esito: EsitoImportaCsv; sovrascrivi: boolean }) {
  const { t } = useTranslation('csv');
  if (esito.errori.length > 0)
    return (
      <p role="alert" className="text-sm font-medium text-tono-critico">
        {t('erroriFile')} {esito.errori.join('; ')}
      </p>
    );
  if (esito.righe.length === 0)
    return (
      <p role="alert" className="text-sm font-medium text-tono-critico">
        {t('vuoto')}
      </p>
    );
  const conErrori = esito.righe.some((r) => r.errori.length > 0);
  const esistenti = esito.righe.filter((r) => r.stato === 'esistente').length;
  return (
    <section className="flex flex-col gap-2" aria-label={t('righe')}>
      <p
        role="status"
        className={conErrori ? 'text-sm font-medium text-tono-critico' : 'text-sm font-medium'}
      >
        {conErrori
          ? t('conErrori')
          : t('pronto', {
              nuove: esito.righe.length - esistenti,
              aggiornate: sovrascrivi ? esistenti : 0,
              saltate: sovrascrivi ? 0 : esistenti,
            })}
      </p>
      <ul className="flex flex-col divide-y divide-primario/10 text-sm">
        {esito.righe.map((r) => (
          <li
            key={r.riga}
            className={
              r.errori.length > 0
                ? 'py-1.5 [overflow-wrap:anywhere] text-tono-critico'
                : 'py-1.5 [overflow-wrap:anywhere]'
            }
          >
            {t('riga', { riga: r.riga })}: <strong>{r.nome || '—'}</strong> (
            {r.stato === 'nuova'
              ? t('nuova')
              : sovrascrivi
                ? t('esistenteAggiornata')
                : t('esistenteSaltata')}
            ){r.errori.length > 0 ? ` – ${r.errori.join('; ')}` : ''}
          </li>
        ))}
      </ul>
    </section>
  );
}
