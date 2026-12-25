import {
  schemaAbbinamento,
  schemaDispositivoAbbinato,
  schemaEsitoLoginPin,
  schemaOperatori,
} from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ricordaDispositivo } from '../../accesso.js';
import { api } from '../../api/client.js';
import { ErroreApi } from '../../api/errori.js';
import { chiaviQuery } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';
import { AiutoSigla } from '../../componenti/AiutoSigla.js';

const chiaveOperatori = ['dispositivo', 'operatori'] as const;

function Abbina() {
  const { t } = useTranslation('dispositivo');
  const queryClient = useQueryClient();
  const [codice, setCodice] = useState('');
  // Collaudo M-11: codice incompleto fermato prima dell'invio (stessa regola dell'api), codice
  // rifiutato dall'api (sbagliato, già usato o scaduto) segnalato anche sul campo.
  const [formatoErrato, setFormatoErrato] = useState(false);
  const abbina = useMutation({
    mutationFn: () => api.post('/dispositivi/abbina', { codice }, schemaDispositivoAbbinato),
    onSuccess: async () => {
      ricordaDispositivo(true);
      await queryClient.invalidateQueries({ queryKey: chiaveOperatori });
    },
  });
  const codiceRifiutato =
    abbina.error instanceof ErroreApi && abbina.error.codice === 'CODICE_NON_VALIDO';
  return (
    <form
      noValidate
      className="flex flex-col gap-4 rounded-lg bg-superficie p-4 shadow-scheda"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        const valido = schemaAbbinamento.safeParse({ codice }).success;
        setFormatoErrato(!valido);
        if (valido) abbina.mutate();
        else abbina.reset();
      }}
    >
      <p>{t('abbinaIntro')}</p>
      <Campo
        etichetta={t('codice')}
        autoComplete="off"
        autoCapitalize="characters"
        value={codice}
        maxLength={12}
        errori={
          formatoErrato
            ? [t(codice.trim() ? 'codiceIncompleto' : 'codiceObbligatorio')]
            : codiceRifiutato
              ? [t('codiceRifiutato')]
              : undefined
        }
        onChange={(e) => {
          setCodice(e.target.value);
          setFormatoErrato(false);
        }}
      />
      {abbina.error ? <AvvisoErrore errore={abbina.error} /> : null}
      <InviaModulo inCorso={abbina.isPending} testo={t('abbina')} testoInCorso={t('attendere')} />
    </form>
  );
}

/**
 * F-022 (docs/03 UF-03): schermata del tablet condiviso. Se non è abbinato chiede il codice
 * monouso; poi "Chi sei?" (nomi degli operatori della sede) e il PIN, con una sessione breve
 * limitata alla sede del dispositivo.
 */
export function PaginaDispositivo() {
  const { t } = useTranslation('dispositivo');
  const router = useRouter();
  const queryClient = useQueryClient();
  const operatori = useQuery({
    queryKey: chiaveOperatori,
    queryFn: ({ signal }) => api.get('/dispositivi/utenti', schemaOperatori, signal),
    retry: false,
  });
  const [scelto, setScelto] = useState<{ utenteId: string; nome: string } | null>(null);
  const [pin, setPin] = useState('');
  const accedi = useMutation({
    mutationFn: () =>
      api.post(
        '/dispositivi/login-pin',
        { utenteId: scelto?.utenteId ?? '', pin },
        schemaEsitoLoginPin,
      ),
    onSuccess: async (esito) => {
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.me });
      router.history.push(`/t/${esito.tenantId}`);
    },
    onError: () => {
      setPin('');
    },
  });
  const nonAbbinato =
    operatori.error instanceof ErroreApi && operatori.error.codice === 'DISPOSITIVO_NON_ABBINATO';
  if (nonAbbinato) ricordaDispositivo(false);

  return (
    <ContenitorePagina larghezza="stretta" className="p-4">
      <IntestazionePagina
        titolo={nonAbbinato ? t('titoloAbbina') : t('titolo')}
        sottotitolo={
          operatori.data ? (
            <>
              {operatori.data.dispositivo.azienda} · {operatori.data.dispositivo.sede} ·{' '}
              {operatori.data.dispositivo.nome}
            </>
          ) : undefined
        }
      />
      {nonAbbinato ? <Abbina /> : null}
      {operatori.error && !nonAbbinato ? <AvvisoErrore errore={operatori.error} /> : null}
      {operatori.data && !scelto ? (
        operatori.data.operatori.length === 0 ? (
          <p>{t('nessuno')}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-2" aria-label={t('chiSei')}>
            {operatori.data.operatori.map((o) => (
              <li key={o.utenteId}>
                <button
                  type="button"
                  className="min-h-16 w-full rounded-lg bg-superficie px-3 text-lg font-semibold shadow-pulsante hover:bg-superficie-tenue"
                  onClick={() => {
                    setScelto(o);
                    setPin('');
                  }}
                >
                  {o.nome}
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}
      {scelto ? (
        <form
          noValidate
          className="flex flex-col gap-4 rounded-lg bg-superficie p-4 shadow-scheda"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (/^\d{4,6}$/.test(pin)) accedi.mutate();
          }}
        >
          <p className="text-lg font-semibold">
            {t('ciao', { nome: scelto.nome })} <AiutoSigla sigla="PIN" />
          </p>
          <Campo
            etichetta={t('pin')}
            segreto="pin"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, ''));
            }}
          />
          {accedi.error ? <AvvisoErrore errore={accedi.error} /> : null}
          <InviaModulo
            inCorso={accedi.isPending}
            testo={t('entra')}
            testoInCorso={t('attendere')}
          />
          <Pulsante
            variante="fantasma"
            onClick={() => {
              setScelto(null);
              accedi.reset();
            }}
          >
            {t('nonSonoIo')}
          </Pulsante>
        </form>
      ) : null}
    </ContenitorePagina>
  );
}
