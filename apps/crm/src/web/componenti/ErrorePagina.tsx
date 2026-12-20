import { ContenitorePagina, Pulsante } from '@haccp/ui';
import { useRouter } from '@tanstack/react-router';
import { it } from '../i18n/it.js';
import { AvvisoErrore } from './AvvisoErrore.js';

/** Una pagina non si è caricata: la frase dell'errore e «Riprova». */
export function ErrorePagina({ error }: { error: unknown }) {
  const router = useRouter();
  return (
    <div className="sfondo-pagina min-h-dvh bg-sfondo p-4 font-sans text-neutro-900 md:p-8">
      <ContenitorePagina larghezza="stretta">
        <AvvisoErrore errore={error} />
        <div>
          <Pulsante
            variante="secondario"
            onClick={() => {
              void router.invalidate();
            }}
          >
            {it.comune.riprova}
          </Pulsante>
        </div>
      </ContenitorePagina>
    </div>
  );
}
