import { useNavigate } from 'react-router-dom';
import { useCart } from '@/app/lib/CartContext';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/app/lib/format';
import { ArrowLeft, Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';

export default function Cart() {
  const navigate = useNavigate();
  const { items, setQuantity, removeItem, subtotal } = useCart();

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-8">
      <Button variant="ghost" onClick={() => navigate('/shop/store')} className="mb-4">
        <ArrowLeft className="mr-2 h-4 w-4" /> Continue Shopping
      </Button>
      <PageHeader title="Your Cart" />

      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-center text-muted-foreground">
          <ShoppingCart className="h-10 w-10" />
          <p className="text-sm">Your cart is empty.</p>
          <Button className="mt-2" onClick={() => navigate('/shop/store')}>Browse Products</Button>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {items.map(item => (
              <Card key={`${item.productId}-${item.variantId ?? 'base'}`}>
                <CardContent className="flex items-center gap-3 p-4">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                    <img src={item.imageUrl ?? '/assets/images/default.svg'} alt={item.name} className="h-full w-full object-cover" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{item.name}</p>
                    {item.variantOptions && <p className="text-xs text-muted-foreground">{item.variantOptions}</p>}
                    <p className="text-sm text-muted-foreground">{formatCurrency(item.price)} each</p>
                    <div className="mt-1 flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => setQuantity(item.productId, item.variantId, item.quantity - 1)}
                        disabled={item.quantity <= 1}
                      >
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="w-6 text-center text-sm">{item.quantity}</span>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => setQuantity(item.productId, item.variantId, item.quantity + 1)}
                        disabled={item.quantity >= item.maxQuantity}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <p className="text-sm font-semibold">{formatCurrency(item.price * item.quantity)}</p>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={() => removeItem(item.productId, item.variantId)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <Card className="mt-6">
            <CardContent className="flex items-center justify-between p-4">
              <p className="text-sm text-muted-foreground">Subtotal</p>
              <p className="text-lg font-bold">{formatCurrency(subtotal)}</p>
            </CardContent>
          </Card>
          <Button className="mt-4 w-full" onClick={() => navigate('/shop/checkout')}>
            Proceed to Checkout
          </Button>
        </>
      )}
    </div>
  );
}
