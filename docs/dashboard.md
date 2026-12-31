# Painel de avaliações

Antes de publicar, abra **Firebase Console → Firestore Database → Índices → Compostos** no projeto usado pela Vercel. Crie apenas os índices ausentes com escopo **Coleção** e aguarde a conclusão da criação. Preserve todos os demais índices. O arquivo [dashboard.indexes.json](dashboard.indexes.json) contém só os índices do painel para incorporar à configuração existente.

| Coleção | Campos em ordem |
| --- | --- |
| googleReviews | placeId ↑, fetchedAt ↓ |
| googleReviews | placeId ↑, fetchedAt ↓, aiReply ↑ |
| googleReviews | placeId ↑, status ↑, fetchedAt ↓ |
| testimonials | status ↑, createdAt ↓ |
| testimonials | status ↑, createdAt ↓, aiReply ↑ |

O emulador não exige índices compostos. Para validar no preview, alterne entre 7 dias, 30 dias e todo o período e confirme que nenhum card exibe um traço. Em caso de falha, o console do navegador mostra o erro do Firestore com o link para criar o índice quando aplicável.

Os períodos são janelas móveis calculadas ao abrir o painel ou mudar o filtro. Depoimentos aprovados usam a coleta. Avaliações do perfil vinculado usam a importação e expiram após 30 dias. O total do Google inclui respondidas e descartadas. A lista e o card de pendentes incluem apenas pendentes e copiadas. O card de IA soma avaliações importadas e depoimentos aprovados com sugestão salva em aiReply, uma vez por item. Rascunhos em aiReplyDraft ficam fora. O consumo de créditos mensais continua em Configurações.

Para executar a integração local com o emulador do Firestore em 127.0.0.1 na porta 8186, use `FIRESTORE_EMULATOR_HOST=127.0.0.1:8186 npx tsx --test tests/dashboard-feed.test.ts`.
