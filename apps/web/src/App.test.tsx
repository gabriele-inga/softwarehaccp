import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App.js';

afterEach(cleanup);

describe('App', () => {
  it('mostra il titolo in italiano', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Registri HACCP' })).toBeDefined();
  });
});
