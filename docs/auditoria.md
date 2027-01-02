# Revisão do Proova AI

Este roteiro consolida as entregas da revisão do aplicativo.

| Etapa | Entrega | PR |
| --- | --- | --- |
| 1 | Cobrança, assinaturas e resgates | #215 |
| 2 | Vínculo de avaliações e créditos de IA | #216 |
| 3 | Filtros, contagens e paginação do dashboard | #217 |
| 4 | Editor de página pública e verificações de build | #218 |
| 5 | Histórico e alertas do Inbox | #219 |
| 6 | Tours responsivos | #220 |
| 7 | Métricas por empresa e relatório semanal | #221 |
| 8 | Privacidade dos contatos e retenção do Inbox | #222 |
| 9 | Avisos de assinatura, lembretes e expiração de testes antigos | #223 |
| 10 | Histórico de suporte e seleção de chamados | #224 e painel #24 |
| 11 | Seleção de depoimentos nos widgets | #225 |
| 12 | Social Cards e regressão dos fluxos principais | Em revisão |

## Operação da etapa 9

A rota diária `/api/cron/review-reminder` mantém o agendamento existente. Cada rotina salva sua posição em `cron_progress`, nos documentos `renewals`, `pay_nudges`, `trial_expiry` e `review_reminders`. Uma reserva de 90 segundos evita duas execuções simultâneas da mesma rotina durante o limite de 60 segundos da rota. Uma interrupção abrupta pode repetir o último lote. Uma saída pelo limite interno salva a última conta processada.

No retorno, `checked` indica contas examinadas, `complete` indica que a consulta chegou ao fim, `busy` sinaliza uma reserva ativa e `errors` conta exceções por conta. Conferir também os contadores de falhas de envio. Se o tempo for insuficiente, a próxima execução continua a varredura. Em bases grandes, acompanhar a frequência de varreduras incompletas, pois os avisos dependem da janela de elegibilidade.

A renovação considera a data confirmada e registra o estágio ao obter aceite em pelo menos um canal. A confirmação do provedor não garante leitura. O e-mail usa uma chave de idempotência por conta e etapa, incluindo o ciclo na renovação. O push depende da gravação após o aceite do provedor. Uma falha entre esses dois momentos pode repetir o push.

Para testar sem enviar mensagens reais, use o emulador com `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm test`, adaptando a porta local. Não acione a rota de produção como simulação.

## Suporte na etapa 10

O cliente vê a janela móvel das últimas 24 horas. O atendente mantém acesso ao histórico disponível da conta. A consulta começa pelas 100 mensagens mais recentes e cresce em blocos de 100, com um registro adicional para identificar se há mais. Ampliar a janela reinicia a consulta e pode reler mensagens. A janela de exibição não é uma política de exclusão.

A fila mostra o chamado aberto mais recente por conta, com desempate pelo ID. Concluir um protocolo pelo painel conserva os demais. Se houver outro aberto, ele volta à fila. A exclusão solicitada pelo cliente exige confirmação e abrange o histórico da conta.

Para validar, abra o suporte em dois aparelhos de teste, solicite um atendente nos dois e confira o protocolo. No painel, responda após 100 mensagens, carregue mensagens anteriores e conclua o protocolo. Confirme no aplicativo a chegada da resposta e do aviso de conclusão.

## Widgets na etapa 11

Selecione dois depoimentos em ordem inversa à lista, salve e compare a prévia com a incorporação. Retire a aprovação de um deles. Apenas o outro deve aparecer. Remova o último e confira se o widget fica oculto mesmo com outros depoimentos aprovados na empresa.

Um depoimento que recuperar a aprovação antes de salvar novamente pode voltar a aparecer. Ao salvar, o editor grava apenas os itens selecionados e aprovados naquele momento. A edição da seleção e o salvamento aguardam a sincronização dos depoimentos com o Firestore.

## Social Cards na etapa 12

A página continua em manutenção para contas comuns. A conta administradora pode testar em `/social-cards`. A paginação reaproveita as consultas do dashboard e o cursor pelo documento completo, inclusive em datas iguais. Cada fonte carrega blocos de 15, com um registro extra para detectar a próxima página. Cada página carregada mantém um listener enquanto a tela estiver aberta.

A busca considera os relatos já carregados. Use **Carregar mais** até encontrar o item ou esgotar as páginas. Uma página do Google pode não acrescentar cards se todas as avaliações estiverem sem texto ou com nota inferior a quatro. O perfil deve ser o vinculado à empresa e o prazo de retenção continua em 30 dias.

### Roteiro de regressão em ambiente de teste

- Verificar entrada, retomada do cadastro, bloqueio sem assinatura e acesso após ativação simulada.
- Comparar filtros do dashboard e Inbox, alternar empresas e conferir o histórico do suporte.
- Verificar o mural vazio e a retirada de aprovação ao vivo.
- Usar duas fontes com datas empatadas e buscar um termo presente apenas na terceira página. Conferir a limpeza da busca, o fim da lista, a prévia e o download de uma arte.
- Conferir a manutenção com conta comum e a navegação dos tours em tela estreita e larga.

Os testes locais usam dados simulados. Uma compra real, o login de um provedor externo e o compartilhamento pelo sistema operacional ficam fora da suíte.
