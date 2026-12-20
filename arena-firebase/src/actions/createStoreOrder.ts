import { action } from '@arena/firebase-data';

// Wallet-first store checkout: the server validates live product prices, stock,
// shipping address and spendable balance inside one atomic transaction.
function createStoreOrder() {
  return action('createStoreOrder', 'API', {});
}

export default createStoreOrder;
