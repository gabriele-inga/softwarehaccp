import type { ClienteSpedizioni, DatiClienteSpedizioni } from '@haccp/shared';
import { Badge, CorpoPannello, PannelloLaterale } from '@haccp/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useClientiSpedizioni } from '../../api/spedizioni.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo, useTestiPannello } from '../../componenti/elenco/PannelloModulo.js';
import { Dato } from '../lotti/comune-elenco.js';

const CAMPI = [
  'ragioneSociale',
  'partitaIva',
  'indirizzo',
  'cap',
  'citta',
  'provincia',
  'nazione',
  'email',
  'telefono',
  'referente',
  'note',
] as const;
type Campi = Record<(typeof CAMPI)[number], string>;
const daCliente = (c: ClienteSpedizioni | null): Campi =>
  Object.fromEntries(CAMPI.map((k) => [k, c?.[k] ?? ''])) as unknown as Campi;

/** F-205: nuovo cliente delle spedizioni o modifica; F-270: nel pannello laterale. */
export function ModuloCliente({
  tenantId,
  cliente,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  /** Il cliente da modificare; senza, uno nuovo. */
  cliente: ClienteSpedizioni | null;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('clientiSpedizioni');
  const { crea, modifica } = useClientiSpedizioni(tenantId);
  const [v, setV] = useState<Campi>(() => daCliente(cliente));
  const [tentato, setTentato] = useState(false);
  const mutazione = cliente ? modifica : crea;

  function invia() {
    setTentato(true);
    if (!v.ragioneSociale.trim()) return;
    const dati: DatiClienteSpedizioni = v;
    if (cliente) modifica.mutate({ id: cliente.id, ...dati }, { onSuccess: onSalvato });
    else crea.mutate(dati, { onSuccess: onSalvato });
  }
  const campo = (k: (typeof CAMPI)[number], extra: Record<string, string> = {}) => (
    <Campo
      etichetta={t(k)}
      value={v[k]}
      onChange={(e) => {
        setV((x) => ({ ...x, [k]: e.target.value }));
      }}
      {...extra}
    />
  );
  return (
    <PannelloModulo
      titolo={cliente ? t('modificaDi', { nome: cliente.ragioneSociale }) : t('nuovo')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={mutazione.isPending}
      avviso={mutazione.error ? <AvvisoErrore errore={mutazione.error} /> : null}
    >
      <Campo
        data-autofocus=""
        required
        etichetta={t('ragioneSociale')}
        value={v.ragioneSociale}
        errori={tentato && !v.ragioneSociale.trim() ? [t('erroreRagioneSociale')] : undefined}
        onChange={(e) => {
          setV((x) => ({ ...x, ragioneSociale: e.target.value }));
        }}
      />
      {campo('partitaIva')}
      {campo('indirizzo')}
      <div className="grid grid-cols-2 gap-3">
        {campo('cap', { inputMode: 'numeric' })}
        {campo('citta')}
        {campo('provincia')}
        {campo('nazione')}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {campo('email', { type: 'email', inputMode: 'email' })}
        {campo('telefono', { type: 'tel', inputMode: 'tel' })}
      </div>
      {campo('referente')}
      {campo('note')}
    </PannelloModulo>
  );
}

/** F-270: i dati del cliente per chi può solo leggere (le note non stanno nell'elenco). */
export function SchedaCliente({
  cliente,
  onChiudi,
}: {
  cliente: ClienteSpedizioni;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('clientiSpedizioni');
  const testi = useTestiPannello();
  return (
    <PannelloLaterale
      aperto
      onChiudi={onChiudi}
      titolo={cliente.ragioneSociale}
      accessori={cliente.attivo ? null : <Badge>{t('disattivato')}</Badge>}
      testi={testi}
    >
      <CorpoPannello>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          {CAMPI.filter((k) => k !== 'ragioneSociale' && cliente[k]).map((k) => (
            <Dato key={k} etichetta={t(k)}>
              {cliente[k]}
            </Dato>
          ))}
          <Dato etichetta={t('colonne.spedizioni')}>{cliente.spedizioni}</Dato>
        </dl>
      </CorpoPannello>
    </PannelloLaterale>
  );
}
