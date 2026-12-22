import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('Shell do app', () => {
  it('renderiza as três seções na barra lateral e inicia em Planejamento', () => {
    render(<App />);

    const nav = screen.getByRole('navigation', { name: 'Seções' });
    expect(nav).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Planejamento' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Estudar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Registros' })).toBeInTheDocument();

    expect(screen.getByRole('heading', { level: 1, name: 'Planejamento' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveAttribute(
      'href',
      '#conteudo',
    );
  });

  it('alterna a seção ativa ao escolher um item da barra lateral', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Estudar' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Estudar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Estudar' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('button', { name: 'Planejamento' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('abre a gaveta no celular e fecha com Esc', async () => {
    const user = userEvent.setup();
    render(<App />);

    const abrirMenu = screen.getByRole('button', { name: 'Abrir menu' });
    await user.click(abrirMenu);
    expect(screen.getByRole('button', { name: 'Fechar menu' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Fechar menu' })).not.toBeInTheDocument();
    expect(abrirMenu).toHaveAttribute('aria-expanded', 'false');
  });
});
