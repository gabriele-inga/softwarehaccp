import { schemaMieiAccessi } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';

const AZIONI = [
  'registrazione',
  'login',
  'logout',
  'reset_password',
  'due_fattori_attivata',
  'due_fattori_disattivata',
  'due_fattori_codici_rigenerati',
  'due_fattori_reset',
  'login_pin',
  'codice_email_inviato',
  'codice_email_verificato',
  'codice_email_bloccato',
  'codice_email_sbloccato',
] as const;
type Azione = (typeof AZIONI)[number];
const nota = (a: string): a is Azione => (AZIONI as readonly string[]).includes(a);

const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

/** F-124: gli ultimi accessi riusciti dell'utente (data, IP, dispositivo). */
export function MieiAccessi() {
  const { t } = useTranslation('profilo');
  const q = useQuery({
    queryKey: ['me', 'accessi'],
    queryFn: ({ signal }) => api.get('/me/accessi', schemaMieiAccessi, signal),
  });
  return (
    <section className="flex flex-col gap-2" aria-labelledby="titolo-miei-accessi">
      <h2 id="titolo-miei-accessi" className="text-titolo-sezione">
        {t('accessi.titolo')}
      </h2>
      <p className="text-sm text-neutro-600">{t('accessi.spiegazione')}</p>
      {q.error ? <AvvisoErrore errore={q.error} /> : null}
      <ul className="flex flex-col gap-1">
        {q.data?.accessi.map((a) => (
          <li
            key={`${a.il}-${a.azione}`}
            className="flex flex-col rounded-md bg-superficie-tenue px-3 py-2"
          >
            <span className="font-medium">
              {nota(a.azione) ? t(`accessi.azioni.${a.azione}`) : a.azione}
            </span>
            <span className="text-sm text-neutro-600">
              {[dataOra(a.il), a.dispositivo, a.ip].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
