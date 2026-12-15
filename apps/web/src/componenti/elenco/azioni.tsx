import { classi, Comparsa, Suggerimento } from '@haccp/ui';
import { Ellipsis, type LucideIcon } from 'lucide-react';
import {
  cloneElement,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { AnteprimaFile } from '../anteprima/AnteprimaFile.js';
import type { SorgenteFile } from '../anteprima/sorgenti.js';

/** Ciò che le azioni passano al collegamento che le disegna. */
interface ProprietaCollegamento {
  className?: string | undefined;
  'aria-label'?: string | undefined;
  onClick?: (() => void) | undefined;
  children?: ReactNode;
}

/**
 * F-270: un'azione della barra strumenti o di una riga. La stessa voce diventa un pulsante a icona
 * con suggerimento oppure una riga del menu «⋯»: il nome accessibile non cambia. Serve uno solo
 * tra `onScegli`, `collegamento` e `file`.
 */
export interface Azione {
  id: string;
  Icona: LucideIcon;
  /** Nome breve: titolo del suggerimento e testo nel menu. */
  etichetta: string;
  /** Nome accessibile completo («Tracciabilità di Mozzarella»), se diverso da quello breve. */
  nome?: string;
  /** Una riga che dice che cosa succede, nel suggerimento. */
  spiegazione?: string;
  disattivata?: boolean;
  onScegli?: () => void;
  /** Un `<Link>` senza contenuto: icona, nome e stile li mette chi disegna l'azione. */
  collegamento?: ReactElement<ProprietaCollegamento>;
  /** F-237: file da aprire nel visualizzatore, da cui si scarica. */
  file?: SorgenteFile;
}

/** Pulsante quadrato con la sola icona: 48 px sul telefono, 36 su desktop. */
export const classePulsanteIcona =
  'inline-flex size-tocco shrink-0 items-center justify-center rounded-md text-neutro-700 transition-colors duration-150 hover:bg-primario/10 hover:text-neutro-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento disabled:pointer-events-none disabled:opacity-50 aria-expanded:bg-primario/10 aria-expanded:text-neutro-900 md:size-controllo';

const classeVoce =
  'flex min-h-tocco w-full items-center gap-3 rounded-md px-3 text-left font-medium whitespace-nowrap text-neutro-900 hover:bg-primario-tenue focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento disabled:pointer-events-none disabled:opacity-50 md:min-h-9 md:gap-2.5 md:px-2.5';

/** Il visualizzatore sta fuori dal menu: scegliere la voce chiude il menu, non il file. */
function useAnteprima() {
  const [file, setFile] = useState<SorgenteFile | null>(null);
  const finestra = file ? (
    <AnteprimaFile
      sorgente={file}
      onChiudi={() => {
        setFile(null);
      }}
    />
  ) : null;
  return [setFile, finestra] as const;
}

/** L'azione come pulsante a icona con suggerimento. */
export function PulsanteAzione({ azione }: { azione: Azione }) {
  const [apriFile, anteprima] = useAnteprima();
  const { Icona, collegamento, file } = azione;
  const nome = azione.nome ?? azione.etichetta;
  const icona = <Icona aria-hidden="true" className="size-5 md:size-4.5" />;
  return (
    <>
      <Suggerimento titolo={azione.etichetta} testo={azione.spiegazione}>
        {collegamento ? (
          cloneElement(collegamento, {
            className: classePulsanteIcona,
            'aria-label': nome,
            children: icona,
          })
        ) : (
          <button
            type="button"
            className={classePulsanteIcona}
            aria-label={nome}
            aria-haspopup={file ? 'dialog' : undefined}
            disabled={azione.disattivata}
            onClick={() => {
              if (file) apriFile(file);
              else azione.onScegli?.();
            }}
          >
            {icona}
          </button>
        )}
      </Suggerimento>
      {anteprima}
    </>
  );
}

/** Frecce, Inizio e Fine si spostano tra le voci; Tab resta quello del browser. */
function suFrecce(e: KeyboardEvent<HTMLUListElement>) {
  const voci = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('a, button:enabled'));
  const ora = voci.indexOf(document.activeElement as HTMLElement);
  const verso = {
    ArrowDown: (ora + 1) % voci.length,
    ArrowUp: (ora - 1 + voci.length) % voci.length,
    Home: 0,
    End: voci.length - 1,
  }[e.key];
  if (verso === undefined) return;
  e.preventDefault();
  voci[verso]?.focus();
}

/**
 * Menu «⋯» con le azioni meno usate: pulsanti e collegamenti con icona e testo. È un gruppo che si
 * apre (come il menu del profilo), non un `role="menu"`: ogni voce resta un pulsante o un
 * collegamento con il suo nome.
 */
export function MenuAzioni({
  nome,
  titolo,
  azioni,
}: {
  /** Nome accessibile del pulsante («Altre azioni per Mozzarella · lotto L123»). */
  nome: string;
  /** Su che cosa agiscono: in testa al menu sul telefono, dove copre la riga. */
  titolo?: string | undefined;
  azioni: readonly Azione[];
}) {
  const { t } = useTranslation('barraStrumenti');
  const id = useId();
  const pulsante = useRef<HTMLButtonElement>(null);
  const [aperto, setAperto] = useState(false);
  const [apriFile, anteprima] = useAnteprima();

  const scegli = (a: Azione) => {
    // Prima il focus, poi l'azione: il pannello che si apre saprà a quale pulsante tornare.
    pulsante.current?.focus();
    setAperto(false);
    if (a.file) apriFile(a.file);
    else a.onScegli?.();
  };

  return (
    <>
      <Suggerimento titolo={t('altreAzioni')}>
        <button
          ref={pulsante}
          type="button"
          className={classePulsanteIcona}
          aria-label={nome}
          aria-expanded={aperto}
          aria-controls={aperto ? id : undefined}
          onClick={() => {
            setAperto((a) => !a);
          }}
        >
          <Ellipsis aria-hidden="true" className="size-5" />
        </button>
      </Suggerimento>
      {aperto ? (
        <Comparsa
          id={id}
          ancora={pulsante}
          etichetta={nome}
          onChiudi={() => {
            setAperto(false);
          }}
          className="md:min-w-48 md:p-1.5"
        >
          {titolo ? (
            <p className="border-b border-primario/10 px-3 pt-1 pb-3 text-sm font-semibold text-neutro-600 md:hidden">
              {titolo}
            </p>
          ) : null}
          <ul className="flex flex-col" onKeyDown={suFrecce}>
            {azioni.map((a, i) => {
              const contenuto = (
                <>
                  <a.Icona
                    aria-hidden="true"
                    className="size-5 shrink-0 text-neutro-600 md:size-4.5"
                  />
                  <span className="min-w-0 truncate">{a.etichetta}</span>
                </>
              );
              const primo = i === 0 ? { 'data-autofocus': '' } : {};
              return (
                <li key={a.id}>
                  {a.collegamento ? (
                    cloneElement(a.collegamento, {
                      ...primo,
                      className: classeVoce,
                      'aria-label': a.nome ?? a.etichetta,
                      onClick: () => {
                        setAperto(false);
                      },
                      children: contenuto,
                    })
                  ) : (
                    <button
                      type="button"
                      {...primo}
                      className={classeVoce}
                      aria-label={a.nome ?? a.etichetta}
                      aria-haspopup={a.file ? 'dialog' : undefined}
                      disabled={a.disattivata}
                      onClick={() => {
                        scegli(a);
                      }}
                    >
                      {contenuto}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </Comparsa>
      ) : null}
      {anteprima}
    </>
  );
}

/**
 * Azioni di una riga: una o due in vista, le altre nel menu «⋯». Se nel menu ne resterebbe una
 * sola, anche quella sta in vista.
 */
export function AzioniRiga({
  nome,
  principali,
  altre = [],
  className,
}: {
  /** Di quale voce si parla («Mozzarella · lotto L123»). */
  nome: string;
  principali: readonly Azione[];
  altre?: readonly Azione[];
  className?: string;
}) {
  const { t } = useTranslation('barraStrumenti');
  const inMenu = altre.length > 1;
  const visibili = inMenu ? principali : [...principali, ...altre];
  return (
    <span className={classi('flex shrink-0 items-center justify-end', className)}>
      {visibili.map((a) => (
        <PulsanteAzione key={a.id} azione={a} />
      ))}
      {inMenu ? (
        <MenuAzioni nome={t('altreAzioniDi', { nome })} titolo={nome} azioni={altre} />
      ) : null}
    </span>
  );
}
