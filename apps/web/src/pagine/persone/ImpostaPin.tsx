import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';

/**
 * F-022: PIN operatore per il tablet condiviso (impostato da chi gestisce le persone). F-270: nel
 * pannello laterale.
 */
export function ImpostaPin({
  tenantId,
  membroId,
  nome,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  membroId: string;
  nome: string;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('dispositivo');
  const [pin, setPin] = useState('');
  // F-270: il PIN incompleto lo dice sul campo (prima il pulsante non faceva nulla).
  const [tentato, setTentato] = useState(false);
  const valido = /^\d{4,6}$/.test(pin);
  const salva = useMutation({
    mutationFn: () =>
      api.put(`/t/${encodeURIComponent(tenantId)}/membri/${encodeURIComponent(membroId)}/pin`, {
        pin,
      }),
    onSuccess: onSalvato,
  });
  return (
    <PannelloModulo
      titolo={t('impostaPin', { nome })}
      descrizione={t('pinDescrizione')}
      onChiudi={onChiudi}
      onInvia={() => {
        setTentato(true);
        if (valido) salva.mutate();
      }}
      azione={t('salvaPin')}
      azioneInCorso={t('attendere')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      <Campo
        className="sm:max-w-xs"
        etichetta={t('nuovoPin')}
        segreto="pin"
        inputMode="numeric"
        autoComplete="new-password"
        maxLength={6}
        value={pin}
        errori={tentato && !valido ? [t('pinIncompleto')] : undefined}
        onChange={(e) => {
          setPin(e.target.value.replace(/\D/g, ''));
        }}
      />
    </PannelloModulo>
  );
}
