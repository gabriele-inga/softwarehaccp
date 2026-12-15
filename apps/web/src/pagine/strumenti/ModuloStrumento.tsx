import {
  TIPI_STRUMENTO,
  UNITA_FREQUENZA_MANUTENZIONE,
  type DatiStrumento,
  type Strumento,
  type TipoStrumento,
} from '@haccp/shared';
import { Avviso, classiControllo } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryAttrezzature } from '../../api/attrezzature.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { InviaModulo } from '../accesso/comune.js';
import { numeroDa, numeroIt } from './comune.js';

const classeCampo = classiControllo();
type Unita = (typeof UNITA_FREQUENZA_MANUTENZIONE)[number];

/**
 * F-221: dati e configurazione di uno strumento (nuovo o esistente). Tolleranza, intervallo e
 * preavviso partono vuoti: li decide l'azienda, il programma non propone valori.
 */
export function ModuloStrumento({
  tenantId,
  sedeId,
  iniziale,
  inCorso,
  errore,
  testo,
  onSalva,
  etichetta,
  onChiudi,
}: {
  tenantId: string;
  sedeId: string;
  iniziale?: Strumento;
  inCorso: boolean;
  errore: unknown;
  testo: string;
  etichetta: string;
  onSalva: (dati: DatiStrumento) => void;
  /** F-270: se c'è, il modulo sta nel pannello laterale e questa lo chiude. */
  onChiudi?: () => void;
}) {
  const { t } = useTranslation('strumenti');
  const id = useId();
  const attrezzature = useQuery(queryAttrezzature(tenantId, sedeId));
  const [nome, setNome] = useState(iniziale?.nome ?? '');
  const [tipo, setTipo] = useState<TipoStrumento>(iniziale?.tipo ?? 'termometro');
  const [attrezzaturaId, setAttrezzaturaId] = useState(iniziale?.attrezzaturaId ?? '');
  const [codice, setCodice] = useState(iniziale?.codice ?? '');
  const [marcaModello, setMarcaModello] = useState(iniziale?.marcaModello ?? '');
  const [unitaMisura, setUnitaMisura] = useState(iniziale?.unitaMisura ?? '');
  const [tolleranza, setTolleranza] = useState(
    iniziale?.tolleranza == null ? '' : numeroIt(iniziale.tolleranza),
  );
  const [ogni, setOgni] = useState(iniziale?.intervallo ? String(iniziale.intervallo.ogni) : '');
  const [unita, setUnita] = useState<Unita>(iniziale?.intervallo?.unita ?? 'mesi');
  const [prossima, setProssima] = useState(iniziale?.prossimaVerificaIl ?? '');
  const [preavviso, setPreavviso] = useState(
    iniziale?.preavvisoGiorni == null ? '' : String(iniziale.preavvisoGiorni),
  );
  const [tentato, setTentato] = useState(false);

  const tol = numeroDa(tolleranza);
  const n = ogni === '' ? null : Number(ogni);
  const p = preavviso === '' ? null : Number(preavviso);
  const numeriValidi =
    (tol === null || (Number.isFinite(tol) && tol >= 0)) &&
    (n === null || (Number.isInteger(n) && n >= 1 && n <= 366)) &&
    (p === null || (p >= 1 && p <= 365));
  const valido = nome.trim() !== '' && numeriValidi;

  function invia() {
    setTentato(true);
    if (!valido) return;
    onSalva({
      nome: nome.trim(),
      tipo,
      attrezzaturaId: attrezzaturaId || null,
      codice,
      marcaModello,
      unitaMisura,
      tolleranza: tol,
      intervallo: n === null ? null : { ogni: n, unita },
      prossimaVerificaIl: prossima || null,
      preavvisoGiorni: p,
    });
  }

  const campi = (
    <>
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
        <label htmlFor={`${id}-tipo`} className="font-medium">
          {t('tipo')}
        </label>
        <select
          id={`${id}-tipo`}
          className={classeCampo}
          value={tipo}
          onChange={(e) => {
            setTipo(e.target.value as TipoStrumento);
          }}
        >
          {TIPI_STRUMENTO.map((v) => (
            <option key={v} value={v}>
              {t(`tipi.${v}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-attr`} className="font-medium">
          {t('attrezzatura')}
        </label>
        <select
          id={`${id}-attr`}
          className={classeCampo}
          value={attrezzaturaId}
          onChange={(e) => {
            setAttrezzaturaId(e.target.value);
          }}
        >
          <option value="">{t('nessunaAttrezzatura')}</option>
          {(attrezzature.data?.attrezzature ?? [])
            .filter((a) => a.attiva || a.id === attrezzaturaId)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.nome}
              </option>
            ))}
        </select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo
          etichetta={t('codice')}
          value={codice}
          maxLength={80}
          onChange={(e) => {
            setCodice(e.target.value);
          }}
        />
        <Campo
          etichetta={t('marcaModello')}
          value={marcaModello}
          maxLength={120}
          onChange={(e) => {
            setMarcaModello(e.target.value);
          }}
        />
      </div>
      <Campo
        etichetta={t('unitaMisura')}
        value={unitaMisura}
        maxLength={20}
        onChange={(e) => {
          setUnitaMisura(e.target.value);
        }}
      />
      <fieldset className="flex flex-col gap-3 border-t border-bordo pt-3">
        <legend className="font-medium">{t('configurazione')}</legend>
        <p className="text-sm text-neutro-600">{t('configurazioneNota')}</p>
        <Campo
          etichetta={t('tolleranza')}
          inputMode="decimal"
          value={tolleranza}
          maxLength={20}
          onChange={(e) => {
            setTolleranza(e.target.value.replace(/[^\d.,]/g, ''));
          }}
        />
        <div className="grid grid-cols-2 gap-2">
          <Campo
            etichetta={t('intervallo')}
            inputMode="numeric"
            value={ogni}
            onChange={(e) => {
              setOgni(e.target.value.replace(/\D/g, '').slice(0, 3));
            }}
          />
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-unita`} className="font-medium">
              {t('unita')}
            </label>
            <select
              id={`${id}-unita`}
              className={classeCampo}
              value={unita}
              onChange={(e) => {
                setUnita(e.target.value as Unita);
              }}
            >
              {UNITA_FREQUENZA_MANUTENZIONE.map((u) => (
                <option key={u} value={u}>
                  {t(`unitaValori.${u}`)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Campo
          etichetta={t('prossima')}
          type="date"
          value={prossima}
          onChange={(e) => {
            setProssima(e.target.value);
          }}
        />
        <Campo
          etichetta={t('preavviso')}
          inputMode="numeric"
          value={preavviso}
          onChange={(e) => {
            setPreavviso(e.target.value.replace(/\D/g, '').slice(0, 3));
          }}
        />
      </fieldset>
    </>
  );
  const avviso = (
    <>
      {tentato && !numeriValidi ? (
        <Avviso tono="critico">
          <p>{t('valoriNonValidi')}</p>
        </Avviso>
      ) : null}
      {errore ? <AvvisoErrore errore={errore} /> : null}
    </>
  );
  if (onChiudi)
    return (
      <PannelloModulo
        titolo={etichetta}
        onChiudi={onChiudi}
        onInvia={invia}
        azione={testo}
        azioneInCorso={t('salvataggio')}
        inCorso={inCorso}
        avviso={avviso}
      >
        {campi}
      </PannelloModulo>
    );
  return (
    <form
      noValidate
      aria-label={etichetta}
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        invia();
      }}
    >
      {campi}
      {avviso}
      <InviaModulo inCorso={inCorso} testo={testo} testoInCorso={t('salvataggio')} />
    </form>
  );
}
