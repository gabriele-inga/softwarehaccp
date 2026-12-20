import { CorpoFinestra, Finestra, type ProprietaFinestra } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import {
  useEffect,
  useState,
  type ComponentProps,
  type ComponentType,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { querySessione } from '../api/query.js';
import { caricaArea } from '../aree/indice.js';
import type { NomeFinestra } from '../finestre.js';
import { aziendaPreferita } from '../navigazione.js';
import { PaginaCreaAzienda } from '../pagine/azienda/PaginaCreaAzienda.js';
import { PaginaClienti } from '../pagine/clienti/PaginaClienti.js';
import { Profilo } from '../pagine/PaginaProfilo.js';
import { useTestiPannello } from './elenco/PannelloModulo.js';
import { ErrorePagina } from './ErrorePagina.js';
import { PaginaInArrivo } from './PaginaInArrivo.js';

/**
 * Guida (F-276), termini e privacy stanno in un'area (F-267), che qui non è il router a scaricare:
 * il blocco arriva la prima volta che si apre la finestra, e senza rete si può riprovare.
 */
export function daScaricare<P extends object = object>(carica: () => Promise<ComponentType<P>>) {
  return function PaginaScaricata(props: P) {
    const [esito, setEsito] = useState<{ Pagina: ComponentType<P> } | { errore: Error }>();
    useEffect(() => {
      if (esito) return;
      let attuale = true;
      carica().then(
        (Pagina) => attuale && setEsito({ Pagina }),
        (errore: unknown) => attuale && setEsito({ errore: errore as Error }),
      );
      return () => {
        attuale = false;
      };
    }, [esito]);
    if (!esito) return <PaginaInArrivo />;
    if ('errore' in esito) {
      return (
        <ErrorePagina
          error={esito.errore}
          reset={() => {
            setEsito(undefined);
          }}
        />
      );
    }
    return <esito.Pagina {...props} />;
  };
}

export const Guida = daScaricare(async () => (await caricaArea('guida')).PaginaGuida);
const Termini = daScaricare(async () => (await caricaArea('pubbliche')).PaginaTermini);
const Privacy = daScaricare(async () => (await caricaArea('pubbliche')).PaginaPrivacy);

/** Collegamento che apre una finestra sopra la pagina in cui si è, senza spostarla. */
export function LinkFinestra({
  finestra,
  ...props
}: { finestra: NomeFinestra; children: ReactNode } & Pick<
  ComponentProps<'a'>,
  'className' | 'onClick'
>) {
  return (
    <Link
      to="."
      search={(attuale) => ({ ...attuale, finestra })}
      state={{ sopraLaPagina: true }}
      resetScroll={false}
      {...props}
    />
  );
}

/** Misura e contenuto di ogni finestra. Profilo e guida si impaginano da sé in due colonne. */
const CONTENUTI: Record<
  NomeFinestra,
  { misura: ProprietaFinestra['misura']; Contenuto: ComponentType }
> = {
  profilo: { misura: 'ampia', Contenuto: Profilo },
  guida: { misura: 'ampia', Contenuto: Guida },
  clienti: { misura: 'ampia', Contenuto: PaginaClienti },
  'crea-azienda': { misura: 'stretta', Contenuto: PaginaCreaAzienda },
  termini: { misura: 'media', Contenuto: Termini },
  privacy: { misura: 'media', Contenuto: Privacy },
};

/** La finestra chiesta dall'indirizzo, sopra la pagina dell'azienda (la monta `Shell`). */
export function FinestraProgramma() {
  const finestra = useSearch({ strict: false, select: (s) => s.finestra });
  const sessione = useQuery(querySessione);
  if (!finestra || !sessione.data) return null;
  return <FinestraAperta key={finestra} finestra={finestra} />;
}

function FinestraAperta({ finestra }: { finestra: NomeFinestra }) {
  const { t } = useTranslation(['profilo', 'menu', 'azienda', 'legale']);
  const router = useRouter();
  const navigate = useNavigate();
  const testi = useTestiPannello();
  // Un modulo cominciato (nuova azienda) chiede conferma prima di chiudersi.
  const [scritto, setScritto] = useState(false);
  const { misura, Contenuto } = CONTENUTI[finestra];
  const titoli: Record<NomeFinestra, string> = {
    profilo: t('profilo:titolo'),
    guida: t('menu:profilo.guida'),
    clienti: t('menu:profilo.clienti'),
    'crea-azienda': t('azienda:titoloCrea'),
    termini: t('legale:termini'),
    privacy: t('legale:privacy'),
  };

  const chiudi = () => {
    if (router.state.location.state.sopraLaPagina) {
      router.history.back();
      return;
    }
    void navigate({
      to: '.',
      search: (attuale) => ({ ...attuale, finestra: undefined, argomento: undefined }),
      replace: true,
      resetScroll: false,
    });
  };

  return (
    <Finestra
      titolo={titoli[finestra]}
      misura={misura}
      testi={testi}
      nonSalvato={scritto}
      onChiudi={chiudi}
    >
      {finestra === 'profilo' || finestra === 'guida' ? (
        <Contenuto />
      ) : (
        <CorpoFinestra>
          {finestra === 'crea-azienda' ? (
            <div
              onInput={() => {
                setScritto(true);
              }}
            >
              <Contenuto />
            </div>
          ) : (
            <Contenuto />
          )}
        </CorpoFinestra>
      )}
    </Finestra>
  );
}

/**
 * Gli indirizzi diretti (`/profilo` dai segnalibri o da un'email) aprono la finestra sopra
 * l'ultima azienda usata. La pagina a sé resta per chi non ha ancora un'azienda o una sessione.
 * Si decide una volta sola: creando la prima azienda da `/crea-azienda` non si deve aprire qui.
 */
export function conFinestra(finestra: NomeFinestra, Pagina: ComponentType) {
  return function PaginaConFinestra() {
    const sessione = useQuery(querySessione);
    const argomento = useSearch({ strict: false, select: (s) => s.argomento });
    const [azienda, setAzienda] = useState<string | null>();
    if (azienda === undefined) {
      if (sessione.isPending) return null;
      setAzienda(aziendaPreferita(sessione.data?.membership) ?? null);
      return null;
    }
    if (azienda === null) return <Pagina />;
    return (
      <Navigate
        to="/t/$tenantId"
        params={{ tenantId: azienda }}
        search={{ finestra, argomento }}
        replace
      />
    );
  };
}
