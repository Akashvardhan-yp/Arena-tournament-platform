import { useNavigate, useLocation } from 'react-router-dom';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function ShopTabs() {
  const navigate = useNavigate();
  const location = useLocation();
  const value = location.pathname.startsWith('/shop/store') ? 'store' : 'coupons';

  return (
    <Tabs value={value} onValueChange={v => navigate(v === 'store' ? '/shop/store' : '/shop/coupons')}>
      <TabsList className="grid w-full grid-cols-2 sm:w-72">
        <TabsTrigger value="coupons">Coupons</TabsTrigger>
        <TabsTrigger value="store">Store</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
