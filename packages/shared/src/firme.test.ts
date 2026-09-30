/** JSON canonico per l'hash delle firme (F-035). */
import { describe, expect, it } from 'vitest';
import { jsonCanonico } from './firme.js';

describe('JSON canonico', () => {
  it('chiavi ordinate a ogni livello, undefined omesso, stesso testo per oggetti uguali', () => {
    expect(jsonCanonico({ b: 1, a: { d: [1, 'x', null], c: true }, z: undefined })).toBe(
      '{"a":{"c":true,"d":[1,"x",null]},"b":1}',
    );
    expect(jsonCanonico({ x: 1, y: 2 })).toBe(jsonCanonico({ y: 2, x: 1 }));
    expect(jsonCanonico('à')).toBe('"à"');
    expect(jsonCanonico(null)).toBe('null');
  });
});
