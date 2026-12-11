import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/app/lib/format';
import { cn } from '@/lib/utils';
import { Star, Heart } from 'lucide-react';
import type { StoreProduct } from '@/app/lib/types';

export default function ProductCard({
  product,
  onClick,
  isWishlisted,
  onToggleWishlist,
}: {
  product: StoreProduct;
  onClick: () => void;
  isWishlisted?: boolean;
  onToggleWishlist?: () => void;
}) {
  const hasVariants = (product.variants ?? []).length > 0;
  const outOfStock = hasVariants ? (product.variants ?? []).every(v => v.stock_quantity <= 0) : product.out_of_stock;
  const displayPrice = hasVariants ? Math.min(...(product.variants ?? []).map(v => Number(v.price))) : Number(product.price);

  return (
    <Card
      className={cn('overflow-hidden rounded-2xl transition-shadow', outOfStock ? 'opacity-60' : 'cursor-pointer hover:shadow-md')}
      onClick={() => !outOfStock && onClick()}
    >
      <div className="relative aspect-square w-full bg-muted">
        <img src={product.image_url ?? '/assets/images/default.svg'} alt={product.name} className="h-full w-full object-cover" />
        <div className="absolute left-2 top-2 flex flex-col gap-1">
          {product.is_best_seller && <Badge className="bg-amber-500 text-white hover:bg-amber-500">Bestseller</Badge>}
          {product.is_new_arrival && <Badge className="bg-blue-500 text-white hover:bg-blue-500">New</Badge>}
        </div>
        {onToggleWishlist && (
          <Button
            variant="secondary"
            size="icon"
            className="absolute right-2 top-2 h-8 w-8 rounded-full shadow"
            onClick={e => {
              e.stopPropagation();
              onToggleWishlist();
            }}
          >
            <Heart className={cn('h-4 w-4', isWishlisted ? 'fill-red-500 text-red-500' : 'text-muted-foreground')} />
          </Button>
        )}
        {outOfStock && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40">
            <Badge variant="outline" className="border-white/50 bg-black/60 text-white">
              Out of stock
            </Badge>
          </div>
        )}
      </div>
      <CardContent className="space-y-1 p-3">
        <p className="truncate text-sm font-medium">{product.name}</p>
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {Number(product.rating).toFixed(1)}
        </div>
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold">{hasVariants ? `From ${formatCurrency(displayPrice)}` : formatCurrency(displayPrice)}</p>
          {!hasVariants && product.original_price && Number(product.original_price) > Number(product.price) && (
            <p className="text-xs text-muted-foreground line-through">{formatCurrency(product.original_price)}</p>
          )}
          {!hasVariants && product.discount_percent > 0 && (
            <p className="text-xs font-medium text-emerald-600">{product.discount_percent}% off</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
