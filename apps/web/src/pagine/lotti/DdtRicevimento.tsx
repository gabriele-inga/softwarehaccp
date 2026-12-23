import { dataLocale, dataLontana, type Ddt } from '@haccp/shared';
import { Avviso } from '@haccp/ui';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useSalvaDdt } from '../../api/lotti.js';
import { useIntervalliPlausibilita } from '../../api/plausibilita.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { CampoFoto } from '../compila/CampoFoto.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

/** F-140: foto del DDT (più pagine) collegata al ricevimento appena registrato. */
export function DdtRicevimento({
  tenantId,
  sedeId,
  registrazioneId,
}: {
  tenantId: string;
  sedeId: string;
  registrazioneId: string;
}) {
  const { t } = useTranslation('lotti');
  const { t: tn } = useTranslation('numeri');
  const oggi = dataLocale(new Date());
  const intervalli = useIntervalliPlausibilita(tenantId); // F-407
  const salva = useSalvaDdt(tenantId, sedeId);
  const [numero, setNumero] = useState('');
  const [data, setData] = useState(oggi);
  const [pagine, setPagine] = useState<string[]>([]);
  const [salvato, setSalvato] = useState<Ddt | null>(null);
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!numero.trim() || pagine.length === 0) return;
    salva.mutate(
      { numero: numero.trim(), data, pagine, registrazioneId },
      {
        onSuccess: (d) => {
          setSalvato(d);
        },
      },
    );
  }
  if (salvato)
    return (
      <AvvisoOk>
        {t('ddt.salvato', { numero: salvato.numero, count: salvato.pagine.length })}
      </AvvisoOk>
    );
  return (
    <form
      noValidate
      onSubmit={invia}
      className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
      aria-labelledby="titolo-ddt-ricevimento"
    >
      <h2 id="titolo-ddt-ricevimento" className="text-titolo-sezione">
        {t('ddt.titoloRicevimento')}
      </h2>
      <CampoFoto
        tenantId={tenantId}
        sedeId={sedeId}
        etichetta={t('ddt.pagine')}
        valore={pagine}
        onValore={setPagine}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo
          etichetta={t('ddt.numero')}
          value={numero}
          onChange={(e) => {
            setNumero(e.target.value);
          }}
        />
        <Campo
          etichetta={t('ddt.data')}
          type="date"
          value={data}
          onChange={(e) => {
            setData(e.target.value);
          }}
        />
      </div>
      {/* F-400 (collaudo B-02): un DDT del 2099 non si archivia senza un avviso. */}
      {data > oggi || (data !== '' && dataLontana(data, oggi, intervalli)) ? (
        <Avviso tono="attenzione" role="status">
          <p>{tn(data > oggi ? 'plausibilita.dataFutura' : 'plausibilita.dataLontana')}</p>
        </Avviso>
      ) : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo
        inCorso={salva.isPending}
        testo={t('ddt.salva')}
        testoInCorso={t('salvataggio')}
      />
    </form>
  );
}
