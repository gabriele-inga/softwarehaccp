import type { ContenitoreRifiuti } from '@haccp/shared';
import { Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryLocali } from '../../api/query.js';
import { useRifiuti } from '../../api/rifiuti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';

type Chiudibile = 'nd' | 'si' | 'no';
const SCELTE: readonly Chiudibile[] = ['nd', 'si', 'no'];
const daScelta = (c: Chiudibile) => (c === 'nd' ? null : c === 'si');
const aScelta = (v: boolean | null | undefined): Chiudibile =>
  v === null || v === undefined ? 'nd' : v ? 'si' : 'no';

/** F-224: un contenitore, nuovo o da modificare; F-270: nel pannello laterale. */
export function ModuloContenitore({
  tenantId,
  sedeId,
  contenitore,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  sedeId: string;
  contenitore?: ContenitoreRifiuti | undefined;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('rifiuti');
  const locali = useQuery(queryLocali(tenantId, sedeId));
  const op = useRifiuti(tenantId, sedeId);
  const salva = contenitore ? op.modifica : op.crea;
  const idLocale = useId();
  const idChiudibile = useId();
  const [nome, setNome] = useState(contenitore?.nome ?? '');
  const [localeId, setLocaleId] = useState(contenitore?.localeId ?? '');
  const [tipoRifiuto, setTipoRifiuto] = useState(contenitore?.tipoRifiuto ?? '');
  const [deposito, setDeposito] = useState(contenitore?.deposito ?? '');
  const [chiudibile, setChiudibile] = useState<Chiudibile>(aScelta(contenitore?.chiudibile));
  const [note, setNote] = useState(contenitore?.note ?? '');
  const [tentato, setTentato] = useState(false);

  function invia() {
    setTentato(true);
    if (!nome.trim()) return;
    const dati = {
      nome: nome.trim(),
      localeId: localeId || null,
      tipoRifiuto,
      deposito,
      chiudibile: daScelta(chiudibile),
      note,
    };
    if (contenitore) {
      op.modifica.mutate({ id: contenitore.id, ...dati }, { onSuccess: onSalvato });
    } else {
      op.crea.mutate(dati, { onSuccess: onSalvato });
    }
  }

  return (
    <PannelloModulo
      titolo={contenitore ? t('modificaContenitore', { nome: contenitore.nome }) : t('nuovo')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={contenitore ? t('salvaModifiche') : t('aggiungi')}
      azioneInCorso={t('salvataggio')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      <Campo
        etichetta={t('nome')}
        value={nome}
        maxLength={120}
        errori={tentato && !nome.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idLocale} className="font-medium md:text-sm">
          {t('locale')}
        </label>
        <Selezione
          id={idLocale}
          value={localeId}
          onChange={(e) => {
            setLocaleId(e.target.value);
          }}
        >
          <option value="">{t('nessunLocale')}</option>
          {(locali.data?.locali ?? []).map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </Selezione>
      </div>
      <Campo
        etichetta={t('tipoRifiuto')}
        value={tipoRifiuto}
        maxLength={120}
        onChange={(e) => {
          setTipoRifiuto(e.target.value);
        }}
      />
      <Campo
        etichetta={t('deposito')}
        value={deposito}
        maxLength={200}
        onChange={(e) => {
          setDeposito(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idChiudibile} className="font-medium md:text-sm">
          {t('chiudibile')}
        </label>
        <Selezione
          id={idChiudibile}
          value={chiudibile}
          onChange={(e) => {
            setChiudibile(e.target.value as Chiudibile);
          }}
        >
          {SCELTE.map((c) => (
            <option key={c} value={c}>
              {t(`chiudibileNomi.${c}`)}
            </option>
          ))}
        </Selezione>
      </div>
      <Campo
        etichetta={t('note')}
        value={note}
        maxLength={1000}
        onChange={(e) => {
          setNote(e.target.value);
        }}
      />
      {contenitore ? null : <p className="text-sm text-neutro-700">{t('spiegazioneFrequenza')}</p>}
    </PannelloModulo>
  );
}
