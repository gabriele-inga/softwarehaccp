import { normalizzaPartitaIva, type Fornitore } from '@haccp/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSalvaFornitore } from '../../api/fornitori.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';

/** F-038: un fornitore, nuovo o da modificare; F-270: nel pannello laterale. */
export function ModuloFornitore({
  tenantId,
  iniziale,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  iniziale?: Fornitore | undefined;
  onChiudi: () => void;
  onSalvato: (f: Fornitore) => void;
}) {
  const { t } = useTranslation('fornitori');
  const salva = useSalvaFornitore(tenantId);
  const [ragione, setRagione] = useState(iniziale?.ragioneSociale ?? '');
  const [piva, setPiva] = useState(iniziale?.partitaIva ?? '');
  const [categorie, setCategorie] = useState(iniziale?.categorie.join(', ') ?? '');
  const [referente, setReferente] = useState(iniziale?.contatti.referente ?? '');
  const [telefono, setTelefono] = useState(iniziale?.contatti.telefono ?? '');
  const [email, setEmail] = useState(iniziale?.contatti.email ?? '');
  const [note, setNote] = useState(iniziale?.note ?? '');
  const [attivo, setAttivo] = useState(iniziale?.attivo ?? true);
  const [tentato, setTentato] = useState(false);
  const pivaValida = piva.trim() === '' || normalizzaPartitaIva(piva) !== null;

  function invia() {
    setTentato(true);
    if (!ragione.trim() || !pivaValida) return;
    salva.mutate(
      {
        ...(iniziale ? { id: iniziale.id } : {}),
        ragioneSociale: ragione.trim(),
        partitaIva: piva.trim() || null,
        categorie: categorie
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        contatti: { referente, telefono, email },
        note,
        attivo,
      },
      { onSuccess: onSalvato },
    );
  }
  return (
    <PannelloModulo
      titolo={iniziale ? t('modifica', { nome: iniziale.ragioneSociale }) : t('nuovo')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      <Campo
        etichetta={t('ragioneSociale')}
        value={ragione}
        maxLength={200}
        errori={tentato && !ragione.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setRagione(e.target.value);
        }}
      />
      <Campo
        etichetta={t('partitaIva')}
        aiuto={t('aiutoPartitaIva')}
        inputMode="numeric"
        value={piva}
        maxLength={20}
        errori={tentato && !pivaValida ? [t('partitaIvaNonValida')] : undefined}
        onChange={(e) => {
          setPiva(e.target.value);
        }}
      />
      <Campo
        etichetta={t('categorie')}
        aiuto={t('aiutoCategorie')}
        value={categorie}
        onChange={(e) => {
          setCategorie(e.target.value);
        }}
      />
      <Campo
        etichetta={t('referente')}
        value={referente}
        maxLength={120}
        onChange={(e) => {
          setReferente(e.target.value);
        }}
      />
      <Campo
        etichetta={t('telefono')}
        type="tel"
        value={telefono}
        maxLength={40}
        onChange={(e) => {
          setTelefono(e.target.value);
        }}
      />
      <Campo
        etichetta={t('email')}
        type="email"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
        }}
      />
      <Campo
        etichetta={t('note')}
        value={note}
        maxLength={2000}
        onChange={(e) => {
          setNote(e.target.value);
        }}
      />
      {iniziale ? (
        <label className="flex min-h-tocco items-center gap-3">
          <input
            type="checkbox"
            className="size-5"
            checked={attivo}
            onChange={(e) => {
              setAttivo(e.target.checked);
            }}
          />
          <span>{t('attivo')}</span>
        </label>
      ) : null}
    </PannelloModulo>
  );
}
