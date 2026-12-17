import { PASSWORD_MIN, schemaCambioPassword, type DatiCambioPassword } from '@haccp/shared';
import { Avviso, Pulsante } from '@haccp/ui';
import { useMutation } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { erroriLocali, erroriServer, valoriModulo, type ErroriCampi } from '../accesso/comune.js';

/** F-264: cambio con la password attuale; questa sessione resta aperta, le altre si chiudono. */
function ModuloPassword({ email }: { email: string }) {
  const { t } = useTranslation('profilo');
  const modulo = useRef<HTMLFormElement>(null);
  const [campi, setCampi] = useState<ErroriCampi>({});
  const cambia = useMutation({
    mutationFn: (dati: DatiCambioPassword) => api.post('/auth/password/cambia', dati),
    onSuccess: () => {
      modulo.current?.reset();
    },
  });

  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { attuale = '', nuova = '', conferma = '' } = valoriModulo(e.currentTarget);
    const dati = { attuale, nuova };
    if (!schemaCambioPassword.safeParse(dati).success) {
      setCampi(erroriLocali(schemaCambioPassword, dati) as ErroriCampi);
      return;
    }
    if (nuova !== conferma) {
      setCampi({ conferma: [t('accesso.diverse')] });
      return;
    }
    setCampi({});
    cambia.mutate(dati);
  }

  const errori = { ...erroriServer(cambia.error), ...campi };
  return (
    <form ref={modulo} noValidate onSubmit={invia} className="flex max-w-md flex-col gap-4">
      {/* Per il gestore di password: a quale account appartiene quella nuova. */}
      <input type="text" name="email" autoComplete="username" value={email} readOnly hidden />
      <Campo
        etichetta={t('accesso.attuale')}
        name="attuale"
        segreto="password"
        autoComplete="current-password"
        required
        errori={errori['attuale']}
      />
      <Campo
        etichetta={t('accesso.nuova')}
        name="nuova"
        segreto="password"
        autoComplete="new-password"
        aiuto={t('accesso.aiutoNuova', { min: PASSWORD_MIN })}
        required
        errori={errori['nuova']}
      />
      <Campo
        etichetta={t('accesso.conferma')}
        name="conferma"
        segreto="password"
        autoComplete="new-password"
        required
        errori={errori['conferma']}
      />
      {cambia.error ? <AvvisoErrore errore={cambia.error} /> : null}
      {cambia.isSuccess ? (
        <Avviso tono="successo" role="status">
          <p>{t('accesso.cambiata')}</p>
        </Avviso>
      ) : null}
      <Pulsante type="submit" className="self-start" disabled={cambia.isPending}>
        {cambia.isPending ? t('accesso.inCorso') : t('accesso.salva')}
      </Pulsante>
    </form>
  );
}

/** Collegamento monouso via email, lo stesso di «Password dimenticata» (F-010, collaudo M-07). */
function CollegamentoPassword({ email }: { email: string }) {
  const { t } = useTranslation('profilo');
  const richiedi = useMutation({
    mutationFn: () => api.post('/auth/password/recupero', { email }),
  });
  return (
    <div className="flex flex-col gap-2 border-t border-bordo pt-4">
      <h3 className="text-titolo-scheda">{t('accesso.dimenticata')}</h3>
      <p className="text-sm text-neutro-600">{t('accesso.dimenticataSpiegazione')}</p>
      {richiedi.error ? <AvvisoErrore errore={richiedi.error} /> : null}
      {richiedi.isSuccess ? (
        <Avviso tono="successo" role="status">
          <p>{t('accesso.inviata')}</p>
        </Avviso>
      ) : (
        <Pulsante
          type="button"
          variante="secondario"
          className="self-start"
          disabled={richiedi.isPending}
          onClick={() => {
            richiedi.mutate();
          }}
        >
          {richiedi.isPending ? t('accesso.invio') : t('accesso.invia')}
        </Pulsante>
      )}
    </div>
  );
}

export function CambioPassword({ email }: { email: string }) {
  const { t } = useTranslation('profilo');
  return (
    <section className="flex flex-col gap-4" aria-labelledby="titolo-accesso">
      <div className="flex flex-col gap-2">
        <h2 id="titolo-accesso" className="text-titolo-sezione">
          {t('accesso.titolo')}
        </h2>
        <p className="text-sm text-neutro-600">{t('accesso.spiegazione')}</p>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-titolo-scheda">{t('accesso.cambia')}</h3>
        <p className="text-sm text-neutro-600">{t('accesso.cambiaSpiegazione')}</p>
      </div>
      <ModuloPassword email={email} />
      <CollegamentoPassword email={email} />
    </section>
  );
}
