# Revisão do Proova AI

Este roteiro consolida as entregas da revisão do aplicativo. As últimas três etapas são uma estimativa de trabalho a partir da etapa 9, sujeita aos resultados dos testes.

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
| 9 | Avisos de assinatura, lembretes e expiração de testes antigos | Em revisão |

## Trabalho proposto

10. **Suporte.** Verificar o histórico quando há mais de 100 mensagens em 24 horas. A consulta atual usa ordem crescente e limite de 100, o que pode ocultar respostas novas. Validar também a seleção do chamado ativo quando há mais de um.
11. **Widgets.** Conferir a seleção exibida no site quando um depoimento selecionado é removido ou deixa de ser aprovado. A tela pública pode substituir a seleção por outros dez depoimentos. Testar alinhamento entre editor, prévia e incorporação.
12. **Social Cards e regressão final.** Corrigir a paginação por data sem desempate, o limite de 30 avaliações do Google e a busca sem resultados que oculta o botão para carregar mais. Manter a restrição de manutenção até a decisão de lançamento. Revalidar os fluxos principais no celular e no desktop com contas de teste.

## Operação da etapa 9

A rota diária `/api/cron/review-reminder` mantém o agendamento existente. Cada rotina salva sua posição em `cron_progress`, nos documentos `renewals`, `pay_nudges`, `trial_expiry` e `review_reminders`. Uma reserva de 90 segundos evita duas execuções simultâneas da mesma rotina durante o limite de 60 segundos da rota. Uma interrupção abrupta pode repetir o último lote. Uma saída pelo limite interno salva a última conta processada.

No retorno, `checked` indica contas examinadas, `complete` indica que a consulta chegou ao fim, `busy` sinaliza uma reserva ativa e `errors` conta exceções por conta. Conferir também os contadores de falhas de envio. Se o tempo for insuficiente, a próxima execução continua a varredura. Em bases grandes, acompanhar a frequência de varreduras incompletas, pois os avisos dependem da janela de elegibilidade.

A renovação considera a data confirmada e registra o estágio ao obter aceite em pelo menos um canal. A confirmação do provedor não garante leitura. O e-mail usa uma chave de idempotência por conta e etapa, incluindo o ciclo na renovação. O push depende da gravação após o aceite do provedor. Uma falha entre esses dois momentos pode repetir o push.

Para testar sem enviar mensagens reais, use o emulador com `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm test`, adaptando a porta local. Não acione a rota de produção como simulação.
