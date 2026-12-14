import { adminDb } from '@/lib/firebase-admin';
import { generateReply } from '@/ai/reply';
import { demoSet } from '@/lib/demo-seed';

/**
 * Depois que a demo nasce, a IA escreve DE VERDADE as respostas dos dados fictícios (mesmo gerador dos depoimentos reais).
 * Roda em segundo plano; se a IA falhar, fica o texto pronto gravado no seed. Não usa a cota da conta (a demo tem teto próprio).
 */
export async function enrichDemoWithAI(businessId: string, type: string, companyName: string, whatsapp: string): Promise<void> {
  const db = adminDb();
  const set = demoSet(type);
  const biz = db.doc(`businesses/${businessId}`);
  const names = ['Mariana Costa', 'Rafael Almeida', 'Juliana Prado', 'Carlos Eduardo', 'Fernanda Lima', 'Bruno Teixeira', 'Patrícia Nunes', 'Lucas Ferreira', 'Camila Rocha', 'Eduardo Martins', 'Aline Souza', 'Thiago Barbosa'];
  const base = { companyName, businessType: type, contactWhatsapp: whatsapp };

  const jobs: Array<() => Promise<void>> = [];
  set.praises.forEach(([text, rating], i) => jobs.push(async () => {
    const reply = await generateReply({ ...base, authorName: names[i % names.length], rating, text, mode: 'public' });
    await biz.collection('testimonials').doc(`demo-t-${i + 1}`).update({ aiReply: reply });
  }));
  set.critics.forEach(([text, rating], i) => jobs.push(async () => {
    const reply = await generateReply({ ...base, authorName: ['Roberta Dias', 'Marcelo Vieira'][i], rating, text, mode: 'message' });
    await biz.collection('private_feedbacks').doc(`demo-f-${i + 1}`).update({ aiReplyDraft: reply });
  }));
  const gNames = ['Ana Beatriz Silva', 'João Pedro Santos', 'Larissa Mendes', 'Ricardo Oliveira', 'Sandra Gomes'];
  set.google.forEach(([text, rating], i) => jobs.push(async () => {
    const reply = await generateReply({ ...base, authorName: gNames[i], rating, text, mode: 'public' });
    await biz.collection('googleReviews').doc(`demo-review-${i + 1}`).update({ aiReply: reply });
  }));

  // 5 por vez, para não estourar o limite da API.
  for (let i = 0; i < jobs.length; i += 5) {
    await Promise.allSettled(jobs.slice(i, i + 5).map((j) => j()));
  }
}
