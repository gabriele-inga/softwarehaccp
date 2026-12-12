import { Avviso, Selezione } from '@haccp/ui';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import type { testiSpedizioni } from '../../i18n/it/spedizioni.js';

type CodiceErrore = keyof (typeof testiSpedizioni)['spedizioni']['errori'];

export const dataIt = (g: string) => g.split('-').reverse().join('/');
/** Numero all'italiana (virgola decimale), fino ai millesimi. */
export const num = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 3 });
export const numero = (v: string) => (v.trim() ? Number(v.replace(',', '.')) : null);

/** F-205: messaggio specifico per gli errori delle spedizioni, altrimenti quello comune. */
export function ErroreSpedizione({ errore }: { errore: unknown }) {
  const { t, i18n } = useTranslation('spedizioni');
  const chiave = errore instanceof ErroreApi ? `errori.${errore.codice}` : null;
  if (chiave && i18n.exists(`spedizioni:${chiave}`))
    return (
      <Avviso tono="critico" role="alert">
        <p>{t(chiave as `errori.${CodiceErrore}`)}</p>
      </Avviso>
    );
  return <AvvisoErrore errore={errore} />;
}

export function CampoSelezione({
  etichetta,
  children,
  value,
  onChange,
}: {
  etichetta: string;
  children: ReactNode;
  value: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {etichetta}
      </label>
      <Selezione
        id={id}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      >
        {children}
      </Selezione>
    </div>
  );
}
