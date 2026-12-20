import { classi } from '@haccp/ui';
import { it } from '../i18n/it.js';

/** Lunghezze ammesse per la password del CRM (docs/12-crm.md §6.2). */
export const PASSWORD_MINIMA = 15;
export const PASSWORD_MASSIMA = 128;

const TACCHE = Array.from({ length: PASSWORD_MINIMA }, (_, i) => i);

/**
 * Misura della lunghezza della password: quindici tacche, una per carattere che serve, e la frase
 * che dice quanti ne mancano. Solo la lunghezza: nessun giudizio «debole/forte», che spingerebbe
 * verso simboli a caso invece che verso una frase lunga. Le tacche sono elementi con classi (niente
 * `style`): la CSP del CRM non ammette stili in linea.
 */
export function MisuraPassword({ lunghezza, id }: { lunghezza: number; id?: string }) {
  const basta = lunghezza >= PASSWORD_MINIMA;
  return (
    <div className="flex flex-col gap-1">
      <div aria-hidden="true" className="flex gap-0.5" data-testid="misura-password">
        {TACCHE.map((i) => (
          <span
            key={i}
            data-piena={i < lunghezza ? '' : undefined}
            className={classi(
              'h-2 flex-1 rounded-sm transition-colors duration-150 ease-uscita',
              i < lunghezza ? (basta ? 'bg-stato-ok' : 'bg-dato-basso') : 'bg-neutro-200',
            )}
          />
        ))}
      </div>
      <p id={id} aria-live="polite" className="text-sm text-neutro-600 tabular-nums">
        {basta
          ? `✓ ${it.misuraPassword.vaBene(lunghezza)}`
          : it.misuraPassword.mancano(lunghezza, PASSWORD_MINIMA - lunghezza)}
      </p>
    </div>
  );
}

/** Errore di lunghezza da mostrare sotto il campo, o `undefined` se va bene. */
export function erroreLunghezzaPassword(password: string): string | undefined {
  if (password.length < PASSWORD_MINIMA)
    return it.campi.passwordCorta(PASSWORD_MINIMA - password.length);
  if (password.length > PASSWORD_MASSIMA) return it.campi.passwordLunga;
  return undefined;
}
