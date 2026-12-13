/** F-221: pezzi comuni degli strumenti di misura (stato, scelta nella compilazione). */
import {
  strumentoDaVerificare,
  type StatoStrumento,
  type StrumentoCompilazione,
} from '@haccp/shared';
import { Avviso, Badge, classiControllo, type Tono } from '@haccp/ui';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

const TONO: Record<StatoStrumento, Tono> = {
  fuori_tolleranza: 'critico',
  scaduto: 'critico',
  in_scadenza: 'attenzione',
  in_corso: 'successo',
  non_programmato: 'neutro',
};

export function BadgeStatoStrumento({ stato }: { stato: StatoStrumento }) {
  const { t } = useTranslation('strumenti');
  return (
    <Badge tono={TONO[stato]} className="self-start">
      {t(`stati.${stato}`)}
    </Badge>
  );
}

/** Numero digitato con la virgola o il punto; `null` se vuoto, `NaN` se non valido. */
export function numeroDa(testo: string): number | null {
  const v = testo.trim().replace(',', '.');
  if (v === '') return null;
  return /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : Number.NaN;
}

/** Numero da mostrare con la virgola. */
export const numeroIt = (n: number) => String(n).replace('.', ',');

/**
 * Scelta dello strumento usato nella compilazione di un controllo: facoltativa salvo che il
 * punto lo richieda; avviso se lo strumento scelto è scaduto o fuori tolleranza.
 */
export function SceltaStrumento({
  strumenti,
  obbligatorio,
  valore,
  onValore,
  mostraErrore,
}: {
  strumenti: readonly StrumentoCompilazione[];
  obbligatorio: boolean;
  valore: string;
  onValore: (id: string) => void;
  mostraErrore: boolean;
}) {
  const { t } = useTranslation('strumenti');
  const id = useId();
  const scelto = strumenti.find((s) => s.id === valore);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">
        {obbligatorio ? t('usato') : t('usatoFacoltativo')}
      </label>
      <select
        id={id}
        className={classiControllo()}
        value={valore}
        onChange={(e) => {
          onValore(e.target.value);
        }}
      >
        <option value="">{t('nessunoScelto')}</option>
        {strumenti.map((s) => (
          <option key={s.id} value={s.id}>
            {strumentoDaVerificare(s.stato)
              ? t('sceltaConStato', { nome: s.nome, stato: t(`stati.${s.stato}`) })
              : s.nome}
          </option>
        ))}
      </select>
      {scelto && strumentoDaVerificare(scelto.stato) ? (
        <Avviso tono="attenzione" className="mt-1">
          <p>{t('avvisoCompila', { stato: t(`stati.${scelto.stato}`) })}</p>
        </Avviso>
      ) : null}
      {mostraErrore && obbligatorio && !valore ? (
        <p className="text-sm font-medium text-tono-critico">{t('obbligatorioCompila')}</p>
      ) : null}
    </div>
  );
}
