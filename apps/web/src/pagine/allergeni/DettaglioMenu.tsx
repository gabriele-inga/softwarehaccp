import { ALLERGENI_UE, type MenuAllergeni as Menu } from '@haccp/shared';
import { Avviso, BarraPannello, CorpoPannello, PannelloLaterale, Pulsante } from '@haccp/ui';
import { Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTestiPannello } from '../../componenti/elenco/PannelloModulo.js';

const nomi = new Map<string, string>(ALLERGENI_UE.map((a) => [a.codice, a.nome]));
const elenco = (c: readonly string[]) => c.map((x) => nomi.get(x) ?? x).join(', ');

/** F-320/F-270: i piatti del menu con gli allergeni che finiranno sul cartello e sulla scheda. */
export function DettaglioMenu({
  m,
  versione,
  onChiudi,
  onModifica,
}: {
  m: Menu;
  versione: string;
  onChiudi: () => void;
  /** Passa al modulo (il pannello cambia, non se ne aggiunge un altro); assente in sola lettura. */
  onModifica: (() => void) | undefined;
}) {
  const { t } = useTranslation('allergeni');
  const testi = useTestiPannello();
  return (
    <PannelloLaterale
      aperto
      onChiudi={onChiudi}
      titolo={m.attivo ? m.nome : t('menu.disattivato', { nome: m.nome })}
      descrizione={versione}
      testi={testi}
    >
      <CorpoPannello>
        {m.daRistampare ? (
          <Avviso tono="attenzione">
            <p>{t('menu.daRistampare')}</p>
          </Avviso>
        ) : null}
        {m.note ? <p className="text-sm text-neutro-700">{m.note}</p> : null}
        {m.piatti.length === 0 ? (
          <p className="text-sm text-neutro-600">{t('menu.vuoto')}</p>
        ) : null}
        <ul className="flex flex-col divide-y divide-primario/10 empty:hidden">
          {m.piatti.map((p) => (
            <li key={p.ricettaId} className="flex flex-col gap-0.5 py-2.5 text-sm first:pt-0">
              <strong className="text-base font-semibold">
                {p.completo ? p.nome : t('incompleta', { nome: p.nome })}
              </strong>
              <span>{p.contiene.length > 0 ? elenco(p.contiene) : t('menu.nessunAllergene')}</span>
              {p.tracce.length > 0 ? (
                <span className="text-neutro-600">
                  {t('menu.tracce', { elenco: elenco(p.tracce) })}
                </span>
              ) : null}
              {p.sostituzioni ? (
                <span className="text-neutro-600">
                  {t('menu.sostituzioni', { testo: p.sostituzioni })}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </CorpoPannello>
      {onModifica ? (
        <BarraPannello>
          <Pulsante variante="secondario" onClick={onModifica}>
            <Pencil aria-hidden="true" className="size-4" />
            {t('menu.modifica')}
          </Pulsante>
        </BarraPannello>
      ) : null}
    </PannelloLaterale>
  );
}
