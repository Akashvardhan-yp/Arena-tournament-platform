import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { CartItem } from '@/app/lib/types';

interface CartContextValue {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  removeItem: (productId: number, variantId: number | null) => void;
  setQuantity: (productId: number, variantId: number | null, quantity: number) => void;
  clear: () => void;
  subtotal: number;
  totalQuantity: number;
}

const CartContext = createContext<CartContextValue | null>(null);

function sameLine(a: CartItem, productId: number, variantId: number | null) {
  return a.productId === productId && (a.variantId ?? null) === (variantId ?? null);
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);

  const addItem = (item: CartItem) => {
    setItems(prev => {
      const existing = prev.find(i => sameLine(i, item.productId, item.variantId));
      if (existing) {
        const nextQty = Math.min(existing.quantity + item.quantity, existing.maxQuantity);
        return prev.map(i => (sameLine(i, item.productId, item.variantId) ? { ...i, quantity: nextQty } : i));
      }
      return [...prev, item];
    });
  };

  const removeItem = (productId: number, variantId: number | null) => {
    setItems(prev => prev.filter(i => !sameLine(i, productId, variantId)));
  };

  const setQuantity = (productId: number, variantId: number | null, quantity: number) => {
    setItems(prev =>
      prev
        .map(i => (sameLine(i, productId, variantId) ? { ...i, quantity: Math.max(1, Math.min(quantity, i.maxQuantity)) } : i))
        .filter(i => i.quantity > 0),
    );
  };

  const clear = () => setItems([]);

  const subtotal = useMemo(() => items.reduce((sum, i) => sum + i.price * i.quantity, 0), [items]);
  const totalQuantity = useMemo(() => items.reduce((sum, i) => sum + i.quantity, 0), [items]);

  const value: CartContextValue = { items, addItem, removeItem, setQuantity, clear, subtotal, totalQuantity };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within a CartProvider');
  return ctx;
}
