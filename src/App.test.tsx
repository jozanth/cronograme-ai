import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App';
import { createInitialState } from './domain/types';
import {
  makeCronograma,
  makeDiscipline,
  makeState,
  seedState,
} from './test/fixtures';

beforeEach(() => {
  seedState(createInitialState());
});

describe('Shell do app', () => {
  it('renderiza as cinco seções na barra lateral e inicia no Painel', () => {
    render(<App />);

    const nav = screen.getByRole('navigation', { name: 'Seções' });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Painel' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('button', { name: 'Planejamento' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Checklists' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Estudar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Registros' })).toBeInTheDocument();

    expect(screen.getByRole('heading', { level: 1, name: 'Painel' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveAttribute(
      'href',
      '#conteudo',
    );
  });

  it('alterna a seção ativa ao escolher um item da barra lateral com cronograma selecionado', async () => {
    const user = userEvent.setup();
    seedState(
      makeState([
        makeCronograma('c1', 'Faculdade', {
          disciplines: [makeDiscipline('d1', 'Matemática')],
        }),
      ]),
    );
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Selecionar cronograma Faculdade' }),
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Planejamento' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Planejamento' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(screen.getByRole('button', { name: 'Estudar' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Estudar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Estudar' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('button', { name: 'Planejamento' })).not.toHaveAttribute(
      'aria-current',
    );
    expect(screen.getByTestId('cronograma-contexto')).toHaveTextContent(
      'Cronograma: Faculdade',
    );

    await user.click(screen.getByRole('button', { name: 'Registros' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Registros' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Painel' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Painel' })).toBeInTheDocument();
  });

  it('abre a gaveta no celular, fecha com Esc e fecha ao navegar', async () => {
    const user = userEvent.setup();
    render(<App />);

    const abrirMenu = screen.getByRole('button', { name: 'Abrir menu' });
    await user.click(abrirMenu);
    expect(screen.getByRole('button', { name: 'Fechar menu' })).toBeInTheDocument();
    expect(abrirMenu).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Fechar menu' })).not.toBeInTheDocument();
    expect(abrirMenu).toHaveAttribute('aria-expanded', 'false');

    await user.click(abrirMenu);
    await user.click(screen.getByRole('button', { name: 'Estudar' }));
    expect(screen.queryByRole('button', { name: 'Fechar menu' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Painel' })).toBeInTheDocument();
  });
});
