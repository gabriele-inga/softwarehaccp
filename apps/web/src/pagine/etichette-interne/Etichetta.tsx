import {
  ALLERGENI_UE,
  type AbbattimentoEtichetta,
  type CampoEtichettaInterna,
  type EtichettaInterna,
} from '@haccp/shared';
import { useTranslation } from 'react-i18next';
import { dataBreve, dataOraLocale, giorno, gradi } from './date.js';

const nomiAllergeni = new Map<string, string>(ALLERGENI_UE.map((a) => [a.codice, a.nome]));

/** F-103: l'etichetta interna, uguale nell'anteprima e nel foglio da stampare. */
export function Etichetta({
  e,
  compatta = false,
}: {
  e: Pick<
    EtichettaInterna,
    | 'nome'
    | 'lottoInterno'
    | 'preparataIl'
    | 'scadenza'
    | 'conservazione'
    | 'contiene'
    | 'tracce'
    | 'completo'
    | 'preparataDa'
    | 'lottiOrigine'
    | 'abbattimento'
    | 'campi'
  >;
  /** F-145: nel formato scelto il testo segue il corpo del formato e non c'è il bordo. */
  compatta?: boolean;
}) {
  const { t } = useTranslation('etichetteInterne');
  const vuoto = t('etichetta.vuoto');
  const c = new Set<CampoEtichettaInterna>(e.campi);
  const a = e.abbattimento;
  const nomi = (c: readonly string[]) => c.map((a) => nomiAllergeni.get(a) ?? a).join(', ');
  return (
    <div
      className={
        compatta
          ? 'flex h-full flex-col bg-superficie p-[1.5mm] leading-tight text-neutro-900 tema-chiaro'
          : 'flex break-inside-avoid flex-col gap-0.5 rounded-md border border-neutro-900 bg-superficie p-2 text-sm text-neutro-900 tema-chiaro'
      }
    >
      <p className={compatta ? 'text-[1.15em] font-bold' : 'text-base font-bold'}>{e.nome}</p>
      <p>{t('etichetta.lotto', { lotto: e.lottoInterno })}</p>
      <p>{t('etichetta.preparata', { data: giorno(e.preparataIl) })}</p>
      <p className="font-semibold">
        {t('etichetta.scadenza', { data: e.scadenza ? dataBreve(e.scadenza) : vuoto })}
      </p>
      {c.has('conservazione') ? (
        <p>{t('etichetta.conservazione', { testo: e.conservazione ?? vuoto })}</p>
      ) : null}
      {c.has('allergeni') ? (
        <>
          <p>
            {t('allergeni')}{' '}
            <strong>
              {e.contiene.length > 0
                ? nomi(e.contiene)
                : e.completo
                  ? t('nessunAllergene')
                  : t('allergeniIncompleti')}
            </strong>
          </p>
          {e.tracce.length > 0 ? <p>{t('tracce', { elenco: nomi(e.tracce) })}</p> : null}
        </>
      ) : null}
      {c.has('operatore') && e.preparataDa ? (
        <p>{t('etichetta.operatore', { nome: e.preparataDa })}</p>
      ) : null}
      {c.has('lottiOrigine') && e.lottiOrigine.length > 0 ? (
        <p>{t('etichetta.lottiOrigine', { elenco: e.lottiOrigine.join(', ') })}</p>
      ) : null}
      {c.has('abbattimento') && a ? <p>{testoAbbattimento(t, a)}</p> : null}
    </div>
  );
}

type Traduci = ReturnType<typeof useTranslation<'etichetteInterne'>>['t'];

/** Riga dell'etichetta con i dati della registrazione F-147 (solo quelli compilati). */
function testoAbbattimento(t: Traduci, a: AbbattimentoEtichetta): string {
  const parti = [
    a.fine ? t('etichetta.abbattimentoFine', { data: dataOraLocale(a.fine) }) : null,
    a.temperaturaFinale !== null
      ? t('etichetta.abbattimentoCuore', { gradi: gradi(a.temperaturaFinale) })
      : null,
    a.esito,
  ].filter((x): x is string => x !== null);
  return t('etichetta.abbattimento', { dettagli: parti.join(' · ') });
}
