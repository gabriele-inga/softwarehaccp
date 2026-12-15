import { BarraPannello, CorpoPannello, PannelloLaterale, Pulsante } from '@haccp/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AvvisoErrore } from '../AvvisoErrore.js';
import { useTestiPannello } from './PannelloModulo.js';

/**
 * F-270: conferma di un'azione che toglie qualcosa, scelta dal menu di una riga («Togli
 * l'accesso»). Prende il posto di `window.confirm`: dice su che cosa agisce e che cosa succede. Si
 * monta quando serve; a operazione riuscita lo chiude la pagina.
 */
export function PannelloConferma({
  titolo,
  descrizione,
  azione,
  inCorso,
  errore,
  onConferma,
  onChiudi,
  children,
}: {
  titolo: string;
  /** La voce su cui si agisce, sotto il titolo. */
  descrizione?: ReactNode;
  /** Testo del pulsante che conferma. */
  azione: string;
  inCorso: boolean;
  errore?: unknown;
  onConferma: () => void;
  onChiudi: () => void;
  /** Che cosa succede se si conferma. */
  children: ReactNode;
}) {
  const { t } = useTranslation('barraStrumenti');
  const testi = useTestiPannello();
  return (
    <PannelloLaterale
      aperto
      onChiudi={onChiudi}
      titolo={titolo}
      descrizione={descrizione}
      testi={testi}
    >
      <CorpoPannello className="gap-2">{children}</CorpoPannello>
      <BarraPannello
        annulla={t('pannello.annulla')}
        avviso={errore ? <AvvisoErrore errore={errore} /> : null}
      >
        <Pulsante variante="critico" disabled={inCorso} aria-busy={inCorso} onClick={onConferma}>
          {azione}
        </Pulsante>
      </BarraPannello>
    </PannelloLaterale>
  );
}
