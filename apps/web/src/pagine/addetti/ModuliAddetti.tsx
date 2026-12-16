import { dataLocale, type Addetto } from '@haccp/shared';
import { Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNominaResponsabile, useSalvaAddetto } from '../../api/addetti.js';
import { queryPersone } from '../../api/persone.js';
import { queryContesto, querySedi } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';

/** F-019: un addetto, nuovo o da modificare; F-270: nel pannello laterale. */
export function ModuloAddetto({
  tenantId,
  iniziale,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  iniziale?: Addetto | undefined;
  onChiudi: () => void;
  onSalvato: (a: Addetto) => void;
}) {
  const { t } = useTranslation('addetti');
  const salva = useSalvaAddetto(tenantId);
  const sedi = useQuery(querySedi(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const vedePersone = (contesto.data?.permessi.utenti.livello ?? 'nessuno') !== 'nessuno';
  const persone = useQuery({ ...queryPersone(tenantId), enabled: vedePersone });
  const idUtente = useId();
  const [nome, setNome] = useState(iniziale?.nome ?? '');
  const [cognome, setCognome] = useState(iniziale?.cognome ?? '');
  const [mansione, setMansione] = useState(iniziale?.mansione ?? '');
  const [scelte, setScelte] = useState<string[]>(iniziale?.sedi ?? []);
  const [utenteId, setUtenteId] = useState(iniziale?.utente?.id ?? '');
  const [cessazione, setCessazione] = useState(iniziale?.dataCessazione ?? '');
  const [tentato, setTentato] = useState(false);

  function invia() {
    setTentato(true);
    if (!nome.trim() || !cognome.trim()) return;
    salva.mutate(
      {
        ...(iniziale ? { id: iniziale.id } : {}),
        nome: nome.trim(),
        cognome: cognome.trim(),
        mansione,
        sedi: scelte,
        ...(vedePersone ? { utenteId: utenteId || null } : {}),
        dataCessazione: cessazione || null,
        ...(iniziale ? { attivo: !cessazione } : {}),
      },
      { onSuccess: onSalvato },
    );
  }
  return (
    <PannelloModulo
      titolo={
        iniziale ? t('modifica', { nome: `${iniziale.nome} ${iniziale.cognome}` }) : t('nuovo')
      }
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      <Campo
        etichetta={t('nome')}
        value={nome}
        maxLength={80}
        errori={tentato && !nome.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <Campo
        etichetta={t('cognome')}
        value={cognome}
        maxLength={80}
        errori={tentato && !cognome.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setCognome(e.target.value);
        }}
      />
      <Campo
        etichetta={t('mansione')}
        value={mansione}
        maxLength={120}
        onChange={(e) => {
          setMansione(e.target.value);
        }}
      />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium md:text-sm">{t('sedi')}</legend>
        {(sedi.data?.sedi ?? []).map((s) => (
          <label key={s.id} className="flex min-h-tocco items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={scelte.includes(s.id)}
              onChange={(e) => {
                setScelte((v) => (e.target.checked ? [...v, s.id] : v.filter((x) => x !== s.id)));
              }}
            />
            <span>{s.nome}</span>
          </label>
        ))}
      </fieldset>
      {vedePersone ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={idUtente} className="font-medium md:text-sm">
            {t('utente')}
          </label>
          <Selezione
            id={idUtente}
            value={utenteId}
            onChange={(e) => {
              setUtenteId(e.target.value);
            }}
          >
            <option value="">{t('nessunUtente')}</option>
            {(persone.data?.membri ?? [])
              .filter((m) => m.stato === 'attivo')
              .map((m) => (
                <option key={m.utenteId} value={m.utenteId}>
                  {m.nome} ({m.email})
                </option>
              ))}
          </Selezione>
        </div>
      ) : null}
      {iniziale ? (
        <Campo
          etichetta={t('cessazione')}
          type="date"
          value={cessazione}
          onChange={(e) => {
            setCessazione(e.target.value);
          }}
        />
      ) : null}
    </PannelloModulo>
  );
}

/** F-019: nuovo Responsabile HACCP, per l'azienda o per una sede, da una data. */
export function NuovoResponsabile({
  tenantId,
  addetti,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  addetti: Addetto[];
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('addetti');
  const sedi = useQuery(querySedi(tenantId));
  const nomina = useNominaResponsabile(tenantId);
  const id = useId();
  const [addettoId, setAddettoId] = useState('');
  const [ambito, setAmbito] = useState('');
  const [dal, setDal] = useState(dataLocale(new Date()));
  const [tentato, setTentato] = useState(false);
  const senzaAddetto = tentato && !addettoId;
  return (
    <PannelloModulo
      titolo={t('nomina')}
      descrizione={t('spiegazioneNomina')}
      onChiudi={onChiudi}
      onInvia={() => {
        setTentato(true);
        if (!addettoId || !dal) return;
        nomina.mutate({ addettoId, sedeId: ambito || null, dal }, { onSuccess: onSalvato });
      }}
      azione={t('salvaNomina')}
      azioneInCorso={t('salvataggio')}
      inCorso={nomina.isPending}
      avviso={nomina.error ? <AvvisoErrore errore={nomina.error} /> : null}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-addetto`} className="font-medium md:text-sm">
          {t('addetto')}
        </label>
        <Selezione
          id={`${id}-addetto`}
          data-autofocus=""
          value={addettoId}
          errore={senzaAddetto}
          aria-describedby={senzaAddetto ? `${id}-errore` : undefined}
          onChange={(e) => {
            setAddettoId(e.target.value);
          }}
        >
          <option value="">{t('scegli')}</option>
          {addetti
            .filter((a) => a.attivo)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.nome} {a.cognome}
              </option>
            ))}
        </Selezione>
        {senzaAddetto ? (
          <p id={`${id}-errore`} className="text-sm font-medium text-tono-critico">
            {t('obbligatorio')}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-ambito`} className="font-medium md:text-sm">
          {t('ambito')}
        </label>
        <Selezione
          id={`${id}-ambito`}
          value={ambito}
          onChange={(e) => {
            setAmbito(e.target.value);
          }}
        >
          <option value="">{t('aziendale')}</option>
          {(sedi.data?.sedi ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome}
            </option>
          ))}
        </Selezione>
      </div>
      <Campo
        className="sm:max-w-xs"
        etichetta={t('dal')}
        type="date"
        value={dal}
        errori={tentato && !dal ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setDal(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}
