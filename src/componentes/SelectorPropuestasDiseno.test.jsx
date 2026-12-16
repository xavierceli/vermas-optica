import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import SelectorPropuestasDiseno from './SelectorPropuestasDiseno.jsx';

describe('SelectorPropuestasDiseno', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-propuesta-vermas');
    document.documentElement.removeAttribute('data-tema-vermas');
    document.getElementById('vermas-tema-dinamico')?.remove();
  });

  afterEach(() => cleanup());

  it('ocupa solo un botón compacto cuando está cerrado', () => {
    render(<SelectorPropuestasDiseno />);

    expect(screen.getByRole('button', { name: /Cambiar apariencia/ })).toBeTruthy();
    expect(screen.queryByText(/Estilo activo:/)).toBeNull();
    expect(document.documentElement.dataset.propuestaVermas).toBe('bento');
    expect(window.localStorage.getItem('vermas_propuesta_visual_v2')).toBeNull();
  });

  it('respeta una apariencia guardada anteriormente', () => {
    window.localStorage.setItem('vermas_propuesta_visual_v2', 'hibrido');
    render(<SelectorPropuestasDiseno />);

    expect(document.documentElement.dataset.propuestaVermas).toBe('hibrido');
  });

  it('conserva la apariencia elegida y permite cerrar con Escape', () => {
    render(<SelectorPropuestasDiseno />);

    fireEvent.click(screen.getByRole('button', { name: /Cambiar apariencia/ }));
    expect(screen.getByLabelText('Selector de propuestas de diseño visual')).toBeTruthy();

    const bento = screen.getByRole('button', { name: /5\. Cristal Bento/ });
    fireEvent.click(bento);

    expect(document.documentElement.dataset.propuestaVermas).toBe('bento');
    expect(window.localStorage.getItem('vermas_propuesta_visual_v2')).toBe('bento');
    expect(bento.getAttribute('aria-pressed')).toBe('true');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByLabelText('Selector de propuestas de diseño visual')).toBeNull();
    expect(screen.getByRole('button', { name: /Cambiar apariencia/ })).toBeTruthy();
  });
});
