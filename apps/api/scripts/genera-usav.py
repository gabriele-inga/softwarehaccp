#!/usr/bin/env python3
"""
F-293: genera `src/banca-dati/usav-7.1.tsv` dalla Banca dati svizzera dei valori nutritivi V 7.1
(Ufficio federale della sicurezza alimentare e di veterinaria USAV; opendata.swiss «Open use. Must
provide the source»). Solo libreria standard; nessun codice del file scaricato viene eseguito.

Uso (dalla cartella apps/api, con il file scaricato da https://naehrwertdaten.ch/it/downloads/):
  python3 -I scripts/genera-usav.py <Banca_dati_svizzera_dei_valori_nutritivi.xlsx>

Si legge solo il foglio «Alimenti generici» (non i prodotti di marca). Valori: numero con il punto
decimale; vuoto = non disponibile («nd»); `t` = tracce («tr.»); `<x` = «< x». I valori non si
modificano: i numeri sono riscritti senza le code binarie di Excel (19.100000000000001 → 19.1).
La conversione per il software è in `src/banca-dati/catalogo.ts` ed è dichiarata all'utente.
Fonte: docs/ricerche/F-293-banche-dati-nutrizionali.md
"""
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
FOGLIO = 'Alimenti generici'
# Codice del software → intestazione del file (minuscolo).
COLONNE = [
    ('energia_kj', 'energia, kilojoules (kj)'),
    ('energia_kcal', 'energia, kilocalorie (kcal)'),
    ('grassi', 'lipidi, totali (g)'),
    ('grassi_saturi', 'acidi grassi, saturi (g)'),
    ('grassi_monoinsaturi', 'acidi grassi, monoinsaturi (g)'),
    ('grassi_polinsaturi', 'acidi grassi, polinsaturi (g)'),
    ('carboidrati', 'glucidi, disponibili (g)'),
    ('zuccheri', 'zuccheri (g)'),
    ('amido', 'amido (g)'),
    ('fibre', 'fibra alimentare (g)'),
    ('proteine', 'proteine (g)'),
    ('sale', 'sale (nacl) (g)'),
]
RIFERIMENTI = {
    'per 100 g di parte edibile': '100g',
    'per 100 ml': '100ml',
}


def colonna(rif: str) -> int:
    n = 0
    for c in re.match(r'[A-Z]+', rif).group(0):
        n = n * 26 + ord(c) - 64
    return n - 1


def pulito(s: str) -> str:
    return re.sub(r'\s+', ' ', s).strip()


def valore(s: str) -> str:
    s = s.strip()
    if s in ('', 'nd', 'n.d.'):
        return ''
    if s.lower() in ('tr.', 'tr'):
        return 't'
    meno = s.startswith('<')
    n = float(s.lstrip('<').strip().replace(',', '.'))  # solleva se il formato non è quello atteso
    if n < 0:
        raise SystemExit(f'Valore negativo: {s}')
    return ('<' if meno else '') + repr(round(n, 6)).removesuffix('.0')


def main(xlsx: str) -> None:
    z = zipfile.ZipFile(xlsx)
    libro = ET.fromstring(z.read('xl/workbook.xml'))
    fogli = [f.get('name') for f in libro.iter(f"{{{NS['m']}}}sheet")]
    if fogli[0] != FOGLIO:
        raise SystemExit(f'Primo foglio inatteso: {fogli}')
    condivise = [
        ''.join(t.text or '' for t in si.iter(f"{{{NS['m']}}}t"))
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', NS)
    ]
    righe = []
    for r in ET.fromstring(z.read('xl/worksheets/sheet1.xml')).iter(f"{{{NS['m']}}}row"):
        celle = {}
        for c in r.findall('m:c', NS):
            v = c.find('m:v', NS)
            testo = ''
            if c.get('t') == 's' and v is not None:
                testo = condivise[int(v.text)]
            elif c.get('t') == 'inlineStr':
                testo = ''.join(t.text or '' for t in c.iter(f"{{{NS['m']}}}t"))
            elif v is not None:
                testo = v.text or ''
            celle[colonna(c.get('r'))] = testo
        righe.append(celle)
    # Riga 3 = intestazioni; le colonne «Deduzione del valore» e «Fonte» si ripetono e non servono.
    intest = {}
    for k, v in righe[2].items():
        intest.setdefault(pulito(v).lower(), k)

    def indice(nome: str) -> int:
        if nome not in intest:
            raise SystemExit(f'Colonna non trovata: {nome}')
        return intest[nome]

    i_id, i_nome, i_sin, i_cat = indice('id'), indice('nome'), indice('sinonimi'), indice('categoria')
    i_rif = indice('unità di riferimento')
    indici = [indice(h) for _, h in COLONNE]
    out = ['\t'.join(['codice', 'nome', 'sinonimi', 'categoria', 'riferimento'] + [c for c, _ in COLONNE])]
    visti = set()
    for r in righe[3:]:
        codice = r.get(i_id, '').strip()
        nome = pulito(r.get(i_nome, ''))
        if not codice and not nome:
            continue
        if not re.fullmatch(r'\d+', codice) or not nome or codice in visti:
            raise SystemExit(f'Riga inattesa: {codice!r} {nome!r}')
        visti.add(codice)
        rif = RIFERIMENTI.get(pulito(r.get(i_rif, '')))
        if rif is None:
            raise SystemExit(f'Unità di riferimento inattesa: {r.get(i_rif)!r} ({nome})')
        out.append(
            '\t'.join(
                [codice, nome, pulito(r.get(i_sin, '')), pulito(r.get(i_cat, '')), rif]
                + [valore(r.get(i, '')) for i in indici]
            )
        )
    dest = Path(__file__).resolve().parent.parent / 'src' / 'banca-dati' / 'usav-7.1.tsv'
    dest.write_text('\n'.join(out) + '\n', encoding='utf-8', newline='\n')
    print(f'{len(out) - 1} alimenti -> {dest}')


if __name__ == '__main__':
    main(sys.argv[1])
