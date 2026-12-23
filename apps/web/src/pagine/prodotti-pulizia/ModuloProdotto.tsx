import {
  TEMPO_CONTATTO_MAX_MINUTI,
  TIPI_PRODOTTO_PULIZIA,
  type ProdottoPulizia,
  type TipoProdottoPulizia,
} from '@haccp/shared';
import { Selezione } from '@haccp/ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useProdottiPulizia } from '../../api/prodotti-pulizia.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { CampoAllegato } from '../compila/CampoAllegato.js';

type Risciacquo = 'nd' | 'si' | 'no';
const RISCIACQUI: readonly Risciacquo[] = ['nd', 'si', 'no'];
const daRisciacquo = (r: Risciacquo) => (r === 'nd' ? null : r === 'si');
const aRisciacquo = (v: boolean | null | undefined): Risciacquo =>
  v === null || v === undefined ? 'nd' : v ? 'si' : 'no';

/** F-225: un prodotto, nuovo o da modificare; F-270: nel pannello laterale. */
export function ModuloProdotto({
  tenantId,
  prodotto,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  prodotto?: ProdottoPulizia | undefined;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('prodottiPulizia');
  const op = useProdottiPulizia(tenantId);
  const salva = prodotto ? op.modifica : op.crea;
  const idTipo = useId();
  const idRisciacquo = useId();
  const [nome, setNome] = useState(prodotto?.nome ?? '');
  const [tipo, setTipo] = useState<TipoProdottoPulizia>(prodotto?.tipo ?? 'detergente');
  const [dosaggio, setDosaggio] = useState(prodotto?.dosaggio ?? '');
  const [tempo, setTempo] = useState(
    prodotto?.tempoContattoMinuti === null || prodotto === undefined
      ? ''
      : String(prodotto.tempoContattoMinuti),
  );
  const [risciacquo, setRisciacquo] = useState<Risciacquo>(aRisciacquo(prodotto?.risciacquo));
  const [scheda, setScheda] = useState<string[]>(
    prodotto?.schedaFileId ? [prodotto.schedaFileId] : [],
  );
  const [note, setNote] = useState(prodotto?.note ?? '');
  const [tentato, setTentato] = useState(false);

  // F-408: minuti letti con il lettore unico dei numeri, motivo sotto il campo.
  const tempoLetto = useNumeri().leggi(tempo, {
    decimali: 0,
    negativi: false,
    massimo: TEMPO_CONTATTO_MAX_MINUTI,
  });

  function invia() {
    setTentato(true);
    if (!nome.trim() || tempoLetto.errore) return;
    const dati = {
      nome: nome.trim(),
      tipo,
      dosaggio,
      tempoContattoMinuti: tempoLetto.valore,
      risciacquo: daRisciacquo(risciacquo),
      schedaFileId: scheda[0] ?? null,
      note,
    };
    if (prodotto) {
      op.modifica.mutate({ id: prodotto.id, ...dati }, { onSuccess: onSalvato });
      return;
    }
    op.crea.mutate(dati, { onSuccess: onSalvato });
  }

  return (
    <PannelloModulo
      titolo={prodotto ? t('modificaProdotto', { nome: prodotto.nome }) : t('nuovo')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={prodotto ? t('salvaModifiche') : t('aggiungi')}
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
        <label htmlFor={idTipo} className="font-medium md:text-sm">
          {t('tipo')}
        </label>
        <Selezione
          id={idTipo}
          value={tipo}
          onChange={(e) => {
            setTipo(e.target.value as TipoProdottoPulizia);
          }}
        >
          {TIPI_PRODOTTO_PULIZIA.map((x) => (
            <option key={x} value={x}>
              {t(`tipi.${x}`)}
            </option>
          ))}
        </Selezione>
      </div>
      <Campo
        etichetta={t('dosaggio')}
        value={dosaggio}
        maxLength={200}
        onChange={(e) => {
          setDosaggio(e.target.value);
        }}
      />
      <Campo
        etichetta={t('tempoContatto')}
        type="number"
        inputMode="numeric"
        min={0}
        max={1440}
        value={tempo}
        errori={tempoLetto.errore ? [tempoLetto.errore] : undefined}
        onChange={(e) => {
          setTempo(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idRisciacquo} className="font-medium md:text-sm">
          {t('risciacquo')}
        </label>
        <Selezione
          id={idRisciacquo}
          value={risciacquo}
          onChange={(e) => {
            setRisciacquo(e.target.value as Risciacquo);
          }}
        >
          {RISCIACQUI.map((r) => (
            <option key={r} value={r}>
              {t(`risciacquoNomi.${r}`)}
            </option>
          ))}
        </Selezione>
      </div>
      <CampoAllegato
        tenantId={tenantId}
        sedeId={null}
        etichetta={t('scheda')}
        valore={scheda}
        onValore={(v) => {
          setScheda(v.slice(-1));
        }}
      />
      <Campo
        etichetta={t('note')}
        value={note}
        maxLength={1000}
        onChange={(e) => {
          setNote(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}
