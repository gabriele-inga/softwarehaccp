import { BarraPannello, CorpoPannello, PannelloLaterale, Pulsante } from '@haccp/ui';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { improntaModulo } from './impronta-modulo.js';

/** Testi del pannello laterale, uguali in tutte le pagine. */
export function useTestiPannello() {
  const { t } = useTranslation('barraStrumenti');
  return {
    chiudi: t('pannello.chiudi'),
    conferma: t('pannello.conferma'),
    spiegazione: t('pannello.spiegazione'),
    resta: t('pannello.resta'),
    esci: t('pannello.esci'),
  };
}

export interface ProprietaPannelloModulo {
  /** Titolo del pannello e nome accessibile del modulo («Nuovo lotto di produzione»). */
  titolo: string;
  descrizione?: ReactNode;
  accessori?: ReactNode;
  larghezza?: 'normale' | 'larga';
  onChiudi: () => void;
  /** Riceve il modulo, per le pagine che leggono i campi con `FormData`. */
  onInvia: (modulo: HTMLFormElement) => void;
  /** Testo del pulsante di invio e quello mentre salva. */
  azione: string;
  azioneInCorso: string;
  inCorso: boolean;
  /** Errori del salvataggio e avvisi da leggere prima di inviare, sopra i pulsanti. */
  avviso?: ReactNode;
  children: ReactNode;
}

/**
 * F-270: modulo «Nuovo …» o «Modifica …» nel pannello laterale. Si monta quando serve e si smonta
 * alla chiusura, quindi ogni apertura parte da un modulo pulito. Se è stato scritto qualcosa, o si
 * è spostata, aggiunta o tolta una riga, la chiusura chiede conferma. Dopo un invio con errori il
 * focus va al primo campo da correggere.
 */
export function PannelloModulo({
  titolo,
  descrizione,
  accessori,
  larghezza = 'normale',
  onChiudi,
  onInvia,
  azione,
  azioneInCorso,
  inCorso,
  avviso,
  children,
}: ProprietaPannelloModulo) {
  const { t } = useTranslation('barraStrumenti');
  const testi = useTestiPannello();
  const modulo = useRef<HTMLFormElement>(null);
  const [toccato, setToccato] = useState(false);
  return (
    <PannelloLaterale
      aperto
      onChiudi={onChiudi}
      titolo={titolo}
      descrizione={descrizione}
      accessori={accessori}
      larghezza={larghezza}
      nonSalvato={toccato}
      testi={testi}
    >
      <form
        ref={modulo}
        noValidate
        aria-label={titolo}
        className="flex min-h-0 flex-1 flex-col"
        onChange={() => {
          setToccato(true);
        }}
        // Spostare, aggiungere o togliere una riga non scrive in nessun campo: si confronta il
        // modulo prima del clic e dopo il disegno che ne segue.
        onClickCapture={(e) => {
          const m = e.currentTarget;
          const pulsante = e.target instanceof Element ? e.target.closest('button') : null;
          if (toccato || pulsante?.type !== 'button') return;
          const prima = improntaModulo(m);
          requestAnimationFrame(() => {
            if (m.isConnected && improntaModulo(m) !== prima) setToccato(true);
          });
        }}
        onSubmit={(e) => {
          e.preventDefault();
          onInvia(e.currentTarget);
          // Dopo il disegno degli errori; se l'invio è andato bene il modulo non c'è più.
          requestAnimationFrame(() => {
            modulo.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
          });
        }}
      >
        <CorpoPannello>{children}</CorpoPannello>
        <BarraPannello annulla={t('pannello.annulla')} avviso={avviso}>
          <Pulsante type="submit" disabled={inCorso} aria-busy={inCorso}>
            {inCorso ? azioneInCorso : azione}
          </Pulsante>
        </BarraPannello>
      </form>
    </PannelloLaterale>
  );
}
