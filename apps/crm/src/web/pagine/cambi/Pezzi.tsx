/** Pezzi comuni ai tre pannelli di F-353: scelta, effetti, frase per il cliente e conferma. */
import { Avviso } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Minus, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { queryOpzioni, type Opzioni } from '../../api/cambi.js';
import { Campo, CampoCodice } from '../../componenti/Campo.js';
import { ErroreConRiprova } from '../../componenti/Errore.js';
import { CampoArea, CampoScelta } from '../../componenti/Modulo.js';
import { cambi as t } from '../../i18n/cambi.js';
import { it } from '../../i18n/it.js';
import { nomeFunzione } from '../scheda/moduli.js';
import type { Causale, Differenze } from './effetti.js';
import type { Cambio } from './useCambio.js';

const Blocco = ({ titolo, children }: { titolo: string; children: ReactNode }) => (
  <section className="flex flex-col gap-2 border-t border-bordo pt-4 text-sm">
    <h3 className="text-titolo-scheda">{titolo}</h3>
    {children}
  </section>
);

/** I passaggi e i piani, letti all'apertura del pannello. */
export function ConOpzioni({ children }: { children: (opzioni: Opzioni) => ReactNode }) {
  const opzioni = useQuery(queryOpzioni);
  if (opzioni.data) return children(opzioni.data);
  return opzioni.error ? (
    <ErroreConRiprova
      errore={opzioni.error}
      inCorso={opzioni.isFetching}
      onRiprova={() => {
        void opzioni.refetch();
      }}
    />
  ) : (
    <p role="status" className="text-sm">
      {it.comune.caricamento}
    </p>
  );
}

export function Scelte<T extends string>({
  titolo,
  voci,
  scelta,
  onScegli,
}: {
  titolo: string;
  voci: readonly { valore: T; nome: string; sotto?: string }[];
  scelta: T | undefined;
  onScegli: (valore: T) => void;
}) {
  return (
    <fieldset className="flex flex-col">
      <legend className="pb-1 font-medium md:text-sm">{titolo}</legend>
      {voci.map(({ valore, nome, sotto }) => (
        <label key={valore} className="flex min-h-tocco items-center gap-3 md:min-h-9 md:text-sm">
          <input
            type="radio"
            name="scelta"
            className="size-5 shrink-0 accent-primario md:size-4"
            checked={scelta === valore}
            onChange={() => {
              onScegli(valore);
            }}
          />
          <span>
            <span className="font-medium">{nome}</span>
            {sotto ? <span className="text-neutro-600"> {sotto}</span> : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export const CheCosaSuccede = ({ children }: { children: ReactNode }) => (
  <Blocco titolo={t.succede}>{children}</Blocco>
);

export const ElencoEffetti = ({ frasi }: { frasi: readonly string[] }) => (
  <ul className="flex list-disc flex-col gap-1 pl-5">
    {frasi.map((f) => (
      <li key={f}>{f}</li>
    ))}
  </ul>
);

function Funzioni({ nome, funzioni }: { nome: string; funzioni: readonly string[] }) {
  if (funzioni.length === 0) return null;
  const Icona = nome === t.perde ? Minus : Plus;
  return (
    <div>
      <h4 className="font-semibold">{nome}</h4>
      <ul aria-label={nome} className="mt-1 flex flex-col gap-1">
        {funzioni.map((f) => (
          <li key={f} className="flex gap-2">
            <Icona aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-neutro-600" />
            {nomeFunzione(f)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Le funzioni in meno (per prime) e in più; a parte quelle che oggi non fanno niente. */
export function FunzioniCambiate({ d, seUguali }: { d: Differenze; seUguali: string }) {
  return (
    <>
      <Funzioni nome={t.perde} funzioni={d.perde} />
      {d.perde.length > 0 ? <p>{t.restano}</p> : null}
      <Funzioni nome={t.guadagna} funzioni={d.guadagna} />
      {d.perde.length + d.guadagna.length === 0 ? <p>{seUguali}</p> : null}
      {d.senzaEffetto.length > 0 ? (
        <p className="text-neutro-600">
          {t.senzaEffetto} {d.senzaEffetto.map(nomeFunzione).join(', ')}.
        </p>
      ) : null}
    </>
  );
}

/** Le parole esatte del registro del cliente, e che cosa non ci troverà. */
export function CheCosaLeggera({
  causali,
  causale,
  valori,
  nota,
  onCausale,
}: {
  causali: readonly Causale[];
  causale: Causale;
  valori: string;
  nota?: string | undefined;
  onCausale: (causale: string) => void;
}) {
  return (
    <Blocco titolo={t.leggera}>
      <CampoScelta
        etichetta={t.causale}
        value={causale.causale}
        onChange={(e) => {
          onCausale(e.target.value);
        }}
      >
        {causali.map((c) => (
          <option key={c.causale} value={c.causale}>
            {c.testo}
          </option>
        ))}
      </CampoScelta>
      <p>{t.leggeraDove}</p>
      <blockquote className="rounded-md border border-bordo px-3 py-2">
        <span className="font-semibold">{causale.testo}</span>
        <span className="block text-neutro-600">{valori}</span>
      </blockquote>
      <p>{t.nonLegge}</p>
      {nota ? <p>{nota}</p> : null}
    </Blocco>
  );
}

/** Motivo, nome dell'azienda e codice dell'app. */
export function PerConfermare({ cambio, nome }: { cambio: Cambio; nome: string }) {
  const { scritti, errori, campi, scrivi } = cambio;
  return (
    <Blocco titolo={t.perConfermare}>
      <div ref={campi} className="flex flex-col gap-4 text-base">
        <CampoArea
          etichetta={t.motivo}
          aiuto={t.aiutoMotivo}
          errore={errori.motivo}
          rows={3}
          autoComplete="off"
          value={scritti.motivo}
          onChange={(e) => {
            // Una riga sola: un a capo diventa uno spazio.
            scrivi({ motivo: e.target.value.replace(/\s*[\r\n]+\s*/g, ' ') });
          }}
        />
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            {t.nomeDaScrivere}{' '}
            <bdi className="block font-semibold [overflow-wrap:anywhere] select-all">{nome}</bdi>
          </p>
          <Campo
            etichetta={t.scriviNome}
            errore={errori.confermaNome}
            autoComplete="off"
            autoCapitalize="off"
            // Su iPhone la correzione automatica cambierebbe il nome mentre lo si scrive.
            autoCorrect="off"
            spellCheck={false}
            value={scritti.confermaNome}
            onChange={(e) => {
              scrivi({ confermaNome: e.target.value });
            }}
          />
        </div>
        <CampoCodice
          etichetta={t.codice}
          aiuto={it.codice.aspettaIlProssimo}
          errore={errori.codice}
          value={scritti.codice}
          onChange={(e) => {
            scrivi({ codice: e.target.value.replace(/\D/g, '').slice(0, 6) });
          }}
        />
      </div>
    </Blocco>
  );
}

export const AvvisoCambio = ({ testo }: { testo: string | undefined }) =>
  testo === undefined ? null : (
    <Avviso tono="critico" role="alert">
      <p>{testo}</p>
    </Avviso>
  );
