interface SetupDbPolicyOptions {
  nodeEnv: string | undefined;
  reset: boolean;
  allowDestructiveReset: string | undefined;
  databaseName: string;
}

export function assertSetupDbAllowed({
  nodeEnv,
  reset,
  allowDestructiveReset,
  databaseName,
}: SetupDbPolicyOptions): void {
  if (nodeEnv !== 'development' && nodeEnv !== 'test') {
    throw new Error(
      'Este script solo se permite con NODE_ENV=development o NODE_ENV=test.',
    );
  }

  if (!reset) return;

  if (allowDestructiveReset !== 'true') {
    throw new Error('El reset requiere ALLOW_DESTRUCTIVE_DB_RESET=true explícito.');
  }
  if (!/(?:_test|_dev)$/.test(databaseName)) {
    throw new Error('El reset solo se permite en bases cuyo nombre termine en _test o _dev.');
  }
}
