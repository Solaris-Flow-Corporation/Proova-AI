# Auditoria dos tours

Os textos ficam em `src/lib/page-tours.ts`. A quantidade abaixo é o máximo por tela. O guia pula os controles ausentes ou ocultos, por exemplo a curadoria para convidados e a atualização do Google para quem ainda não vinculou o perfil.

| Tela | Passos | O que conferir no preview |
| --- | ---: | --- |
| Painel | 11 | Cinco atalhos inferiores, menu, filtro por coleta ou importação, quatro indicadores, páginas de 15, retenção e intervalo de 5 horas. O ícone de informação reabre o guia. |
| Inbox | 10 | Indicadores dos últimos 30 dias, pendências antigas, equipe e curadoria quando disponíveis, filtros, CSV e lotes de 25. Ao fechar, retorna à aba original. |
| Métricas | 5 | Período, notas privadas, cliques acumulados, gráfico diário de até 30 dias e relatório. |
| Configurações | 7 | Perfil, empresas, WhatsApp, Google Maps e salvar. Avançar e voltar alternam as abas sem gravar o formulário. A aba original volta ao fechar. A configuração inicial não exibe o tour. |
| Editor | 4 | Painel lateral no desktop, botão no celular, prévia, salvar e visualizar a versão pública. |
| Social Cards | 2 | Busca e primeiro depoimento disponível. Na lista vazia, apenas a busca. |
| Suporte | 3 | Tópicos e envio conforme a conversa, detalhes no painel lateral ou no ícone de informação. |
| Planos | 3 | Primeiro plano, comparação, renovação e perda do desconto de fundador. Nenhuma etapa abre o checkout. |

## Como validar

1. Use “Como funciona” ou o ícone de ajuda e percorra os passos. Em Planos e Suporte, o guia só abre por solicitação. Os demais preservam os marcadores de conclusão existentes. O painel continua condicionado à confirmação de pagamento para a abertura automática.
2. Alterne entre celular, paisagem e desktop com o guia aberto. O destaque deve seguir o controle visível. Em telas baixas, role o texto sem perder os botões.
3. Teste Voltar, Próximo, Concluir, Pular, Escape e as setas. Use Tab e Shift+Tab para conferir o foco. Reabra o guia e confirme que começa no primeiro passo.
4. Repita com conta sem avaliações, perfil Google vinculado e acesso de equipe. Confira que o guia não dispara ações de negócio.

## Cobertura

Os testes de código conferem os identificadores das oito telas, a troca de abas e a geometria em cinco dimensões. No Chromium, a verificação do componente usa alvos simulados com os roteiros reais. A verificação separada de Planos usa a rota local sem chamadas externas. As demais páginas autenticadas precisam de conferência com os dados reais da conta no preview.
