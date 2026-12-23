import { csvRicette, csvSchede } from '@haccp/shared';
import { BarraPannello, CorpoPannello, PannelloLaterale, Pulsante } from '@haccp/ui';
import { FileDown, FileUp } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { urlEsportaCsv, useImportaCsv, type OggettoCsv } from '../../api/csv-ricette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { FileExcel, leggiFileCsv } from '../../componenti/csv/ImportaEsporta.js';
import type { Azione } from '../../componenti/elenco/azioni.js';
import { useTestiPannello } from '../../componenti/elenco/PannelloModulo.js';
import { AvvisoOk } from '../accesso/comune.js';

/**
 * F-312/F-270: «Importa» ed «Esporta» per la barra strumenti (F-284: stessi nomi di F-279), con il pannello
 * dell'importazione da montare nella pagina. Chi non può scrivere ha solo lo scaricamento.
 */
export function useCsvRicette(
  tenantId: string,
  oggetto: OggettoCsv,
  scrive: boolean,
): {
  azioni: Azione[];
  /** Conferma dell'ultima importazione, da mettere sotto la barra. */
  esito: ReactNode;
  pannello: ReactNode;
} {
  const { t } = useTranslation('csvRicette');
  const { t: tAnteprima } = useTranslation('anteprima');
  const [aperto, setAperto] = useState(false);
  const [fatto, setFatto] = useState<string | null>(null);
  return {
    // F-284: «Importa» prima di «Esporta», come nelle altre anagrafiche (F-279).
    azioni: [
      ...(scrive
        ? [
            {
              id: 'importa',
              Icona: FileUp,
              etichetta: t('importaDa'),
              spiegazione: t('spiegazioneImporta'),
              onScegli: () => {
                setFatto(null);
                setAperto(true);
              },
            },
          ]
        : []),
      {
        id: 'csv',
        Icona: FileDown,
        etichetta: t('scarica'),
        spiegazione: t('spiegazioneScarica'),
        // F-237: il CSV si apre nel visualizzatore, da cui si scarica per modificarlo.
        file: sorgenteUrl(
          tAnteprima(oggetto === 'materie' ? 'nomi.schedeMaterie' : 'nomi.ricette'),
          urlEsportaCsv(tenantId, oggetto),
        ),
      },
    ],
    esito: fatto ? <AvvisoOk>{fatto}</AvvisoOk> : null,
    pannello: aperto ? (
      <ImportaCsv
        tenantId={tenantId}
        oggetto={oggetto}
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
 * F-312: import in due passi (controllo del file, poi conferma). Le righe già presenti si
 * aggiornano solo con la casella «sovrascrivi»; una riga errata blocca tutto. Dopo il controllo il
 * pannello resta aperto con l'esito riga per riga; dopo la conferma si chiude.
 */
function ImportaCsv({
  tenantId,
  oggetto,
  onChiudi,
  onImportato,
}: {
  tenantId: string;
  oggetto: OggettoCsv;
  onChiudi: () => void;
  onImportato: (messaggio: string) => void;
}) {
  const { t } = useTranslation('csvRicette');
  const tBarra = useTranslation('barraStrumenti').t;
  const tCsv = useTranslation('csv').t;
  const testi = useTestiPannello();
  const [testo, setTesto] = useState<string | null>(null);
  const [nonLeggibile, setNonLeggibile] = useState<'excel' | 'altro' | null>(null);
  const [sovrascrivi, setSovrascrivi] = useState(false);
  const importa = useImportaCsv(tenantId, oggetto);
  const esito = importa.data;
  const conErrori =
    !!esito && (esito.errori.length > 0 || esito.righe.some((r) => r.errori.length > 0));
  const pronto = !!esito && !esito.applicato && !conErrori;
  const prova = (conferma: boolean) => {
    if (testo === null) return;
    importa.mutate(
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
  const modello = oggetto === 'materie' ? csvSchede([]) : csvRicette([]);
  return (
    <PannelloLaterale
      aperto
      onChiudi={onChiudi}
      titolo={t(oggetto === 'materie' ? 'titoloMaterie' : 'titoloRicette')}
      descrizione={t('spiegazioneImporta')}
      testi={testi}
    >
      <CorpoPannello>
        <label className="flex flex-col gap-1">
          <span className="font-medium md:text-sm">{t('file')}</span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="min-h-tocco md:min-h-controllo"
            data-autofocus=""
            onChange={(e) => {
              const f = e.target.files?.[0];
              importa.reset();
              setNonLeggibile(null);
              setTesto(null);
              if (!f) return;
              // F-299 (collaudo B-33): stessa lettura delle anagrafiche (F-405): Windows-1252 di
              // Excel accettato, un file Excel vero rifiutato con un messaggio chiaro.
              leggiFileCsv(f).then(setTesto, (errore: unknown) => {
                setNonLeggibile(errore instanceof FileExcel ? 'excel' : 'altro');
              });
            }}
          />
        </label>
        {nonLeggibile ? (
          <p role="alert" className="text-sm font-medium text-tono-critico">
            {tCsv(nonLeggibile === 'excel' ? 'fileExcel' : 'nonLeggibile')}
          </p>
        ) : null}
        <label className="flex min-h-tocco items-center gap-2.5 md:min-h-controllo md:text-sm">
          <input
            type="checkbox"
            checked={sovrascrivi}
            onChange={(e) => {
              setSovrascrivi(e.target.checked);
              importa.reset();
            }}
          />
          <span>{t('sovrascrivi')}</span>
        </label>
        {esito && !esito.applicato ? <Esito esito={esito} sovrascrivi={sovrascrivi} /> : null}
        <section className="flex flex-col items-start gap-1 border-t border-primario/10 pt-4">
          <h3 className="text-titolo-scheda">{t('colonne')}</h3>
          <p className="text-sm text-neutro-700">
            {oggetto === 'materie' ? t('spiegazioneMaterie') : t('spiegazioneRicette')}
          </p>
          {/* Solo l'intestazione: nasce nel browser, non c'è nulla da chiedere al server. */}
          <a
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(modello)}`}
            download={t(`fileModello.${oggetto}`)}
            className="inline-flex min-h-tocco items-center gap-2 text-sm font-medium text-accento underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-controllo"
          >
            <FileDown aria-hidden="true" className="size-4" />
            {t('modello')}
          </a>
        </section>
      </CorpoPannello>
      <BarraPannello
        annulla={tBarra('pannello.annulla')}
        avviso={importa.error ? <AvvisoErrore errore={importa.error} /> : null}
      >
        {pronto ? (
          <Pulsante
            disabled={importa.isPending}
            onClick={() => {
              prova(true);
            }}
          >
            {t('conferma')}
          </Pulsante>
        ) : (
          <Pulsante
            disabled={testo === null || importa.isPending}
            onClick={() => {
              prova(false);
            }}
          >
            {importa.isPending ? t('inCorso') : t('anteprima')}
          </Pulsante>
        )}
      </BarraPannello>
    </PannelloLaterale>
  );
}

function Esito({
  esito,
  sovrascrivi,
}: {
  esito: NonNullable<ReturnType<typeof useImportaCsv>['data']>;
  sovrascrivi: boolean;
}) {
  const { t } = useTranslation('csvRicette');
  if (esito.errori.length > 0)
    return (
      <p role="alert" className="text-sm font-medium text-tono-critico">
        {t('erroriFile')} {esito.errori.join('; ')}
      </p>
    );
  const conErrori = esito.righe.some((r) => r.errori.length > 0);
  return (
    <section className="flex flex-col gap-2" aria-label={t('righe')}>
      <p
        role="status"
        className={conErrori ? 'text-sm font-medium text-tono-critico' : 'text-sm font-medium'}
      >
        {conErrori ? t('conErrori') : t('pronto', { n: esito.righe.length })}
      </p>
      <ul className="flex flex-col divide-y divide-primario/10 text-sm">
        {esito.righe.map((r) => (
          <li key={r.riga} className={r.errori.length > 0 ? 'py-1.5 text-tono-critico' : 'py-1.5'}>
            {t('riga', { riga: r.riga })}: <strong>{r.nome || '—'}</strong> (
            {r.stato === 'nuova'
              ? t('nuova')
              : sovrascrivi
                ? t('esistente')
                : t('esistenteSaltata')}
            ){r.errori.length > 0 ? ` – ${r.errori.join('; ')}` : ''}
          </li>
        ))}
      </ul>
    </section>
  );
}
