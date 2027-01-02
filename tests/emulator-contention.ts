// O emulador 1.19.8 pode fechar uma transação concorrente com INVALID_ARGUMENT
// em vez do ABORTED que o SDK repete. Só repetir operações idempotentes locais.
export async function concurrentOperation<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const grpc = error as { code?: number; details?: string };
    if (
      !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '') ||
      grpc.code !== 3 ||
      grpc.details !== 'Transaction is invalid or closed.'
    )
      throw error;
    console.warn('[emulador] Transação fechada na disputa de lock. Repetindo uma vez.');
    return run();
  }
}
