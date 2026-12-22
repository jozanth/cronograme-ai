import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AppStoreProvider } from '../state/store';
import { PlanejamentoScreen } from './PlanejamentoScreen';

function renderScreen() {
  return render(
    <AppStoreProvider>
      <PlanejamentoScreen />
    </AppStoreProvider>,
  );
}

describe('Tela de Planejamento', () => {
  it('cadastra disciplina com subtópico, grade semanal e meta', async () => {
    const user = userEvent.setup();
    renderScreen();

    expect(screen.getByText('Nenhuma disciplina cadastrada')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Nome da disciplina'), 'Matemática');
    await user.click(screen.getByLabelText('Habilitar subtópicos nesta disciplina'));
    await user.click(screen.getByRole('button', { name: 'Adicionar disciplina' }));

    expect(screen.getByText('Disciplina cadastrada.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Matemática' })).toBeInTheDocument();
    expect(screen.getByText('Com subtópicos')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Novo subtópico'), 'Álgebra');
    await user.click(screen.getByRole('button', { name: 'Adicionar subtópico' }));
    expect(screen.getByText('Subtópico adicionado.')).toBeInTheDocument();
    expect(screen.getByText('Álgebra')).toBeInTheDocument();

    // Grade semanal
    await user.click(screen.getByRole('tab', { name: 'Grade semanal' }));
    expect(screen.getByText('Grade semanal vazia')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Disciplina'), 'Matemática');
    await user.selectOptions(screen.getByLabelText('Subtópico'), 'Álgebra');
    await user.click(screen.getByRole('button', { name: 'Adicionar horário' }));

    expect(screen.getByText('Horário adicionado à grade.')).toBeInTheDocument();
    expect(screen.getByText('08:00–09:00')).toBeInTheDocument();
    const monday = screen.getByRole('region', { name: 'Segunda-feira' });
    expect(within(monday).getByText('Matemática')).toBeInTheDocument();
    expect(within(monday).getByText('Álgebra')).toBeInTheDocument();

    // Meta
    await user.click(screen.getByRole('tab', { name: 'Metas' }));
    expect(screen.getByText('Nenhuma meta definida')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Disciplina'), 'Matemática');
    await user.type(screen.getByLabelText('Carga horária (horas)'), '10');
    await user.click(screen.getByRole('button', { name: 'Adicionar meta' }));

    expect(screen.getByText('Meta salva.')).toBeInTheDocument();
    expect(screen.getByText('Em andamento')).toBeInTheDocument();
    expect(screen.getByText('0h 00min de 10h 00min')).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: 'Progresso da meta de Matemática' }),
    ).toHaveAttribute('aria-valuemax', '36000');
  });

  it('valida nome vazio e nome duplicado em pt-BR', async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(screen.getByRole('button', { name: 'Adicionar disciplina' }));
    expect(screen.getByText('Informe o nome da disciplina.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Nome da disciplina'), 'Física');
    await user.click(screen.getByRole('button', { name: 'Adicionar disciplina' }));
    await user.type(screen.getByLabelText('Nome da disciplina'), 'física');
    await user.click(screen.getByRole('button', { name: 'Adicionar disciplina' }));

    expect(screen.getByText('Já existe uma disciplina com esse nome.')).toBeInTheDocument();
  });

  it('exige confirmação em modal antes de remover disciplina', async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.type(screen.getByLabelText('Nome da disciplina'), 'Química');
    await user.click(screen.getByRole('button', { name: 'Adicionar disciplina' }));
    await user.click(screen.getByRole('button', { name: 'Remover disciplina Química' }));

    const dialog = screen.getByRole('dialog', { name: 'Remover disciplina' });
    expect(within(dialog).getByText(/Química/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Química' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remover disciplina Química' }));
    const confirmDialog = screen.getByRole('dialog', { name: 'Remover disciplina' });
    await user.click(within(confirmDialog).getByRole('button', { name: 'Remover disciplina' }));

    expect(screen.getByText('Nenhuma disciplina cadastrada')).toBeInTheDocument();
  });
});
