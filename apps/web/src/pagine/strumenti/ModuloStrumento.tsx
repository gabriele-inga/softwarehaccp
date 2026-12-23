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
import { useNumeri } from '../../componenti/numeri.js';
import { numeroIt } from './comune.js';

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
  onChiudi: () => void;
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

  const numeri = useNumeri();
  const tolleranzaLetta = numeri.leggi(tolleranza, { negativi: false });
  const ogniLetto = numeri.leggi(ogni, { decimali: 0, negativi: false, zero: false, massimo: 366 });
  const preavvisoLetto = numeri.leggi(preavviso, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 365,
  });
  const tol = tolleranzaLetta.valore;
  const n = ogniLetto.valore;
  const p = preavvisoLetto.valore;
  const numeriValidi = !tolleranzaLetta.errore && !ogniLetto.errore && !preavvisoLetto.errore;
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
          errori={tolleranzaLetta.errore ? [tolleranzaLetta.errore] : undefined}
          onChange={(e) => {
            setTolleranza(e.target.value);
          }}
        />
        <div className="grid grid-cols-2 gap-2">
          <Campo
            etichetta={t('intervallo')}
            inputMode="numeric"
            value={ogni}
            maxLength={6}
            errori={ogniLetto.errore ? [ogniLetto.errore] : undefined}
            onChange={(e) => {
              setOgni(e.target.value);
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
          maxLength={6}
          errori={preavvisoLetto.errore ? [preavvisoLetto.errore] : undefined}
          onChange={(e) => {
            setPreavviso(e.target.value);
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
}
