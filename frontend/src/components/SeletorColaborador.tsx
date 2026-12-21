import { listarColaboradores } from '../api/colaboradores'
import { useBusca } from '../useBusca'
import Campo from './Campo'

// Escolha do colaborador (só os ativos, até 100: o limite de uma página da API)
export default function SeletorColaborador({ valor, aoMudar }: { valor: string; aoMudar: (id: string) => void }) {
  const { dados, erro } = useBusca(
    () => listarColaboradores(new URLSearchParams({ ativo: 'true', porPagina: '100' })),
    'colaboradores',
    true,
    'Não foi possível carregar os colaboradores.',
  )
  return (
    <Campo id="colaborador" rotulo="Colaborador" erro={erro}>
      {(a) => (
        <select {...a} className={`${a.className} cursor-pointer`} value={valor} onChange={(e) => aoMudar(e.target.value)}>
          <option value="">Escolha</option>
          {dados?.itens.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      )}
    </Campo>
  )
}
