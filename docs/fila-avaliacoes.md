# Fila de avaliações do Google

A rota `/api/cron/reviews` usa os agendamentos e segredos existentes. Não há migração manual. Cada execução cadastra até 300 empresas antigas por página até percorrer a base elegível. A varredura de reparo recomeça após sete dias. Alterações de plano e vínculo do Google atualizam a fila diretamente.

Cada documento privado `review_queue/{businessId}` tem uma data `dueAt`. O ID da empresa define uma das 24 horas do dia. O cron consulta até 150 tarefas vencidas, mais antigas primeiro, em grupos de seis. Após 35 segundos para de iniciar grupos. Uma execução atrasada ou interrompida deixa as tarefas restantes para a próxima. O horário é uma previsão e depende da disponibilidade do agendador.

A reserva no Firestore verifica o perfil do Google, plano, bloqueio, demonstração, intervalo e cota diária. O dia usa America/Sao_Paulo. Após qualquer busca, a automática espera ao menos 12 horas e a manual espera 5 horas. A manual não consome a cota automática. A limpeza diária continua incluindo empresas que perderam o plano.

## Conferência

- No GitHub Actions, `seeded` conta inclusões na migração, `started` conta buscas iniciadas, `skipped` conta tarefas adiadas ou removidas e `failed` conta erros. Uma execução manual usa dados reais.
- Na fila, `reserved` marca a reserva, `started` indica que o Apify devolveu um ID, `rejected` adia uma recusa explícita por uma hora e `unconfirmed` preserva a cota em caso de resposta ambígua. Confira a execução no Apify antes de intervir. A importação ocorre depois pelo webhook.
- Para o teste local, use o emulador do Firestore em 127.0.0.1 e execute `FIRESTORE_EMULATOR_HOST=127.0.0.1:8186 npx tsx --test tests/review-queue.test.ts` com a porta correspondente. O teste simula o Apify.

## Associação e créditos de IA

O servidor grava em `review_imports/{businessId}` o proprietário, o local, a execução do Apify e o dataset esperado. Só processa o resultado do vínculo vigente. Se o formato plano omitir o ID do lugar, vale o vínculo confirmado do dataset de um único local. IDs divergentes são descartados. Uma execução iniciada antes da publicação desta versão, sem esse registro, será ignorada. A próxima busca usará o novo fluxo.

Trocar ou remover o perfil invalida a execução e reinicia a importação inicial. Preserva a cota diária e o intervalo da empresa. O dashboard e os cards sociais exibem apenas registros com o ID do local atualmente vinculado. Avaliações anteriores permanecem sujeitas à retenção normal.

Cada avaliação nova e sua reserva de crédito são gravadas na mesma transação. A geração acontece depois do commit. Falha da IA ou perda de vínculo devolve o crédito ao mês de origem. Se a função for interrompida, o cron recupera até 30 reservas vencidas por ciclo em `review_ai_holds` após dois minutos. Uma avaliação sem crédito ou sem tempo para iniciar outra geração continua disponível para resposta manual.

Após atualizar a aplicação, publique `firestore.rules` no Firebase para restringir as mudanças de perfil ao servidor. Não são necessárias variáveis adicionais. Teste com o emulador local e serviços simulados em `tests/review-association.test.ts`.
