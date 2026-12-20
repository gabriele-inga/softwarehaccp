import { Avviso, Pulsante } from '@haccp/ui';
import { Copy, Printer } from 'lucide-react';
import { useId, useState } from 'react';
import { it } from '../i18n/it.js';
import { stampaSola } from './stampa.js';

/**
 * I codici di recupero, mostrati una volta sola: elenco, «Stampa», «Copia» e la spunta «li ho
 * salvati», che il chiamante usa per accendere il pulsante con cui si va avanti. I codici vivono
 * solo nello stato del componente che li ha ricevuti: mai in archivi del browser né negli indirizzi.
 */
export function CodiciRecupero({
  codici,
  salvati,
  onSalvati,
}: {
  codici: readonly string[];
  salvati: boolean;
  onSalvati: (salvati: boolean) => void;
}) {
  const [copia, setCopia] = useState<'no' | 'fatta' | 'fallita'>('no');
  const idSpunta = useId();

  const copiaTutti = async () => {
    try {
      await navigator.clipboard.writeText(codici.join('\n'));
      setCopia('fatta');
    } catch {
      setCopia('fallita');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Avviso tono="attenzione">
        <p>{it.codiciRecupero.soloAdesso}</p>
      </Avviso>
      <div data-stampa="" className="flex flex-col gap-2">
        <p className="hidden text-lg font-semibold print:block">{it.codiciRecupero.titoloStampa}</p>
        <ul
          aria-label={it.codiciRecupero.elenco}
          className="grid grid-cols-1 gap-2 rounded-md bg-superficie p-3 text-center font-mono text-[0.9375rem] font-semibold shadow-[inset_0_0_0_1px_var(--color-bordo)] min-[30rem]:grid-cols-2"
        >
          {codici.map((c) => (
            <li key={c} className="break-all select-all">
              {c}
            </li>
          ))}
        </ul>
        <p className="hidden text-sm print:block">{it.codiciRecupero.notaStampa}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Pulsante variante="secondario" className="flex-1" onClick={stampaSola}>
          <Printer aria-hidden="true" className="size-5" />
          {it.codiciRecupero.stampa}
        </Pulsante>
        <Pulsante
          variante="secondario"
          className="flex-1"
          onClick={() => {
            void copiaTutti();
          }}
        >
          <Copy aria-hidden="true" className="size-5" />
          {it.codiciRecupero.copia}
        </Pulsante>
      </div>
      {copia === 'fatta' ? (
        <Avviso tono="info" role="status">
          <p>{it.codiciRecupero.copiati}</p>
        </Avviso>
      ) : null}
      {copia === 'fallita' ? (
        <Avviso tono="critico" role="alert">
          <p>{it.codiciRecupero.copiaNonRiuscita}</p>
        </Avviso>
      ) : null}
      <label
        htmlFor={idSpunta}
        className="flex min-h-tocco cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm font-medium shadow-[inset_0_0_0_1px_var(--color-bordo)] has-checked:bg-primario-tenue/60"
      >
        <input
          id={idSpunta}
          type="checkbox"
          checked={salvati}
          onChange={(e) => {
            onSalvati(e.target.checked);
          }}
        />
        {it.codiciRecupero.salvati}
      </label>
    </div>
  );
}
