/**
 * F-082: lista locale di password compromesse o troppo prevedibili (nessun servizio esterno).
 * Contiene solo voci di almeno 12 caratteri (le più corte sono già rifiutate dalla lunghezza
 * minima), tratte dalle liste pubbliche delle password più diffuse nelle violazioni e da varianti
 * italiane e di settore. Il confronto ignora maiuscole, spazi e la punteggiatura finale.
 */
const ELENCO = `
123456789012 1234567890123 12345678901234 123456789012345 1234567890qwerty 0987654321qwerty
111111111111 000000000000 222222222222 123123123123 123456123456 121212121212 112233445566
123412341234 123321123321 098765432109 987654321098 147258369147 159753159753 135792468013
qwertyuiopas qwertyuiop12 qwertyuiop123 qwerty123456 qwerty1234567 qwertyqwerty qwertyuiopasdf
1q2w3e4r5t6y 1q2w3e4r5t6y7u 1qaz2wsx3edc 1qaz2wsx3edc4rfv zaq12wsxcde3 q1w2e3r4t5y6 qazwsxedcrfv
123qweasdzxc 1234qwerasdf asdfghjklqwe asdfghjkl123 zxcvbnm12345 zxcvbnmasdfg asdfasdfasdf
abcdefghijkl abcdefghijklm abc123456789 123456789abc abcd12345678 aaaaaaaaaaaa abcabcabcabc
password1234 password12345 password123456 passwordpassword password1password passw0rd1234
p4ssw0rd1234 mypassword123 mypassword1234 newpassword123 secretpassword passwordciao
iloveyou1234 iloveyou12345 trustno1trustno1 letmein12345 welcome12345 welcome123456 changeme1234
administrator administrator1 admin1234567 adminadmin12 adminadmin123 rootroot1234 useruser1234
football1234 baseball1234 superman1234 batman123456 starwars1234 pokemon12345 minecraft123
monkey123456 dragon123456 sunshine1234 princess1234 shadow123456 master123456 michael12345
qwerty123456789 1234567890abc 12345678qwerty qwerty12345678 a1b2c3d4e5f6 a1s2d3f4g5h6
ciaociao1234 ciao12345678 ciaobella123 amore1234567 tiamo1234567 tiamotantissimo
juventus1234 forzajuve123 forzajuventus forzainter12 forzainter123 forzamilan12 forzamilan123
forzanapoli1 forzaroma123 forzalazio12 napoli123456 juventus12345 juventus1897 internazionale
francesco123 alessandro12 alessandro123 antonio12345 giuseppe1234 lorenzo12345 andrea123456
giovanni1234 federica1234 martina12345 chiara123456 valentina123 francesca123 alessia12345
roberto12345 salvatore123 vincenzo1234 domenico1234 cristina1234 simone123456 matteo123456
italia123456 italia2006italia roma12345678 milano123456 napoli1234567 torino123456
haccp1234567 haccphaccp12 haccp12345678 autocontrollo ristorante12 ristorante123 trattoria123
pizzeria1234 cucina123456 sicurezzaalimentare igienealimenti
`;

const COMUNI = new Set(ELENCO.split(/\s+/).filter(Boolean));

const normalizza = (p: string) =>
  p
    .trim()
    .toLowerCase()
    .replace(/[\s!?.]+$/, '');

/** Password nella lista, oppure fatta di un solo carattere ripetuto. */
export function passwordCompromessa(password: string): boolean {
  const n = normalizza(password);
  return COMUNI.has(n) || /^(.)\1+$/.test(n);
}
