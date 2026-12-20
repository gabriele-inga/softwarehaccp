import {
  FONTE_CIQUAL,
  FONTE_USAV,
  NUTRIENTI_UE,
  RICERCA_BANCA_DATI,
  nutrientiDaBancaDati,
  type AlimentoBancaDati,
} from '@haccp/shared';
import { CampoTesto, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryBancaDati } from '../../api/materie-prime.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';

/** Pausa dopo l'ultimo tasto prima di cercare (valore tecnico). */
const PAUSA_RICERCA_MS = 350;

const nomeNutriente = new Map(NUTRIENTI_UE.map((n) => [n.codice, `${n.nome} (${n.unita})`]));

/**
 * F-313, F-293: «Cerca ingrediente» dentro la scheda della materia prima, nella Banca dati
 * svizzera dei valori nutritivi (USAV, nomi in italiano) e in Ciqual 2025 (ANSES): la scelta
 * compila i nutrienti, la base e la fonte; l'utente controlla e salva.
 * Sta dentro il modulo della scheda: niente `<form>` annidato, Invio non salva la scheda.
 */
export function CercaBancaDati({
  tenantId,
  onScegli,
  senzaEsito = false,
  aiuto,
}: {
  tenantId: string;
  onScegli: (a: AlimentoBancaDati) => void;
  /** F-297: chi la usa fuori dalla scheda dice da sé che cosa succede ai valori scelti. */
  senzaEsito?: boolean;
  /** F-297: spiegazione più corta di quella della scheda (le fonti restano sempre). */
  aiuto?: string;
}) {
  const { t } = useTranslation('schedeMaterie');
  const id = useId();
  const [testo, setTesto] = useState('');
  const [q, setQ] = useState('');
  const [scelto, setScelto] = useState<AlimentoBancaDati | null>(null);
  const ricerca = useQuery(queryBancaDati(tenantId, q));
  const cerca = () => {
    setQ(testo.trim());
    setScelto(null);
  };
  // F-296: i risultati arrivano mentre si scrive, dopo una breve pausa; «Cerca» e Invio subito.
  useEffect(() => {
    const pronto = testo.trim();
    if (pronto.length < RICERCA_BANCA_DATI.min || pronto === q) return;
    const attesa = setTimeout(() => {
      setQ(pronto);
      setScelto(null);
    }, PAUSA_RICERCA_MS);
    return () => {
      clearTimeout(attesa);
    };
  }, [testo, q]);
  const convertiti = scelto ? nutrientiDaBancaDati(scelto).convertiti : [];
  return (
    <div className="flex flex-col gap-2 rounded-md bg-primario/5 p-3">
      <label htmlFor={`${id}-q`} className="font-medium md:text-sm">
        {t('bancaDati.cerca')}
      </label>
      <div className="flex gap-2">
        <CampoTesto
          id={`${id}-q`}
          type="search"
          value={testo}
          maxLength={RICERCA_BANCA_DATI.max}
          aria-describedby={`${id}-a`}
          onChange={(e) => {
            setTesto(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              cerca();
            }
          }}
        />
        <Pulsante type="button" variante="secondario" onClick={cerca}>
          {t('bancaDati.vai')}
        </Pulsante>
      </div>
      <p id={`${id}-a`} className="text-sm text-neutro-600">
        {aiuto ?? t('bancaDati.aiuto')}{' '}
        {t('bancaDati.fonti', {
          usav: `${FONTE_USAV.autore}, ${FONTE_USAV.titolo} ${FONTE_USAV.versione}, ${FONTE_USAV.link}`,
          ciqual: `${FONTE_CIQUAL.citazione}, ${FONTE_CIQUAL.versione}, ${FONTE_CIQUAL.licenza}`,
        })}
      </p>
      {ricerca.error ? <AvvisoErrore errore={ricerca.error} /> : null}
      {ricerca.data ? (
        ricerca.data.alimenti.length === 0 ? (
          <p>{t('bancaDati.nessuno')}</p>
        ) : (
          <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto" aria-live="polite">
            {ricerca.data.alimenti.map((a) => (
              <li key={`${a.fonte}-${a.codice}`}>
                <button
                  type="button"
                  className="min-h-tocco w-full rounded-md border border-bordo-controllo bg-superficie px-3 py-1 text-left text-sm hover:bg-superficie-tenue aria-pressed:border-primario aria-pressed:bg-primario-tenue"
                  aria-pressed={scelto?.fonte === a.fonte && scelto.codice === a.codice}
                  onClick={() => {
                    setScelto(a);
                    onScegli(a);
                  }}
                >
                  <span lang={a.fonte === 'usav' ? undefined : 'fr'} className="block">
                    {a.nome}
                  </span>
                  {a.altroNome ? (
                    <span
                      lang={a.fonte === 'usav' ? undefined : 'en'}
                      className="block text-neutro-600"
                    >
                      {a.altroNome}
                    </span>
                  ) : null}
                  <span className="block text-neutro-600">
                    {[t(`bancaDati.fonte.${a.fonte}`), a.categoria].filter(Boolean).join(' · ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}
      {ricerca.data?.altri ? <p className="text-sm">{t('bancaDati.altri')}</p> : null}
      {scelto && !senzaEsito ? (
        <p role="status" className="text-sm">
          {t('bancaDati.usati', {
            nome: scelto.nome,
            fonte: t(`bancaDati.fonte.${scelto.fonte}`),
            codice: scelto.codice,
          })}
          {convertiti.length > 0
            ? ` ${t('bancaDati.convertiti', {
                nutrienti: convertiti.map((c) => nomeNutriente.get(c) ?? c).join(', '),
              })}`
            : ''}
        </p>
      ) : null}
    </div>
  );
}
