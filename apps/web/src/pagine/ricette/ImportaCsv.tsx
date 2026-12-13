import { Pulsante } from '@haccp/ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { urlEsportaCsv, useImportaCsv, type OggettoCsv } from '../../api/csv-ricette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';

/**
 * F-312: export CSV e import in due passi (controllo del file, poi conferma). Le righe già
 * presenti si aggiornano solo con la casella «sovrascrivi»; una riga errata blocca tutto.
 */
export function ImportaCsv({
  tenantId,
  oggetto,
  scrive,
}: {
  tenantId: string;
  oggetto: OggettoCsv;
  scrive: boolean;
}) {
  const { t } = useTranslation('csvRicette');
  const { t: tAnteprima } = useTranslation('anteprima');
  const id = useId();
  const [testo, setTesto] = useState<string | null>(null);
  const [sovrascrivi, setSovrascrivi] = useState(false);
  const importa = useImportaCsv(tenantId, oggetto);
  const esito = importa.data;
  const conErrori =
    !!esito && (esito.errori.length > 0 || esito.righe.some((r) => r.errori.length > 0));
  const prova = (conferma: boolean) => {
    if (testo !== null) importa.mutate({ csv: testo, conferma, sovrascrivi });
  };
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4"
      aria-labelledby={`${id}-titolo`}
    >
      <h2 id={`${id}-titolo`} className="text-lg font-semibold">
        {t('titolo')}
      </h2>
      {/* F-237: il CSV si apre nel visualizzatore, da cui si scarica per modificarlo. */}
      <ApriFile
        sorgente={sorgenteUrl(
          tAnteprima(oggetto === 'materie' ? 'nomi.schedeMaterie' : 'nomi.ricette'),
          urlEsportaCsv(tenantId, oggetto),
        )}
        className="min-h-tocco content-center self-start text-left underline"
      >
        {oggetto === 'materie' ? t('esportaMaterie') : t('esportaRicette')}
      </ApriFile>
      {scrive ? (
        <>
          <p className="text-sm text-neutro-700">
            {oggetto === 'materie' ? t('spiegazioneMaterie') : t('spiegazioneRicette')}
          </p>
          <label className="flex flex-col gap-1">
            <span className="font-medium">{t('file')}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="min-h-tocco"
              onChange={(e) => {
                const f = e.target.files?.[0];
                importa.reset();
                if (!f) {
                  setTesto(null);
                  return;
                }
                void f.text().then(setTesto);
              }}
            />
          </label>
          <label className="flex min-h-tocco items-center gap-2">
            <input
              type="checkbox"
              className="size-5"
              checked={sovrascrivi}
              onChange={(e) => {
                setSovrascrivi(e.target.checked);
                importa.reset();
              }}
            />
            <span>{t('sovrascrivi')}</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Pulsante
              variante="secondario"
              disabled={testo === null || importa.isPending}
              onClick={() => {
                prova(false);
              }}
            >
              {importa.isPending ? t('inCorso') : t('anteprima')}
            </Pulsante>
            {esito && !esito.applicato && !conErrori ? (
              <Pulsante
                disabled={importa.isPending}
                onClick={() => {
                  prova(true);
                }}
              >
                {t('conferma')}
              </Pulsante>
            ) : null}
          </div>
          {importa.error ? <AvvisoErrore errore={importa.error} /> : null}
          {esito ? <Esito esito={esito} sovrascrivi={sovrascrivi} /> : null}
        </>
      ) : null}
    </section>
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
      <p role="alert" className="text-stato-critico">
        {t('erroriFile')} {esito.errori.join('; ')}
      </p>
    );
  if (esito.applicato)
    return (
      <p role="status" className="rounded-md bg-stato-ok-sfondo px-3 py-2">
        {t('fatto', {
          create: esito.create,
          aggiornate: esito.aggiornate,
          saltate: esito.saltate,
        })}
      </p>
    );
  const conErrori = esito.righe.some((r) => r.errori.length > 0);
  return (
    <div className="flex flex-col gap-2">
      <p role="status" className={conErrori ? 'font-medium text-stato-critico' : ''}>
        {conErrori ? t('conErrori') : t('pronto', { n: esito.righe.length })}
      </p>
      <ul className="flex flex-col gap-1 text-sm">
        {esito.righe.map((r) => (
          <li key={r.riga} className={r.errori.length > 0 ? 'text-stato-critico' : ''}>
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
    </div>
  );
}
