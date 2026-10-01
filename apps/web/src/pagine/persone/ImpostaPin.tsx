import { Pulsante } from '@haccp/ui';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

/** F-022: PIN operatore per il tablet condiviso (impostato da chi gestisce le persone). */
export function ImpostaPin({
  tenantId,
  membroId,
  nome,
}: {
  tenantId: string;
  membroId: string;
  nome: string;
}) {
  const { t } = useTranslation('dispositivo');
  const [aperto, setAperto] = useState(false);
  const [pin, setPin] = useState('');
  const salva = useMutation({
    mutationFn: () =>
      api.put(`/t/${encodeURIComponent(tenantId)}/membri/${encodeURIComponent(membroId)}/pin`, {
        pin,
      }),
    onSuccess: () => {
      setPin('');
      setAperto(false);
    },
  });
  if (!aperto) {
    return (
      <div className="flex flex-col gap-2">
        {salva.isSuccess ? <AvvisoOk>{t('pinSalvato')}</AvvisoOk> : null}
        <Pulsante
          variante="fantasma"
          className="self-start"
          onClick={() => {
            setAperto(true);
          }}
        >
          {t('impostaPin', { nome })}
        </Pulsante>
      </div>
    );
  }
  return (
    <form
      noValidate
      aria-label={t('impostaPin', { nome })}
      className="flex flex-col gap-2 border-t border-neutro-100 pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (/^\d{4,6}$/.test(pin)) salva.mutate();
      }}
    >
      <Campo
        etichetta={t('nuovoPin')}
        type="password"
        inputMode="numeric"
        autoComplete="new-password"
        maxLength={6}
        value={pin}
        onChange={(e) => {
          setPin(e.target.value.replace(/\D/g, ''));
        }}
      />
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo inCorso={salva.isPending} testo={t('salvaPin')} testoInCorso={t('attendere')} />
    </form>
  );
}
